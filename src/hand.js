// Webcam hand control: camera, tracking, the short set-up, and the steering from the aiming prototype (aim.js).
import { readHand, aimPoint, learnThumb, Trigger, Pointer, assist, settle, median, sd } from "./aim.js";

const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const HELP = {
  NotAllowedError: "The camera is blocked. Allow it from the icon in the address bar, then try again. Chrome or Edge works best.",
  NotFoundError: "No camera found. Plug one in and try again, or play with the mouse.",
  NotReadableError: "Another app is using the camera. Close it (Teams, Zoom, OBS) and try again.",
};
const $ = (id) => document.getElementById(id);

const INK = ["#ffcf7a", "#7fe3ff"];

// One player's hand: set-up, steering, trigger and the reload flick.
class Gunner {
  constructor(ctl, i) { this.ctl = ctl; this.i = i; this.step = "off"; this.hand = null; this.handAt = -1e9; this.seenSince = 0; this.cross = null; this.past = []; this.reloadAt = -1e9; }
  see(found, t) {
    if (found) {
      if (t - this.handAt > 500) { this.seenSince = t; this.pointer?.smooth.reset(); this.trigger?.reset(); this.past = []; }
      this.hand = found.hand; this.at = found.at; this.handAt = t;
    } else this.hand = null;
    this[this.step]?.(t);
  }

  /* Set-up: is there room to move, then learn the thumb. */
  room() {
    const [x, y] = aimPoint(this.hand.f), side = this.ctl.video.videoWidth / this.ctl.video.videoHeight / 2, s = this.hand.size;
    const across = Math.min(1.3 * s, side - 0.15) + s * 0.4, up = Math.min(0.65 * s + s * 0.5, 0.36);
    if (s > 0.24) return "You're very close. Move your hand back a little.";
    if (s < 0.035) return "Your hand looks small. Move a little closer.";
    if (y > 0.5 - up) return "Raise your hand, or tilt the camera down. It's too near the bottom of the picture.";
    if (y < -0.5 + up) return "Lower your hand, or tilt the camera up. It's too near the top of the picture.";
    if (Math.abs(x) > side - across) return `Move your hand to your ${x > 0 ? "right" : "left"}. It's too near the side of the picture.`;
    return "";
  }
  look(t) {
    if (!this.hand) { this.sawAt = 0; this.fine = false; this.tip = "Looking for your hand"; return; }
    this.sawAt ||= t; const fix = this.room(); this.tip = fix || "Good spot. Keep your hand around here.";
    this.fine = t - this.seenSince >= 500 && (!fix || t - this.sawAt >= 12000); // never trap someone here
  }
  beginThumb() { this.thumb = this.trigger = this.pointer = this.cross = null; this.still = []; this.up = []; this.down = []; this.phase = "up"; this.phaseAt = this.downWait = 0; this.step = "learn"; }
  learn(t) {
    const say = (a, b) => this.ctl.on.prompt(this.i, a, b), h = this.hand;
    if (!h) { say("I can't see your hand", "Hold your finger gun up where the camera can see it."); this.phaseAt = 0; if (this.phase === "up") { this.up = []; this.still = []; } else this.down = []; return; }
    this.phaseAt ||= t;
    if (this.phase === "up") {
      say("Thumb up", "Hold your finger gun where it's comfortable, thumb straight up, and keep still. This spot becomes the middle of the screen.");
      if (t - this.phaseAt > 1800) { this.up.push(h.thumb); this.still.push({ f: h.f, size: h.size }); }
      if (t - this.phaseAt > 2800 && this.up.length >= 10) { this.phase = "down"; this.phaseAt = this.downWait = 0; this.ctl.on.tick?.(); }
      return;
    }
    say("Now drop your thumb", "Lay it on your index finger and hold it there.");
    const moved = h.thumb.some((v, i) => { const a = this.up.map((r) => r[i]); return Math.abs(v - median(a)) > Math.max(4 * sd(a), 0.15); });
    this.downWait ||= t;
    if (!moved && !this.down.length && t - this.downWait < 8000) { this.phaseAt = t; return; }
    if (t - this.phaseAt > 500) this.down.push(h.thumb);
    if (t - this.phaseAt > 1300 && this.down.length >= 8) {
      this.thumb = learnThumb(this.up, this.down);
      if (!this.thumb) {
        this.step = "pause"; say("Those looked the same", "Let's do it again. Turn your hand slightly so the camera can see your thumb.");
        setTimeout(() => { if (this.step === "pause") this.beginThumb(); }, 2800); return;
      }
      this.trigger = new Trigger(this.thumb); this.pointer = new Pointer(this.still, innerWidth, innerHeight); this.tune(); this.lockAt = 0; this.looseAt = -1e9; this.past = []; this.reloadAt = -1e9; this.step = "play"; say("Ready", "Waiting for the other player."); this.ctl.maybeReady();
    }
  }
  tune() {
    const s = this.ctl.set; if (!this.pointer) return; const v = 5 - s.steady;
    this.pointer.smooth.steady = 0.9 * 1.25 ** v; this.pointer.smooth.quick = 16 * 1.15 ** v; this.pointer.reach = 1.3 * 1.15 ** (5 - s.reach); this.trigger.fireAt = 0.2 + s.pull * 0.04;
  }
  centre() { if (this.hand && this.pointer) { this.pointer.centre(this.hand.f); this.cross = null; } }

