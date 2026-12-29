// Builds the website into docs/, which GitHub Pages serves. Usage: npm install && npm run build
import { build } from "esbuild";
import { readFileSync as rd, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
const f = (p) => fileURLToPath(new URL(p, import.meta.url));
rmSync(f("docs/fonts"), { recursive: true, force: true }); mkdirSync(f("docs/fonts"), { recursive: true });
await build({ entryPoints: [f("src/main.js")], bundle: true, format: "esm", minify: true, outfile: f("docs/game.js"), legalComments: "linked" });
let h = rd(f("index.html"), "utf8"), css = "";
const link = h.match(/https:\/\/fonts\.googleapis[^"]+/)[0].replace(/&amp;/g, "&");
const r = await fetch(link, { headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" } });
if (!r.ok) throw new Error("fonts " + r.status);
let n = 0; for (const m of (await r.text()).matchAll(/\/\* latin \*\/\s*(@font-face \{[^}]+\})/g)) {
  const u = m[1].match(/url\(([^)]+)\)/)[1], name = `fonts/${++n}.woff2`;
  writeFileSync(f("docs/" + name), Buffer.from(await (await fetch(u)).arrayBuffer())); css += m[1].replace(u, name) + "\n";
}
if (!n) throw new Error("no fonts found");
const put = (a, b) => { if (!h.includes(a)) throw new Error("missing " + a); h = h.replace(a, () => b); };
h = h.replace(/<link rel="stylesheet" href="https:[^>]+>\n/, "");
put('src="src/main.js"', 'src="game.js"');
put("</head>", `<meta property="og:title" content="Mallard Dusk">
<meta property="og:description" content="A 3D duck shooting game you play with a finger gun and your webcam, or with a mouse.">
<meta property="og:image" content="https://goyalrajat0412.github.io/mallard-dusk/preview.jpg">
<meta name="twitter:card" content="summary_large_image">
</head>`);
writeFileSync(f("docs/index.html"), h); writeFileSync(f("docs/style.css"), css + rd(f("style.css"), "utf8"));
// docs/vendor/ holds the hand tracking files and is not rebuilt.
if (existsSync(f("preview.jpg"))) copyFileSync(f("preview.jpg"), f("docs/preview.jpg"));
writeFileSync(f("docs/.nojekyll"), "");
