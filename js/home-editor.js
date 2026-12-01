const SUPABASE_URL="https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const {createClient}=await import("https://esm.sh/@supabase/supabase-js@2.119.0");
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const iframe=$("home-preview"),stage=$("preview-stage"),overlays=$("widget-overlays"),saveButton=$("save-layout"),saveStatus=$("save-status");
const definitions=[
 ["heatmap","Year heatmap","▦"],["tasks","Task list","☷"],["stopwatch","Stopwatch","◷"],["subjects","Subjects","●"],
 ["notes","Quick notes","✎"],["focus","Focus countdown","◴"],["clock","Live clock","◉"],["calendar","Mini calendar","▣"],["weekly","Weekly study","▥"],["quote","Daily thought","✦"]
];
const base=[
 {id:"heatmap",type:"heatmap",x:20,y:205,w:110,h:630},
 {id:"stopwatch",type:"stopwatch",x:542,y:484,w:390,h:100},
 {id:"subjects",type:"subjects",x:635,y:575,w:220,h:48},
 {id:"tasks",type:"tasks",x:1120,y:420,w:320,h:205}
];
let layout=null,selected=null,scale=1,drag=null,saving=false,dirty=false,revision=0;
const call=async(action,payload={})=>{const {data,error}=await supabase.functions.invoke("coolanas-files-b2",{body:{action,...payload}});
 if(error){
  let serverMessage="";
  try {
   const response=error.context;
   if(response&&typeof response.clone==="function"){
    const detail=await response.clone().json();
    serverMessage=detail?.error||detail?.message||"";
   }
  } catch {}
  throw new Error(serverMessage||error.message||"The storage request failed.");
 }
 if(data?.error)throw new Error(data.error);
 return data;};
