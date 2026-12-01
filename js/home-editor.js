const SUPABASE_URL="https://nacwftrsdpglzrhasmit.supabase.co";
const SUPABASE_PUBLISHABLE_KEY="sb_publishable_4OLO5cw2lr_l90MECEAG0A_MJY1NQQF";
const {createClient}=await import("https://esm.sh/@supabase/supabase-js@2.119.0");
const supabase=createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
const $=id=>document.getElementById(id);
const iframe=$("home-preview"),stage=$("preview-stage"),overlays=$("widget-overlays"),saveButton=$("save-layout");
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
let layout=null,selected=null,scale=1,drag=null,saving=false,saveAgain=false;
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
function setSaveState(state){saveButton.textContent=state==="saved"?"✓":state==="saving"?"↻":"!";saveButton.dataset.state=state;saveButton.title=state==="saved"?"All changes saved":state==="saving"?"Saving changes…":"Save failed — click to retry";}
async function saveLayout(){if(!layout)return;if(saving){saveAgain=true;return;}saving=true;setSaveState("saving");do{saveAgain=false;const snapshot=JSON.parse(JSON.stringify(layout));try{const result=await call("home_layout_save",{layout:snapshot});if(!saveAgain)layout=normalise(result.layout);setSaveState("saved");}catch(error){setSaveState("error");console.error("Home layout autosave failed:",error);break;}}while(saveAgain);saving=false;}
function normalise(value){return {version:1,widgets:Array.isArray(value?.widgets)?value.widgets.map(w=>({...w})):base.map(w=>({...w}))};}
function stageScale(){scale=stage.clientWidth/1440;iframe.style.left="0px";iframe.style.top="0px";iframe.style.transformOrigin="top left";iframe.style.transform="scale("+scale+")";iframe.style.width="1440px";iframe.style.height="900px";}
function addWidget(type){
 if(layout.widgets.some(w=>w.type===type)){return;}
 const index=layout.widgets.length;
 const dims={heatmap:[110,630],tasks:[320,205],stopwatch:[390,100],subjects:[220,48],notes:[260,190],focus:[230,150],clock:[210,110],calendar:[240,190],weekly:[250,145],quote:[240,130]}[type];
 const x=Math.min(1440-dims[0],180+(index%3)*290),y=Math.min(900-dims[1],150+Math.floor(index/3)*210);layout.widgets.push({id:type+"-"+Date.now().toString(36),type,x,y,w:dims[0],h:dims[1]});
 syncPreview();overlays.replaceChildren();renderLibrary();saveLayout();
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
 if(!doc||!api)return;
 const map=api.getElements();
 for(const widget of layout.widgets){
  let el=map[widget.type];
  if(!el)el=ensureExtraWidget(widget);
  if(!el)continue;
  el.hidden=false;
  el.dataset.editorWidgetId=widget.id;
  for(const [property,value] of Object.entries({position:"fixed",left:widget.x+"px",top:widget.y+"px",width:widget.w+"px",height:widget.h+"px",right:"auto",bottom:"auto",transform:"none",translate:"none",zIndex:"5",boxSizing:"border-box"}))el.style.setProperty(property,value,"important");
 }
}
function getPreviewElement(widget){
 const doc=iframe.contentDocument,api=iframe.contentWindow.CoolanasHomeLayout;
 return api?.getElements()?.[widget.type]||doc?.querySelector('[data-editor-widget-id="'+CSS.escape(widget.id)+'"],[data-widget-id="'+CSS.escape(widget.id)+'"]');
}
function widgetAtTarget(target){
 const element=target?.closest?.("[data-editor-widget-id]");
 if(!element)return null;
 return layout.widgets.find(widget=>widget.id===element.dataset.editorWidgetId)||null;
}
function positionMenu(widget,el){
 const rect=el.getBoundingClientRect(),stageRect=stage.getBoundingClientRect(),frameRect=iframe.getBoundingClientRect();
 const x=frameRect.left-stageRect.left+rect.right*scale;
 const y=frameRect.top-stageRect.top+rect.top*scale;
 const menu=overlays.querySelector(".widget-tools");
 if(menu)Object.assign(menu.style,{left:Math.max(6,Math.min(stage.clientWidth-menu.offsetWidth-6,x-menu.offsetWidth))+"px",top:Math.max(6,y-42)+"px"});
 const grip=overlays.querySelector(".direct-resize-grip");
 if(grip)Object.assign(grip.style,{left:(frameRect.left-stageRect.left+rect.right*scale-11)+"px",top:(frameRect.top-stageRect.top+rect.bottom*scale-11)+"px",right:"auto",bottom:"auto"});
}
function closeWidgetTools(){overlays.replaceChildren();selected=null;}
function showWidgetTools(widget,el){
 overlays.replaceChildren();selected=widget.id;
 const menu=document.createElement("div");menu.className="widget-tools";
 const resize=document.createElement("button");resize.type="button";resize.textContent="Resize";
 const remove=document.createElement("button");remove.type="button";remove.textContent="Delete";
 const grip=document.createElement("span");grip.className="direct-resize-grip";grip.title="Drag to resize";grip.hidden=true;
 resize.addEventListener("click",()=>{const active=grip.hidden;grip.hidden=!active;resize.textContent=active?"Done":"Resize";});
 remove.addEventListener("click",()=>{
  layout.widgets=layout.widgets.filter(item=>item.id!==widget.id);
  if(el.classList.contains("home-extra-widget"))el.remove();else el.hidden=true;
  closeWidgetTools();renderLibrary();saveLayout();
 });
 menu.append(resize,remove);overlays.append(menu,grip);
 positionMenu(widget,el);
 grip.addEventListener("pointerdown",event=>{
  event.preventDefault();event.stopPropagation();
  const startX=event.clientX,startY=event.clientY,startW=widget.w,startH=widget.h;
  grip.setPointerCapture(event.pointerId);
  const move=e=>{
   widget.w=Math.max(widget.type==="heatmap"?80:120,Math.min(1440-widget.x,Math.round(startW+(e.clientX-startX)/scale)));
   widget.h=Math.max(widget.type==="subjects"?40:80,Math.min(900-widget.y,Math.round(startH+(e.clientY-startY)/scale)));
   el.style.setProperty("width",widget.w+"px","important");el.style.setProperty("height",widget.h+"px","important");
   positionMenu(widget,el);
  };
  const finish=()=>{grip.removeEventListener("pointermove",move);grip.removeEventListener("pointerup",finish);grip.removeEventListener("pointercancel",finish);saveLayout();};
  grip.addEventListener("pointermove",move);grip.addEventListener("pointerup",finish,{once:true});grip.addEventListener("pointercancel",finish,{once:true});
 });
}
function installDirectManipulation(){
 const doc=iframe.contentDocument;
 if(!doc||doc.dataset.directWidgetEditing==="true")return;
 doc.dataset.directWidgetEditing="true";
 let lastPress={id:null,time:0};
 doc.addEventListener("pointerdown",event=>{
  const widget=widgetAtTarget(event.target);
  if(!widget||event.button!==0)return;
  const el=getPreviewElement(widget);
  if(!el)return;
  const now=Date.now();
  if(lastPress.id===widget.id&&now-lastPress.time<380){lastPress={id:null,time:0};event.preventDefault();event.stopPropagation();showWidgetTools(widget,el);return;}
  lastPress={id:widget.id,time:now};
  event.preventDefault();
  const startX=event.clientX,startY=event.clientY,startLeft=widget.x,startTop=widget.y;
  let moved=false;
  el.setPointerCapture?.(event.pointerId);
  const move=e=>{
   if(e.pointerId!==event.pointerId)return;
   const dx=e.clientX-startX,dy=e.clientY-startY;
   if(Math.abs(dx)+Math.abs(dy)>2)moved=true;
   if(!moved)return;
   widget.x=Math.max(0,Math.min(1440-widget.w,Math.round(startLeft+dx)));
   widget.y=Math.max(0,Math.min(900-widget.h,Math.round(startTop+dy)));
   el.style.setProperty("left",widget.x+"px","important");
   el.style.setProperty("top",widget.y+"px","important");
  };
  const finish=e=>{
   if(e.pointerId!==event.pointerId)return;
   doc.removeEventListener("pointermove",move);
   doc.removeEventListener("pointerup",finish);
   doc.removeEventListener("pointercancel",finish);
   if(moved)saveLayout();
  };
  doc.addEventListener("pointermove",move);
  doc.addEventListener("pointerup",finish);
  doc.addEventListener("pointercancel",finish);
 },true);
 doc.addEventListener("dblclick",event=>{
  const widget=widgetAtTarget(event.target);
  if(!widget)return;
  event.preventDefault();event.stopPropagation();
  const el=getPreviewElement(widget);
  if(el)showWidgetTools(widget,el);
 },true);
 doc.addEventListener("click",event=>{
  if(!event.target.closest?.("[data-editor-widget-id]"))closeWidgetTools();
 },true);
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
 doc.documentElement.style.overflow="hidden";doc.body.style.pointerEvents="auto";
 doc.querySelector(".site-topbar")?.remove();
 doc.querySelectorAll(".mail-popover,.profile-drawer,.profile-backdrop").forEach(el=>el.remove());
 stageScale();syncPreview();installDirectManipulation();renderLibrary();overlays.replaceChildren();
 window.addEventListener("resize",()=>{stageScale();const widget=layout.widgets.find(item=>item.id===selected);if(widget){const el=getPreviewElement(widget);if(el)positionMenu(widget,el);}});
}
saveButton.addEventListener("click",saveLayout);
$("reset-layout").addEventListener("click",()=>{layout=normalise(null);selected=null;syncPreview();renderLibrary();overlays.replaceChildren();saveLayout();});
iframe.addEventListener("load",()=>{if(layout){stageScale();syncPreview();installDirectManipulation();overlays.replaceChildren();}});
await initialise();
