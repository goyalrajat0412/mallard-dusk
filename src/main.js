// Mallard Dusk: rounds, ducks, shooting and screens.
import * as THREE from "three";
import { buildWorld, NEAR_LAYER } from "./world.js";
import { buildLook } from "./look.js";
import { Duck, KINDS } from "./duck.js";
import { Otter } from "./otter.js";
import { Effects } from "./fx.js";
import { HandControl } from "./hand.js";
import { makeScores, findOnline } from "./scores.js";
import { sfx, music, prepare, wake, setVolume, setMusic } from "./audio.js";

const $ = (id) => document.getElementById(id), body = document.body;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), pick = (a) => a[Math.floor(Math.random() * a.length)], rnd = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem("mallard-" + k)) ?? d; } catch { return d; } }, set: (k, v) => { try { localStorage.setItem("mallard-" + k, JSON.stringify(v)); } catch { /* fine without */ } } };

const scores = makeScores(store); findOnline().then((c) => scores.connect(c));

/* ---------- Stage ---------- */

const renderer = new THREE.WebGLRenderer({ canvas: $("view"), antialias: false, powerPreference: "high-performance" });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(46, 1, 0.1, 600);
cam.layers.enable(NEAR_LAYER);
const EYE = new THREE.Vector3(0, 1.75, 0), PITCH = 0.1;
const world = buildWorld(scene, renderer, { water: 1024, plants: 1 });
const look = buildLook(renderer, scene, cam, { msaa: 4 });
world.water.getReflectionCamera(cam).layers.set(0);
const fx = new Effects(scene, world.water), otter = new Otter(scene);

/* ---------- Graphics quality: adapts until it runs smoothly ---------- */

const LEVELS = [ // megapixels, reflection size, plants, light rays
  { mp: 0.6, water: 384, plants: 0.45, rays: false }, { mp: 1.1, water: 512, plants: 0.65, rays: true }, { mp: 1.7, water: 768, plants: 0.85, rays: true }, { mp: 2.7, water: 1024, plants: 1, rays: true }, { mp: 4.2, water: 1280, plants: 1, rays: true }];
let level = 3, plain = 0, W = 1, H = 1, slow = 0, fast = 0, gfx = store.get("gfx", "auto"), topLevel = 4;
function resize() {
  W = innerWidth; H = innerHeight; const q = LEVELS[level], ratio = Math.min(devicePixelRatio || 1, Math.sqrt((q.mp * 1e6) / (W * H)));
  cam.aspect = W / H; cam.fov = W / H < 1 ? 62 : 46; cam.updateProjectionMatrix();
  renderer.setPixelRatio(ratio); renderer.setSize(W, H, false); look.composer.setPixelRatio(ratio); look.composer.setSize(W, H);
  world.water.getRenderTarget().setSize(q.water, Math.round(q.water / 2)); world.density(q.plants); look.rays.enabled = q.rays && !plain;
  hand.resize();
}
function setLevel(n) { level = clamp(n, 0, 4); slow = fast = 0; resize(); }
function watchSpeed(ms) {
  if (gfx !== "auto" || document.hidden || ms > 1500) return;
  slow = ms > 21 ? slow + Math.min(8, ms / 21) : Math.max(0, slow - 0.5); fast = ms < 12.5 ? fast + 1 : 0;
  if (slow > 45 && level > 0) { topLevel = level - 1; setLevel(level - 1); } else if (fast > 420 && level < topLevel) setLevel(level + 1);
}

/* ---------- Game state ---------- */

let mode = "mouse", screen = "load", game = null, ducks = [], cross = [null, null], shown = [null, null], duo = false, cine = null, slowmo = 0, kick = 0;
const go = (s) => { screen = s; body.dataset.screen = s; look.grade.u.dim.value = s === "paused" ? 0.7 : 0; if (s !== "play") $("call").className = ""; };
const NEED = [5, 6, 6, 7, 7, 8, 8, 9];
const BIRD = '<svg viewBox="0 0 26 22"><path d="M1 12c4-1 7-1 9 1 0-5 2-9 6-12 0 4 0 7-1 10l4-1c1-2 3-3 5-2l2 2-3 1c-1 4-4 7-9 7-5 1-10-1-13-6z"/></svg>';

function newGame() {
  const p = Array.from({ length: duo ? 2 : 1 }, () => ({ score: 0, streak: 0, best: 0, hits: 0, shots: 0, shells: 3, full: 3, load: 0 }));
  game = { p, round: 0, t: 0, phase: "", wait: 0, taught: false, get score() { return p.reduce((a, q) => a + q.score, 0); }, get hits() { return p.reduce((a, q) => a + q.hits, 0); }, get shots() { return p.reduce((a, q) => a + q.shots, 0); } };
  clearDucks(); otter.hide(); go("play"); nextRound(); paintHud();
}
function clearDucks() { if (cine) music.slow(false); cine = null; body.classList.remove("cine"); ducks.forEach((d) => scene.remove(d.body.root)); ducks = []; }

