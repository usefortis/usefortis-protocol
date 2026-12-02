// Zero-dependency static build: src/ -> dist/
import { cp, mkdir, rm, writeFile, readFile, stat } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "src");
const out = path.join(root, "dist");

await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, "fonts"), { recursive: true });
await cp(src, out, { recursive: true });

// self-hosted fonts (latin variable subsets)
const fonts = [
  ["@fontsource-variable/space-grotesk", "space-grotesk-latin-wght-normal.woff2", "space-grotesk.woff2"],
  ["@fontsource-variable/manrope", "manrope-latin-wght-normal.woff2", "manrope.woff2"],
  ["@fontsource-variable/inter-tight", "inter-tight-latin-wght-normal.woff2", "inter-tight.woff2"],
  ["@fontsource-variable/jetbrains-mono", "jetbrains-mono-latin-wght-normal.woff2", "jetbrains-mono.woff2"],
];
for (const [pkg, file, name] of fonts) {
  await cp(path.join(root, "node_modules", pkg, "files", file), path.join(out, "fonts", name));
}

// domain hint for static hosts
const { REG } = await import(pathToFileURL(path.join(src, "register.js")).href);
await writeFile(path.join(out, "CNAME"), REG.project.domain + "\n");

// Build-time templating: {{record.field}} in index.html is filled from the register,
// so no external fact is typed into the markup.
{
  const get = (p) => p.split(".").reduce((o, k) => (o == null ? o : o[k]), REG);
  const f = path.join(out, "index.html");
  let t = await readFile(f, "utf8");
  t = t.replace(/\{\{([\w.]+)\}\}/g, (m, k) => {
    const v = get(k);
    if (v === undefined || v === null || typeof v === "object") { console.error("unknown register token " + m); process.exit(1); }
    return String(v);
  });
  await writeFile(f, t);
}

// ---- build-time checks ----
const fail = (m) => { console.error("build check failed: " + m); process.exit(1); };
const fav = await readFile(path.join(out, "favicon.svg"), "utf8");
if (fav.includes("--")) fail("favicon contains a double hyphen");
if (!/viewBox="0 0 32 32"/.test(fav)) fail("favicon is not 32x32");
const html = await readFile(path.join(out, "index.html"), "utf8");
if (/\b(19|20)\d\d\b/.test(html.replace(/99901|1863d/g, ""))) fail("a year-like token appears in index.html");
for (const f of ["styles.css", "app.js", "market.js", "register.js", "assets/logo-64.png", "fonts/manrope.woff2", "fonts/inter-tight.woff2", "bg.js"]) await stat(path.join(out, f));
const recs = Object.entries(REG);
const stated = recs.filter(([, r]) => r.state === "stated").map(([k]) => k);
console.log(`gate count: ${stated.length} stated of ${recs.length} records (${stated.join(", ")}); absent: ${recs.filter(([, r]) => r.state === "absent").map(([k]) => k).join(", ") || "none"}`);
console.log("dist/ ready");
