(()=>{
  const icon=document.querySelector('.menu-tooltip-20-anchor[aria-label="Music"]');
  if(!icon||document.getElementById("brown-noise-player"))return;
  const picker=document.createElement("div");
  picker.id="noise-picker";picker.className="noise-picker";picker.hidden=true;
  picker.setAttribute("aria-label","Choose ambient noise");
  picker.innerHTML='<button type="button" data-noise="brown">Brown noise</button><button type="button" data-noise="pink">Pink noise</button><button type="button" data-noise="white">White noise</button>';
  document.body.append(picker);
  const player=document.createElement("section");
  player.id="brown-noise-player";player.className="brown-player";player.hidden=true;
  player.setAttribute("aria-label","Ambient noise player");
  player.innerHTML='<div id="noise-youtube-wrap" class="noise-youtube-wrap" hidden></div><button type="button" class="brown-player-close" id="brown-player-close" aria-label="Close player">×</button>';
  document.body.append(player);
  let youtubeFrame=null;
  const youtubeSources={
    brown:{id:"SyF5Hpwo3WA",start:10,label:"Brown noise"},
    pink:{id:"bIjlfqPDTjY",start:15,label:"Pink noise"},
    white:{id:"HiolzmflGEU",start:0,label:"White noise"}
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
    youtubeFrame.title=sourceInfo.label+" YouTube video";
    youtubeFrame.allow="autoplay; encrypted-media; picture-in-picture";
    youtubeFrame.referrerPolicy="strict-origin-when-cross-origin";
    youtubeFrame.src="https://www.youtube-nocookie.com/embed/"+sourceInfo.id+"?start="+sourceInfo.start+"&autoplay=1&controls=1&playsinline=1";
    wrap.replaceChildren(youtubeFrame);
    player.hidden=false;document.body.classList.add("brown-player-open");
  }
  function positionPicker(){
    const rect=icon.getBoundingClientRect();
    picker.style.left=Math.max(8,Math.min(window.innerWidth-156,rect.left+rect.width/2-72))+"px";
    picker.style.top=Math.max(8,rect.top-150)+"px";
  }
  function closePicker(){picker.classList.remove("is-open");picker.hidden=true;icon.setAttribute("aria-expanded","false");}
  icon.setAttribute("aria-haspopup","true");icon.setAttribute("aria-expanded","false");
  icon.addEventListener("click",event=>{
    event.preventDefault();
    if(!picker.hidden){closePicker();return;}
    positionPicker();picker.hidden=false;picker.classList.remove("is-open");
    void picker.offsetWidth;picker.classList.add("is-open");icon.setAttribute("aria-expanded","true");
  });
  picker.addEventListener("click",event=>{
    const button=event.target.closest("[data-noise]");
    if(!button)return;
    closePicker();startYoutube(button.dataset.noise);
  });
  document.addEventListener("click",event=>{
    if(!picker.hidden&&!picker.contains(event.target)&&!icon.contains(event.target))closePicker();
  });
  window.addEventListener("resize",()=>{if(!picker.hidden)positionPicker();});
  document.getElementById("brown-player-close").addEventListener("click",()=>{
    stopYoutube();player.hidden=true;document.body.classList.remove("brown-player-open");
  });
})();