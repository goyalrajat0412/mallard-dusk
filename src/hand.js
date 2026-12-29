// Webcam hand control: camera, tracking, the short set-up, and the steering from the aiming prototype (aim.js).
import { readHand, aimPoint, learnThumb, Trigger, Pointer, assist, settle, median, sd } from "./aim.js";

const LINKS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const HELP = {
  NotAllowedError: "The camera is blocked. Allow it from the icon in the address bar, then try again. Chrome or Edge works best.",
  NotFoundError: "No camera found. Plug one in and try again, or play with the mouse.",
  NotReadableError: "Another app is using the camera. Close it (Teams, Zoom, OBS) and try again.",
};
const $ = (id) => document.getElementById(id);

export class HandControl {
  // on: { prompt(title, text), ready(), shot(x, y, movedFor), targets() -> [{x, y}], radius() }
  constructor(on) {
    this.on = on; this.video = $("video"); this.bones = $("bones"); this.bg = this.bones.getContext("2d");
    this.step = "off"; this.hand = null; this.handAt = -1e9; this.seenSince = 0; this.cross = null; this.fps = 0; this.cost = 0; this.lost = 0;
    this.set = { steady: 5, reach: 5, pull: 5, assist: true };
  }
  get seen() { return !!this.hand; }
  get goneFor() { return performance.now() - this.handAt; }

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
    if (this.tracker) return;
    note("Loading hand tracking");
    const { HandLandmarker } = await import("../vendor/vision_bundle.mjs");
    if (!this.files) {
      // In the single-file build the big files sit inside the page as base64.
      const packed = async (id, type) => { const el = $(id); if (!el) return null; const b = await (await fetch(`data:${type};base64,` + el.textContent.trim())).blob(); el.remove(); return b; };
      const model = await packed("pack-model", "application/octet-stream");
      if (model) { this.model = new Uint8Array(await model.arrayBuffer()); this.files = { wasmLoaderPath: URL.createObjectURL(await packed("pack-loader", "text/javascript")), wasmBinaryPath: URL.createObjectURL(await packed("pack-wasm", "application/wasm")) }; }
      else { const at = (f) => new URL("vendor/" + f, document.baseURI).href; const r = await fetch(at("hand_landmarker.task")); if (!r.ok) throw new Error("model " + r.status); this.model = new Uint8Array(await r.arrayBuffer()); this.files = { wasmLoaderPath: at("vision_wasm_internal.js"), wasmBinaryPath: at("vision_wasm_internal.wasm") }; }
    }
    const make = (delegate) => HandLandmarker.createFromOptions(this.files, { baseOptions: { modelAssetBuffer: this.model.slice(), delegate }, runningMode: "VIDEO", numHands: 1, minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    try { this.tracker = await make("GPU"); } catch (e) { console.warn("No GPU tracking, using the processor", e); this.tracker = await make("CPU"); }
  }
  next() { const f = () => this.frame(); this.video.requestVideoFrameCallback ? this.video.requestVideoFrameCallback(f) : requestAnimationFrame(f); }
  // Moving a playing video in the page pauses it.
  dock(where) { where.append($("cam")); this.video.play().catch(() => {}); }

  frame() {
    const t = performance.now(), v = this.video;
    if (v.readyState >= 2 && v.videoWidth) try {
      const r = this.tracker.detectForVideo(v, t), lm = r.landmarks[0];
      this.cost += 0.1 * (performance.now() - t - this.cost); if (this.last) this.fps += 0.1 * (1000 / (t - this.last) - this.fps); this.last = t;
      this.draw(lm);
      if (lm) {
        if (t - this.handAt > 500) { this.seenSince = t; this.pointer?.smooth.reset(); this.trigger?.reset(); }
        this.hand = readHand(lm, r.worldLandmarks[0], v.videoWidth / v.videoHeight);
        this.hand.edge = lm.some((q) => q.x < 0.01 || q.x > 0.99 || q.y < 0.01 || q.y > 0.99); this.handAt = t;
      } else this.hand = null;
      this[this.step]?.(t);
    } catch (e) { console.error(e); }
    this.next();
  }
  draw(lm) {
    const b = this.bones, g = this.bg; if (b.width !== this.video.videoWidth) { b.width = this.video.videoWidth; b.height = this.video.videoHeight; }
    const w = b.width, h = b.height; g.clearRect(0, 0, w, h); if (!lm) return; g.lineCap = g.lineJoin = "round";
    for (const [width, col] of [[w / 70, "rgb(8 20 30/.7)"], [w / 150, "#ffcf7a"]]) { g.lineWidth = width; g.strokeStyle = col; g.beginPath(); for (const l of LINKS) l.forEach((i, n) => g[n ? "lineTo" : "moveTo"](lm[i].x * w, lm[i].y * h)); g.stroke(); }
  }

  /* Set-up: is there room to move, then learn the thumb. */
  beginFrame() { this.step = "look"; this.sawAt = 0; }
  room() {
    const [x, y] = aimPoint(this.hand.f), side = this.video.videoWidth / this.video.videoHeight / 2, s = this.hand.size;
    const across = Math.min(1.3 * s, side - 0.15) + s * 0.4, up = Math.min(0.65 * s + s * 0.5, 0.36);
    if (s > 0.24) return "You're very close. Move your hand back a little.";
    if (s < 0.035) return "Your hand looks small. Move a little closer.";
    if (y > 0.5 - up) return "Raise your hand, or tilt the camera down. It's too near the bottom of the picture.";
    if (y < -0.5 + up) return "Lower your hand, or tilt the camera up. It's too near the top of the picture.";
    if (Math.abs(x) > side - across) return `Move your hand to your ${x > 0 ? "right" : "left"}. It's too near the side of the picture.`;
    return "";
  }
  look(t) {
    if (!this.hand) { $("seen").textContent = "Looking for your hand"; $("begin").disabled = true; this.sawAt = 0; return; }
    this.sawAt ||= t; const fix = this.room(); $("seen").textContent = fix || "Good spot. Keep your hand around here.";
    $("begin").disabled = t - this.seenSince < 500 || (!!fix && t - this.sawAt < 12000); // never trap someone here
  }
  beginThumb() { this.thumb = this.trigger = this.pointer = this.cross = null; this.still = []; this.up = []; this.down = []; this.phase = "up"; this.phaseAt = this.downWait = 0; this.step = "learn"; }
  learn(t) {
    const say = this.on.prompt, h = this.hand;
    if (!h) { say("I can't see your hand", "Hold your finger gun up where the camera can see it."); this.phaseAt = 0; if (this.phase === "up") { this.up = []; this.still = []; } else this.down = []; return; }
    this.phaseAt ||= t;
    if (this.phase === "up") {
      say("Thumb up", "Hold your finger gun where it's comfortable, thumb straight up, and keep still. This spot becomes the middle of the screen.");
      if (t - this.phaseAt > 1800) { this.up.push(h.thumb); this.still.push({ f: h.f, size: h.size }); }
      if (t - this.phaseAt > 2800 && this.up.length >= 10) { this.phase = "down"; this.phaseAt = this.downWait = 0; this.on.tick?.(); }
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
      this.trigger = new Trigger(this.thumb); this.pointer = new Pointer(this.still, innerWidth, innerHeight); this.tune(); this.lockAt = 0; this.looseAt = -1e9; this.step = "play"; this.on.ready();
    }
  }
  tune() {
    const s = this.set; if (!this.pointer) return; const v = 5 - s.steady;
    this.pointer.smooth.steady = 0.9 * 1.25 ** v; this.pointer.smooth.quick = 16 * 1.15 ** v; this.pointer.reach = 1.3 * 1.15 ** (5 - s.reach); this.trigger.fireAt = 0.2 + s.pull * 0.04;
  }
  centre() { if (this.hand && this.pointer) { this.pointer.centre(this.hand.f); this.cross = null; } }
  resize() { this.pointer?.resize(innerWidth, innerHeight); }

  /* Steering and shooting */
  play(t) {
    if (!this.hand) { if (t - this.handAt > 500) { if (this.cross) this.lost++; this.cross = null; } return; }
    const p = this.pointer.step(this.hand.f, t), aim = assist(p.x, p.y, this.on.targets(), this.on.radius(), this.set.assist ? 0.5 : 0), c = this.cross;
    const shot = this.trigger.step(t, this.hand.thumb, c ? [c.x, c.y] : [aim.x, aim.y]);
    // Dropping the thumb nudges the hand, so the crosshair stays put until the shot is done.
    if (this.trigger.dropping || shot) this.lockAt ||= t; else this.lockAt = 0;
    if (c && this.lockAt && t - this.lockAt < 450) this.looseAt = t;
    else { const k = t - this.looseAt < 250 ? 0.35 : 1; this.cross = c ? { x: c.x + k * (aim.x - c.x), y: c.y + k * (aim.y - c.y) } : aim; }
    if (shot) {
      // The shot goes where you saw the crosshair lock. After a very slow thumb drop, use where it was before the drop.
      const [x, y] = c && t - this.lockAt < 450 ? [c.x, c.y] : settle(shot.before);
      this.on.shot(x, y, shot.movedFor);
    }
  }
}
