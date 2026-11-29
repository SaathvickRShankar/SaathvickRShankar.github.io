// Pre-deploy checks for the static site. No dependencies. Run: node scripts/check.mjs
// Fails (exit 1) on anything that should never go live. Sensitive rules live in an optional,
// gitignored scripts/private-rules.json, so they run locally but are never published.

import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, resolve, relative, extname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = process.argv[2] ? resolve(process.argv[2]) : join(ROOT, "site");
const errors = [];
const warnings = [];

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const NAMED = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", times: "×", ndash: "–", mdash: "—" };
const decode = (s) =>
  s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n.toLowerCase()] ?? m);

// Visible prose: drop head, scripts, styles, svg, code blocks and tags, then decode entities.
const visibleText = (html) =>
  decode(
    html
      .replace(/<head[\s\S]*?<\/head>/i, " ")
      .replace(/<(script|style|svg|pre)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
  ).replace(/\s+/g, " ");

const files = walk(SITE);
const htmlFiles = files.filter((f) => f.endsWith(".html"));

const HYPE = [
  "novel", "state-of-the-art", "state of the art", "groundbreaking", "ground-breaking", "cutting-edge",
  "cutting edge", "passionate", "leverage", "leveraging", "revolutionary", "game-changing", "world-class",
  "unparalleled", "seamless", "delve",
];

let privateRules = [];
const privPath = join(ROOT, "scripts", "private-rules.json");
if (existsSync(privPath)) {
  privateRules = JSON.parse(readFileSync(privPath, "utf8")).rules ?? [];
  console.log(`Loaded ${privateRules.length} private rules.`);
} else {
  console.log("No private rules file (expected in CI).");
}

for (const file of htmlFiles) {
  const rel = relative(ROOT, file);
  const html = readFileSync(file, "utf8");
  const decodedHtml = decode(html);
  const text = visibleText(html);

  // Placeholders and unfinished text
  for (const re of [/\[[A-Z][A-Z0-9_ ]{2,}\]/, /\[(portfolio|id|todo|tbd)[^\]]*\]/i, /\bTODO\b/, /\bTBD\b/, /lorem ipsum/i]) {
    const m = decodedHtml.match(re);
    if (m) errors.push(`${rel}: placeholder text "${m[0]}"`);
  }

  // Phone numbers (Indian mobile pattern and generic international)
  for (const re of [/(\+91[\s-]?)?\b[6-9]\d{4}[\s-]?\d{5}\b/, /\+\d{1,3}[\s-]?\d{3,5}[\s-]?\d{4,}/]) {
    const m = decodedHtml.match(re);
    if (m) errors.push(`${rel}: looks like a phone number "${m[0]}"`);
  }

  // Writing rules (CLAUDE.md section 3)
  for (const w of HYPE) {
    const re = new RegExp(`\\b${w.replace(/[-\s]/g, "[-\\s]")}\\b`, "i");
    if (re.test(text)) errors.push(`${rel}: hype word "${w}"`);
  }
  const semis = (text.match(/;/g) || []).length;
  if (semis) errors.push(`${rel}: ${semis} semicolon(s) in visible text`);
  const colons = text.match(/[^\s]{0,20}:[^\s]{0,20}/g) || [];
  if (file.endsWith("index.html") && colons.length > 2)
    errors.push(`${rel}: ${colons.length} colons in visible text (max 2): ${colons.join(" | ")}`);

  // Private, sensitive rules (local only)
  for (const r of privateRules) {
    const m = text.match(new RegExp(r.pattern, r.flags ?? "i")) || decodedHtml.match(new RegExp(r.pattern, r.flags ?? "i"));
    if (m) errors.push(`${rel}: private rule "${r.why}" matched "${m[0]}"`);
  }

  // Images need alt text
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    if (!/\balt="[^"]+"/i.test(tag)) errors.push(`${rel}: <img> without alt text: ${tag.slice(0, 80)}`);
  }

  // Internal links and assets exist; in-page anchors exist
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const m of html.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g)) {
    for (const raw of m[1].split(",").map((s) => s.trim().split(/\s+/)[0])) {
      const url = decode(raw);
      if (!url || /^(https?:|mailto:|data:)/i.test(url)) continue;
      if (url.startsWith("#")) {
        if (url.length > 1 && !ids.has(url.slice(1))) errors.push(`${rel}: anchor ${url} has no matching id`);
        continue;
      }
      const clean = url.split(/[?#]/)[0];
      const target = clean.startsWith("/") ? join(SITE, clean) : join(dirname(file), clean);
      const exists = existsSync(target) && (statSync(target).isFile() || existsSync(join(target, "index.html")));
      if (!exists) errors.push(`${rel}: broken link or asset "${url}"`);
    }
  }

  // External links are listed for a manual check
  const external = [...new Set([...html.matchAll(/href="(https?:[^"]+)"/g)].map((m) => m[1]))];
  warnings.push(`${rel}: ${external.length} external links (check by hand before launch)`);
}

// Nothing private should be inside the published folder
for (const f of files) {
  const ext = extname(f).toLowerCase();
  if ([".docx", ".md", ".json"].includes(ext) && !f.endsWith("manifest.json"))
    errors.push(`${relative(ROOT, f)}: file type ${ext} should not be published`);
}

for (const w of warnings) console.log("note:", w);
if (errors.length) {
  console.error(`\n${errors.length} problem(s):`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log(`\nAll checks passed for ${htmlFiles.length} HTML file(s) and ${files.length} file(s).`);
