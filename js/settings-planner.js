// Settings > Planner. Plan versions are account-synchronised and only become effective forward in time.
const settingsPlannerLoadingToken=window.CoolanasLoading?.begin("settings");
const SUPABASE_URL="https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const {supabase}=await import("./supabase-client.js");
const {data:{session},error:sessionError}=await supabase.auth.getSession();
if(sessionError||!session?.user)throw new Error("Sign in required.");
const accountKey=key=>key+":"+session.user.id;
const $=id=>document.getElementById(id);
const timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
supabase.auth.onAuthStateChange((_event,next)=>{if((next?.user?.id||null)!==session.user.id)location.reload();});
const dailyPlanKey=accountKey("coolanas-study-daily-plan-v1");
const weeklyPlanKey=accountKey("coolanas-study-weekly-plan-v1");
const dailyDatePlansKey=accountKey("coolanas-daily-date-plans-v1");
const dailyHoursKey=accountKey("coolanas-study-daily-hours-v1");
const dailyMinutesKey=accountKey("coolanas-study-daily-minutes-v1");
const dailyTotalsKey=accountKey("coolanas-study-daily-time-v1");
const dailySnapshotsKey=accountKey("coolanas-daily-congruency-history-v1");
const consistencySnapshotsKey=accountKey("coolanas-daily-consistency-history-v1");
const plannerDraftsKey=accountKey("coolanas-planner-drafts-v1");
const plannerCacheKey=accountKey("coolanas-settings-planner-cache-v1");
const defaultDaily=()=>({version:1,values:Array(24).fill(0),locked:false,updatedAt:null});
const defaultWeekly=()=>({version:2,sessions:Array(7).fill(0),axisMax:5,sessionMinutes:60,updatedAt:null});
function normaliseDaily(value){
 if(!value||!Array.isArray(value.values)||value.values.length!==24)return null;
 return {version:1,values:value.values.map(v=>Math.max(0,Math.min(60,Math.round((Number(v)||0)/5)*5))),locked:value.locked===true,updatedAt:typeof value.updatedAt==="string"?value.updatedAt:null};
}
function normaliseWeekly(value){
 if(!value||!Array.isArray(value.sessions)||value.sessions.length!==7)return null;
 const sessions=value.sessions.map(v=>Math.max(0,Math.min(30,Math.round(Number(v)||0))));
 return {version:2,sessions,axisMax:Math.max(1,Math.min(30,Math.round(Number(value.axisMax)||5)),...sessions),sessionMinutes:Math.max(1,Math.min(1440,Math.round(Number(value.sessionMinutes)||60))),updatedAt:typeof value.updatedAt==="string"?value.updatedAt:null};
}
function readJSON(key,fallback){try{const value=JSON.parse(localStorage.getItem(key)||"null");return value&&typeof value==="object"?value:fallback;}catch{return fallback;}}
const dateKey=date=>date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
const dateFromKey=key=>{const [y,m,d]=key.split("-").map(Number);return new Date(y,m-1,d);};
const localMidnight=date=>{const d=new Date(date);d.setHours(0,0,0,0);return d;};
const nextMinute=()=>new Date(Date.now()+5000);
let dailyPlanVersions=[],weeklyPlanVersions=[],dailyPlan=defaultDaily(),weeklyPlan=defaultWeekly();
let dailyPreview=null,weeklyPreview=null,planSaveQueue=Promise.resolve();
let dailyHours={},dailyMinutes={},dailyTotals={},dailyCongruencySnapshots={},dailyConsistencySnapshots={};
let pendingDailyPlans={},pendingWeeklyPlan=null,plannerSaving=false,plannerSaveController=null;
function loadPlannerDrafts(){
 const draft=readJSON(plannerDraftsKey,{});
 pendingDailyPlans={};
 for(const [key,value] of Object.entries(draft.daily||{})){
  const plan=normaliseDaily(value?.plan);
  if(/^\d{4}-\d{2}-\d{2}$/.test(key)&&plan&&typeof value.id==="string")pendingDailyPlans[key]={id:value.id,plan};
 }
 const weekly=normaliseWeekly(draft.weekly?.plan);
 pendingWeeklyPlan=weekly&&typeof draft.weekly?.id==="string"?{id:draft.weekly.id,plan:weekly}:null;
}
function persistPlannerDrafts(){
 localStorage.setItem(plannerDraftsKey,JSON.stringify({daily:pendingDailyPlans,weekly:pendingWeeklyPlan}));
}
function hasPlannerDrafts(){return Object.keys(pendingDailyPlans).length>0||Boolean(pendingWeeklyPlan);}
function renderPlannerSaveState(message=""){
 const button=$("settings-planner-save"),label=$("settings-planner-save-label"),status=$("settings-planner-save-status");
 if(!button||!label||!status)return;
 button.dataset.state=plannerSaving?"saving":hasPlannerDrafts()?"dirty":"saved";
 button.disabled=plannerSaving||!hasPlannerDrafts();
 label.textContent=plannerSaving?"Saving…":hasPlannerDrafts()?"Save":"Saved";
 status.className="settings-planner-save-status"+(message==="error"?" error":message==="success"?" success":"");
 if(message==="error")status.textContent="Save failed. Your changes are still cached on this device.";
 else status.textContent="";
}
function stageDailyPlan(){
 const key=dateKey(selectedDate),previous=pendingDailyPlans[key];
 pendingDailyPlans[key]={id:previous?.id||crypto.randomUUID(),plan:JSON.parse(JSON.stringify(dailyPlan))};
 dailyPlan=normaliseDaily(dailyPlan)||defaultDaily();
 saveCache();persistPlannerDrafts();renderPlannerSaveState();
}
function stageWeeklyPlan(){
 const previous=pendingWeeklyPlan;
 pendingWeeklyPlan={id:previous?.id||crypto.randomUUID(),plan:JSON.parse(JSON.stringify(weeklyPlan))};
 weeklyPlan=normaliseWeekly(weeklyPlan)||defaultWeekly();
 saveCache();persistPlannerDrafts();renderPlannerSaveState();
}
loadPlannerDrafts();
let selectedDate=localMidnight(new Date());
const dailyGraph={width:900,height:340,left:54,right:22,top:18,bottom:48,maxMinutes:60};
const weeklyGraph={width:900,height:340,left:54,right:22,top:18,bottom:48};
function versionAt(versions,timestamp){
 let selected=null;
 for(const version of versions){if(Date.parse(version.effectiveAt)<=timestamp)selected=version;else break;}
 return selected;
}
function dailyPlanAt(timestamp){return dailyPlanVersions.length?(normaliseDaily(versionAt(dailyPlanVersions,timestamp)?.plan)||defaultDaily()):(normaliseDaily(readJSON(dailyPlanKey,null))||defaultDaily());}
function weeklyPlanAt(timestamp){return weeklyPlanVersions.length?(normaliseWeekly(versionAt(weeklyPlanVersions,timestamp)?.plan)||defaultWeekly()):(normaliseWeekly(readJSON(weeklyPlanKey,null))||defaultWeekly());}
function latestWeeklyPlan(){return weeklyPlanVersions.length?(normaliseWeekly(weeklyPlanVersions[weeklyPlanVersions.length-1]?.plan)||defaultWeekly()):(normaliseWeekly(readJSON(weeklyPlanKey,null))||defaultWeekly());}
function dailyPlanValuesForDate(key){
 const draft=pendingDailyPlans[key];
 if(draft?.plan?.values?.length===24)return draft.plan.values.slice();
 const date=dateFromKey(key);
 return Array.from({length:24},(_,hour)=>{
  let total=0;
  for(let minute=0;minute<60;minute++){
   const at=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hour,minute).getTime();
   total+=Math.max(0,Number(dailyPlanAt(at).values[hour])||0);
  }
  return total/60;
 });
}
function effectiveDailyTimestamp(){
 const today=localMidnight(new Date()),selected=localMidnight(selectedDate);
 return selected>today?selected:new Date(nextMinute().getTime());
}
function effectiveWeeklyTimestamp(){return new Date(Date.now()-1000);}
function saveCache(){
 try{
  localStorage.setItem(dailyPlanKey,JSON.stringify(dailyPlan));
  localStorage.setItem(weeklyPlanKey,JSON.stringify(weeklyPlan));
  localStorage.setItem(accountKey("coolanas-study-daily-plan-versions-v1"),JSON.stringify(dailyPlanVersions));
  localStorage.setItem(accountKey("coolanas-study-weekly-plan-versions-v1"),JSON.stringify(weeklyPlanVersions));
  localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
  localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
  localStorage.setItem(plannerCacheKey,JSON.stringify({
   savedAt:Date.now(),dailyPlan,weeklyPlan,dailyPlanVersions,weeklyPlanVersions,
   dailyHours,dailyMinutes,dailyTotals,dailyCongruencySnapshots,dailyConsistencySnapshots
  }));
 }catch(error){console.warn("Could not save planner cache:",error);}
}
async function savePlanVersion(type,plan,effectiveDate,baseline=false){
 const payload={action:"analytics_sync",records:[],snapshot:{planChange:{
  id:crypto.randomUUID(),type,plan:JSON.parse(JSON.stringify(plan)),effectiveAt:effectiveDate.toISOString(),timeZone,baseline
 }}};
 planSaveQueue=planSaveQueue.catch(()=>{}).then(async()=>{
  const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:payload});
  if(error||data?.error)throw new Error(data?.error||error?.message||"Could not save the planner version.");
  if(Array.isArray(data.dailyPlanVersions))dailyPlanVersions=data.dailyPlanVersions;
  if(Array.isArray(data.weeklyPlanVersions))weeklyPlanVersions=data.weeklyPlanVersions;
  if(type==="daily")dailyPlan=normaliseDaily(plan)||dailyPlan;
  else weeklyPlan=normaliseWeekly(plan)||weeklyPlan;
  saveCache();
 });
 try{await planSaveQueue;return true;}
 catch(error){
  console.warn("Could not sync planner version:",error);
  const status=$(type==="daily"?"settings-daily-plan-status":"settings-weekly-plan-status");
  if(status)status.textContent=error.message||"Could not save planner changes. Please retry.";
  return false;
 }
}
async function seedLegacyCongruencySnapshots(legacyDates,legacyPlan,totals){
 const today=localMidnight(new Date()),todayKey=dateKey(today);
 const dates=Object.keys(totals||{}).filter(key=>/^\\d{4}-\\d{2}-\\d{2}$/.test(key)&&key<todayKey).sort();
 if(!dates.length||!legacyPlan)return;
 const first=dateFromKey(dates[0]);first.setDate(1);
 let changed=false,guard=0;
 for(let date=new Date(first);date<today&&guard++<3660;date.setDate(date.getDate()+1)){
  const key=dateKey(date);if(dailyCongruencySnapshots[key])continue;
  const plan=normaliseDaily(legacyDates?.[key])||legacyPlan;
  if(!plan.values.some(value=>value>0))continue;
  const score=scoreDaily(key,plan);
  if(score!==null){dailyCongruencySnapshots[key]={score,recordedAt:"legacy-cutover"};changed=true;}
 }
 if(changed){
  localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
  try{
   const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"analytics_sync",records:[],snapshot:{
    dailyCongruencySnapshots,currentDate:todayKey
   }}});
   if(error||data?.error)throw new Error(data?.error||error?.message||"Could not preserve existing congruency history.");
   if(data.dailyCongruencySnapshots)dailyCongruencySnapshots=data.dailyCongruencySnapshots;
  }catch(error){console.warn("Legacy congruency snapshots will retry:",error);queueSnapshotSync();}
 }
}
async function seedLegacyConsistencySnapshots(legacyPlan,totals){
 const today=localMidnight(new Date()),todayKey=dateKey(today);
 const dates=Object.keys(totals||{}).filter(key=>/^\d{4}-\d{2}-\d{2}$/.test(key)&&key<todayKey).sort();
 if(!dates.length)return;
 const first=dateFromKey(dates[0]);first.setDate(1);
 const sessionMs=Math.max(1,Number(legacyPlan.sessionMinutes)||60)*60000;
 let changed=false,guard=0;
 for(let date=new Date(first);date<today&&guard++<3660;date.setDate(date.getDate()+1)){
  const key=dateKey(date);if(dailyConsistencySnapshots[key])continue;
  const planned=Math.max(0,Number(legacyPlan.sessions[(date.getDay()+6)%7])||0);
  const actual=Math.floor(Math.max(0,Number(totals[key])||0)/sessionMs);
  dailyConsistencySnapshots[key]={score:planned>0?actual/planned*100:0,recordedAt:"legacy-cutover"};
  changed=true;
 }
 if(changed){
  localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
  try{
   const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"analytics_sync",records:[],snapshot:{
    dailyConsistencySnapshots,currentDate:todayKey
   }}});
   if(error||data?.error)throw new Error(data?.error||error?.message||"Could not preserve existing consistency history.");
   if(data.dailyConsistencySnapshots)dailyConsistencySnapshots=data.dailyConsistencySnapshots;
  }catch(error){console.warn("Legacy consistency snapshots will retry:",error);queueSnapshotSync();}
 }
}
async function migrateLegacyPlans(data){
 const today=localMidnight(new Date()),todayKey=dateKey(today);
 if(!dailyPlanVersions.length){
  const legacyDates=readJSON(dailyDatePlansKey,{});
  const legacyDaily=normaliseDaily(data.dailyPlan)||normaliseDaily(legacyDates[todayKey])||normaliseDaily(readJSON(dailyPlanKey,null));
  await seedLegacyCongruencySnapshots(legacyDates,legacyDaily,data.daily||{});
  const baseline=normaliseDaily(legacyDates[todayKey])||legacyDaily;
  if(baseline&&(baseline.locked||baseline.values.some(v=>v>0))){
   if(!await savePlanVersion("daily",baseline,today,true))return;
  }
  const future=Object.entries(legacyDates).filter(([key,value])=>key>todayKey&&normaliseDaily(value)).sort(([a],[b])=>a.localeCompare(b));
  for(const [key,value] of future)if(!await savePlanVersion("daily",normaliseDaily(value),dateFromKey(key)))break;
 }
 if(!weeklyPlanVersions.length){
  const legacy=normaliseWeekly(data.weeklyPlan)||normaliseWeekly(readJSON(weeklyPlanKey,null));
  if(legacy&&legacy.sessions.some(v=>v>0)){
   await seedLegacyConsistencySnapshots(legacy,data.daily||{});
   await savePlanVersion("weekly",legacy,today,true);
  }
 }
}
function svgNode(tag,attrs,parent){
 const node=document.createElementNS("http://www.w3.org/2000/svg",tag);
 for(const [key,value] of Object.entries(attrs||{}))node.setAttribute(key,String(value));
 parent.append(node);return node;
}
function graphPoint(event,svg,graph){
 const rect=svg.getBoundingClientRect();if(!rect.width||!rect.height)return null;
 return {x:(event.clientX-rect.left)/rect.width*graph.width,y:(event.clientY-rect.top)/rect.height*graph.height};
}
function dailySelection(event){
 const p=graphPoint(event,$("settings-daily-plan-chart"),dailyGraph);if(!p)return null;
 const g=dailyGraph,plotWidth=g.width-g.left-g.right,slot=plotWidth/24;
 if(p.x<g.left||p.x>g.width-g.right)return null;
 const index=Math.max(0,Math.min(23,Math.floor((p.x-g.left)/slot)));
 const ratio=1-Math.max(0,Math.min(1,(p.y-g.top)/(g.height-g.top-g.bottom)));
 return {index,minutes:Math.max(0,Math.min(60,Math.round(ratio*60/5)*5))};
}
function scoreDaily(key,planOverride=null){
 const date=dateFromKey(key),todayKey=dateKey(new Date()),isToday=key===todayKey,now=new Date();
 const limit=isToday?now.getHours()*60+now.getMinutes():1440;
 const minuteMap=dailyMinutes[key]&&typeof dailyMinutes[key]==="object"?dailyMinutes[key]:{};
 const hoursMap=dailyHours[key]||{};
 let planned=0,shortfall=0,surplus=0;
 for(let hour=0;hour<24;hour++){
  const start=hour*60,end=Math.min(start+60,limit);if(end<=start)continue;
  const actualHour=Math.max(0,Number(hoursMap[hour])||0);
  let minuteSum=0;for(let minute=start;minute<end;minute++)minuteSum+=Math.max(0,Number(minuteMap[minute])||0);
  const hasMinuteCoverage=Object.keys(minuteMap).length>0&&(actualHour===0||minuteSum>=actualHour-1500);
  if(hasMinuteCoverage){
   for(let minute=start;minute<end;minute++){
    const at=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hour,minute).getTime();
    const plan=planOverride||dailyPlanAt(at),target=Math.max(0,Number(plan.values[hour])||0)*1000;
    const actual=Math.max(0,Number(minuteMap[minute])||0);
    planned+=target;if(actual<target)shortfall+=target-actual;else surplus+=actual-target;
   }
  }else{
   let target=0;
   for(let minute=start;minute<end;minute++){
    const at=new Date(date.getFullYear(),date.getMonth(),date.getDate(),hour,minute).getTime();
    target+=Math.max(0,Number((planOverride||dailyPlanAt(at)).values[hour])||0)*1000;
   }
   planned+=target;if(actualHour<target)shortfall+=target-actualHour;else surplus+=actualHour-target;
  }
 }
 if(planned<=0)return null;
 return Math.max(0,Math.round(100-shortfall/planned*100+surplus/60000));
}
function getSavedDailyScore(key){const entry=dailyCongruencySnapshots[key];return entry&&Number.isFinite(Number(entry.score))?Number(entry.score):null;}
function saveDailySnapshotIfMissing(key,score){
 if(key>=dateKey(new Date())||dailyCongruencySnapshots[key]||score===null)return;
 dailyCongruencySnapshots[key]={score,recordedAt:new Date().toISOString()};
 localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
 queueSnapshotSync();
}
function saveConsistencySnapshotIfMissing(key,score){
 if(key>=dateKey(new Date())||dailyConsistencySnapshots[key]||score===null)return;
 dailyConsistencySnapshots[key]={score,recordedAt:new Date().toISOString()};
 localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
 queueSnapshotSync();
}
let snapshotTimer=null;
function queueSnapshotSync(){
 if(snapshotTimer)clearTimeout(snapshotTimer);
 snapshotTimer=setTimeout(async()=>{
  try{
   const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"analytics_sync",records:[],snapshot:{
    dailyCongruencySnapshots,dailyConsistencySnapshots,currentDate:dateKey(new Date())
   }}});
   if(error||data?.error)throw new Error(data?.error||error?.message||"Snapshot sync failed.");
   if(data.dailyCongruencySnapshots)dailyCongruencySnapshots=data.dailyCongruencySnapshots;
   if(data.dailyConsistencySnapshots)dailyConsistencySnapshots=data.dailyConsistencySnapshots;
   localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
   localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
  }catch(error){console.warn("Could not sync historical planner scores:",error);setTimeout(queueSnapshotSync,5000);}
 },350);
}
function renderDaily(){
 const svg=$("settings-daily-plan-chart"),g=dailyGraph,baseY=g.height-g.bottom,plotH=baseY-g.top,plotW=g.width-g.left-g.right,slot=plotW/24;
 svg.replaceChildren();
 for(const tick of [0,15,30,45,60]){
  const y=baseY-tick/60*plotH;
  svgNode("line",{x1:g.left,y1:y,x2:g.width-g.right,y2:y,class:tick===0?"plan-baseline":"plan-grid-line"},svg);
  const label=svgNode("text",{x:g.left-12,y:y+4,"text-anchor":"end",class:"plan-axis-label"},svg);label.textContent=tick===0?"0":tick+"m";
 }
 const key=dateKey(selectedDate),hours=dailyHours[key]||{};
 const values=Array.from({length:24},(_,i)=>Math.max(0,Number(hours[i])||0)),peak=Math.max(0,...values);
 if(peak>0)values.forEach((v,i)=>{if(v===peak){const x=g.left+(i+.5)*slot;svgNode("line",{x1:x,y1:-11,x2:x,y2:baseY,class:"study-peak-marker"},svg);}});
 const barW=Math.min(22,slot*.58);
 const displayValues=dailyPlanValuesForDate(key);
 displayValues.forEach((minutes,index)=>{
  const x=g.left+(index+.5)*slot-barW/2,value=Math.max(0,Number(minutes)||0),h=value/60*plotH;
  if(value>0)svgNode("rect",{x,y:baseY-h,width:barW,height:h,rx:4,class:"plan-bar"},svg);
  if(dailyPreview?.index===index){const ph=dailyPreview.minutes/60*plotH;if(ph>0)svgNode("rect",{x,y:baseY-ph,width:barW,height:ph,rx:4,class:"plan-preview-bar"},svg);}
 });
 for(let hour=0;hour<24;hour++){const x=g.left+(hour+.5)*slot,label=svgNode("text",{x,y:g.height-14,"text-anchor":"middle",class:"plan-axis-label daily-hour-label"},svg);label.textContent=String(hour+1);}
 const todayKey=dateKey(new Date()),readOnly=key<todayKey;
 $("settings-daily-plan-chart").style.pointerEvents=readOnly||plannerSaving?"none":"auto";
 const status=$("settings-daily-plan-status");
 if(status)status.textContent=readOnly?"Past plans are preserved and cannot be edited.":"";
 renderHeatmap(hours,peak);
}
function renderHeatmap(hours,peak){
 const host=$("settings-daily-heatmap");if(!host)return;host.replaceChildren();
 for(let hour=0;hour<24;hour++){
  const value=Math.max(0,Number(hours[hour])||0),cell=document.createElement("span");
  if(value>0)cell.classList.add("active");
  cell.style.setProperty("--hour-intensity",String(peak>0?value/peak:0));
  cell.title=String(hour).padStart(2,"0")+":00 · "+Math.round(value/60000)+"m";host.append(cell);
 }
}
function weeklySelection(event){
 const p=graphPoint(event,$("settings-weekly-sessions-chart"),weeklyGraph);if(!p)return null;
 const g=weeklyGraph,plotW=g.width-g.left-g.right,step=plotW/7;
 if(p.x<g.left-step*.55||p.x>g.width-g.right+step*.55)return null;
 const index=Math.max(0,Math.min(6,Math.floor((p.x-g.left)/step))),ratio=1-Math.max(0,Math.min(1,(p.y-g.top)/(g.height-g.top-g.bottom)));
 return {index,sessions:Math.max(0,Math.min(30,Math.round(ratio*weeklyPlan.axisMax)))};
}
function dailyConsistencyScore(key){
 const date=dateFromKey(key),start=new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime();
 const plan=key===dateKey(new Date())?(normaliseWeekly(weeklyPlan)||defaultWeekly()):weeklyPlanAt(start);
 const target=Math.max(0,Number(plan.sessions[(date.getDay()+6)%7])||0);
 if(!target)return 0;
 const total=Math.max(0,Number(dailyTotals[key])||0),actual=Math.floor(total/(plan.sessionMinutes*60000));
 return actual/target*100;
}
function renderWeekly(){
 const svg=$("settings-weekly-sessions-chart"),g=weeklyGraph,baseY=g.height-g.bottom,plotH=baseY-g.top,plotW=g.width-g.left-g.right;
 svg.replaceChildren();
 const step=weeklyPlan.axisMax>10?Math.ceil(weeklyPlan.axisMax/10):1;
 for(let tick=0;tick<=weeklyPlan.axisMax;tick+=step){
  const y=baseY-tick/weeklyPlan.axisMax*plotH;
  svgNode("line",{x1:g.left,y1:y,x2:g.width-g.right,y2:y,class:tick===0?"plan-baseline":"plan-grid-line"},svg);
  const label=svgNode("text",{x:g.left-12,y:y+4,"text-anchor":"end",class:"plan-axis-label"},svg);label.textContent=String(tick);
  if(tick===weeklyPlan.axisMax){label.style.cursor="pointer";label.dataset.axisMax="true";label.setAttribute("aria-label","Change y-axis maximum");}
 }
 const slot=plotW/7,barW=Math.min(62,slot*.52),names=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
 weeklyPlan.sessions.forEach((count,index)=>{
  const x=g.left+(index+.5)*slot-barW/2,h=count/weeklyPlan.axisMax*plotH;
  if(count>0)svgNode("rect",{x,y:baseY-h,width:barW,height:h,rx:5,class:"plan-bar"},svg);
  if(weeklyPreview?.index===index){const ph=weeklyPreview.sessions/weeklyPlan.axisMax*plotH;if(ph>0)svgNode("rect",{x,y:baseY-ph,width:barW,height:ph,rx:5,class:"plan-preview-bar"},svg);}
  const label=svgNode("text",{x:x+barW/2,y:g.height-14,"text-anchor":"middle",class:"plan-axis-label"},svg);label.textContent=names[index];
 });
 renderConsistency();
}
function renderConsistency(){
 const today=localMidnight(new Date()),monday=new Date(today);monday.setDate(today.getDate()-(today.getDay()+6)%7);
 const days=Array.from({length:7},(_,i)=>{const d=new Date(monday);d.setDate(monday.getDate()+i);return dateKey(d);}).filter(key=>key<=dateKey(today));
 const scores=days.map(key=>{
  const saved=dailyConsistencySnapshots[key];
  if(saved&&Number.isFinite(Number(saved.score)))return Number(saved.score);
  const score=dailyConsistencyScore(key);if(score!==null)saveConsistencySnapshotIfMissing(key,score);
  return score;
 }).filter(value=>value!==null);
 const value=$("settings-weekly-consistency-value"),caption=$("settings-weekly-consistency-caption");
 if(!value)return;
 if(!scores.length){value.textContent="y%";caption.textContent="";return;}
 const mean=Math.round(scores.reduce((sum,v)=>sum+v,0)/scores.length);value.textContent=mean===0?"y%":mean+"%";
 caption.textContent="";
}
function renderDuration(){
 const value=$("settings-weekly-session-duration-value"),unit=$("settings-weekly-session-duration-unit"),mins=weeklyPlan.sessionMinutes,useHours=mins>=60&&mins%60===0;
 unit.value=useHours?"hours":"minutes";value.value=String(useHours?mins/60:mins);value.max=useHours?"24":"1440";
}
function bind(){
 const daily=$("settings-daily-plan-chart");
 daily.addEventListener("pointermove",event=>{if(dateKey(selectedDate)<dateKey(new Date())||plannerSaving)return;dailyPreview=dailySelection(event);renderDaily();});
 daily.addEventListener("pointerleave",()=>{if(dailyPreview){dailyPreview=null;renderDaily();}});
 daily.addEventListener("click",event=>{
  if(dateKey(selectedDate)<dateKey(new Date())||plannerSaving)return;
  const selected=dailySelection(event);if(!selected)return;
  dailyPlan.values[selected.index]=selected.minutes;dailyPlan.updatedAt=new Date().toISOString();dailyPreview=null;
  stageDailyPlan();renderDaily();
 });

 const weekly=$("settings-weekly-sessions-chart");
 weekly.addEventListener("pointermove",event=>{if(!plannerSaving){weeklyPreview=weeklySelection(event);renderWeekly();}});
 weekly.addEventListener("pointerleave",()=>{if(weeklyPreview){weeklyPreview=null;renderWeekly();}});
 weekly.addEventListener("click",event=>{
  if(plannerSaving)return;
  if(event.target?.dataset?.axisMax==="true"||event.target?.closest?.("[data-axis-max]")){
   const answer=window.prompt("Set the y-axis maximum number of sessions (1–30).",String(weeklyPlan.axisMax));
   if(answer===null)return;const next=Number(answer);
   if(!Number.isInteger(next)||next<1||next>30){$("settings-weekly-plan-status").textContent="Enter a whole number from 1 to 30.";return;}
   weeklyPlan.axisMax=Math.max(next,...weeklyPlan.sessions,1);weeklyPlan.updatedAt=new Date().toISOString();
   stageWeeklyPlan();renderWeekly();return;
  }
  const selected=weeklySelection(event);if(!selected)return;
  weeklyPlan.sessions[selected.index]=selected.sessions;weeklyPlan.axisMax=Math.max(weeklyPlan.axisMax,selected.sessions,1);weeklyPlan.updatedAt=new Date().toISOString();weeklyPreview=null;
  stageWeeklyPlan();renderWeekly();
 });
 const duration=$("settings-weekly-session-duration-value"),unit=$("settings-weekly-session-duration-unit");
 const stageDuration=()=>{
  if(plannerSaving)return;
  const raw=Number(duration.value),minutes=Math.round(raw*(unit.value==="hours"?60:1));
  if(!Number.isFinite(raw)||raw<=0||minutes<1||minutes>1440){$("settings-weekly-plan-status").textContent="Session duration must be between 1 minute and 24 hours.";renderDuration();return;}
  weeklyPlan.sessionMinutes=minutes;weeklyPlan.updatedAt=new Date().toISOString();
  stageWeeklyPlan();renderWeekly();
 };
 duration.addEventListener("change",stageDuration);
 unit.addEventListener("change",()=>{
  const current=weeklyPlan.sessionMinutes;
  duration.value=String(unit.value==="hours"?Math.max(1,Math.round(current/60)):current);
  duration.max=unit.value==="hours"?"24":"1440";stageDuration();
 });
 $("settings-planner-save").addEventListener("click",()=>{void savePlannerDraftsToCloud();});
 window.addEventListener("pagehide",()=>{
  if(plannerSaveController){plannerSaveController.abort();plannerSaveController=null;}
  plannerSaving=false;$("section-planner").classList.remove("is-saving");
 });
 window.addEventListener("pageshow",()=>{
  plannerSaving=false;plannerSaveController=null;$("section-planner").classList.remove("is-saving");
  renderPlannerSaveState();
 });
 renderPlannerSaveState();
}
function dailyEffectiveAtForKey(key){
 const date=dateFromKey(key);
 return key===dateKey(new Date())?new Date(Date.now()-1000).toISOString():localMidnight(date).toISOString();
}
async function savePlannerDraftsToCloud(){
 if(plannerSaving||!hasPlannerDrafts())return;
 const changes=[];
 for(const [key,draft] of Object.entries(pendingDailyPlans).sort(([a],[b])=>a.localeCompare(b))){
  changes.push({type:"daily",id:draft.id,dateKey:key,plan:draft.plan,effectiveAt:dailyEffectiveAtForKey(key),timeZone});
 }
 if(pendingWeeklyPlan){
  changes.push({type:"weekly",id:pendingWeeklyPlan.id,plan:pendingWeeklyPlan.plan,effectiveAt:effectiveWeeklyTimestamp().toISOString(),timeZone});
 }
 if(!changes.length)return;
 plannerSaving=true;plannerSaveController=new AbortController();
 $("section-planner").classList.add("is-saving");renderPlannerSaveState();
 try{
  const {data:{session:currentSession},error:authError}=await supabase.auth.getSession();
  if(authError||!currentSession?.access_token)throw new Error(authError?.message||"Your session expired. Sign in again.");
  let response=null,result={},lastSaveError=null;
  // Keep the same change IDs across retries, but move the effective time
  // forward so a temporary sync-lock wait cannot make the save retroactive.
  for(let attempt=0;attempt<6;attempt++){
   for(const change of changes){
    if(change.type==="weekly"||change.dateKey===dateKey(new Date()))change.effectiveAt=new Date(Date.now()-1000).toISOString();
   }
   const saveBody=JSON.stringify({action:"analytics_sync",records:[],snapshot:{planChanges:changes}});
   try{
    response=await fetch(SUPABASE_URL+"/functions/v1/coolanas-files-b2",{
     method:"POST",
     headers:{Authorization:"Bearer "+currentSession.access_token,apikey:SUPABASE_PUBLISHABLE_KEY,"Content-Type":"application/json"},
     body:saveBody,signal:plannerSaveController.signal
    });
    result={};try{result=await response.json();}catch{}
    if(response.ok&&!result?.error)break;
    const transient=response.status===503||response.status===429||response.status>=500;
    lastSaveError=new Error(result?.error||"The planner could not be saved ("+response.status+").");
    if(!transient||attempt===5)throw lastSaveError;
   }catch(error){
    if(error?.name==="AbortError")throw error;
    lastSaveError=error;
    if(attempt===5)throw error;
   }
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(resolve,Math.min(8000,1000*Math.pow(2,attempt)));
    plannerSaveController.signal.addEventListener("abort",()=>{clearTimeout(timer);reject(new DOMException("Aborted","AbortError"));},{once:true});
   });
  }
  if(!response?.ok||result?.error)throw lastSaveError||new Error("The planner could not be saved.");
  if(Array.isArray(result.dailyPlanVersions))dailyPlanVersions=result.dailyPlanVersions;
  if(Array.isArray(result.weeklyPlanVersions))weeklyPlanVersions=result.weeklyPlanVersions;
  const savedWeekly=changes.find(change=>change.type==="weekly");
  if(savedWeekly)weeklyPlan=normaliseWeekly(savedWeekly.plan)||weeklyPlan;
  for(const change of changes){
   if(change.type==="daily")delete pendingDailyPlans[change.dateKey];
   else pendingWeeklyPlan=null;
  }
  const savedDaily=changes.find(change=>change.type==="daily"&&change.dateKey===dateKey(selectedDate));
  if(savedDaily)dailyPlan=normaliseDaily(savedDaily.plan)||dailyPlan;
  else dailyPlan=normaliseDaily(dailyPlanAt(dateKey(selectedDate)===dateKey(new Date())?Date.now():selectedDate.getTime()))||dailyPlan;
  weeklyPlan=normaliseWeekly(savedWeekly?.plan||latestWeeklyPlan())||weeklyPlan;
  saveCache();persistPlannerDrafts();
  renderDaily();renderWeekly();renderDuration();
  plannerSaving=false;plannerSaveController=null;
  $("section-planner").classList.remove("is-saving");renderPlannerSaveState("success");
 }catch(error){
  plannerSaving=false;plannerSaveController=null;
  $("section-planner").classList.remove("is-saving");
  if(error?.name==="AbortError"){
   renderPlannerSaveState();
   return;
  }
  console.warn("Planner save failed:",error);
  renderPlannerSaveState("error");
  $("settings-planner-save-status").textContent=(error?.message||"Save failed.")+" Your changes remain in this browser cache.";
 }
}
async function refreshRemotePlannerState(){
 if(document.hidden)return;
 try{
  const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"analytics_get",timeZone}});
  if(error||data?.error)throw error||new Error(data?.error||"Planner refresh failed.");
  const nextDaily=Array.isArray(data.dailyPlanVersions)?data.dailyPlanVersions:dailyPlanVersions;
  const nextWeekly=Array.isArray(data.weeklyPlanVersions)?data.weeklyPlanVersions:weeklyPlanVersions;
  const changed=JSON.stringify(nextDaily)!==JSON.stringify(dailyPlanVersions)||JSON.stringify(nextWeekly)!==JSON.stringify(weeklyPlanVersions);
  dailyPlanVersions=nextDaily;weeklyPlanVersions=nextWeekly;
  const mergeMax=(local,remote)=>{
   const result={...(local||{})};
   for(const [key,value] of Object.entries(remote||{})){
    if(value&&typeof value==="object"&&!Array.isArray(value)){
     result[key]={...(result[key]||{})};
     for(const [inner,amount] of Object.entries(value))result[key][inner]=Math.max(Number(result[key][inner])||0,Number(amount)||0);
    }else result[key]=Math.max(Number(result[key])||0,Number(value)||0);
   }
   return result;
  };
  dailyTotals=mergeMax(dailyTotals,data.daily||{});
  dailyHours=mergeMax(dailyHours,data.dailyHours||{});
  dailyMinutes=mergeMax(dailyMinutes,data.dailyMinutes||{});
  dailyCongruencySnapshots={...dailyCongruencySnapshots,...(data.dailyCongruencySnapshots||{})};
  dailyConsistencySnapshots={...dailyConsistencySnapshots,...(data.dailyConsistencySnapshots||{})};
  if(changed){
   const selectedKey=dateKey(selectedDate);
   if(!pendingDailyPlans[selectedKey])dailyPlan=dailyPlanAt(selectedKey===dateKey(new Date())?Date.now():selectedDate.getTime());
   if(!pendingWeeklyPlan)weeklyPlan=latestWeeklyPlan();
   dailyPreview=null;weeklyPreview=null;saveCache();renderDaily();renderWeekly();renderDuration();
  }
  localStorage.setItem(dailySnapshotsKey,JSON.stringify(dailyCongruencySnapshots));
  localStorage.setItem(consistencySnapshotsKey,JSON.stringify(dailyConsistencySnapshots));
  saveCache();
  queueSnapshotSync();
 }catch(error){console.warn("Could not refresh planner versions:",error);}
}
function renderPlannerFromCache(){
 const cached=readJSON(plannerCacheKey,null);
 if(cached&&typeof cached==="object"){
  dailyHours=cached.dailyHours||{};
  dailyMinutes=cached.dailyMinutes||{};
  dailyTotals=cached.dailyTotals||{};
  dailyCongruencySnapshots=cached.dailyCongruencySnapshots||readJSON(dailySnapshotsKey,{});
  dailyConsistencySnapshots=cached.dailyConsistencySnapshots||readJSON(consistencySnapshotsKey,{});
  dailyPlanVersions=Array.isArray(cached.dailyPlanVersions)?cached.dailyPlanVersions:readJSON(accountKey("coolanas-study-daily-plan-versions-v1"),[]);
  weeklyPlanVersions=Array.isArray(cached.weeklyPlanVersions)?cached.weeklyPlanVersions:readJSON(accountKey("coolanas-study-weekly-plan-versions-v1"),[]);
  dailyPlan=normaliseDaily(cached.dailyPlan)||normaliseDaily(readJSON(dailyPlanKey,null))||defaultDaily();
  weeklyPlan=normaliseWeekly(cached.weeklyPlan)||normaliseWeekly(readJSON(weeklyPlanKey,null))||defaultWeekly();
 }else{
  dailyPlan=normaliseDaily(readJSON(dailyPlanKey,null))||defaultDaily();
  weeklyPlan=normaliseWeekly(readJSON(weeklyPlanKey,null))||defaultWeekly();
  dailyCongruencySnapshots=readJSON(dailySnapshotsKey,{});
  dailyConsistencySnapshots=readJSON(consistencySnapshotsKey,{});
  dailyPlanVersions=readJSON(accountKey("coolanas-study-daily-plan-versions-v1"),[]);
  weeklyPlanVersions=readJSON(accountKey("coolanas-study-weekly-plan-versions-v1"),[]);
 }
 dailyPlan=normaliseDaily(pendingDailyPlans[dateKey(selectedDate)]?.plan||dailyPlanAt(dateKey(selectedDate)===dateKey(new Date())?Date.now():selectedDate.getTime()))||dailyPlan;
 if(pendingWeeklyPlan)weeklyPlan=normaliseWeekly(pendingWeeklyPlan.plan)||weeklyPlan;
 bind();renderDuration();renderDaily();renderWeekly();renderPlannerSaveState();
}
async function load(){
 // Show the last saved planner immediately, then refresh it from the account.
 renderPlannerFromCache();
 window.CoolanasLoading?.end(settingsPlannerLoadingToken);
 try{
  const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"analytics_get",timeZone}});
  if(error||data?.error)throw new Error(data?.error||error?.message||"Could not load planner data.");
  dailyHours=data.dailyHours||{};
  dailyMinutes=data.dailyMinutes||{};
  dailyTotals=data.daily||{};
  const cutoff=dateKey(new Date());
  const localDailyScores=readJSON(dailySnapshotsKey,{});
  const localConsistencyScores=readJSON(consistencySnapshotsKey,{});
  const completedOnly=map=>Object.fromEntries(Object.entries(map||{}).filter(([key])=>key<cutoff));
  dailyCongruencySnapshots={...completedOnly(localDailyScores),...completedOnly(data.dailyCongruencySnapshots)};
  dailyConsistencySnapshots={...completedOnly(localConsistencyScores),...completedOnly(data.dailyConsistencySnapshots)};
  dailyPlanVersions=Array.isArray(data.dailyPlanVersions)?data.dailyPlanVersions:[];
  weeklyPlanVersions=Array.isArray(data.weeklyPlanVersions)?data.weeklyPlanVersions:[];
  await migrateLegacyPlans(data);
  if(!dailyPlanVersions.length)dailyPlanVersions=readJSON(accountKey("coolanas-study-daily-plan-versions-v1"),[]);
  if(!weeklyPlanVersions.length)weeklyPlanVersions=readJSON(accountKey("coolanas-study-weekly-plan-versions-v1"),[]);
  dailyPlan=normaliseDaily(dailyPlanAt(Date.now()))||defaultDaily();
  weeklyPlan=normaliseWeekly(latestWeeklyPlan())||defaultWeekly();
  dailyPlan=normaliseDaily(pendingDailyPlans[dateKey(selectedDate)]?.plan||dailyPlanAt(dateKey(selectedDate)===dateKey(new Date())?Date.now():selectedDate.getTime()))||dailyPlan;
  if(pendingWeeklyPlan)weeklyPlan=normaliseWeekly(pendingWeeklyPlan.plan)||weeklyPlan;
  saveCache();
  renderDuration();renderDaily();renderWeekly();renderPlannerSaveState();
 }catch(error){
  console.warn("Could not refresh cloud planner data:",error);
  $("settings-daily-plan-status").textContent="Showing saved planner data. Cloud refresh will retry when available.";
 }
}
await load();
window.CoolanasLoading?.end(settingsPlannerLoadingToken);
setInterval(()=>{void refreshRemotePlannerState();},15000);
document.addEventListener("visibilitychange",()=>{if(!document.hidden)void refreshRemotePlannerState();});
setInterval(()=>{
 const selectedKey=dateKey(selectedDate);
 const active=normaliseDaily(pendingDailyPlans[selectedKey]?.plan||dailyPlanAt(selectedKey===dateKey(new Date())?Date.now():selectedDate.getTime()));
 if(active)dailyPlan={...active,locked:dailyPlan.locked};
 if(!pendingWeeklyPlan)weeklyPlan=normaliseWeekly(latestWeeklyPlan())||weeklyPlan;
 renderDaily();renderWeekly();renderDuration();
},30000);
