const SUPABASE_URL="https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const {createClient}=await import("https://esm.sh/@supabase/supabase-js@2.119.0");
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const TYPES={
  heatmap:{name:"Year heatmap",selector:"#contribution-card",w:110,h:630},
  stopwatch:{name:"Stopwatch",selector:".study-stopwatch",w:390,h:100},
  subjects:{name:"Subjects",selector:"#study-subjects",w:220,h:48},
  tasks:{name:"Task list",selector:".task-list-card",w:320,h:205},
  notes:{name:"Quick notes",w:260,h:190},
  focus:{name:"Focus countdown",w:230,h:150},
  clock:{name:"Live clock",w:210,h:110},
  calendar:{name:"Mini calendar",w:240,h:190},
  weekly:{name:"Weekly study",w:250,h:145},
  quote:{name:"Daily thought",w:240,h:130}
};
const STORAGE_PREFIX="coolanas-home-widget:";
const widgetStyle=document.createElement("style");
widgetStyle.textContent=".home-extra-widget{padding:16px;border:1px solid #e5e5e5;border-radius:16px;background:rgba(255,255,255,.94);box-shadow:0 5px 22px rgba(0,0,0,.06);overflow:auto;color:#171717}.home-extra-widget h2{margin:0 0 10px;font-size:16px;font-weight:650}.home-extra-widget-body{display:grid;gap:8px;font-size:13px}.home-extra-widget textarea{width:100%;height:calc(100% - 8px);min-height:70px;resize:none;border:1px solid #ddd;border-radius:9px;padding:9px;font:inherit}.home-extra-widget button{width:max-content;border:1px solid #ddd;border-radius:8px;background:#f8f8f8;padding:6px 10px;font:inherit;font-size:12px;cursor:pointer}.focus-widget-time,.clock-widget-time{font-size:28px;font-variant-numeric:tabular-nums}.home-extra-widget p{margin:0;color:#666}html.dark-mode .home-extra-widget{background:#242424;border-color:#444;color:#eee}html.dark-mode .home-extra-widget textarea,html.dark-mode .home-extra-widget button{background:#333;border-color:#555;color:#eee}";
document.head.append(widgetStyle);
function makeExtraWidget(widget){
  const card=document.createElement("section");
  card.className="home-extra-widget";
  card.dataset.widgetId=widget.id;
  card.dataset.widgetType=widget.type;
  const title=document.createElement("h2");
  title.textContent=TYPES[widget.type]?.name||"Widget";
  card.append(title);
  const body=document.createElement("div");
  body.className="home-extra-widget-body";
  card.append(body);
  if(widget.type==="notes"){
    const input=document.createElement("textarea");input.placeholder="Write a note…";input.setAttribute("aria-label","Quick notes");
    try{input.value=localStorage.getItem(STORAGE_PREFIX+"notes:"+activeUserId)||"";}catch{}
    input.addEventListener("input",()=>{try{localStorage.setItem(STORAGE_PREFIX+"notes:"+activeUserId,input.value);}catch{}});
    body.append(input);
  }else if(widget.type==="focus"){
    const time=document.createElement("strong");time.className="focus-widget-time";time.textContent="25:00";
    const start=document.createElement("button");start.type="button";start.textContent="Start focus";
    const reset=document.createElement("button");reset.type="button";reset.textContent="Reset";
    let remaining=1500,started=0,timer=null;
    const paint=()=>{const m=Math.floor(remaining/60),s=remaining%60;time.textContent=String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");};
    start.addEventListener("click",()=>{if(timer){clearInterval(timer);timer=null;start.textContent="Resume";return;}started=Date.now();start.textContent="Pause";timer=setInterval(()=>{remaining=Math.max(0,remaining-1);paint();if(!remaining){clearInterval(timer);timer=null;start.textContent="Finished";}},1000);});
    reset.addEventListener("click",()=>{clearInterval(timer);timer=null;remaining=1500;start.textContent="Start focus";paint();});
    body.append(time,start,reset);
  }else if(widget.type==="clock"){
    const time=document.createElement("strong");time.className="clock-widget-time";body.append(time);
    const update=()=>time.textContent=new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"});
    update();setInterval(update,1000);
  }else if(widget.type==="calendar"){
    const now=new Date(),monthLabel=document.createElement("strong");monthLabel.textContent=now.toLocaleDateString(undefined,{month:"long",year:"numeric"});
    const grid=document.createElement("div");grid.style.cssText="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;text-align:center;font-size:11px";
    for(const day of ["M","T","W","T","F","S","S"]){const cell=document.createElement("span");cell.textContent=day;cell.style.color="#999";grid.append(cell);}
    const first=(new Date(now.getFullYear(),now.getMonth(),1).getDay()+6)%7,days=new Date(now.getFullYear(),now.getMonth()+1,0).getDate();
    for(let i=0;i<first;i++)grid.append(document.createElement("span"));
    for(let day=1;day<=days;day++){const cell=document.createElement("span");cell.textContent=String(day);cell.style.cssText="padding:3px;border-radius:5px";if(day===now.getDate())cell.style.background="#e8e8e8";grid.append(cell);}
    body.append(monthLabel,grid);
  }else if(widget.type==="weekly"){
    const total=document.createElement("strong");total.textContent="This week";
    const detail=document.createElement("p");
    let ms=0;try{const raw=JSON.parse(localStorage.getItem("coolanas-study-daily-time-v1:"+activeUserId)||"{}");for(let i=0;i<7;i++){const d=new Date();d.setDate(d.getDate()-i);const key=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");ms+=Number(raw[key])||0;}}catch{}
    const hours=Math.floor(ms/3600000),minutes=Math.floor(ms%3600000/60000);
    detail.textContent=hours+"h "+minutes+"m recorded in the last 7 days";
    body.append(total,detail);
  }else if(widget.type==="quote"){
    const quote=document.createElement("p");quote.textContent=["Small steps compound.","Make progress visible.","Focus on the next useful action.","Consistency beats intensity."][new Date().getDate()%4];
    body.append(quote);
  }
  return card;
}
let activeUserId=null, savedLayout=null;
async function load(){
  const {data:{session}}=await supabase.auth.getSession();
  if(!session?.user)return;
  activeUserId=session.user.id;
  const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action:"home_layout_get"}});
  if(error||data?.error){console.warn("Could not load home layout:",data?.error||error?.message);return;}
  savedLayout=data?.layout||null;
  if(savedLayout?.version===1&&Array.isArray(savedLayout.widgets))apply(savedLayout);
}
function getElements(){
  const map={heatmap:document.querySelector("#contribution-card"),stopwatch:document.querySelector(".study-stopwatch"),subjects:document.querySelector("#study-subjects"),tasks:document.querySelector(".task-list-card")};
  document.querySelectorAll(".home-extra-widget").forEach(el=>{map[el.dataset.widgetType]=el;});
  return map;
}
function apply(layout){
  if(!layout||!Array.isArray(layout.widgets))return;
  const map=getElements();
  const enabled=new Set(layout.widgets.map(widget=>widget.type));
  for(const [type,selector] of Object.entries({heatmap:"#contribution-card",stopwatch:".study-stopwatch",subjects:"#study-subjects",tasks:".task-list-card"})){
    const element=document.querySelector(selector);if(element)element.hidden=!enabled.has(type);
  }
  document.querySelectorAll(".home-extra-widget").forEach(element=>{if(!enabled.has(element.dataset.widgetType))element.remove();});
  for(const widget of layout.widgets){
    if(!TYPES[widget.type])continue;
    let el=map[widget.type];
    if(!el&& !TYPES[widget.type].selector){el=makeExtraWidget(widget);document.querySelector("main")?.append(el);map[widget.type]=el;}
    if(!el)continue;
    el.dataset.homeWidgetId=widget.id;
    Object.assign(el.style,{position:"fixed",left:widget.x+"px",top:widget.y+"px",width:widget.w+"px",height:widget.h+"px",right:"auto",bottom:"auto",transform:"none",zIndex:"5",boxSizing:"border-box"});
  }
}
window.CoolanasHomeLayout={types:TYPES,load,getElements,makeExtraWidget,makeWidget:makeExtraWidget,apply,get userId(){return activeUserId;},get layout(){return savedLayout;}};
await load();
