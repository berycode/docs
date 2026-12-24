// QA gate for the docs: front matter, links, banned phrases, word counts.
// Usage: node qa-docs.cjs [language-dir] [nav-parent]   e.g. node qa-docs.cjs java Java
const fs = require("fs");
const path = require("path");
const lang = process.argv[2] || "css";
const parentName = process.argv[3] || "CSS";
const dir = path.join(__dirname, lang);
if (!fs.existsSync(dir)) {
  console.error(`No such docs folder: ${dir}`);
  process.exit(2);
}
const files = fs.readdirSync(dir).filter((f) => /^\d\d-.*\.md$/.test(f)).sort();
const banned = [
  "delve", "leverage", "robust", "seamless", "unlock", "elevate", "tapestry",
  "embark", "game-changer", "it's worth noting", "it is worth noting",
  "in today's world", "powerful tool", "master the art", "let's dive in",
  "in this article", "overall,", "furthermore", "moreover", "dive into",
  "in conclusion", "a testament to", "rich tapestry", "navigate the world",
];
let total = 0;
const issues = [];
for (const f of files) {
  const p = path.join(dir, f);
  const s = fs.readFileSync(p, "utf8");
  const lines = s.split(/\r?\n/);
  // front matter
  if (!s.startsWith("---\n")) issues.push(`${f}: missing front matter`);
  else {
    const fm = s.slice(4, s.indexOf("\n---", 4));
    if (!/layout: default/.test(fm)) issues.push(`${f}: front matter missing layout`);
    if (!/title: .+/.test(fm)) issues.push(`${f}: front matter missing title`);
    if (!new RegExp(`parent: ${parentName}`).test(fm)) issues.push(`${f}: front matter missing parent ${parentName}`);
    if (!/nav_order: \d+/.test(fm)) issues.push(`${f}: front matter missing nav_order`);
  }
  const body = s.replace(/^---\n[\s\S]*?\n---\n/, "");
  const words = body.split(/\s+/).filter(Boolean).length;
  total += words;
  if (words < 2600) issues.push(`${f}: only ${words} words (target >= 2600)`);
  if (words > 5500) issues.push(`${f}: ${words} words (over 5500 — trim)`);
  // required sections
  for (const sec of ["Where this shows up", "Common mistakes", "Practice", "Questions", "Answers", "What you know now"]) {
    if (!body.includes(`## ${sec}`)) issues.push(`${f}: missing section "## ${sec}"`);
  }
  // internal links resolve
  for (const m of body.matchAll(/\]\((\d\d-[^)#]+\.md)[^)]*\)/g)) {
    if (!fs.existsSync(path.join(dir, m[1]))) issues.push(`${f}: broken link ${m[1]}`);
  }
  // banned phrases
  // Exempt fenced code blocks and inline code: API names like
  // ReentrantLock.unlock() are not prose AI-tells.
  const prose = body
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`\n]*`/g, " ")
    .toLowerCase();
  for (const b of banned) {
    let idx = prose.indexOf(b);
    while (idx !== -1) {
      issues.push(`${f}: banned phrase "${b}" at char ${idx}`);
      idx = prose.indexOf(b, idx + b.length);
    }
  }
  // answers count matches questions count
  const q = (body.match(/^## Questions$/m) ? (body.split(/^## Questions$/m)[1].split(/^## /m)[0].match(/^\d+\./gm) || []).length : 0);
  const a = (body.match(/^## Answers$/m) ? (body.split(/^## Answers$/m)[1].split(/^## /m)[0].match(/^\d+\./gm) || []).length : 0);
  if (q && a && q !== a) issues.push(`${f}: ${q} questions but ${a} answers`);
  console.log(`${f.padEnd(34)} ${String(words).padStart(5)} words  Q:${q} A:${a}`);
}
console.log(`\nTOTAL: ${total} words across ${files.length} chapters`);
if (issues.length) {
  console.log(`\nISSUES (${issues.length}):`);
  for (const i of issues) console.log("  - " + i);
  process.exit(1);
}
console.log("ALL CHECKS PASS");
