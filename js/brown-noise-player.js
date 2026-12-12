(()=>{
  const icon=document.querySelector('.menu-tooltip-20-anchor[aria-label="Music"]');
  if(!icon||document.getElementById("brown-noise-player"))return;
  const picker=document.createElement("div");
  picker.id="noise-picker";picker.className="noise-picker";picker.hidden=true;
  picker.setAttribute("aria-label","Choose ambient sounds");
  picker.innerHTML='<div class="noise-picker-heading nature-heading">Nature</div><div class="noise-picker-heading">Noise</div><button type="button" data-sound="forest">🌲 Forest</button><button type="button" data-sound="rain">🌧️ Rain</button><button type="button" data-sound="river">🏞️ River</button><button type="button" data-sound="fire">🔥 Fire</button><button type="button" data-sound="brown">🟤 Brown noise</button><button type="button" data-sound="pink">🌸 Pink noise</button><button type="button" data-sound="white">⚪ White noise</button>';
  document.body.append(picker);
  const player=document.createElement("section");
  player.id="brown-noise-player";player.className="brown-player";player.hidden=true;
  player.setAttribute("aria-label","Ambient sound player");
  player.innerHTML='<div id="noise-youtube-wrap" class="noise-youtube-wrap" hidden></div><button type="button" class="brown-player-close" id="brown-player-close" aria-label="Close player">×</button>';
  document.body.append(player);
  let youtubeFrame=null;
  const youtubeSources={
    brown:{id:"SyF5Hpwo3WA",start:10,label:"Brown noise"},
    pink:{id:"bIjlfqPDTjY",start:15,label:"Pink noise"},
    white:{id:"HiolzmflGEU",start:0,label:"White noise"},
    forest:{id:"29XymHesxa0",start:0,label:"Forest"},
    rain:{id:"8plwv25NYRo",start:0,label:"Rain"},
    river:{id:"IvjMgVS6kng",start:0,label:"River"},
    fire:{id:"mSX3OyW9Rao",start:0,label:"Fire"}
  };
  function stopYoutube(){
    const wrap=document.getElementById("noise-youtube-wrap");
    if(youtubeFrame){youtubeFrame.src="about:blank";youtubeFrame.remove();youtubeFrame=null;}
    wrap.hidden=true;
  }
  function startYoutube(type){
    const wrap=document.getElementById("noise-youtube-wrap");
    stopYoutube();wrap.hidden=false;
    const sourceInfo=youtubeSources[type];
    youtubeFrame=document.createElement("iframe");
    youtubeFrame.title=sourceInfo.label+" sound video";
    youtubeFrame.allow="autoplay; encrypted-media; picture-in-picture";
    youtubeFrame.referrerPolicy="strict-origin-when-cross-origin";
    youtubeFrame.src="https://www.youtube-nocookie.com/embed/"+sourceInfo.id+"?start="+sourceInfo.start+"&autoplay=1&controls=1&playsinline=1";
    wrap.replaceChildren(youtubeFrame);
    player.hidden=false;document.body.classList.add("brown-player-open");
  }
  function positionPicker(){
    const rect=icon.getBoundingClientRect();
    const width=Math.min(300,window.innerWidth-24);
    picker.style.width=width+"px";
    picker.style.left=Math.max(12,Math.min(window.innerWidth-width-12,rect.right-width))+"px";
    picker.style.top="12px";
    picker.style.maxHeight="calc(100vh - 24px)";
    const wasHidden=picker.hidden;
    picker.hidden=false;
    picker.style.visibility="hidden";
    const menuHeight=picker.getBoundingClientRect().height;
    picker.style.top=Math.max(12,rect.top-menuHeight-12)+"px";
    picker.style.visibility="";
    if(wasHidden)picker.hidden=true;
  }
  function closePicker(){
    if(picker.hidden||picker.classList.contains("is-closing"))return;
    picker.classList.remove("is-open");
    picker.classList.add("is-closing");
    icon.setAttribute("aria-expanded","false");
    window.setTimeout(()=>{
      if(picker.classList.contains("is-closing")){
        picker.hidden=true;
        picker.classList.remove("is-closing");
      }
    },220);
  }
  picker.addEventListener("animationend",event=>{
    if(event.target!==picker||event.animationName!=="noise-picker-close")return;
    picker.hidden=true;
    picker.classList.remove("is-closing");
  });
  icon.setAttribute("aria-haspopup","true");icon.setAttribute("aria-expanded","false");
  icon.addEventListener("click",event=>{
    event.preventDefault();
    if(!picker.hidden){closePicker();return;}
    picker.classList.remove("is-closing");positionPicker();picker.hidden=false;picker.classList.remove("is-open");
    void picker.offsetWidth;picker.classList.add("is-open");icon.setAttribute("aria-expanded","true");
  });
  picker.addEventListener("click",event=>{
    const button=event.target.closest("[data-sound]");
    if(!button)return;
    closePicker();startYoutube(button.dataset.sound);
  });
  document.addEventListener("pointerdown",event=>{
    if(!picker.hidden&&!picker.contains(event.target)&&!icon.contains(event.target))closePicker();
  },true);
  document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!picker.hidden)closePicker();});
  window.addEventListener("resize",()=>{if(!picker.hidden)positionPicker();});
  document.getElementById("brown-player-close").addEventListener("click",()=>{
    stopYoutube();player.hidden=true;document.body.classList.remove("brown-player-open");
  });
})();