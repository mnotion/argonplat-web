// Settings > Planner. Uses the same account-scoped plan records and analytics sync endpoint as Analytics.
const SUPABASE_URL="https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const {createClient}=await import("https://esm.sh/@supabase/supabase-js@2.119.0");
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false,experimental:{passkey:true}}});
const {data:{session},error:sessionError}=await supabase.auth.getSession();
if(sessionError||!session?.user)throw new Error("Sign in required.");
const accountKey=key=>key+":"+session.user.id;
const $=id=>document.getElementById(id);
supabase.auth.onAuthStateChange((_event,next)=>{if((next?.user?.id||null)!==session.user.id)location.reload();});
const dailyPlanKey=accountKey("coolanas-study-daily-plan-v1");
const weeklyPlanKey=accountKey("coolanas-study-weekly-plan-v1");
const dailyDatePlansKey=accountKey("coolanas-daily-date-plans-v1");
const pendingKey=accountKey("coolanas-study-plans-pending-v1");
const dailyHoursKey=accountKey("coolanas-study-daily-hours-v1");
const dailyTotalsKey=accountKey("coolanas-study-daily-time-v1");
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
let datePlans=readJSON(dailyDatePlansKey,{});
let dailyPlan=normaliseDaily(readJSON(dailyPlanKey,null))||defaultDaily();
let weeklyPlan=normaliseWeekly(readJSON(weeklyPlanKey,null))||defaultWeekly();
let selectedDate=new Date();selectedDate.setHours(0,0,0,0);
let dailyPreview=null,weeklyPreview=null,syncTimer=null,syncPromise=null;
const dailyGraph={width:900,height:340,left:54,right:22,top:18,bottom:48,maxMinutes:60};
const weeklyGraph={width:900,height:340,left:54,right:22,top:18,bottom:48};
const dateKey=date=>date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
function readDatePlan(key){
 const saved=normaliseDaily(datePlans[key]);
 if(saved)return saved;
 const fallback=normaliseDaily(readJSON(dailyPlanKey,null))||defaultDaily();
 return {...fallback,locked:false,updatedAt:null,values:[...fallback.values]};
}
function persistPlans(){
 if(!datePlans||typeof datePlans!=="object"||Array.isArray(datePlans))datePlans={};
 datePlans[dateKey(selectedDate)]=JSON.parse(JSON.stringify(dailyPlan));
 localStorage.setItem(dailyDatePlansKey,JSON.stringify(datePlans));
 localStorage.setItem(dailyPlanKey,JSON.stringify(dailyPlan));
 localStorage.setItem(weeklyPlanKey,JSON.stringify(weeklyPlan));
 localStorage.setItem(pendingKey,"1");
 $("settings-daily-plan-status").dataset.sync="pending";
 $("settings-weekly-plan-status").dataset.sync="pending";
 queueSync();
}
function queueSync(delay=700){
 if(syncTimer)clearTimeout(syncTimer);
 syncTimer=setTimeout(()=>{syncTimer=null;void flushSync();},delay);
}
async function flushSync(){
 if(syncPromise)return syncPromise;
 const snapshot=JSON.parse(JSON.stringify({dailyPlan,weeklyPlan}));
 syncPromise=(async()=>{
  try{
   const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"analytics_sync",records:[],snapshot}});
   if(error||data?.error)throw new Error(data?.error||error?.message||"Could not save planner settings.");
   if(JSON.stringify(snapshot)===JSON.stringify({dailyPlan,weeklyPlan})){
    localStorage.removeItem(pendingKey);
    $("settings-daily-plan-status").dataset.sync="saved";
    $("settings-weekly-plan-status").dataset.sync="saved";
   }else queueSync(250);
  }catch(error){
   console.warn("Planner sync failed:",error);
   $("settings-daily-plan-status").dataset.sync="pending";
   $("settings-weekly-plan-status").dataset.sync="pending";
   queueSync(5000);
  }finally{syncPromise=null;}
 })();
 return syncPromise;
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
function renderDaily(){
 const svg=$("settings-daily-plan-chart"),g=dailyGraph,baseY=g.height-g.bottom,plotH=baseY-g.top,plotW=g.width-g.left-g.right,slot=plotW/24;
 svg.replaceChildren();
 for(const tick of [0,15,30,45,60]){
  const y=baseY-tick/60*plotH;
  svgNode("line",{x1:g.left,y1:y,x2:g.width-g.right,y2:y,class:tick===0?"plan-baseline":"plan-grid-line"},svg);
  const label=svgNode("text",{x:g.left-12,y:y+4,"text-anchor":"end",class:"plan-axis-label"},svg);label.textContent=tick===0?"0":tick+"m";
 }
 const hours=readJSON(dailyHoursKey,{})[dateKey(selectedDate)]||{};
 const values=Array.from({length:24},(_,i)=>Math.max(0,Number(hours[i])||0)),peak=Math.max(0,...values);
 if(peak>0)values.forEach((v,i)=>{if(v===peak){const x=g.left+(i+.5)*slot;svgNode("line",{x1:x,y1:-11,x2:x,y2:baseY,class:"study-peak-marker"},svg);}});
 const barW=Math.min(22,slot*.58);
 dailyPlan.values.forEach((minutes,index)=>{
  const x=g.left+(index+.5)*slot-barW/2,value=Math.max(0,Number(minutes)||0),h=value/60*plotH;
  if(value>0)svgNode("rect",{x,y:baseY-h,width:barW,height:h,rx:4,class:"plan-bar"},svg);
  if(dailyPreview?.index===index&&!dailyPlan.locked){const ph=dailyPreview.minutes/60*plotH;if(ph>0)svgNode("rect",{x,y:baseY-ph,width:barW,height:ph,rx:4,class:"plan-preview-bar"},svg);}
 });
 for(const hour of [0,6,12,18,23]){const x=g.left+(hour+.5)*slot,label=svgNode("text",{x,y:g.height-14,"text-anchor":"middle",class:"plan-axis-label"},svg);label.textContent=String(hour).padStart(2,"0")+":00";}
 $("settings-daily-plan-toggle").textContent=dailyPlan.locked?"Edit plan":"Lock plan";
 renderHeatmap(hours,peak);
 renderDailyScore(hours);
}
function renderHeatmap(hours,peak){
 const host=$("settings-daily-heatmap");host.replaceChildren();
 for(let hour=0;hour<24;hour++){
  const value=Math.max(0,Number(hours[hour])||0),cell=document.createElement("span");
  if(value>0)cell.classList.add("active");
  cell.style.setProperty("--hour-intensity",String(peak>0?value/peak:0));
  cell.title=String(hour).padStart(2,"0")+":00 · "+Math.round(value/60000)+"m";
  host.append(cell);
 }
}
function renderDailyScore(hours){
 const value=$("settings-daily-congruency-value"),caption=$("settings-daily-congruency-caption");
 const today=new Date();today.setHours(0,0,0,0);const key=dateKey(selectedDate),todayKey=dateKey(today);
 if(!dailyPlan.locked){value.textContent="—";caption.textContent="Lock your daily plan to calculate congruency.";return;}
 if(!dailyPlan.values.some(v=>v>0)){value.textContent="—";caption.textContent="Add at least one hourly target to your daily plan.";return;}
 if(key>todayKey){value.textContent="—";caption.textContent="Congruency will be available after the planned hours have passed.";return;}
 const now=new Date(),limit=key===todayKey?now.getHours():24;let planned=0,shortfall=0,surplus=0;
 for(let hour=0;hour<limit;hour++){const target=dailyPlan.values[hour]*60000,actual=Math.max(0,Number(hours[hour])||0);planned+=target;if(actual<target)shortfall+=target-actual;else surplus+=actual-target;}
 if(key===todayKey){const elapsed=(now.getMinutes()*60+now.getSeconds())*1000,target=dailyPlan.values[now.getHours()]*60000*(elapsed/3600000),actual=Math.max(0,Number(hours[now.getHours()])||0);planned+=target;if(actual<target)shortfall+=target-actual;else surplus+=actual-target;}
 if(planned<=0){value.textContent="—";caption.textContent="Congruency appears after the first planned hour has finished.";return;}
 const score=Math.max(0,Math.round(100-shortfall/planned*100+surplus/60000));value.textContent=score+"%";
 const details=[];if(shortfall>0)details.push(Math.round(shortfall/60000)+"m below plan");if(surplus>0)details.push(Math.round(surplus/60000)+"m extra");
 caption.textContent=details.length?details.join(" · "):"Recorded time matches the plan for completed hours.";
}
function weeklySelection(event){
 const p=graphPoint(event,$("settings-weekly-sessions-chart"),weeklyGraph);if(!p)return null;
 const g=weeklyGraph,plotW=g.width-g.left-g.right,step=plotW/7;
 if(p.x<g.left-step*.55||p.x>g.width-g.right+step*.55)return null;
 const index=Math.max(0,Math.min(6,Math.floor((p.x-g.left)/step))),ratio=1-Math.max(0,Math.min(1,(p.y-g.top)/(g.height-g.top-g.bottom)));
 return {index,sessions:Math.max(0,Math.min(30,Math.round(ratio*weeklyPlan.axisMax)))};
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
 const totals=readJSON(dailyTotalsKey,{}),today=new Date();today.setHours(0,0,0,0);
 const monday=new Date(today);monday.setDate(today.getDate()-(today.getDay()+6)%7);
 const days=Array.from({length:7},(_,i)=>{const date=new Date(monday);date.setDate(monday.getDate()+i);return {date,key:dateKey(date),total:Math.max(0,Number(totals[dateKey(date)])||0)};}).filter(day=>day.date<=today);
 const planned=days.map(day=>weeklyPlan.sessions[(day.date.getDay()+6)%7]);
 const hasPlan=planned.some(v=>v>0);
 const value=$("settings-weekly-consistency-value"),caption=$("settings-weekly-consistency-caption");
 if(!hasPlan){value.textContent="Plan something";caption.textContent="Set at least one planned session to calculate consistency.";return;}
 const scores=days.map(day=>{const target=weeklyPlan.sessions[(day.date.getDay()+6)%7],actual=Math.floor(day.total/(weeklyPlan.sessionMinutes*60000));return target>0?actual/target*100:0;});
 value.textContent=Math.round(scores.reduce((sum,v)=>sum+v,0)/Math.max(1,scores.length))+"%";
 const unplanned=planned.filter(v=>v===0).length;
 caption.textContent="Average daily consistency across "+days.length+" elapsed day"+(days.length===1?"":"s")+(unplanned?" · "+unplanned+" unplanned day"+(unplanned===1?"":"s")+" count as 0%.":"")+" · 1 session = "+weeklyPlan.sessionMinutes+" minutes.";
}
function renderDuration(){
 const value=$("settings-weekly-session-duration-value"),unit=$("settings-weekly-session-duration-unit"),mins=weeklyPlan.sessionMinutes,useHours=mins>=60&&mins%60===0;
 unit.value=useHours?"hours":"minutes";value.value=String(useHours?mins/60:mins);value.max=useHours?"24":"1440";
}
function bind(){
 const daily=$("settings-daily-plan-chart");
 daily.addEventListener("pointermove",event=>{if(dailyPlan.locked)return;dailyPreview=dailySelection(event);renderDaily();});
 daily.addEventListener("pointerleave",()=>{if(dailyPreview){dailyPreview=null;renderDaily();}});
 daily.addEventListener("click",event=>{if(dailyPlan.locked)return;const selected=dailySelection(event);if(!selected)return;dailyPlan.values[selected.index]=selected.minutes;dailyPlan.updatedAt=new Date().toISOString();dailyPreview=null;persistPlans();renderDaily();});
 $("settings-daily-plan-toggle").addEventListener("click",()=>{dailyPlan.locked=!dailyPlan.locked;dailyPlan.updatedAt=new Date().toISOString();dailyPreview=null;persistPlans();renderDaily();});
 $("settings-daily-plan-date").addEventListener("change",event=>{
  const next=new Date(event.target.value+"T00:00:00");if(Number.isNaN(next.getTime()))return;
  datePlans[dateKey(selectedDate)]=JSON.parse(JSON.stringify(dailyPlan));
  localStorage.setItem(dailyDatePlansKey,JSON.stringify(datePlans));
  selectedDate=next;dailyPlan=readDatePlan(dateKey(selectedDate));dailyPreview=null;renderDaily();
 });
 const weekly=$("settings-weekly-sessions-chart");
 weekly.addEventListener("pointermove",event=>{weeklyPreview=weeklySelection(event);renderWeekly();});
 weekly.addEventListener("pointerleave",()=>{if(weeklyPreview){weeklyPreview=null;renderWeekly();}});
 weekly.addEventListener("click",event=>{
  if(event.target?.dataset?.axisMax==="true"||event.target?.closest?.("[data-axis-max]")){
   const answer=window.prompt("Set the y-axis maximum number of sessions (1–30).",String(weeklyPlan.axisMax));
   if(answer===null)return;const next=Number(answer);
   if(!Number.isInteger(next)||next<1||next>30){$("settings-weekly-plan-status").textContent="Enter a whole number from 1 to 30.";return;}
   weeklyPlan.axisMax=Math.max(next,...weeklyPlan.sessions,1);weeklyPlan.updatedAt=new Date().toISOString();persistPlans();renderWeekly();return;
  }
  const selected=weeklySelection(event);if(!selected)return;
  weeklyPlan.sessions[selected.index]=selected.sessions;weeklyPlan.axisMax=Math.max(weeklyPlan.axisMax,selected.sessions,1);weeklyPlan.updatedAt=new Date().toISOString();weeklyPreview=null;persistPlans();renderWeekly();
 });
 const duration=$("settings-weekly-session-duration-value"),unit=$("settings-weekly-session-duration-unit");
 const saveDuration=()=>{
  const raw=Number(duration.value),minutes=Math.round(raw*(unit.value==="hours"?60:1));
  if(!Number.isFinite(raw)||raw<=0||minutes<1||minutes>1440){$("settings-weekly-plan-status").textContent="Session duration must be between 1 minute and 24 hours.";renderDuration();return;}
  weeklyPlan.sessionMinutes=minutes;weeklyPlan.updatedAt=new Date().toISOString();persistPlans();renderWeekly();
 };
 duration.addEventListener("change",saveDuration);
 unit.addEventListener("change",()=>{const current=weeklyPlan.sessionMinutes;duration.value=String(unit.value==="hours"?Math.max(1,Math.round(current/60)):current);duration.max=unit.value==="hours"?"24":"1440";saveDuration();});
}
async function load(){
 $("settings-daily-plan-date").value=dateKey(selectedDate);
 try{
  const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"analytics_get"}});
  if(error||data?.error)throw new Error(data?.error||error?.message||"Could not load planner data.");
  localStorage.setItem(dailyHoursKey,JSON.stringify(data.dailyHours||{}));
  localStorage.setItem(dailyTotalsKey,JSON.stringify(data.daily||{}));
  if(localStorage.getItem(pendingKey)!=="1"){
   const remoteDaily=normaliseDaily(data.dailyPlan),remoteWeekly=normaliseWeekly(data.weeklyPlan);
   if(remoteDaily){dailyPlan=remoteDaily;localStorage.setItem(dailyPlanKey,JSON.stringify(remoteDaily));}
   if(remoteWeekly){weeklyPlan=remoteWeekly;localStorage.setItem(weeklyPlanKey,JSON.stringify(remoteWeekly));}
  }
 }catch(error){console.warn("Could not load cloud planner data:",error);$("settings-daily-plan-status").textContent="Showing locally saved planner data. Cloud sync will retry when changes are made.";}
 dailyPlan=readDatePlan(dateKey(selectedDate));
 bind();renderDuration();renderDaily();renderWeekly();
}
await load();
setInterval(()=>{renderDaily();renderWeekly();},30000);