  /* Reload: flick the gun upwards. The finger tips up, the hand jumps up, usually both. */
  flick(t) {
    const h = this.hand, y = aimPoint(h.f)[1], tip = h.f[5], p = this.pointer;
    this.past.push({ t, y, tip, cx: p.cx, cy: p.cy, cross: this.cross }); while (this.past.length && t - this.past[0].t > 340) this.past.shift();
    const need = this.ctl.on.wantsReload(this.i); if (!need || t - this.reloadAt < 700) return false;
    let lift = 0, tilt = 0; for (const q of this.past) { lift = Math.max(lift, (q.y - y) / p.size); tilt = Math.max(tilt, q.tip - tip); }
    // With shells left it has to be a clear flick, so a quick swing up to a duck doesn't count as one.
    if (!(need === "empty" ? tilt > 0.5 || lift > 0.9 : tilt > 0.6 && lift > 0.3)) return false;
    const was = this.past[0]; p.cx = was.cx; p.cy = was.cy; if (was.cross) this.cross = was.cross; // as if the flick never moved the aim
    this.reloadAt = t; this.past = []; this.trigger.reset(); p.smooth.reset(); this.ctl.on.reload(this.i); return true;
  }

  /* Steering and shooting */
  play(t) {
    if (!this.hand) { if (t - this.handAt > 500) this.cross = null; return; }
    if (this.flick(t)) return;
    if (t - this.reloadAt < 420) { this.trigger.reset(); return; } // the hand is on its way back down
    if (t - this.reloadAt < 700) this.looseAt = t;
    const on = this.ctl.on, p = this.pointer.step(this.hand.f, t), aim = assist(p.x, p.y, on.targets(), on.radius(), this.ctl.set.assist ? 0.5 : 0), c = this.cross;
    const shot = this.trigger.step(t, this.hand.thumb, c ? [c.x, c.y] : [aim.x, aim.y]);
    // Dropping the thumb nudges the hand, so the crosshair stays put until the shot is done.
    if (this.trigger.dropping || shot) this.lockAt ||= t; else this.lockAt = 0;
    if (c && this.lockAt && t - this.lockAt < 450) this.looseAt = t;
    else { const k = t - this.looseAt < 250 ? 0.35 : 1; this.cross = c ? { x: c.x + k * (aim.x - c.x), y: c.y + k * (aim.y - c.y) } : aim; }
    if (shot && this.ctl.step === "play") {
      // The shot goes where you saw the crosshair lock. After a very slow thumb drop, use where it was before the drop.
      const [x, y] = c && t - this.lockAt < 450 ? [c.x, c.y] : settle(shot.before);
      on.shot(x, y, shot.movedFor, this.i);
    }
  }
}

