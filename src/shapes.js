// Smooth organic shapes: a skin swept along a curved spine, painted as it goes.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// stations: [[x, y, z, halfWidth, halfHeight], ...] from one end to the other. paint(t, angle, pos) returns a colour.
export function loft(stations, paint, rows = 56, cols = 28) {
  const curve = (k) => new THREE.CatmullRomCurve3(stations.map((s) => new THREE.Vector3(...k(s))), false, "catmullrom", 0.5);
  const mid = curve((s) => [s[0], s[1], s[2]]), wide = curve((s) => [s[3], s[4], 0]);
  const pos = [], col = [], idx = [], p = new THREE.Vector3(), w = new THREE.Vector3(), tan = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(1, 0, 0), c = new THREE.Color();
  for (let i = 0; i <= rows; i++) {
    const t = i / rows; mid.getPoint(t, p); wide.getPoint(t, w); mid.getTangent(t, tan); up.crossVectors(tan, side).normalize(); if (up.y < 0 && Math.abs(tan.y) < 0.95) up.negate();
    for (let j = 0; j <= cols; j++) {
      const a = (j / cols) * Math.PI * 2, x = Math.sin(a) * Math.max(w.x, 0.0005), y = Math.cos(a) * Math.max(w.y, 0.0005);
      const q = new THREE.Vector3(p.x + x, p.y, p.z).addScaledVector(up, y); pos.push(q.x, q.y, q.z);
      c.set(paint(t, a, q)); col.push(c.r, c.g, c.b);
    }
  }
  const n = cols + 1;
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = i * n + j; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  // Weld the seam's shading.
  const N = g.attributes.normal, v = new THREE.Vector3(), u = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) { v.fromBufferAttribute(N, i * n); u.fromBufferAttribute(N, i * n + cols); v.add(u).normalize(); N.setXYZ(i * n, v.x, v.y, v.z); N.setXYZ(i * n + cols, v.x, v.y, v.z); }
  // Make sure the skin faces outward.
  mid.getPoint(0.5, p); const k = Math.floor(rows / 2) * n; v.fromBufferAttribute(N, k); u.fromBufferAttribute(g.attributes.position, k).sub(p);
  if (v.dot(u) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; g.setIndex(idx); for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; }
  return faceUp(g);
}

// One feather lying along +x, with a soft camber. colour(t along, s across -1..1).
export function feather(len, wide, colour, bend = 0.06) {
  const g = new THREE.PlaneGeometry(1, 1, 7, 4), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const t = p.getX(i) + 0.5, s = p.getY(i) * 2, w = wide * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.8)), 0.6) * (t > 0.97 ? 0.35 : 1);
    p.setXYZ(i, t * len, -Math.abs(s) * wide * 0.09 - t * t * bend * len, s * w);
    c.set(colour(t, s)); if (Math.abs(s) < 0.1) c.multiplyScalar(0.72); col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); g.deleteAttribute("uv"); return faceUp(g);
}
// Pointed tips can end up with no direction to face. Give them one, or their shading breaks.
export function faceUp(g) { const n = g.attributes.normal; for (let i = 0; i < n.count; i++) { const l = Math.hypot(n.getX(i), n.getY(i), n.getZ(i)); if (!(l > 0.01)) n.setXYZ(i, 0, 1, 0); } return g; }
export const join = (list) => faceUp(mergeGeometries(list.map((g) => { g.deleteAttribute("uv"); return g.index ? g.toNonIndexed() : g; })));
export function paintAll(g, hex) { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g; }
