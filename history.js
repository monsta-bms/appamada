import {loadTable,status} from "./data.js";
import {addedDay,clean,dayJST,summarize,validMd5} from "./table-core.js";

const $=id=>document.getElementById(id);
const num=n=>n.toLocaleString("ja-JP");
const el=(tag,text="",cls="")=>{
  const n=document.createElement(tag);
  n.textContent=text;
  n.className=cls;
  return n;
};
const kind=([,from,to])=>!from?"add":!to?"remove":"move";
const labels={add:"追加",remove:"削除",move:"変更"};
let points=[],names,months,events=[],offset=0;
let lineMode=false;
const typeButtons=document.querySelectorAll(".graph-types button");
try { lineMode=localStorage.getItem("appamada.chartType")==="line"; } catch {}
function updateType(){
  for(const b of typeButtons)b.setAttribute("aria-pressed",String(b.value===(lineMode?"line":"bar")));
}
updateType();
for(const button of typeButtons)button.onclick=()=>{
  if(lineMode===(button.value==="line"))return;
  lineMode=button.value==="line";
  updateType();
  try { localStorage.setItem("appamada.chartType",button.value); } catch {}
  if(months)graph();
};

function more() {
  for(const item of events.slice(offset,offset+50)){
    const [id,from,to,period]=item;
    const li=el("li");
    if(period)li.append(el("small",period));
    const title=el("a",names.get(id)||id);
    if(validMd5(id))title.href="https://bms-ir.org/new/song?songmd5="+id;
    title.target="_blank";title.rel="noreferrer noopener";
    li.append(el("span",labels[kind(item)],"event-type "+kind(item)),
      el("span",[from,to].filter(Boolean).map(l=>"卍"+l).join(" → ")),title);
    $("events").append(li);
  }
  offset+=50;
  $("more").hidden=events.length<=offset;
}
function detail(){
  const i=Number($("period").value);
  if(!points[i])return;
  const query=clean($("event-query").value);
  for(const b of $("graph").querySelectorAll("button"))b.setAttribute("aria-pressed",String(!query&&b.value===String(i)));
  $("period").disabled=Boolean(query);
  const terms=query.split(/\s+/);
  const changes=query ? points.flatMap((p,index)=>p.changes
    .filter(([id])=>terms.every(t=>clean((names.get(id)||"")+" "+id).includes(t)))
    .map(item=>[...item,range(index)])).reverse() : points[i].changes;
  const k=$("kind").value;
  events=changes.filter(c=>!k||kind(c)===k);
  const {add,remove,move}=summarize(changes);
  $("tally").textContent=(query?"全期間　":"")+"追加 "+num(add)+"　削除 "+num(remove)+"　難易度変更 "+num(move)+(events.length?"":"　該当なし");
  offset=0;
  $("events").replaceChildren();
  more();
}
function range(i) {
  const d=points[i].date;
  if (!i)return d+"（基準）";
  return points[i-1].date+" → "+d;
}
// Each date owns the two half-segments next to its point. The shared
// midpoint keeps the line continuous across flexible, clickable columns.
function drawLine(column,series,index,down=false){
  const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
  svg.setAttribute("viewBox","0 0 100 100");
  svg.setAttribute("preserveAspectRatio","none");
  svg.setAttribute("aria-hidden","true");
  const y=series[index];
  const path=document.createElementNS(svg.namespaceURI,"path");
  let d=index?"M0 "+((series[index-1]+y)/2)+" L50 "+y:"M50 "+y;
  if(index+1<series.length)d+=" L100 "+((y+series[index+1])/2);
  path.setAttribute("d",d);
  if(down)path.setAttribute("class","down");
  svg.append(path);
  const dot=el("span","","dot"+(down?" down":""));
  dot.style.top=y+"%";
  column.append(svg,dot);
}
function graph(){
  if(!months)return;
  const mode=$("graph-mode").value;
  const monthly=mode==="month", delta=mode==="delta";
  const recent=!monthly&&$("scope").value==="recent";
  $("scope-label").hidden=monthly;
  const data=monthly?months:points.map((p,i)=>({...p,i,...summarize(p.changes)})).slice(delta?1:0).slice(recent?(delta?-12:-13):0);
  const target=$("graph");
  target.replaceChildren();
  target.classList.toggle("line-mode",lineMode);
  target.classList.toggle("compact",lineMode&&!delta&&data.length>13);
  $("graph-key").hidden=!lineMode||!delta;
  const max=data.reduce((v,p)=>Math.max(v,delta?p.add:p.total,delta?p.remove:0),1);
  const min=mode==="total"?data.reduce((v,p)=>Math.min(v,p.total),max):0;
  const top=data.map(p=>delta?50-p.add/max*46:max===min?50:95-(p.total-min)/(max-min)*90);
  const bottom=delta?data.map(p=>50+p.remove/max*46):[];
  if(monthly){
    $("graph-summary").textContent="現在も掲載中で、先頭に登録日がある譜面の内訳";
    $("graph-note").textContent="難易度変更だけの日付、日付不明、削除済みの譜面は含みません。過去の総数や純増ではありません。記録がある月のみ表示。";
  }else{
    const a=points[delta?data[0].i-1:data[0].i],b=points.at(-1),n=b.total-a.total;
    $("graph-summary").textContent=a.date+" の "+num(a.total)+" 譜面から "+b.date+" の "+num(b.total)+" 譜面へ（"+(n>0?"+":"")+num(n)+"）";
    const scale=delta?"上が追加、下が削除。":lineMode?"縦軸は "+num(min)+"～"+num(max)+" 譜面。":"各時点の登録数。";
    $("graph-note").textContent=scale+(lineMode?"点":"棒")+"を選ぶと下に明細が出ます。記録日ごとの比較で、日付の間隔は一定ではありません。記録の間に追加・削除の両方があった譜面は含まれません。";
  }
  for(const [index,p] of data.entries()){
    const bar=el(monthly||!p.i?"div":"button","","bar");
    const label=monthly?p.date:range(p.i);
    const n=delta?p.add:p.total;
    bar.title=label+"　"+(delta?"追加 "+p.add+" / 削除 "+p.remove:num(n)+" 譜面");
    bar.setAttribute("aria-label",bar.title);
    if(bar.tagName==="BUTTON"){
      bar.value=p.i;
      bar.onclick=()=>{
        $("period").value=p.i;
        $("event-query").value="";
        $("kind").value="";
        $("details").open=true;
        detail();
      };
    }
    const column=el("span","","column"+(delta?" delta":""));
    function block(value,down){
      const b=el("span","",down?"minus":"plus");
      b.style.height=(value?Math.max(2,value/max*(delta?89:140)):0)+"px";
      return b;
    }
    if(lineMode){
      drawLine(column,top,index);
      if(delta)drawLine(column,bottom,index,true);
    }else{
      column.append(block(n,false));
      if(delta)column.append(block(p.remove,true));
    }
    bar.append(el("span",(delta&&n?"+":"")+num(n),"point-value"),column);
    if(delta)bar.append(el("span",p.remove?"−"+num(p.remove):"0","minus-label"));
    bar.append(el("span",monthly?p.date.replace("-","/"):p.date.slice(5).replace("-","/"),"axis-date"));
    target.append(bar);
  }
  target.scrollLeft=target.scrollWidth;
  detail();
}
function notice(s,label,error){
  const end=points.at(-1)?.date;
  status($("history-state"),s,end?"履歴は "+end+" まで ・ "+label:label,error);
}
function show(s,label){
  const selected=points[Number($("period").value)]?.date;
  const scroll=$("graph").scrollLeft;
  names=new Map([...Object.entries(s.former||{}),...s.rows.map(r=>[r.md5,r.title])]);
  const grouped=new Map();
  for(const row of s.rows){
    const date=addedDay(row.comment);
    if(!date||date>dayJST(Date.now()))continue;
    const month=date.slice(0,7);
    grouped.set(month,(grouped.get(month)||0)+1);
  }
  months=[...grouped].sort(([a],[b])=>a.localeCompare(b)).map(([date,total])=>({date,total}));
  points=s.points||[];
  const measured=points.length>1;
  $("details").hidden=!measured;
  for(const o of $("graph-mode").options)o.disabled=o.value==="month"?!months.length:!measured;
  if(measured&&!months.length&&$("graph-mode").value==="month")$("graph-mode").value="delta";
  if(!measured)$("graph-mode").value="month";
  const options=[];
  for(let i=points.length-1;i>0;i--)options.push(new Option(range(i)+"　"+num(points[i].changes.length)+"件",i));
  $("period").replaceChildren(...options);
  const keep=points.findIndex(p=>p.date===selected);
  const last=keep>0?keep:points.findLastIndex(p=>p.changes.length);
  if(last>0)$("period").value=last;
  $("event-query").disabled=!measured;
  notice(s.historyDate?{checked:s.historyDate}:s,measured?(s.historyDate?"履歴は前回の配信分まで":label):"比較履歴を取得できないため登録月別のみ表示");
  graph();
  if(keep>0)$("graph").scrollLeft=scroll;
}
$("period").onchange=$("kind").onchange=detail;
$("event-query").oninput=detail;
$("graph-mode").onchange=$("scope").onchange=graph;
$("more").onclick=more;
loadTable(show,notice,{history:true});
