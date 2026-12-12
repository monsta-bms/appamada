import test from "node:test";
import assert from "node:assert/strict";
import {addedDay, dayJST, filterTable,indexTable, validate, summarize, differences, webRow, weeklyTotals, monthlyChanges} from "../table-core.js";
import {audit,baseline,combine} from "../scripts/build.mjs";

const now=Date.parse("2026-12-11T15:01:00Z");
const rows=["10-","10","10+","13-","★★5?","隔離"].map((level,i)=>({
  level,title:i===0?"Ｆｏｘ　Ｑ":"Title "+i,artist:"Author",
  md5:i.toString(16).padStart(32,"0"),
  comment:["2026/12/10 stella7900","2026/12/11 10-→10","2026/12/13","2026/12/9","2026/12/12",""][i]
}));
const search=o=>filterTable(indexTable(rows),o,now).map(r=>r.level);
test("web data only includes table fields and omits contact addresses",()=>{
  const input={...rows[0],artist:"A / test+demo@example.invalid",extra:"not public"};
  assert.deepEqual(webRow(input),{...rows[0],artist:"A / ［非表示］"});
  assert.equal(webRow({...input,artist:"A@B"}).artist,"A@B");
});
test("AND search across fields, normalized width, whitespace, MD5 and reset",()=>{
  assert.deepEqual(search({query:"fox　ＡＵＴＨＯＲ 7900"}),["10-"]);
  assert.deepEqual(search({query:rows[3].md5}),["13-"]);
  assert.deepEqual(search({query:"no-match"}),[]);
  assert.deepEqual(search({}),rows.map(r=>r.level));
  assert.deepEqual(search({days:"0"}),rows.map(r=>r.level));
});
test("ranges follow actual order, not lexical sort or stale header",()=>{
  assert.deepEqual(search({lower:"10-",upper:"10+"}),["10-","10","10+"]);
  assert.deepEqual(search({lower:"10+",upper:"10-"}),[]);
  assert.deepEqual(search({unrated:true}),["★★5?"]);
  assert.equal(search({hide:true}).length,5);
});
test("JST, inclusive date window, leap days and change-only entries",()=>{
  assert.equal(dayJST(now),"2026-12-12");
  assert.deepEqual(search({days:3}),["10-","★★5?"]);
  assert.equal(addedDay("2026.2.29"),"");
  assert.equal(addedDay("2024.2.29 stella1 2026/11/12 7→8"),"2024-02-29");
  assert.equal(addedDay("2026/08/23 10-→7"),"");
  assert.equal(addedDay("Tue Aug 18 2026 00:00:00 GMT+0900 (日本標準時)"),"2026-08-18");
});
test("block bad or truncated feed before publishing",()=>{
  for(const invalid of [[],{},rows.concat(rows[0]),[{...rows[0],md5:"bad"}],rows.concat({...rows[0],md5:"a".repeat(32)})])
    assert.throws(()=>validate(invalid));
  assert.throws(()=>validate(rows,100));
});
test("weekly totals use last observation Monday to Sunday, including year boundaries and gaps",()=>{
  const points=[
    {date:"2026-12-28",total:9},
    {date:"2027-01-03",total:12},
    {date:"2027-01-04",total:11},
    {date:"2027-01-21",total:11}
  ];
  assert.deepEqual(weeklyTotals(points),[
    {week:"2026-12-28",date:"2027-01-03",total:12},
    {week:"2027-01-04",date:"2027-01-04",total:11},
    {week:"2027-01-18",date:"2027-01-21",total:11}
  ]);
});
test("monthly history keeps changes within a week, newest first, without inventing missing dates",()=>{
  const points=[
    {date:"2026-08-11",changes:[]},
    {date:"2026-11-30",changes:[["a",null,"10-"]]},
    {date:"2026-12-01",changes:[["a","10-","10"]]},
    {date:"2026-12-02",changes:[["a","10",null],["b",null,"0"]]}
  ];
  const names=new Map([["a","Fox"],["b","Test"]]);
  const months=monthlyChanges(points,names);
  assert.deepEqual([...months.keys()],["2026-12","2026-11"]);
  assert.deepEqual(months.get("2026-12"),[["a","10",null],["b",null,"0"],["a","10-","10"]]);
  assert.deepEqual(months.get("2026-11"),[["a",null,"10-"]]);
  assert.equal(monthlyChanges(points,names,"ＦＯＸ").get("2026-12").length,2);
  assert.equal(monthlyChanges(points,names,"unmatched").size,0);
});
test("real historical changes reconcile to every total and MD5",async()=>{
  const seed=await baseline();
  audit(seed);
  assert.equal(seed.points[0].total,11386);
  assert.equal(seed.points.at(-1).total,12574);
  assert.equal(seed.points.length,25);
  assert.deepEqual(weeklyTotals(seed.points).map(w=>w.total),[11386,12309,12505,12518,12546,12554,12574]);
  assert.deepEqual([...monthlyChanges(seed.points).values()].map(list=>list.length),[55,309,2794]);
  assert.deepEqual(summarize(seed.points.flatMap(p=>p.changes)),{add:1255,remove:67,move:1836});
  const sample=seed.rows.map((r,i)=>({...r,title:"Chart "+i,artist:"",comment:""}));
  const current={rows:sample,checked:"2026-12-12T10:00:00Z"};
  const a=combine(seed,current);
  assert.equal(a.points.length,25);
  const changed=sample.map((r,i)=>i===2?{...r,level:"1"}:r);
  const newer=sample.slice(1);
  newer.push({...sample.at(-1),md5:"1".repeat(32)});
  const tomorrow={checked:"2026-12-13T01:00:00Z",rows:newer};
  const b=combine(a,tomorrow);
  assert.equal(b.points.length,26);
  const restored=combine(b,{checked:"2026-12-13T03:00:00Z",rows:sample});
  assert.equal(restored.points.length,26);
  assert.deepEqual(restored.points.at(-1).changes,[]);
  assert.deepEqual(restored.former,a.former);
  assert.deepEqual(summarize(b.points.at(-1).changes),{add:1,remove:1,move:0});
  assert.equal(b.former[sample[0].md5],"Chart 0");
  assert.deepEqual(summarize(differences(sample,changed)),{add:0,remove:0,move:1});
  assert.throws(()=>combine(b,{...current,checked:"2026-12-11T01:00:00Z"}));
  b.points.at(-1).total++;
  assert.throws(()=>audit(b));
});
