import {loadTable} from "./data.js";
import {clean,validMd5,weeklyTotals,monthlyChanges,summarize} from "./table-core.js";

const $=id=>document.getElementById(id);
const num=n=>n.toLocaleString("ja-JP");
function el(tag,text="",cls=""){
  const n=document.createElement(tag);
  n.textContent=text;
  if(cls)n.className=cls;
  return n;
}
function svg(tag,attrs,text=""){
  const n=document.createElementNS("http://www.w3.org/2000/svg",tag);
  for(const [key,value] of Object.entries(attrs))n.setAttribute(key,value);
  n.textContent=text;
  return n;
}

const graph=$("graph"),query=$("event-query");
let points=[],weeks=[],names=new Map();

function drawGraph(){
  if(!weeks.length)return;
  const width=graph.clientWidth;
  if(width<150)return;
  const left=54,right=width-23,top=25,bottom=185;
  const first=Date.parse(weeks[0].week),weekMs=7*86400000;
  const span=(Date.parse(weeks.at(-1).week)-first)/weekMs;
  const x=i=>span?left+i*(right-left)/span:(left+right)/2;
  const totals=weeks.map(w=>w.total);
  const min=Math.min(...totals),max=Math.max(...totals);
  const rough=Math.max(1,(max-min)/4);
  const base=10**Math.floor(Math.log10(rough));
  const step=Math.ceil(rough/base)*base;
  const low=Math.max(0,Math.floor(min/step)*step-(min===max?step:0));
  const high=Math.ceil(max/step)*step+(min===max?step:0);
  const y=n=>bottom-(n-low)/(high-low)*(bottom-top);
  const plot=svg("svg",{width:"100%",height:220,role:"img",
    "aria-label":weeks.map(w=>w.date+" "+num(w.total)+"譜面").join("、")});
  for(let n=low;n<=high;n+=step){
    plot.append(svg("line",{x1:left,y1:y(n),x2:right,y2:y(n),class:"grid"}),
      svg("text",{x:left-8,y:y(n)+4,"text-anchor":"end"},num(n)));
  }
  // Use elapsed weeks for spacing, not the number of observations.
  const ticks=Math.max(1,Math.ceil(span*5/(right-left)));
  for(let i=0;i<=span;i+=ticks){
    plot.append(svg("line",{x1:x(i),x2:x(i),y1:bottom,y2:bottom+5,class:"tick"}));
  }
  const dots=weeks.map(w=>{
    const i=(Date.parse(w.week)-first)/weekMs;
    return {...w,i,x:x(i),y:y(w.total)};
  });
  for(let i=1;i<dots.length;i++){
    const a=dots[i-1],b=dots[i];
    plot.append(svg("line",{x1:a.x,y1:a.y,x2:b.x,y2:b.y,class:b.i-a.i>1?"trend-line gap":"trend-line"}));
  }
  let nextLabel=Infinity;
  for(const d of dots.reverse()){
    const dot=svg("circle",{cx:d.x,cy:d.y,r:3.5});
    dot.append(svg("title",{},d.date+"　"+num(d.total)+"譜面"));
    plot.append(dot);
    if(nextLabel-d.x<42)continue;
    nextLabel=d.x;
    const value=svg("text",{x:d.x,y:d.y-10,class:"amount"},num(d.total));
    const date=svg("text",{x:d.x,y:bottom+22},d.date.slice(5).replace("-","/"));
    plot.append(value,date);
  }
  graph.replaceChildren(plot);
}
new ResizeObserver(drawGraph).observe(graph);

