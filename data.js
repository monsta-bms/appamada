import {validate, webRow} from "./table-core.js";

const key="appamada:public-table:v1";
const cacheUrl=new URL("./snapshot.json",location.href).href;
async function read(url,ms) {
  const c=new AbortController(), timer=setTimeout(()=>c.abort(),ms);
  try {
    const resp=await fetch(url,{signal:c.signal,cache:"no-cache"});
    if(!resp.ok)throw Error("HTTP "+resp.status);
    return await resp.json();
  } finally { clearTimeout(timer); }
}
function check(s,previous) {
  if (!s || !Number.isFinite(Date.parse(s.checked)) || Date.parse(s.checked)>Date.now()+300000)
    throw Error("Invalid date");
  // The initial size is only a sanity check for an unverified direct feed.
  validate(s.rows,previous?.rows.length ?? (s.points ? 0 : 12574));
  if (s.points && (!Array.isArray(s.points) || s.points.at(-1)?.total!==s.rows.length ||
      s.points.some(p=>typeof p?.date!=="string" || !Array.isArray(p.changes) ||
        p.changes.some(c=>!Array.isArray(c)||c.length!==3)))) throw Error("Invalid history");
  return s;
}
async function saved() {
  try {
    const r=await (await caches.open(key)).match(cacheUrl);
    if(r)return check(await r.json());
  } catch {}
}
async function save(s){
  try {
    await (await caches.open(key)).put(cacheUrl,new Response(JSON.stringify(s),{headers:{"Content-Type":"application/json"}}));
  } catch {} // Browsing without storage must work.
}
export async function loadTable(show,notice,{history=false}={}) {
  const bundled=Boolean(document.querySelector('meta[name="appamada-snapshot"]'));
  const start=bundled?read(cacheUrl,8000).catch(()=>null):null;
  const seed=!bundled&&history?read("scripts/history-seed.json",8000).catch(()=>null):null;
  async function display(data,label) {
    const archive=await seed;
    if(archive?.points?.length && !data.points) {
      show({...data,points:archive.points,former:archive.former},label);
    } else show(data,label);
  }
  let last=await saved();
  if(last)await display(last,"保存版・更新確認中");
  if(bundled){
    try {
      const cached=check(await start,last);
      if(!cached.points?.length)throw Error("No history");
      if(!last || Date.parse(cached.checked)>=Date.parse(last.checked)){
        const unchanged=last?.checked===cached.checked;
        last=cached;
        if(!unchanged){ show(last,"配信版"); void save(last); }
        else notice(last,"配信版");
      } else if(!last.points) {
        last={...last,points:cached.points,former:cached.former,historyDate:cached.checked};
        show(last,"前回取得した表");
      } else notice(last,"前回取得した表");
      if(Date.now()-Date.parse(last.checked)<2*3600000)return;
      notice(last,"更新が遅れています・再確認中");
    } catch {
      if(last)notice(last,"保存版・配信を再確認中");
    }
  }
  try {
    const source=read("header.json",10000).then(header=>read(header.data_url,55000));
    if(seed&&!last){
      // The graph is usable before the live table supplies the chart titles.
      const archive=await Promise.race([seed,source.then(()=>null)]);
      if(archive?.points?.length)show({rows:[],points:archive.points,former:archive.former},"譜面名を取得中");
    }
    const raw=await source;
    const rows=raw.map(webRow);
    const live=check({checked:new Date().toISOString(),rows},last);
    // Keep the last *measured* history even when only the live feed is reachable.
    if(last?.points){
      live.points=last.points;
      live.former=last.former;
      live.historyDate=last.historyDate||last.checked;
    }
    await display(live,"直接取得");
    if(!last?.points)void save(live);
  } catch {
    const archive=await seed;
    if(!last&&archive?.points?.length){
      show({rows:[],points:archive.points,former:archive.former},"保存済みの履歴");
      notice(null,"最新の表を取得できないため、履歴のみ表示中です。",true);
      return;
    }
    notice(last,last?"更新できないため前回の表を表示中":"読み込めませんでした。再読み込みしてください。",true);
  }
}
export function status(node,s,label,failed=false) {
  const time=s?.checked?new Date(s.checked).toLocaleString("ja-JP",{timeZone:"Asia/Tokyo",hour12:false}):"";
  node.textContent=[label,time&&"取得 "+time+" JST"].filter(Boolean).join("　");
  node.classList.toggle("error",failed);
}
