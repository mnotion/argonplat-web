(()=>{
  const icon=document.querySelector('.menu-tooltip-20-anchor[aria-label="Music"]');
  if(!icon||document.getElementById("brown-noise-player"))return;
  const player=document.createElement("section");
  player.id="brown-noise-player";player.className="brown-player";player.hidden=true;
  player.setAttribute("aria-label","Brown noise player");
  player.innerHTML='<div class="brown-player-title"><strong>Brown noise</strong><span id="brown-player-status">Starting…</span></div><div class="brown-player-controls"><button type="button" class="brown-player-toggle" id="brown-player-toggle" aria-label="Pause brown noise">Ⅱ</button></div><label class="brown-player-volume"><span>Volume</span><input id="brown-player-volume" type="range" min="0" max="1" step="0.01" value="0.35" aria-label="Brown noise volume"></label><button type="button" class="brown-player-close" id="brown-player-close" aria-label="Close player">×</button>';
  document.body.append(player);
  let context=null,source=null,gain=null,playing=false;
  const status=document.getElementById("brown-player-status"),toggle=document.getElementById("brown-player-toggle"),volume=document.getElementById("brown-player-volume");
  function stop(){if(source){try{source.stop()}catch{}source.disconnect();source=null;}playing=false;}
  async function start(){
    const AudioCtx=window.AudioContext||window.webkitAudioContext;
    if(!AudioCtx){status.textContent="Audio isn't supported in this browser";return;}
    if(!context){context=new AudioCtx();gain=context.createGain();gain.gain.value=Number(volume.value);gain.connect(context.destination);}
    await context.resume();
    if(!source){
      const rate=context.sampleRate,length=rate*5,buffer=context.createBuffer(1,length,rate),data=buffer.getChannelData(0);
      let last=0;
      for(let i=0;i<length;i++){const white=Math.random()*2-1;last=(last+0.02*white)/1.02;data[i]=last*3.5;}
      source=context.createBufferSource();source.buffer=buffer;source.loop=true;source.connect(gain);source.start();
    }
    playing=true;toggle.textContent="Ⅱ";toggle.setAttribute("aria-label","Pause brown noise");status.textContent="Playing continuously";
  }
  async function pause(){if(context&&context.state==="running")await context.suspend();playing=false;toggle.textContent="▶";toggle.setAttribute("aria-label","Play brown noise");status.textContent="Paused";}
  icon.addEventListener("click",async()=>{player.hidden=false;document.body.classList.add("brown-player-open");try{await start()}catch{status.textContent="Couldn't start audio";}});
  toggle.addEventListener("click",async()=>{try{if(playing)await pause();else await start()}catch{status.textContent="Couldn't start audio";}});
  volume.addEventListener("input",()=>{if(gain)gain.gain.setTargetAtTime(Number(volume.value),context.currentTime,0.02);});
  document.getElementById("brown-player-close").addEventListener("click",()=>{stop();if(context)context.suspend();player.hidden=true;document.body.classList.remove("brown-player-open");});
})();