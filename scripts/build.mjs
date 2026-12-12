import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { fetchTable, getJson } from "./source.mjs";
import { dayJST, differences, validate, summarize, validMd5, webRow } from "../table-core.js";

const json = async path => JSON.parse(await readFile(path, "utf8"));
const published = "https://monsta-bms.github.io/appamada/snapshot.json";
const digest = rows => createHash("sha256").update(JSON.stringify(rows.map(r=>[r.md5,r.level]).sort())).digest("hex");

export async function baseline() {
  const base = await json("scripts/baseline.json");
  const {points,former,digest:expected} = await json("scripts/history-seed.json");
  const rows = Object.entries(base).flatMap(([level,ids])=>ids.map(md5=>({md5,level})));
  if (digest(rows) !== expected) throw Error("Invalid history baseline");
  return {rows,points,former};
}

// Check the accounting in both directions, also for a downloaded previous build.
export function audit({rows,points,former}) {
  const state = new Map(rows.map(r=>[r.md5,r.level]));
  if (!points?.length || !former || state.size !== rows.length) throw Error("Incomplete history");
  for (let i=points.length-1;i>=0;i--) {
    const p = points[i];
    if (!/^\d{4}-\d\d-\d\d$/.test(p.date) || p.total!==state.size || (i && points[i-1].date >= p.date))
      throw Error("History totals or dates disagree");
    const changed = new Set();
    for (const [m,old,next] of p.changes) {
      if (!validMd5(m) || changed.has(m) || (state.get(m) ?? null)!==next || old===next || !i)
        throw Error("Invalid history delta");
      changed.add(m);
      if (old===null) state.delete(m);
      else state.set(m,old);
    }
  }
}
export function combine(previous, current) {
  audit(previous);
  const rows = validate(current.rows.map(webRow), previous.rows.length);
  const changes = differences(previous.rows,rows);
  const {add,remove} = summarize(changes);
  if (remove > previous.rows.length*.05 || add > previous.rows.length*.20) throw Error("Check large changes manually");
  const date = dayJST(Date.parse(current.checked));
  const points = previous.points.slice();
  if (date < points.at(-1).date || (previous.checked && Date.parse(current.checked)<Date.parse(previous.checked)))
    throw Error("Snapshot time went backwards");
  // Only one observation per JST day. Reconstruct yesterday before comparing.
  if (date === points.at(-1).date && changes.length) {
    const yesterday = new Map(previous.rows.map(r=>[r.md5,r.level]));
    for (const [id,old] of points.pop().changes) {
      if (old===null) yesterday.delete(id);
      else yesterday.set(id,old);
    }
    const before = Array.from(yesterday,([md5,level])=>({md5,level}));
    points.push({date,total:rows.length,changes:differences(before,rows)});
  } else if (date !== points.at(-1).date) {
    points.push({date,total:rows.length,changes});
  }
  const former = {...previous.former};
  const titles = new Map(previous.rows.map(r=>[r.md5,r.title]));
  for (const [id,,next] of changes) {
    if (next===null && titles.get(id)) former[id]=titles.get(id);
  }
  const deleted = new Set(points.flatMap(p=>p.changes.filter(c=>c[2]===null).map(c=>c[0])));
  for (const id of Object.keys(former)) if (!deleted.has(id)) delete former[id];
  const next = {checked:current.checked,rows,points,former};
  audit(next);
  return next;
}
async function main() {
  const local = process.argv.includes("--preview");
  if (!local && process.argv.includes("--initial")) {
    const r = await fetch(published+"?check="+Date.now(),{method:"HEAD",signal:AbortSignal.timeout(20000)});
    if (r.status!==404) throw Error("Not a first publication; do not reset chart history");
  }
  const previous = local || process.argv.includes("--initial") ? await baseline()
    : await getJson(published+"?build="+Date.now());
  if (previous.checked) validate(previous.rows);
  const current = local ? await json(".preview/current.json") : await fetchTable();
  const snapshot = combine(previous,current);
  await mkdir("_site",{recursive:true});
  for (const file of ["index.html","guide.html","changelog.html","history.html","style.css","theme.js","table-core.js",
    "table.js","history.js","data.js","display.css","robots.txt","header.json","LICENSE"]) {
    if (file==="index.html" || file==="history.html") {
      // Branch-based Pages has no generated JSON; advertise it only in the built site.
      const html=await readFile(file,"utf8");
      await writeFile("_site/"+file,html.replace("</head>",'  <meta name="appamada-snapshot" content="snapshot.json">\n</head>'));
    } else await copyFile(file,"_site/"+file);
  }
  await writeFile("_site/snapshot.json",JSON.stringify(snapshot));
  console.log(snapshot.checked,snapshot.rows.length,"charts,",snapshot.points.length,"observations");
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main();
