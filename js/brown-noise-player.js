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
  player.innerHTML='<div class="brown-player-title"><strong id="noise-player-title">Brown noise</strong><span id="brown-player-status">Starting…</span></div><div id="noise-youtube-wrap" class="noise-youtube-wrap" hidden></div><div class="brown-player-controls"><button type="button" class="brown-player-toggle" id="brown-player-toggle" aria-label="Pause noise">Ⅱ</button></div><label class="brown-player-volume"><span>Volume</span><input id="brown-player-volume" type="range" min="0" max="1" step="0.01" value="0.35" aria-label="Noise volume"></label><button type="button" class="brown-player-close" id="brown-player-close" aria-label="Close player">×</button>';
  document.body.append(player);
  let context=null,source=null,gain=null,playing=false,currentNoise="brown",youtubeFrame=null;
  const status=document.getElementById("brown-player-status"),toggle=document.getElementById("brown-player-toggle"),volume=document.getElementById("brown-player-volume"),title=document.getElementById("noise-player-title");
  function makeBuffer(type){
    const rate=context.sampleRate,length=rate*5,buffer=context.createBuffer(1,length,rate),data=buffer.getChannelData(0);
    if(type==="white"){for(let i=0;i<length;i++)data[i]=Math.random()*2-1;}
    else if(type==="pink"){
      let b0=0,b1=0,b2=0,b3=0,b4=0,b5=0,b6=0;
      for(let i=0;i<length;i++){const white=Math.random()*2-1;b0=.99886*b0+white*.0555179;b1=.99332*b1+white*.0750759;b2=.969*b2+white*.153852;b3=.8665*b3+white*.3104856;b4=.55*b4+white*.5329522;b5=-.7616*b5-white*.016898;data[i]=(b0+b1+b2+b3+b4+b5+b6+white*.5362)*.11;b6=white*.115926;}
    }else{
      let last=0;
      for(let i=0;i<length;i++){const white=Math.random()*2-1;last=(last+.02*white)/1.02;data[i]=last*3.5;}
    }
    return buffer;
  }
  function stopSource(){if(source){try{source.stop()}catch{}source.disconnect();source=null;}playing=false;}
  function youtubeCommand(func,args=[]){if(youtubeFrame?.contentWindow)youtubeFrame.contentWindow.postMessage(JSON.stringify({event:"command",func,args}),"*");}
  function stopYoutube(){const wrap=document.getElementById("noise-youtube-wrap");if(youtubeFrame){youtubeFrame.src="about:blank";youtubeFrame.remove();youtubeFrame=null;}wrap.hidden=true;}
  const youtubeSources={
    brown:{id:"SyF5Hpwo3WA",start:10,label:"Brown noise"},
    pink:{id:"bIjlfqPDTjY",start:15,label:"Pink noise"},
    white:{id:"HiolzmflGEU",start:0,label:"White noise"}
  };
  function startYoutube(type){
    stopSource();if(context&&context.state==="running")context.suspend();
    const wrap=document.getElementById("noise-youtube-wrap");wrap.hidden=false;
    if(youtubeFrame){youtubeFrame.remove();youtubeFrame=null;}
    const sourceInfo=youtubeSources[type];
    youtubeFrame=document.createElement("iframe");
    youtubeFrame.title=sourceInfo.label+" YouTube video";
    youtubeFrame.allow="autoplay; encrypted-media; picture-in-picture";
    youtubeFrame.referrerPolicy="strict-origin-when-cross-origin";
    youtubeFrame.src="https://www.youtube-nocookie.com/embed/"+sourceInfo.id+"?start="+sourceInfo.start+"&autoplay=1&controls=1&playsinline=1&enablejsapi=1";
    wrap.replaceChildren(youtubeFrame);
    title.textContent=sourceInfo.label;playing=true;
    toggle.textContent="Ⅱ";toggle.setAttribute("aria-label","Pause "+sourceInfo.label.toLowerCase());
    status.textContent="Playing from YouTube";
  }
  async function play(type){
    currentNoise=type;
    if(youtubeSources[type]){startYoutube(type);player.hidden=false;document.body.classList.add("brown-player-open");return;}
    stopYoutube();
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx){status.textContent="Audio isn't supported in this browser";return;}
    if(!context){context=new AudioCtx();gain=context.createGain();gain.gain.value=Number(volume.value);gain.connect(context.destination);}
    await context.resume();stopSource();
    source=context.createBufferSource();source.buffer=makeBuffer(type);source.loop=true;source.connect(gain);source.start();
    title.textContent=type[0].toUpperCase()+type.slice(1)+" noise";
    playing=true;toggle.textContent="Ⅱ";toggle.setAttribute("aria-label","Pause noise");status.textContent="Playing continuously";
    player.hidden=false;document.body.classList.add("brown-player-open");
  }
  async function pause(){if(youtubeFrame){youtubeCommand("pauseVideo");}else if(context&&context.state==="running"){await context.suspend();}playing=false;toggle.textContent="▶";toggle.setAttribute("aria-label","Play noise");status.textContent="Paused";}
  function positionPicker(){
    const rect=icon.getBoundingClientRect();
    picker.style.left=Math.max(8,Math.min(window.innerWidth-156,rect.left+rect.width/2-72))+"px";
    picker.style.top=Math.max(8,rect.top-150)+"px";
  }
  function closePicker(){picker.classList.remove("is-open");picker.hidden=true;icon.setAttribute("aria-expanded","false");}
  icon.setAttribute("aria-haspopup","true");icon.setAttribute("aria-expanded","false");
  icon.addEventListener("click",event=>{event.preventDefault();if(!picker.hidden){closePicker();return;}positionPicker();picker.hidden=false;picker.classList.remove("is-open");void picker.offsetWidth;picker.classList.add("is-open");icon.setAttribute("aria-expanded","true");});
  picker.addEventListener("click",async event=>{const button=event.target.closest("[data-noise]");if(!button)return;closePicker();try{await play(button.dataset.noise)}catch{status.textContent="Couldn't start audio";}});
  document.addEventListener("click",event=>{if(!picker.hidden&&!picker.contains(event.target)&&!icon.contains(event.target))closePicker();});
  window.addEventListener("resize",()=>{if(!picker.hidden)positionPicker();});
  toggle.addEventListener("click",async()=>{try{if(playing)await pause();else await play(currentNoise)}catch{status.textContent="Couldn't start audio";}});
  volume.addEventListener("input",()=>{if(youtubeFrame)youtubeCommand("setVolume",[Math.round(Number(volume.value)*100)]);else if(gain)gain.gain.setTargetAtTime(Number(volume.value),context.currentTime,.02);});
  document.getElementById("brown-player-close").addEventListener("click",()=>{stopSource();stopYoutube();if(context)context.suspend();player.hidden=true;document.body.classList.remove("brown-player-open");});
})();