export class HandControl {
  // on: { prompt(player, title, text), ready(), shot(x, y, movedFor, player), reload(player), wantsReload(player) -> "", "some" or "empty", targets() -> [{x, y}], radius() }
  constructor(on) {
    this.on = on; this.video = $("video"); this.bones = $("bones"); this.bg = this.bones.getContext("2d");
    this.count = 1; this.players = [new Gunner(this, 0), new Gunner(this, 1)]; this.fps = 0; this.cost = 0;
    this.set = { steady: 5, reach: 5, pull: 5, assist: true };
  }
  get active() { return this.players.slice(0, this.count); }
  get step() { const a = this.active; return a.every((p) => p.step === "play") ? "play" : a.find((p) => p.step !== "play").step; }
  set step(v) { this.players.forEach((p) => (p.step = v)); }
  get seen() { return this.active.every((p) => p.hand); }
  get goneFor() { return Math.max(...this.active.map((p) => performance.now() - p.handAt)); }
  get missing() { return this.active.reduce((a, b) => (b.handAt < a.handAt ? b : a)).i; }
  get cross() { return this.players[0].cross; }

  async start(note) {
    try {
      note("Waiting for the camera"); await this.open(); await this.load(note);
      if (!this.running) { this.running = true; this.next(); }
      return true;
    } catch (e) { console.error(e); this.stream?.getTracks().forEach((t) => t.stop()); note(HELP[e.name] || "Hand tracking didn't start. Try the latest Chrome or Edge. (" + e.message + ")", true); return false; }
  }
  async open(id) {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60 }, ...(id ? { deviceId: { exact: id } } : { facingMode: "user" }) } });
    this.video.srcObject = this.stream; await this.video.play();
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput"), now = this.stream.getVideoTracks()[0].getSettings().deviceId;
    $("cams").replaceChildren(...cams.map((d, i) => new Option(d.label || `Camera ${i + 1}`, d.deviceId, false, d.deviceId === now))); $("camrow").hidden = cams.length < 2;
    $("cams").onchange = (e) => this.open(e.target.value).catch((err) => { $("seen").textContent = HELP[err.name] || "That camera didn't open."; });
  }
  async load(note) {
    if (this.tracker) { if (this.tracking !== this.count) { await this.tracker.setOptions({ numHands: this.count }); this.tracking = this.count; } return; }
    note("Loading hand tracking");
    const { HandLandmarker } = await import("../vendor/vision_bundle.mjs");
    if (!this.files) {
      // In the single-file build the big files sit inside the page as base64.
      const packed = async (id, type) => { const el = $(id); if (!el) return null; const b = await (await fetch(`data:${type};base64,` + el.textContent.trim())).blob(); el.remove(); return b; };
      const model = await packed("pack-model", "application/octet-stream");
      if (model) { this.model = new Uint8Array(await model.arrayBuffer()); this.files = { wasmLoaderPath: URL.createObjectURL(await packed("pack-loader", "text/javascript")), wasmBinaryPath: URL.createObjectURL(await packed("pack-wasm", "application/wasm")) }; }
      else { const at = (f) => new URL("vendor/" + f, document.baseURI).href; const r = await fetch(at("hand_landmarker.task")); if (!r.ok) throw new Error("model " + r.status); this.model = new Uint8Array(await r.arrayBuffer()); this.files = { wasmLoaderPath: at("vision_wasm_internal.js"), wasmBinaryPath: at("vision_wasm_internal.wasm") }; }
    }
    const make = (delegate) => HandLandmarker.createFromOptions(this.files, { baseOptions: { modelAssetBuffer: this.model.slice(), delegate }, runningMode: "VIDEO", numHands: this.count, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { this.tracker = await make("GPU"); } catch (e) { console.warn("No GPU tracking, using the processor", e); this.tracker = await make("CPU"); }
    this.tracking = this.count;
  }
  next() { const f = () => this.frame(); this.video.requestVideoFrameCallback ? this.video.requestVideoFrameCallback(f) : requestAnimationFrame(f); }
  // Moving a playing video in the page pauses it.
  dock(where) { where.append($("cam")); this.video.play().catch(() => {}); }

  frame() {
    const t = performance.now(), v = this.video;
    if (v.readyState >= 2 && v.videoWidth) try {
      const r = this.tracker.detectForVideo(v, t);
      this.cost += 0.1 * (performance.now() - t - this.cost); if (this.last) this.fps += 0.1 * (1000 / (t - this.last) - this.fps); this.last = t;
      const found = r.landmarks.map((lm, i) => { const hand = readHand(lm, r.worldLandmarks[i], v.videoWidth / v.videoHeight); hand.edge = lm.some((q) => q.x < 0.01 || q.x > 0.99 || q.y < 0.01 || q.y > 0.99); return { lm, hand, at: aimPoint(hand.f) }; });
      const mine = this.share(found, t); this.draw(mine); this.active.forEach((p, i) => p.see(mine[i], t)); if (this.players[0].step === "look") this.lookNote();
    } catch (e) { console.error(e); }
    this.next();
  }
  // Whose hand is whose. In set-up the left half of the picture is the left player; after that each hand is followed from frame to frame.
  share(found, t) {
    if (this.count === 1) return [found[0]];
    const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (found.length > 1 && far(found[0].at, found[1].at) < found[0].hand.size * 0.6) found = [found[0]]; // the same hand seen twice
    const [a, b] = this.players, out = [undefined, undefined];
    if (a.step === "look" || !a.at || !b.at) { for (const f of found) out[f.at[0] > 0 ? 0 : 1] ??= f; return out; } // the camera sees you mirrored
    if (found.length > 1) { const swap = far(found[0].at, a.at) + far(found[1].at, b.at) > far(found[0].at, b.at) + far(found[1].at, a.at); return swap ? [found[1], found[0]] : [found[0], found[1]]; }
    if (found.length) out[far(found[0].at, a.at) <= far(found[0].at, b.at) ? 0 : 1] = found[0];
    return out;
  }
  draw(mine) {
    const b = this.bones, g = this.bg; if (b.width !== this.video.videoWidth) { b.width = this.video.videoWidth; b.height = this.video.videoHeight; }
    const w = b.width, h = b.height; g.clearRect(0, 0, w, h); g.lineCap = g.lineJoin = "round";
    mine.forEach((f, n) => { if (f) for (const [width, col] of [[w / 70, "rgb(8 20 30/.7)"], [w / 150, INK[n]]]) { g.lineWidth = width; g.strokeStyle = col; g.beginPath(); for (const l of LINKS) l.forEach((i, k) => g[k ? "lineTo" : "moveTo"](f.lm[i].x * w, f.lm[i].y * h)); g.stroke(); } });
  }
  beginFrame() { this.step = "look"; this.players.forEach((p) => { p.sawAt = 0; p.at = null; p.fine = false; }); }
  lookNote() {
    const a = this.active; $("seen").textContent = this.count === 1 ? a[0].tip : a.map((p, i) => `${i ? "Right" : "Left"}: ${p.tip}`).join("\n");
    $("begin").disabled = !a.every((p) => p.fine);
  }
  beginThumb() { this.active.forEach((p) => p.beginThumb()); }
  maybeReady() { if (this.step === "play") this.on.ready(); }
  tune() { this.players.forEach((p) => p.tune()); }
  centre() { this.active.forEach((p) => p.centre()); }
  resize() { this.players.forEach((p) => p.pointer?.resize(innerWidth, innerHeight)); }
}