function setSaveState(state){saveButton.dataset.state=state;saveButton.disabled=state==="saving";saveButton.textContent=state==="saved"?"✓":state==="saving"?"":state==="error"?"Retry save":"Save changes";saveButton.title=state==="saved"?"All changes saved":state==="saving"?"Saving changes…":state==="error"?"Save failed — click to retry":"Save your home layout";if(saveStatus){saveStatus.textContent=state==="saved"?"All changes saved":state==="saving"?"Saving…":state==="error"?"Could not save":"Unsaved changes";saveStatus.dataset.state=state;}}
function markDirty(){dirty=true;revision++;setSaveState("unsaved");}
async function saveLayout(){if(!layout||saving||!dirty)return;saving=true;const savedRevision=revision;const snapshot=JSON.parse(JSON.stringify(layout));setSaveState("saving");saveButton.classList.remove("save-success");try{const result=await call("home_layout_save",{layout:snapshot});if(revision===savedRevision){layout=normalise(result.layout);dirty=false;setSaveState("saved");saveButton.classList.remove("save-success");void saveButton.offsetWidth;saveButton.classList.add("save-success");}else{setSaveState("unsaved");}}catch(error){setSaveState("error");console.error("Home layout save failed:",error);}finally{saving=false;if(dirty&&revision===savedRevision)setSaveState("unsaved");}}
function normalise(value){return {version:1,widgets:Array.isArray(value?.widgets)?value.widgets.map(w=>({...w})):base.map(w=>({...w}))};}
function stageScale(){scale=stage.clientWidth/1440;iframe.style.left="0px";iframe.style.top="0px";iframe.style.transformOrigin="top left";iframe.style.transform="scale("+scale+")";iframe.style.width="1440px";iframe.style.height="900px";}
function addWidget(type){
 if(layout.widgets.some(w=>w.type===type)){return;}
 const index=layout.widgets.length;
 const dims={heatmap:[110,630],tasks:[320,205],stopwatch:[390,100],subjects:[220,48],notes:[260,190],focus:[230,150],clock:[210,110],calendar:[240,190],weekly:[250,145],quote:[240,130]}[type];
 const x=Math.min(1440-dims[0],180+(index%3)*290),y=Math.min(900-dims[1],150+Math.floor(index/3)*210);layout.widgets.push({id:type+"-"+Date.now().toString(36),type,x,y,w:dims[0],h:dims[1]});
 syncPreview();renderOverlays();renderLibrary();markDirty();
}
function renderLibrary(){
 const root=$("widget-options");root.replaceChildren();
 for(const [type,name,icon] of definitions){
  const button=document.createElement("button");button.type="button";button.className="widget-option";
  button.disabled=layout.widgets.some(w=>w.type===type);
  const glyph=document.createElement("span");glyph.textContent=icon;
  const label=document.createElement("span");label.textContent=name;
  const plus=document.createElement("span");plus.className="plus";plus.textContent=button.disabled?"✓":"+";
  button.append(glyph,label,plus);button.addEventListener("click",()=>addWidget(type));root.append(button);
 }
}
function ensureExtraWidget(widget){
 const doc=iframe.contentDocument,api=iframe.contentWindow.CoolanasHomeLayout;
 if(!doc||!api)return;
 const existing=doc.querySelector('[data-widget-id="'+CSS.escape(widget.id)+'"]');
 if(existing)return existing;
 const el=api.makeWidget?api.makeWidget(widget):null;
 if(el){el.dataset.widgetId=widget.id;doc.querySelector("main")?.append(el);}
 return el;
}
function syncPreview(){
 const doc=iframe.contentDocument,api=iframe.contentWindow.CoolanasHomeLayout;
 if(!doc||!api||!layout)return;
 const map=api.getElements();
 const activeByType=new Map(layout.widgets.map(widget=>[widget.type,widget]));
 // Hide built-in dashboard widgets that are not part of the editor's current layout.
 for(const [type,el] of Object.entries(map)){
  if(!el||el.classList.contains("home-extra-widget"))continue;
  if(!activeByType.has(type))el.hidden=true;
 }
 // Remove generated widgets that are no longer in the current layout. The dashboard
 // itself may have rendered them from the previously saved layout before the editor loaded.
 const activeIds=new Set(layout.widgets.map(widget=>widget.id));
 doc.querySelectorAll(".home-extra-widget").forEach(el=>{
  const id=el.dataset.homeWidgetId||el.dataset.widgetId||el.dataset.editorWidgetId;
  if(id&&!activeIds.has(id))el.remove();
 });
 for(const widget of layout.widgets){
  let el=map[widget.type];
  if(!el)el=ensureExtraWidget(widget);
  if(!el)continue;
  el.hidden=false;
  el.dataset.editorWidgetId=widget.id;
  el.dataset.homeWidgetId=widget.id;
  for(const [property,value] of Object.entries({position:"fixed",left:widget.x+"px",top:widget.y+"px",width:widget.w+"px",height:widget.h+"px",right:"auto",bottom:"auto",transform:"none",translate:"none",zIndex:"5",boxSizing:"border-box"}))el.style.setProperty(property,value,"important");
 }
}
function getPreviewElement(widget){
 const doc=iframe.contentDocument,api=iframe.contentWindow.CoolanasHomeLayout;
 return api?.getElements()?.[widget.type]||doc?.querySelector('[data-editor-widget-id="'+CSS.escape(widget.id)+'"],[data-widget-id="'+CSS.escape(widget.id)+'"]');
}
function placeOutline(box,el){
 const stageRect=stage.getBoundingClientRect(),frameRect=iframe.getBoundingClientRect(),rect=el.getBoundingClientRect();
 Object.assign(box.style,{
  left:(frameRect.left-stageRect.left+rect.left*scale)+"px",
  top:(frameRect.top-stageRect.top+rect.top*scale)+"px",
  width:(rect.width*scale)+"px",
  height:(rect.height*scale)+"px"
 });
}
function renderOverlays(){
 overlays.replaceChildren();
 for(const widget of layout.widgets){
  const el=getPreviewElement(widget);
  if(!el)continue;
  const box=document.createElement("div");
  box.className="widget-outline"+(selected===widget.id?" selected":"");
  box.dataset.id=widget.id;
  box.dataset.label=definitions.find(x=>x[0]===widget.type)?.[1]||"Widget";
  placeOutline(box,el);
  box.addEventListener("pointerdown",event=>beginDrag(event,widget,"move",box,el));
  const remove=document.createElement("button");
  remove.type="button";remove.className="remove-widget";remove.textContent="×";
  remove.setAttribute("aria-label","Remove widget");
  remove.addEventListener("pointerdown",event=>event.stopPropagation());
  remove.addEventListener("click",event=>{
   event.stopPropagation();
   layout.widgets=layout.widgets.filter(item=>item.id!==widget.id);
   if(el.classList.contains("home-extra-widget"))el.remove();else el.hidden=true;
   selected=null;syncPreview();renderOverlays();renderLibrary();markDirty();
  });
  const grip=document.createElement("span");
  grip.className="resize-grip";
  grip.addEventListener("pointerdown",event=>beginDrag(event,widget,"resize",box,el));
  box.append(remove,grip);
  overlays.append(box);
 }
}
function beginDrag(event,widget,mode,box,previewWidget){
 if(event.button!==0||drag)return;
 event.preventDefault();event.stopPropagation();
 selected=widget.id;
 box.classList.add("selected");
 const rect=previewWidget.getBoundingClientRect();
 const start={x:widget.x,y:widget.y,w:widget.w,h:widget.h};
 drag={id:widget.id,mode,pointerId:event.pointerId,startX:event.clientX,startY:event.clientY,initial:start};
 try{box.setPointerCapture(event.pointerId);}catch{}
 const move=e=>{
  if(!drag||e.pointerId!==drag.pointerId)return;
  const dx=(e.clientX-drag.startX)/scale,dy=(e.clientY-drag.startY)/scale;
  if(mode==="move"){
   widget.x=Math.max(0,Math.min(1440-widget.w,Math.round(start.x+dx)));
   widget.y=Math.max(0,Math.min(900-widget.h,Math.round(start.y+dy)));
  }else{
   widget.w=Math.max(widget.type==="heatmap"?80:120,Math.min(1440-widget.x,Math.round(start.w+dx)));
   widget.h=Math.max(widget.type==="subjects"?40:80,Math.min(900-widget.y,Math.round(start.h+dy)));
  }
  previewWidget.hidden=false;
  for(const [property,value] of Object.entries({
   position:"fixed",left:widget.x+"px",top:widget.y+"px",
   right:"auto",bottom:"auto",width:widget.w+"px",height:widget.h+"px",
   transform:"none",translate:"none",boxSizing:"border-box"
  }))previewWidget.style.setProperty(property,value,"important");
  placeOutline(box,previewWidget);
 };
 const finish=e=>{
  if(!drag||e.pointerId!==drag.pointerId)return;
  drag=null;
  window.removeEventListener("pointermove",move);
  window.removeEventListener("pointerup",finish);
  window.removeEventListener("pointercancel",finish);
  renderOverlays();
  markDirty();
 };
 window.addEventListener("pointermove",move);
 window.addEventListener("pointerup",finish);
 window.addEventListener("pointercancel",finish);
}
async function initialise(){
 const {data:{session}}=await supabase.auth.getSession();
 if(!session?.user){location.replace("/index.html");return;}
 try{const result=await call("home_layout_get");layout=normalise(result.layout);setSaveState("saved");}
 catch(error){layout=normalise(null);setSaveState("error");console.error("Could not load Home layout:",error);}
 await new Promise((resolve,reject)=>{if(iframe.contentDocument?.readyState==="complete")resolve();else{iframe.addEventListener("load",resolve,{once:true});iframe.addEventListener("error",reject,{once:true});}});
 for(let attempt=0;attempt<100&&!iframe.contentWindow.CoolanasHomeLayout;attempt++)
  await new Promise(resolve=>setTimeout(resolve,100));
 const doc=iframe.contentDocument;
 if(!doc||!iframe.contentWindow.CoolanasHomeLayout){setSaveState("error");return;}
 doc.documentElement.style.overflow="hidden";doc.body.style.pointerEvents="none";
 doc.querySelector(".site-topbar")?.remove();
 doc.querySelectorAll(".mail-popover,.profile-drawer,.profile-backdrop").forEach(el=>el.remove());
 stageScale();syncPreview();renderLibrary();renderOverlays();
 window.addEventListener("resize",()=>{stageScale();renderOverlays();});
}
saveButton.addEventListener("click",saveLayout);
$("reset-layout").addEventListener("click",()=>{layout=normalise(null);selected=null;syncPreview();renderLibrary();renderOverlays();markDirty();});
iframe.addEventListener("load",()=>{if(layout){stageScale();syncPreview();renderOverlays();}});
await initialise();