function nextRound() {
  const g = game; g.round++; g.need = NEED[Math.min(g.round - 1, NEED.length - 1)]; g.got = 0; g.sent = 0; g.marks = Array(10).fill("");
  g.waves = duo ? (g.round === 1 ? [2, 2, 3, 3] : [3, 4, 3]) : g.round === 1 ? [1, 1, 2, 2, 2, 2] : g.round < 4 ? [2, 2, 2, 2, 2] : [2, 3, 2, 3];
  g.silver = g.round > 1 && Math.random() < 0.16 ? Math.floor(Math.random() * 10) : -1; // now and then one very fast silver duck
  g.toys = g.round > 1 ? g.waves.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, g.round < 4 ? 1 : 2).map((i) => g.waves.length - i) : [];
  const sky = ["clear", "fog", "rain"][(g.round - 1) % 3]; world.mood(Math.floor((g.round - 1) / 2) % 3); weather(sky); sfx.tune("start");
  const news = g.round === 2 ? "Wind-up ducks are toys. Don't shoot them." : { clear: "", fog: "Fog is rolling in.", rain: "Here comes the rain." }[sky];
  call(`Round ${g.round}`, `Hit ${g.need} of 10 ducks${news ? "\n" + news : ""}`, 2.6); g.phase = "intro"; g.wait = 2.7; paintHud();
}

const weather = (kind, now) => { world.weather(kind, now); sfx.rain(kind === "rain"); music.scene(game ? Math.floor((game.round - 1) / 2) % 3 : 0, kind); };

function nextWave() {
  const g = game, toy = g.toys.includes(g.waves.length), n = g.waves.shift(); g.p.forEach((q) => { q.shells = q.full = n > 2 && !duo ? 4 : 3; q.load = 0; }); g.bag = []; g.phase = "wave"; g.left = Math.max(5.2, 8.6 - g.round * 0.35); g.fled = false;
  for (let i = 0; i < n; i++) launch(g.sent++, i);
  if (toy) launch(-1, rnd(0.3, 1.6), "decoy");
  paintHud();
}

function edges(z) { const h = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * -z; return { x: h * cam.aspect * 0.86, lo: Math.max(1.9, EYE.y + Math.tan(PITCH) * -z - h * 0.42), hi: EYE.y + Math.tan(PITCH) * -z + h * 0.74 }; }

function launch(slot, i, only) {
  const r = game.round, roll = Math.random(), kind = only || (slot === game.silver ? "silver" : 0) || (roll < 0.05 + r * 0.004 ? "golden" : roll < 0.16 + r * 0.05 ? "teal" : "mallard");
  const b = new Duck(kind), z = rnd(-16.5, -12), e = edges(z), side = Math.random() < 0.5 ? -1 : 1;
  const d = { body: b, kind, slot, state: "fly", z, p: new THREE.Vector3(rnd(-0.6, 0.6) * e.x, 0.2, z), v: new THREE.Vector3(), speed: 4.1 * Math.pow(1.075, Math.min(r - 1, 12)) * KINDS[kind].speed, a: side > 0 ? rnd(0.7, 1.15) : Math.PI - rnd(0.7, 1.15), turn: rnd(0.9, 1.5), aim: 0, t: 0, trail: [], late: i * 0.45, toy: kind === "decoy", tick: 0, quack: rnd(0.3, 1.4) };
  d.aim = d.a; b.root.scale.setScalar(1.35); b.root.position.copy(d.p); b.root.visible = false; scene.add(b.root); ducks.push(d);
}

const V = new THREE.Vector3();
const toScreen = (p) => { V.copy(p).project(cam); return { x: (V.x * 0.5 + 0.5) * W, y: (-V.y * 0.5 + 0.5) * H }; };
const reachPx = () => Math.min(W, H * 1.6) * 0.052;
const panOf = (d) => clamp(d.p.x / 14, -0.9, 0.9);

