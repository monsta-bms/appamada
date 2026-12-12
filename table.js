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
let all=[],timer;

function drawTable(matches,totals) {
  if(!matches.length)return message("条件に一致する譜面がありません。");
  const fragment=document.createDocumentFragment();
  let level;
  for (const [i,r] of matches.entries()) {
    if(level!==r.level) {
      level=r.level;
      const sep=node("tr","level-divider");
      sep.id=safeId(level);
      const title=node("td","","卍"+level);
      title.colSpan=4;
      title.append(node("span","level-count","("+totals.get(level)+"譜面)"));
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
}
function message(text){
  const tr=node("tr",""),td=node("td","table-message",text);
  td.colSpan=4;tr.append(td);body.replaceChildren(tr);
}
function jump(id) {
  const target=$(id);
  if(target?.classList.contains("level-divider"))target.scrollIntoView({behavior:"instant"});
}
function search(){
  const opts={};
  for(const input of form.elements)if(input.id)opts[input.id]=input.type==="checkbox"?input.checked:input.value;
  const matches=filterTable(all,opts);
  const totals=new Map();
  for(const {level} of matches)totals.set(level,(totals.get(level)||0)+1);
  nav.replaceChildren();
  for(const level of totals.keys()) {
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
  drawTable(matches,totals);
}
function notice(s,label,error){
  status($("freshness"),s,label,error);
  if(error&&!s)message("難易度表を読み込めませんでした。時間を置いて再読み込みしてください。");
}
function show(s,label) {
  const firstLoad=!all.length;
  const rows=indexTable(s.rows);
  // A live refresh often confirms the saved table. Keep its DOM and scroll position.
  if(rows.length===all.length&&rows.every((r,i)=>{
    const old=all[i];
    return r.md5===old.md5&&r.level===old.level&&r.title===old.title&&
      r.artist===old.artist&&r.comment===old.comment&&r.words===old.words;
  }))return notice(s,label);
  all=rows;
  const levels=[...new Set(all.map(r=>r.level))];
  for(const box of [$("lower"),$("upper")]) {
    const selected=box.value;
    box.replaceChildren(new Option("指定なし",""),...levels.map(l=>new Option("卍"+l,l)));
    if(levels.includes(selected))box.value=selected;
  }
  $("chart-count").textContent=all.length.toLocaleString("ja-JP");
  $("level-count").textContent=levels.length;
  notice(s,label);
  search();
  if(firstLoad&&location.hash)jump(location.hash.slice(1));
}
if(!window.appamadaBlockedReferrer) {
  form.onsubmit=e=>e.preventDefault();
  form.oninput=()=>{
    clearTimeout(timer);
    timer=setTimeout(()=>search(),90);
  };
  form.onreset=()=>{
    clearTimeout(timer);
    timer=setTimeout(search);
  };
  addEventListener("hashchange",()=>jump(location.hash.slice(1)));
  loadTable(show,notice);
}
