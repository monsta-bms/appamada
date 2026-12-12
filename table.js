import {loadTable,status} from "./data.js";
import {indexTable,filterTable,validMd5} from "./table-core.js";

const $=id=>document.getElementById(id);
const form=$("filters"), body=$("table-body"), nav=$("level-nav");
const safeId=level=>"level-"+encodeURIComponent(level).replace(/%/g,"-");
const node=(tag,cls,text="")=>{
  const n=document.createElement(tag);
  n.className=cls;
  n.textContent=text;
  return n;
};
let all=[], page=0;
let pageSize=200;
let matches=[],timer;

function drawPage(jump=false) {
  const start=page*pageSize;
  const fragment=document.createDocumentFragment();
  let level;
  for (const [i,r] of matches.slice(start,start+pageSize).entries()) {
    if(level!==r.level) {
      level=r.level;
      const sep=node("tr","level-divider");
      sep.id=safeId(level);
      const title=node("td","","卍"+level);
      title.colSpan=4;
      title.append(node("span","level-count","("+totals.get(level).count+"譜面)"));
      sep.append(title);
      fragment.append(sep);
    }
    const tr=node("tr","data-row data-row-"+(i%2?"gray":"white"));
    const title=node("td","title-cell");
    const link=node(validMd5(r.md5)?"a":"span","",r.title);
    if(link.tagName==="A"){
      link.href="https://bms-ir.org/new/song?songmd5="+r.md5;
      link.target="_blank";
      link.rel="noopener noreferrer";
    }
    title.append(link);
    tr.append(node("td","level-cell","卍"+r.level),title,node("td","artist-cell",r.artist),node("td","comment-cell",r.comment));
    fragment.append(tr);
  }
  body.replaceChildren(fragment);
  if(!matches.length)message("条件に一致する譜面がありません。");
  for(const bar of pagers) {
    bar.hidden=matches.length<=pageSize;
    bar.querySelector("span").textContent=(start+1)+"–"+Math.min(matches.length,start+pageSize)+" / "+matches.length.toLocaleString("ja-JP");
    bar.firstChild.disabled=!page;
    bar.lastChild.disabled=start+pageSize>=matches.length;
  }
  if(jump)pagers[0].scrollIntoView({behavior:"instant",block:"start"});
}
const pagers=window.appamadaBlockedReferrer?[]:[true,false].map(top=>{
  const bar=node("div","paginator");
  const prev=node("button","button","前へ"), next=node("button","button","次へ");
  prev.onclick=()=>{page--;drawPage(true);};
  next.onclick=()=>{page++;drawPage(true);};
  bar.append(prev,node("span",""),next);
  bar.hidden=true;
  document.querySelector(".table-card")[top?"before":"after"](bar);
  return bar;
});
function message(text){
  const tr=node("tr",""),td=node("td","table-message",text);
  td.colSpan=4;tr.append(td);body.replaceChildren(tr);
}
function jump(id) {
  for(const [level,v] of totals)if(safeId(level)===id){
    page=Math.floor(v.first/pageSize);
    drawPage();
    $(id)?.scrollIntoView({behavior:"instant"});
    return;
  }
}
let totals=new Map();
function search(keepPage=false){
  const opts={};
  for(const input of form.elements)if(input.id)opts[input.id]=input.type==="checkbox"?input.checked:input.value;
  matches=filterTable(all,opts);
  pageSize=opts.expand ? Math.max(1,matches.length) : 200;
  totals=new Map();
  matches.forEach((row,i)=>{
    if(!totals.has(row.level))totals.set(row.level,{first:i,count:0});
    totals.get(row.level).count++;
  });
  nav.replaceChildren();
  for(const [level] of totals) {
    const a=node("a","level-chip","卍"+level);
    const id=safeId(level);
    a.href="#"+id;
    a.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      history.replaceState(null,"","#"+id);
      jump(id);
    };
    nav.append(a);
  }
  nav.parentElement.hidden=!totals.size;
  $("count").textContent="該当 "+matches.length.toLocaleString("ja-JP")+" 譜面";
  page=keepPage?Math.min(page,Math.max(0,Math.ceil(matches.length/pageSize)-1)):0;
  drawPage();
}
function notice(s,label,error){
  status($("freshness"),s,label,error);
  if(error&&!s)message("難易度表を読み込めませんでした。時間を置いて再読み込みしてください。");
}
function show(s,label) {
  const firstLoad=!all.length;
  all=indexTable(s.rows);
  const levels=[...new Set(all.map(r=>r.level))];
  for(const box of [$("lower"),$("upper")]) {
    const selected=box.value;
    box.replaceChildren(new Option("指定なし",""),...levels.map(l=>new Option("卍"+l,l)));
    if(levels.includes(selected))box.value=selected;
  }
  $("chart-count").textContent=all.length.toLocaleString("ja-JP");
  $("level-count").textContent=levels.length;
  notice(s,label);
  search(true);
  if(firstLoad&&location.hash)jump(location.hash.slice(1));
}
if(!window.appamadaBlockedReferrer) {
  form.onsubmit=e=>e.preventDefault();
  form.oninput=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>search(),90);
  };
  form.onreset=()=>setTimeout(()=>search());
  addEventListener("hashchange",()=>jump(location.hash.slice(1)));
  loadTable(show,notice);
}