function flyDuck(d, dt) {
  const b = d.body, r = b.root;
  if (d.late > 0) { d.late -= dt; if (d.late <= 0) { r.visible = true; fx.splash(d.p.x, d.z, 0.55); sfx.splash(panOf(d), 0.5); if (d.kind === "silver") { sfx.silver(panOf(d)); call("Silver duck!", "", 1.1); } } else return; }
  if (!r.visible) r.visible = true;
  d.t += dt;
  if (d.state === "fly" || d.state === "flee") {
    const e = edges(d.z);
    if (d.state === "fly") {
      d.turn -= dt;
      if (d.turn < 0) { d.turn = d.kind === "silver" ? rnd(0.35, 0.8) : rnd(0.8, 2); d.aim = rnd(0.15, 1.1) * (Math.random() < 0.38 && d.p.y > e.lo + 1.5 ? -1 : 1); if (Math.cos(d.a) < 0 !== Math.random() < 0.28) d.aim = Math.PI - d.aim; }
      if (d.p.x > e.x && Math.cos(d.aim) > 0) d.aim = Math.PI - d.aim; if (d.p.x < -e.x && Math.cos(d.aim) < 0) d.aim = Math.PI - d.aim;
      if (d.p.y > e.hi && Math.sin(d.aim) > 0) d.aim = -d.aim; if (d.p.y < e.lo && d.t > 0.9 && Math.sin(d.aim) < 0) d.aim = -d.aim;
      if (d.toy) { d.tick -= dt; if (d.tick < 0) { d.tick = 0.17; sfx.tick(panOf(d)); } }
      else if ((d.quack -= dt) < 0) { d.quack = rnd(1.2, 3.2); sfx.quack(panOf(d), d.kind); }
    } else d.aim = Math.cos(d.a) > 0 ? 1.25 : Math.PI - 1.25;
    let da = ((d.aim - d.a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; const hard = d.p.x > e.x || d.p.x < -e.x || d.p.y > e.hi; d.a += clamp(da, -1, 1) * dt * (hard ? 7 : 3.6);
    const s = d.speed * (d.state === "flee" ? 1.9 : 1) * (0.94 + 0.06 * Math.sin(d.t * 3));
    d.v.set(Math.cos(d.a) * s, Math.sin(d.a) * s, 0); d.p.addScaledVector(d.v, dt); r.position.copy(d.p);
    // Face along the flight path, turning through the camera's side so the wings are always readable.
    const want = Math.atan2(-Math.cos(d.a), 0.32 + Math.abs(Math.sin(d.a)) * 0.35), y = r.rotation.y; r.rotation.y = y + (want - y) * Math.min(1, dt * 7);
    b.tilt.rotation.x += (Math.sin(d.a) * 0.75 - b.tilt.rotation.x) * Math.min(1, dt * 6); b.tilt.rotation.z += (clamp(-da * 0.9, -0.7, 0.7) - b.tilt.rotation.z) * Math.min(1, dt * 5);
    if (d.kind === "silver" && Math.random() < dt * 40) fx.glint(d.p);
    b.pose(dt, d.toy ? 9 : 15 + d.speed * 1.2 + Math.max(0, Math.sin(d.a)) * 6); if (b.beat) sfx.flap(panOf(d));
    d.trail.push({ t: performance.now(), ...toScreen(d.p) }); while (d.trail.length > 90 || (d.trail[0] && performance.now() - d.trail[0].t > 700)) d.trail.shift();
    if (d.state === "flee" && d.p.y > e.hi + 6) { d.state = "gone"; if (!d.toy) game.marks[d.slot] = "gone"; paintHud(); }
  } else if (d.state === "fall") {
    if (d.t > 0.22) { d.v.y -= 15 * dt; d.v.x *= Math.exp(-dt * 0.9); d.p.addScaledVector(d.v, dt); b.tilt.rotation.x += (-1.25 - b.tilt.rotation.x) * dt * 4; r.rotation.y += dt * 7; }
    r.position.copy(d.p); b.pose(dt, 9, 0.85);
    if (d.p.y < 0) { d.state = "gone"; fx.splash(d.p.x, d.z, 1.25); sfx.splash(panOf(d)); r.visible = false; }
  }
}

/* ---------- Shooting ---------- */

const ray = new THREE.Raycaster(), N2 = new THREE.Vector2();
// movedFor: how long ago your thumb started to drop. Seeing, deciding and tracking a hand all take time, so a duck
// counts as hit if the shot is on any spot it passed through from just before that moment until now.
function shoot(x, y, movedFor = 0, who = 0) {
  const g = game;
  if (screen !== "play" || !g) return press(x, y);
  if (pressable(x, y)) return press(x, y);
  const me = g.p[who]; if (!me || cine || me.load > 0) return;
  if (g.phase !== "wave") { sfx.empty(); return; }
  if (me.shells <= 0) { sfx.empty(); paintHud(); return; }
  me.shells--; me.shots++; sfx.shot((x / W) * 2 - 1); kick = calm ? 0.2 : 1;
  const since = performance.now() - movedFor - (mode === "hand" ? 300 : 90); let best = null;
  for (const d of ducks) {
    if (d.state !== "fly" && d.state !== "flee") continue; if (d.late > 0) continue;
    const now = toScreen(d.p); let m = Math.hypot(now.x - x, now.y - y);
    if (!d.toy) for (const q of d.trail) if (q.t >= since) m = Math.min(m, Math.hypot(q.x - x, q.y - y)); // toys only count on a clean hit
    if (m < reachPx() * (d.toy ? 0.7 : 1) && (!best || (best.d.toy && !d.toy) || (best.d.toy === d.toy && m < best.m)) && !(best && !best.d.toy && d.toy)) best = { d, m };
  }
  ray.setFromCamera(N2.set((x / W) * 2 - 1, 1 - (y / H) * 2), cam);
  fx.shoot(best ? best.d.p : ray.ray.at(17, new THREE.Vector3()), cam);
  if (best) hit(best.d, me, who); else me.streak = 0;
  paintHud();
}
const live = (d) => !d.toy && (d.state === "fly" || d.state === "flee");
function hit(d, me, who) {
  const g = game, info = d.body.info; let gain;
  if (d.toy) { me.streak = 0; gain = -Math.min(-info.points, me.score); sfx.boing(panOf(d)); }
  else {
    me.streak++; me.best = Math.max(me.best, me.streak); me.hits++; g.got++; g.marks[d.slot] = "hit"; g.bag.push(d.kind);
    gain = Math.round((info.points * (1 + (g.round - 1) * 0.1) * (1 + Math.min(me.streak - 1, 10) * 0.2)) / 10) * 10; sfx.hit(panOf(d), me.streak, info.points >= 1000);
  }
  me.score += gain; d.state = "fall"; d.t = 0; d.v.set(d.v.x * 0.35, 2.2, 0); fx.burst(d.p, d.v, info, info.points >= 1000 ? 48 : 30); slowmo = calm ? 0 : 0.09;
  const s = toScreen(d.p), e = document.createElement("span"); e.textContent = d.toy ? (gain ? `Toy! ${gain}` : "Toy!") : "+" + gain; if (who) e.className = "p2"; e.style.left = s.x + "px"; e.style.top = s.y - 40 + "px"; e.onanimationend = () => e.remove();
  // The last duck of the round gets its moment.
  if (!d.toy && !calm && g.sent === 10 && !g.waves.length && !ducks.some(live)) { cine = { d, t: 0, end: 0, at: d.p.clone(), side: d.p.x > 0 ? -1 : 1 }; slowmo = 0; e.style.left = "50%"; e.style.top = "26%"; e.classList.add("big"); body.classList.add("cine"); music.slow(true); }
  $("pops").append(e);
}

/* ---------- Reloading ---------- */

const wantsReload = (who) => { const q = game?.p[who]; return screen !== "play" || !q || cine || q.load > 0 || game.phase !== "wave" || q.shells >= q.full ? "" : q.shells ? "some" : "empty"; };
function reload(who = 0) { if (!wantsReload(who)) return; const q = game.p[who]; q.load = 0.45; game.taught = true; sfx.reload(); paintHud(); }
function loading(dt) { game.p.forEach((q) => { if (q.load > 0 && (q.load -= dt) <= 0) { q.load = 0; q.shells = q.full; paintHud(); } }); }
function flee() { if (game.fled) return; game.fled = true; ducks.forEach((d) => { if (d.state === "fly") d.state = "flee"; }); call("Away they go", "", 1.2); }

// In hand mode you can shoot the buttons too.
const pressable = (x, y) => document.elementFromPoint(clamp(x, 0, W - 1), clamp(y, 0, H - 1))?.closest("button:not(:disabled)");
function press(x, y) { const b = pressable(x, y); if (b) { sfx.click(); b.click(); } }

/* ---------- Referee ---------- */

function referee(dt) {
  const g = game; g.t += dt; loading(dt); music.heat(g.phase === "wave" ? (g.round > 3 ? 2 : 1) : g.phase === "react" ? 1 : 0);
  if (g.phase === "intro") { if ((g.wait -= dt) <= 0) nextWave(); }
  else if (g.phase === "wave") {
    g.left -= dt; if (g.left <= 0) flee();
    if (!ducks.some((d) => !d.toy && d.state === "fly")) ducks.forEach((d) => { if (d.toy && d.state === "fly") { if (d.late > 0) d.state = "gone"; else d.state = "flee"; } });
    if (!cine && ducks.every((d) => d.state === "gone")) {
      const x = ducks.length ? clamp(ducks[0].p.x * 0.12, -1.6, 1.6) : 0; clearDucks(); otter.show(g.bag.length > 0, x); g.bag.length ? sfx.cheer() : sfx.aww(); g.phase = "react"; g.wait = 2.35;
    }
  } else if (g.phase === "react") { if ((g.wait -= dt) <= 0) (g.waves.length ? nextWave : endRound)(); }
  else if (g.phase === "tally") { if ((g.wait -= dt) <= 0) nextRound(); }
}
function endRound() {
  const g = game;
  if (g.got < g.need) return gameOver();
  const perfect = g.got === 10; if (perfect) { const b = 1000 * g.round; g.p.forEach((q) => (q.score += b)); call("Perfect round", `Bonus ${b.toLocaleString()} points${duo ? " each" : ""}`, 2.6); sfx.tune("perfect"); } else { call("Round clear", `${g.got} of 10 ducks`, 2.2); sfx.tune("win"); }
  g.phase = "tally"; g.wait = perfect ? 2.8 : 2.4; paintHud();
}
const row = (cells, tag) => { const tr = document.createElement("tr"); cells.forEach((c, i) => { const e = document.createElement(tag || (i ? "td" : "th")); e.textContent = typeof c === "number" ? c.toLocaleString() : c; tr.append(e); }); return tr; };
let entry = null;
function gameOver() {
  const g = game, [a, b] = g.p, old = store.get("best", 0), record = !duo && a.score > old; if (record) store.set("best", a.score);
  sfx.tune("over"); weather("clear"); otter.show(false); g.phase = "over"; music.heat(0); const acc = (q) => (q.shots ? Math.round((100 * q.hits) / q.shots) + "%" : "0%");
  $("otitle").textContent = duo ? (a.score === b.score ? "It's a draw" : `${a.score > b.score ? "Left" : "Right"} player wins`) : record ? "New best score" : "The ducks win this one";
  $("otext").textContent = `You hit ${g.got} of 10 in round ${g.round} and needed ${g.need}.`;
  const rows = [["Score", (q) => q.score], ["Ducks hit", (q) => q.hits], ["Accuracy", acc], ["Longest streak", (q) => q.best]].map(([k, f]) => row([k, ...g.p.map(f)]));
  $("tally").replaceChildren(...(duo ? [row(["", "Left", "Right"], "th")] : []), ...rows);
  entry = !duo && scores.fits(a.score) ? { score: a.score, round: g.round, how: mode === "hand" ? "hand" : "mouse" } : null;
  $("sign").hidden = !entry; $("initials").value = store.get("name", ""); $("board").hidden = duo; $("boardnote").textContent = ""; $("save").disabled = false; if (!duo) board();
  go("over");
}
async function board(mine, at = ["boardtitle", "table", "boardnote"]) {
  const [title, table, note] = at.map($), show = (list) => table.replaceChildren(...(list.length ? list.map((q, i) => { const tr = row([`${i + 1}. ${q.name}`, q.score, `Round ${q.round}`, q.how === "hand" ? "Finger gun" : "Mouse"]); if (mine && q.name === mine.name && q.score === mine.score) tr.className = "me"; return tr; }) : [row(["No scores yet. Yours could be first."])]));
  title.textContent = "Best on this computer"; note.textContent = ""; show(scores.mine());
  if (scores.online) try { show(await scores.world()); title.textContent = "Best in the world"; } catch (e) { console.warn(e); note.textContent = "Couldn't reach the online scores, so these are from this computer."; }
}
$("showscores").onclick = () => { sfx.click(); go("scores"); board(null, ["toptitle", "toptable", "topnote"]); };
$("sign").onsubmit = async (e) => {
  e.preventDefault(); if (!entry) return; const it = entry; entry = null; $("save").disabled = true; $("initials").blur(); let note = "";
  try { it.name = $("initials").value; Object.assign(it, await scores.add(it)); } catch (err) { console.warn(err); it.name = store.get("name", "YOU"); note = "Saved on this computer. The online table couldn't be reached."; }
  $("sign").hidden = true; await board(it); if (note) $("boardnote").textContent = note;
};

/* ---------- Heads-up display ---------- */

function call(big, small, secs) { const c = $("call"); c.className = ""; c.textContent = big; if (small) { const s = document.createElement("small"); s.textContent = small; c.append(s); } c.style.setProperty("--d", secs + "s"); void c.offsetWidth; c.className = "on"; }
$("birds").innerHTML = BIRD.repeat(10);
$("cross2").innerHTML = $("cross").innerHTML;
const TEACH = () => (mode === "hand" ? "Flick your gun up to reload" : matchMedia("(pointer:coarse)").matches ? "Tap your shells to reload" : "Right-click to reload");
const full = [0, 0];
function paintHud() {
  const g = game; if (!g) return; body.classList.toggle("duo", duo);
  $("roundno").textContent = `Round ${g.round}`;
  [...$("birds").children].forEach((e, i) => e.setAttribute("class", g.marks[i] + (i === g.need - 1 ? " need" : "")));
  g.p.forEach((q, i) => {
    const n = i ? "2" : "", shells = $("shells" + n), pips = $("cross" + n).querySelector("g");
    $("points" + n).textContent = q.score.toLocaleString(); $("streak" + n).textContent = q.streak > 1 ? `${q.streak} in a row` : "";
    if (full[i] !== q.full) { full[i] = q.full; shells.innerHTML = "<i></i>".repeat(q.full); const a = 360 / q.full; pips.innerHTML = Array.from({ length: q.full }, (_, k) => { const p = (d) => { const r = ((d - 90) * Math.PI) / 180; return `${(Math.cos(r) * 32).toFixed(2)} ${(Math.sin(r) * 32).toFixed(2)}`; }; return `<path d="M${p(k * a + 12)}A32 32 0 0 1 ${p((k + 1) * a - 12)}"/>`; }).join(""); }
    for (const box of [shells, pips]) [...box.children].forEach((e, k) => e.setAttribute("class", k < q.shells ? "" : "used"));
    $("cross" + n).classList.toggle("loading", q.load > 0); const h = $("hint" + n); h.textContent = q.shells || q.load > 0 || g.phase !== "wave" ? "" : TEACH();
  });
}

/* ---------- Controls ---------- */

const hand = new HandControl({
  prompt(i, title, text) { const p = $(i ? "prompt2" : "prompt"), k = title + text; if (p.dataset.k === k) return; p.dataset.k = k; const b = document.createElement("b"); b.textContent = title; p.replaceChildren(b, text); },
  tick: () => sfx.click(),
  ready() { sfx.click(); if (resumeAfterSetup && game) { resumeAfterSetup = false; go("play"); } else newGame(); },
  shot: shoot, reload, wantsReload,
  targets: () => (screen === "play" ? ducks.filter((d) => live(d) && !(d.late > 0)).map((d) => toScreen(d.p)) : []),
  radius: reachPx,
});
let resumeAfterSetup = false;
const setMode = (m) => { mode = m; body.classList.toggle("hand", m === "hand"); body.classList.toggle("mouse", m === "mouse"); cross = [null, null]; shown = [null, null]; };
async function fullscreen() { try { if (!document.fullscreenElement) await document.documentElement.requestFullscreen(); } catch { /* fine in a window */ } }

$("withmouse").onclick = () => { wake(); sfx.click(); hand.step = "off"; duo = false; setMode("mouse"); newGame(); };
const startHand = (two) => async () => {
  wake(); duo = two; hand.count = two ? 2 : 1; $("withhand").disabled = $("withtwo").disabled = true; const n = $("note");
  const ok = await hand.start((t, bad) => { n.textContent = t; n.className = bad ? "bad" : ""; }); $("withhand").disabled = $("withtwo").disabled = false;
  if (!ok) return; n.textContent = ""; setMode("hand"); hand.dock($("bigcam")); hand.beginFrame(); body.classList.toggle("duo", two); $("lookhelp").textContent = two ? "Sit side by side. Each of you holds up a finger gun in your own half of the picture, with a little room on every side." : "Sit how you'll play and hold up a finger gun near the middle of the picture. It needs a little room on every side."; $("looktitle").textContent = two ? "Get both hands in view" : "Get your hand in view"; go("look");
};
$("withhand").onclick = startHand(false); $("withtwo").onclick = startHand(true);
$("begin").onclick = async () => { await fullscreen(); hand.dock(body); hand.beginThumb(); go("learn"); };
$("redo").onclick = () => { resumeAfterSetup = !!game && game.phase !== "over"; hand.beginThumb(); go("learn"); };
document.querySelectorAll(".tomenu").forEach((b) => (b.onclick = toMenu));
function toMenu() { music.hush(false); music.heat(0); game = null; duo = false; body.classList.remove("duo", "cine"); weather("clear"); resumeAfterSetup = false; hand.step = "off"; clearDucks(); otter.hide(); if (mode === "hand") hand.dock(body); setMode("mouse"); body.classList.remove("mouse"); const best = store.get("best", 0); $("best").textContent = best ? `Best score ${best.toLocaleString()}` : ""; $("note").className = ""; $("note").textContent = "Hand control uses your webcam. The video stays on this computer."; go("menu"); }
$("retry").onclick = () => newGame();
let autoPaused = false, backSince = 0;
function pause(title = "Paused", text = "", auto = false) { if (screen !== "play") return; autoPaused = auto; backSince = 0; $("ptitle").textContent = title; $("ptext").textContent = text || (mode === "hand" ? "You can shoot the buttons or click them. Flick your gun up to reload. If the crosshair feels off-centre, press C." : ""); go("paused"); music.hush(true); }
function resume() { if (screen === "paused") { autoPaused = false; go("play"); music.hush(false); if (cine) music.slow(true); } }
$("pause").onclick = () => pause(); $("resume").onclick = resume;
for (const id of ["steady", "reach", "pull"]) { hand.set[id] = +($(id).value = store.get(id, 5)); $(id).oninput = (e) => { hand.set[id] = +e.target.value; store.set(id, hand.set[id]); hand.tune(); }; }
$("assist").checked = hand.set.assist = store.get("assist", true); $("assist").onchange = (e) => { hand.set.assist = e.target.checked; store.set("assist", e.target.checked); };
$("sound").value = store.get("sound", 8); setVolume($("sound").value / 10); $("sound").oninput = (e) => { setVolume(e.target.value / 10); store.set("sound", +e.target.value); };
$("music").value = store.get("music", 6); setMusic($("music").value / 10); $("music").oninput = (e) => { setMusic(e.target.value / 10); store.set("music", +e.target.value); };
const FIXED = { low: 0, medium: 2, high: 4 };
$("gfx").value = gfx; $("gfx").onchange = (e) => { gfx = e.target.value; store.set("gfx", gfx); topLevel = 4; setLevel(FIXED[gfx] ?? 3); };

addEventListener("pointermove", (e) => { if (mode === "mouse") cross[0] = { x: e.clientX, y: e.clientY }; });
addEventListener("pointerdown", wake, { once: true, capture: true }); // browsers keep a page silent until you click it
addEventListener("contextmenu", (e) => { if (mode === "mouse" && screen === "play") e.preventDefault(); });
addEventListener("pointerdown", (e) => { if (mode !== "mouse" || screen !== "play") return; if (e.button === 2 || e.target.closest("#shells")) return reload(); if (e.button) return; cross[0] = { x: e.clientX, y: e.clientY }; if (!e.target.closest("button")) shoot(e.clientX, e.clientY); });
addEventListener("keydown", (e) => {
  if (e.target.matches("input,select")) return;
  if (e.key.toLowerCase() === "r" && mode === "mouse") reload();
  if (e.key === "Escape" || e.key.toLowerCase() === "p") screen === "play" ? pause() : resume();
  if (e.key.toLowerCase() === "c" && mode === "hand") hand.centre();
});
document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
$("gfxcopy").onclick = async () => {
  const g = renderer.getContext(), x = g.getExtension("WEBGL_debug_renderer_info"), t = JSON.stringify({ gpu: x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : "?", screen: [W, H, devicePixelRatio], level, plain, error: g.getError(), mood: game?.round, eye: cam.position.toArray().map((v) => +v.toFixed(2)) });
  try { await navigator.clipboard.writeText(t); $("gfxcopy").textContent = "Copied"; } catch { $("gfxcopy").textContent = "Couldn't copy"; } setTimeout(() => ($("gfxcopy").textContent = "Copy graphics report"), 1500);
};
addEventListener("resize", resize);

/* ---------- Main loop ---------- */

const idle = [["mallard", 0], ["teal", 2.1], ["mallard", 4.4]].map(([k, o]) => { const b = new Duck(k); b.root.scale.setScalar(1.25); b.root.visible = false; scene.add(b.root); return { b, o }; });
function menuDucks(dt, on) {
  idle.forEach(({ b, o }) => { b.root.visible = on; if (!on) return; const t = clock * 0.16 + o, x = Math.sin(t) * 11, y = 5 + Math.sin(t * 2.3) * 1.1, dx = Math.cos(t);
    b.root.position.set(x, y, -17 + Math.cos(t * 1.4) * 3); b.root.rotation.y = Math.atan2(-dx, 0.45); b.tilt.rotation.z = -Math.sin(t) * 0.25 * Math.sign(dx); b.pose(dt, 15); });
}
// Safety net: look at a thumbnail of the picture every second. If it has gone black, switch off
// effects one at a time until it comes back. 0 everything, 1 no bloom or rays, 2 no effects at all.
let dark = 0, lookAt = 0; const peek = document.createElement("canvas").getContext("2d", { willReadFrequently: true }); peek.canvas.width = 24; peek.canvas.height = 12;
function draw(now) {
  if (plain < 2) look.composer.render(); else { renderer.setRenderTarget(null); renderer.render(scene, cam); }
  if (now - lookAt < 1000) return; lookAt = now;
  try {
    peek.drawImage(renderer.domElement, 0, 0, 24, 12); const a = peek.getImageData(0, 0, 24, 12).data; let most = 0; for (let i = 0; i < a.length; i += 4) most = Math.max(most, a[i], a[i + 1], a[i + 2]);
    dark = most < 10 ? dark + 1 : 0;
  } catch { dark = 0; }
  if (dark >= 2 && plain < 2) { dark = 0; plain++; look.rays.enabled = look.bloom.enabled = false; lookAt = now - 600; $("gfxnote").hidden = false; console.warn("Picture went dark, simplifying effects to step", plain); }
}
let last = performance.now(), clock = 0;
function loop(now) {
  requestAnimationFrame(loop); const real = now - last; last = now; const raw = Math.min(real / 1000, 0.05); watchSpeed(real); step(raw); draw(now);
}
function step(raw) {
  clock += raw; const on = screen !== "paused"; let dt = on ? raw : 0; if (slowmo > 0 && on) { slowmo -= raw; dt *= 0.18; }
  if (cine && on) { cine.t += raw; dt *= 0.11 + 0.89 * THREE.MathUtils.smoothstep(cine.t, 1.3, 2); }
  if (mode === "hand") {
    cross = [0, 1].map((i) => (hand.step === "play" && (i === 0 || duo) ? hand.players[i].cross : null));
    if (screen === "play" && hand.goneFor > 1500) pause(duo ? `Where did the ${hand.missing ? "right" : "left"} player's hand go?` : "Where did your hand go?", "Bring it back into the camera's view and the game carries on.", true);
    if (screen === "paused" && autoPaused) { if (hand.seen && hand.goneFor < 200) { backSince ||= clock; if (clock - backSince > 0.8) resume(); } else backSince = 0; }
  }
  cross.forEach((c, i) => {
    if (c && !(Number.isFinite(c.x) && Number.isFinite(c.y))) c = null; let s = shown[i];
    if (c) { const k = s && mode === "hand" ? 1 - Math.exp(-raw * 45) : 1; s = s ? { x: s.x + (c.x - s.x) * k, y: s.y + (c.y - s.y) * k } : { ...c }; } else s = null; shown[i] = s;
    const el = $(i ? "cross2" : "cross"), see = s && !cine && (screen === "play" || (mode === "hand" && (screen === "paused" || screen === "over")));
    el.style.visibility = see ? "visible" : "hidden"; if (see) el.style.transform = `translate(${s.x}px,${s.y}px) scale(${1 + kick * 0.25})`;
  });

  if (screen === "play" && game) { referee(dt); }
  if (game && on) ducks.forEach((d) => flyDuck(d, dt));
  otter.tick(dt); fx.tick(dt, cam); menuDucks(raw, !game && screen !== "load");
  kick *= Math.exp(-raw * 9); camera(raw, on);
  look.grade.u.hit.value = kick; world.tick(on ? dt : raw * 0.3, cam);
}
let camX = 0; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function camera(raw, on) {
  const sway = calm ? 0 : 1, a = shown[0] && !cine && screen === "play" ? (shown[0].x / W - 0.5) * 0.5 : 0;
  camX += (a + Math.sin(clock * 0.21) * 0.12 * sway - camX) * Math.min(1, raw * 2); cam.position.set(camX, EYE.y + Math.sin(clock * 0.5) * 0.02 * sway, EYE.z);
  cam.rotation.set(PITCH + kick * 0.014, 0, Math.sin(clock * 0.17) * 0.004 * sway); const wide = W / H < 1 ? 62 : 46; let fov = wide;
  if (cine) { // glide out over the water beside the falling duck, watch it land, then come back
    const c = cine, S = THREE.MathUtils.smoothstep; if (c.d.state === "gone" && !c.end) c.end = c.t;
    c.at.lerp(P.set(c.d.p.x, Math.max(0.5, c.d.p.y), c.d.p.z), on ? 1 - Math.exp(-raw * 7) : 0);
    const k = S(c.t, 0.02, 0.75) * (c.end ? 1 - S(c.t, c.end + 0.45, c.end + 1.25) : 1);
    P.set(c.at.x + c.side * 2.6, Math.max(1.15, c.at.y * 0.72), c.at.z + 5.4); M.lookAt(P, c.at, UP); Q.setFromRotationMatrix(M);
    cam.position.lerp(P, k); cam.quaternion.slerp(Q, k); fov = wide - 6 * k;
    if ((c.end && c.t > c.end + 1.25) || c.t > 9) { cine = null; body.classList.remove("cine"); }
    if (c.end && !c.back) { c.back = true; music.slow(false); }
  }
  if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld();
}

/* ---------- Start: warm everything up so the first shot doesn't stutter ---------- */

async function boot() {
  setMode("mouse"); body.classList.remove("mouse"); setLevel(FIXED[gfx] ?? 3); step(0.016);
  const warm = Object.keys(KINDS).map((k, i) => { const d = new Duck(k); d.root.position.set(i * 2 - 2, 3, -14); scene.add(d.root); return d; });
  otter.show(true); otter.tick(0.6); fx.burst(new THREE.Vector3(0, 3, -14), new THREE.Vector3(), KINDS.mallard); fx.shoot(new THREE.Vector3(0, 3, -14), cam); fx.tick(0.001, cam);
  await prepare();
  try { await renderer.compileAsync(scene, cam); } catch { /* compiles on first use instead */ }
  look.composer.render(); warm.forEach((d) => scene.remove(d.root)); otter.hide(); fx.fe.forEach((f) => (f.life = 0)); fx.tick(1, cam); kick = 0;
  toMenu(); last = performance.now(); requestAnimationFrame(loop);
}
if (globalThis.__TEST) Object.defineProperties(globalThis.__TEST, Object.getOwnPropertyDescriptors({ step, shoot, toScreen, hand, get game() { return game; }, get ducks() { return ducks; }, get screen() { return screen; }, get cine() { return cine; }, reload, nextRound, weather, launch, hit, scores, render: () => look.composer.render(), otter, renderer, world, scene, cam, THREE, setLevel, look, draw, get plain() { return plain; } }));
boot().catch((e) => { console.error(e); $("loading").textContent = "This browser couldn't start the 3D graphics. Try the latest Chrome or Edge, and check that hardware acceleration is on."; });