function jumpToMonth(){
  if(!/^#month-\d{4}-\d{2}$/.test(location.hash))return;
  $(location.hash.slice(1))?.scrollIntoView({behavior:"instant",block:"start"});
}
let firstList=true;
function monthLinks(months,index){
  const links=el("span","","month-links");
  for(const [symbol,target] of [["▲",months[index-1]],["▼",months[index+1]]]){
    if(!target)continue;
    const [year,month]=target.split("-");
    const link=el("a",symbol);
    link.href="#month-"+target;
    link.title=year+"年"+Number(month)+"月へ移動";
    link.setAttribute("aria-label",link.title);
    links.append(link);
  }
  const top=el("a","ページトップ");
  top.href="#trend-heading";
  links.append(top);
  return links;
}
function drawChanges(){
  const groups=monthlyChanges(points,names,query.value);
  const fragment=document.createDocumentFragment();
  const years=new Map();
  const months=[...groups.keys()];
  for(const [index,month] of months.entries()){
    const changes=groups.get(month);
    const [year,m]=month.split("-");
    const section=el("section","","change-month");
    section.id="month-"+month;
    if(!years.has(year)){
      const row=el("div");
      row.append(el("strong",year+"年"));
      years.set(year,row);
    }
    const jump=el("a",Number(m)+"月");
    jump.href="#"+section.id;
    jump.setAttribute("aria-label",year+"年"+Number(m)+"月へ移動");
    years.get(year).append(jump);
    const heading=el("h3",year+"年"+Number(m)+"月");
    const {add,move,remove}=summarize(changes);
    heading.append(el("small","追加 "+num(add)+"　変更 "+num(move)+"　削除 "+num(remove)));
    heading.append(monthLinks(months,index));
    const list=el("ul");
    for(const [id,from,to] of changes){
      const row=el("li"),title=el("a",names.get(id)||id);
      if(validMd5(id))title.href="https://bms-ir.org/new/song?songmd5="+id;
      title.target="_blank";
      title.rel="noopener noreferrer";
      const kind=from===null?"add":to===null?"remove":"move";
      const label={add:"追加",move:"変更",remove:"削除"}[kind];
      const levels=[from,to].filter(l=>l!==null).map(l=>"卍"+l).join(" → ");
      row.append(el("span",label,"event-type "+kind),el("span",levels),title);
      list.append(row);
    }
    section.append(heading,list);
    fragment.append(section);
  }
  if(!groups.size)fragment.append(el("p",clean(query.value)?"一致する譜面はありません。":"まだ変更はありません。"));
  $("month-nav").replaceChildren(...years.values());
  $("month-nav").hidden=!groups.size;
  $("events").replaceChildren(fragment);
  if(firstList)jumpToMonth();
  firstList=false;
}

function notice(s,label,error){
  const state=$("history-state");
  state.classList.toggle("error",Boolean(error||!weeks.length));
  if(!weeks.length)state.textContent="履歴を読み込めませんでした。時間を置いて再読み込みしてください。";
  else if(error)state.textContent=label;
  else state.textContent=label==="譜面名を取得中"?"曲名を読み込んでいます…":"";
}
function show(s,label){
  if(!s.points?.length){
    notice(s,label,true);
    return;
  }
  const nextNames=new Map(Object.entries(s.former||{}));
  for(const row of s.rows)nextNames.set(row.md5,row.title);
  const changed=points!==s.points;
  if(changed){
    points=s.points;
    weeks=weeklyTotals(points);
    const latest=weeks.at(-1);
    $("graph-summary").textContent=num(latest.total)+" 譜面（"+latest.date.replaceAll("-","/")+" 時点）";
    $("graph-note").textContent="月曜から日曜までの各週で、最後に確認した譜面数です。"+
      (weeks.some((w,i)=>i&&Date.parse(w.week)-Date.parse(weeks[i-1].week)>7*86400000)?"破線の区間には記録のない週があります。":"");
    drawGraph();
  }
  if(changed||names.size!==nextNames.size||[...nextNames].some(([id,title])=>names.get(id)!==title)){
    names=nextNames;
    query.disabled=false;
    drawChanges();
  }
  notice(s,label);
}
let timer;
query.oninput=()=>{
  clearTimeout(timer);
  timer=setTimeout(drawChanges,90);
};
loadTable(show,notice,{history:true});
