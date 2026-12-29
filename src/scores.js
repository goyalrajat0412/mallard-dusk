// High scores. Kept on this computer, and also online once ONLINE below is filled in (see SCORES.md).
export const ONLINE = null; // { project: "my-firebase-project", key: "web API key" }
const KEEP = 5, clean = (n) => (String(n || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || "YOU");
const sort = (a) => a.sort((p, q) => q.score - p.score).slice(0, KEEP);

export function makeScores(store, online = ONLINE) {
  const root = online && `https://firestore.googleapis.com/v1/projects/${online.project}/databases/(default)/documents`, ask = async (path, body) => {
    const r = await fetch(`${root}${path}key=${online.key}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(6000) }); if (!r.ok) throw new Error("scores " + r.status); return r.json();
  };
  return {
    online: !!online,
    mine: () => sort(store.get("table", [])),
    async world() {
      const rows = await ask(":runQuery?", { structuredQuery: { from: [{ collectionId: "scores" }], orderBy: [{ field: { fieldPath: "score" }, direction: "DESCENDING" }], limit: KEEP } });
      return rows.filter((r) => r.document).map(({ document: { fields: f } }) => ({ name: clean(f.name?.stringValue), score: +f.score?.integerValue || 0, round: +f.round?.integerValue || 0, how: f.how?.stringValue === "hand" ? "hand" : "mouse" }));
    },
    fits(score) { const t = this.mine(); return score > 0 && (online || t.length < KEEP || score > t[t.length - 1].score); },
    async add({ name, score, round, how }) {
      const row = { name: clean(name), score, round, how }; store.set("table", sort([...store.get("table", []), row])); store.set("name", row.name);
      if (online) await ask("/scores?", { fields: { name: { stringValue: row.name }, score: { integerValue: String(score) }, round: { integerValue: String(round) }, how: { stringValue: how }, at: { timestampValue: new Date().toISOString() } } });
      return row;
    },
  };
}
