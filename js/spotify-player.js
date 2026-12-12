const $=id=>document.getElementById(id);
const drawer=$("spotify-playlist-drawer"),list=$("spotify-playlist-list"),wrap=$("spotify-embed-wrap");
let account="guest";
try{const a=JSON.parse(localStorage.getItem("sb-nacwftrsdpglzrhasmit-auth-token")||"null");account=(a?.currentSession||a?.session||a)?.user?.id||"guest";}catch{}
const storageKey="coolanas-spotify-embeds-v1:"+account;
const read=()=>{try{const x=JSON.parse(localStorage.getItem(storageKey)||"[]");return Array.isArray(x)?x:[]}catch{return[]}};
let saved=read(),activeId=saved[0]?.id||null;
const status=(message)=>{const el=$("spotify-embed-subtitle");if(el)el.textContent=message||"Choose a playlist";};
function parseSpotifyLink(raw){
  let u;try{u=new URL(raw.trim())}catch{throw Error("Paste a valid Spotify link.");}
  if(!["open.spotify.com","www.open.spotify.com"].includes(u.hostname))throw Error("Use a link from open.spotify.com.");
  const parts=u.pathname.split("/").filter(Boolean);
  if(parts[0]==="embed")parts.shift();
  if(parts[0]==="intl-en"||parts[0]==="intl-de"||parts[0]==="intl-es")parts.shift();
  const type=parts[0],id=parts[1];
  if(!["playlist","album","track"].includes(type)||!id||!/^[A-Za-z0-9]+$/.test(id))throw Error("That link must be a Spotify playlist, album or track.");
  return {id,type,uri:"https://open.spotify.com/"+type+"/"+id,title:type[0].toUpperCase()+type.slice(1)};
}
function persist(){localStorage.setItem(storageKey,JSON.stringify(saved));}
function select(item){
  activeId=item.id;wrap.replaceChildren();
  const frame=document.createElement("iframe");
  frame.title="Spotify "+item.type+" player";
  frame.src="https://open.spotify.com/embed/"+item.type+"/"+encodeURIComponent(item.id)+"?utm_source=generator&theme=0";
  frame.allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
  frame.loading="lazy";frame.referrerPolicy="strict-origin-when-cross-origin";
  wrap.append(frame);
  $("spotify-embed-title").textContent=item.name||item.title||"Spotify";
  status("Embedded from Spotify");
  renderList();
}
function renderList(){
  list.replaceChildren();
  if(!saved.length){const p=document.createElement("p");p.className="spotify-muted";p.textContent="No saved links yet. Paste a Spotify link above.";list.append(p);return;}
  for(const item of saved){
    const row=document.createElement("div");row.className="spotify-saved-item";
    const choose=document.createElement("button");choose.type="button";choose.className="spotify-playlist-item"+(item.id===activeId?" active":"");
    const mark=document.createElement("span");mark.className="spotify-saved-icon";mark.textContent=item.type==="playlist"?"♫":item.type==="album"?"▤":"♪";
    const copy=document.createElement("span"),name=document.createElement("strong"),kind=document.createElement("small");
    name.textContent=item.name||item.title;kind.textContent=item.type[0].toUpperCase()+item.type.slice(1);
    copy.append(name,kind);choose.append(mark,copy);choose.addEventListener("click",()=>select(item));
    const remove=document.createElement("button");remove.type="button";remove.className="spotify-remove-link";remove.textContent="×";remove.setAttribute("aria-label","Remove "+(item.name||item.title));remove.addEventListener("click",()=>{saved=saved.filter(x=>x.id!==item.id);persist();if(activeId===item.id){activeId=null;wrap.replaceChildren();$("spotify-embed-title").textContent="Spotify";status("Choose a playlist");}renderList();});
    row.append(choose,remove);list.append(row);
  }
}
function openDrawer(open){drawer.hidden=!open;drawer.classList.toggle("open",open);drawer.setAttribute("aria-hidden",String(!open));if(open)$("spotify-playlist-url").focus();}
$("spotify-login-button").addEventListener("click",()=>{window.open("https://accounts.spotify.com/login","_blank","noopener,noreferrer");status("Sign in to Spotify in the new tab, then return and select I've logged in.");});
$("spotify-refresh-button").addEventListener("click",()=>{
  const active=saved.find(x=>x.id===activeId);
  if(active){select(active);status("Spotify embed reloaded. If it still shows previews, check that Spotify is signed in in this browser.");}
  else status("Add or select a Spotify link first.");
});
$("spotify-playlists-toggle").addEventListener("click",()=>openDrawer(drawer.hidden));
$("spotify-playlist-close").addEventListener("click",()=>openDrawer(false));
$("spotify-add-form").addEventListener("submit",event=>{
  event.preventDefault();
  const input=$("spotify-playlist-url");
  try{
    const parsed=parseSpotifyLink(input.value);
    const existing=saved.find(x=>x.id===parsed.id&&x.type===parsed.type);
    if(existing){select(existing);input.value="";return;}
    const item={...parsed,name:parsed.title+" "+parsed.id.slice(0,6)};
    saved.unshift(item);persist();input.value="";select(item);
  }catch(error){status(error.message);}
});
document.querySelector('.menu-tooltip-20-anchor[aria-label="Listen to your music"]')?.addEventListener("click",event=>{event.preventDefault();openDrawer(true);});
renderList();
if(activeId){const active=saved.find(x=>x.id===activeId);if(active)select(active);}
