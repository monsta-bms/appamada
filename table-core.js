export const clean = s => String(s ?? "").normalize("NFKC").toLowerCase().trim();
export const validMd5 = s => /^[0-9a-f]{32}$/i.test(s);
export const dayJST = ms => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
// Only carry public chart fields into the web cache. Do not republish contact addresses.
const publicText = value => String(value ?? "").replace(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi, "［非表示］");
export function webRow({level,title,artist,md5,comment}) {
  return {level:String(level ?? ""),title:publicText(title),artist:publicText(artist),
    md5:String(md5 ?? "").trim().toLowerCase(),comment:publicText(comment)};
}
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
export function displayComment(value) {
  const s = String(value ?? "");
  const match = s.match(/^(?:Sun|Mon|Tue|Wed|Thu|Fri|Sat) ([A-Z][a-z]{2}) (\d{1,2}) (\d{4}) \d\d:\d\d:\d\d GMT[+-]\d{4}(?: \([^)]*\))?$/);
  if (!match || !months.includes(match[1])) return s;
  return [match[3], String(months.indexOf(match[1])+1).padStart(2,"0"), match[2].padStart(2,"0")].join("/");
}

export function addedDay(comment) {
  const m = displayComment(comment).match(/^(\d{4})[./](\d\d?)[./](\d\d?)(?:\s+|$)(.*)/);
  if (!m || /^\S+\s*(?:→|->)\s*\S+/.test(m[4])) return "";
  const date = [m[1],m[2].padStart(2,"0"),m[3].padStart(2,"0")].join("-");
  const ms = Date.parse(date);
  return Number.isFinite(ms) && new Date(ms).toISOString().startsWith(date) ? date : "";
}

export function validate(rows, previous = 0) {
  if (!Array.isArray(rows) || !rows.length || rows.length < previous * .95) throw Error("count");
  const ids = new Set(), blocks = new Set();
  let level;
  for (const row of rows) {
    if (!row || typeof row.level !== "string" || !row.level.trim() ||
      typeof row.title !== "string" || !row.title.trim() || typeof row.md5 !== "string" ||
      !validMd5(row.md5) || ids.has(row.md5.toLowerCase())) throw Error("invalid chart");
    if (row.level !== level) {
      level = row.level;
      if (blocks.has(level)) throw Error("split level");
      blocks.add(level);
    }
    ids.add(row.md5.toLowerCase());
  }
  return rows;
}

export function indexTable(rows) {
  return rows.map(r => ({...r, comment:displayComment(r.comment), date:addedDay(r.comment),
    words:clean([r.title,r.artist,r.comment,r.md5].join("\n"))}));
}
export function filterTable(rows, {query="", lower="", upper="", unrated=false, hide=false, days=0}, now=Date.now()) {
  const terms = clean(query).split(/\s+/).filter(Boolean);
  const order = [...new Set(rows.map(r => r.level))];
  const levels = new Set(order.slice(lower ? order.indexOf(lower) : 0, upper ? order.indexOf(upper)+1 : undefined));
  const cutoff = Number(days)>0 ? dayJST(now-(Number(days)-1)*86400000) : "";
  const today = dayJST(now);
  return rows.filter(r => levels.has(r.level) && (!unrated || /^★★[4-7]\?$/.test(r.level)) &&
    (!hide || r.level !== "隔離") && (!cutoff || (r.date >= cutoff && r.date <= today)) &&
    terms.every(term=>r.words.includes(term)));
}

export function differences(before, after) {
  const left = new Map(before.map(r=>[r.md5,r.level]));
  const changes = [];
  for (const {md5,level} of after) {
    const old = left.get(md5) ?? null;
    if (old !== level) changes.push([md5,old,level]);
    left.delete(md5);
  }
  for (const [md5,level] of left) changes.push([md5,level,null]);
  return changes;
}
export function summarize(changes) {
  const counts = {add:0, remove:0, move:0};
  for (const [,from,to] of changes) counts[from === null ? "add" : to === null ? "remove" : "move"]++;
  return counts;
}

// Dates are JST calendar days. UTC arithmetic keeps Monday boundaries stable
// in all visitor time zones, including across daylight-saving changes.
export function weeklyTotals(points) {
  const weeks=new Map();
  for(const {date,total} of points){
    const monday=new Date(date);
    monday.setUTCDate(monday.getUTCDate()-(monday.getUTCDay()+6)%7);
    const week=monday.toISOString().slice(0,10);
    weeks.set(week,{week,date,total});
  }
  return [...weeks.values()];
}

export function monthlyChanges(points, names, query="") {
  const terms=clean(query).split(/\s+/).filter(Boolean);
  const months=new Map();
  // Keep all observed changes, including repeated changes to the same chart.
  for(let i=points.length-1;i>0;i--){
    const {date,changes}=points[i],month=date.slice(0,7);
    for(const change of changes){
      if(terms.length){
        const text=clean((names.get(change[0])||"")+" "+change[0]);
        if(!terms.every(t=>text.includes(t)))continue;
      }
      if(!months.has(month))months.set(month,[]);
      months.get(month).push(change);
    }
  }
  return months;
}
