'use strict';
// Keep uncompressed samples in memory until the user stops. Resample once,
// after releasing the mic. PCM16 at 16 kHz is 576 KB for the 18 second limit.
const YearlineDictation=(()=>{
  const seconds=18,rate=16000;
  function supported(){
    return location.protocol!=='file:'&&window.isSecureContext&&navigator.onLine&&
      !!(navigator.mediaDevices?.getUserMedia&&window.AudioContext&&window.AudioWorkletNode&&window.OfflineAudioContext);
  }
  async function pcm16(chunks,count,frequency){
    const offline=new OfflineAudioContext(1,Math.min(rate*seconds,Math.round(count*rate/frequency)),rate);
    const buffer=offline.createBuffer(1,count,frequency);
    let offset=0;
    for(const part of chunks){buffer.copyToChannel(part,0,offset);offset+=part.length}
    const input=offline.createBufferSource();
    input.buffer=buffer;
    input.connect(offline.destination);
    input.start();
    const samples=(await offline.startRendering()).getChannelData(0);
    const bytes=new Uint8Array(samples.length*2);
    const view=new DataView(bytes.buffer);
    for(let i=0;i<samples.length;i++)view.setInt16(i*2,Math.round(Math.max(-1,Math.min(1,samples[i]))*32767),true);
    let binary='';
    for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
    return btoa(binary);
  }
  function create(lang,{progress,done}){
    let context,stream,worklet,source,timeout,phase='ready',count=0,voiced=0;
    const chunks=[],aborter=new AbortController();
    function release(){
      clearTimeout(timeout);
      if(worklet){worklet.port.onmessage=null;worklet.port.close();worklet.disconnect()}
      source?.disconnect();
      stream?.getTracks().forEach(t=>t.stop());
      context?.close().catch(()=>{});
      worklet=source=stream=context=null;
    }
    function abort(){
      phase='cancelled';aborter.abort();release();chunks.length=0;
    }
    function finish(result){
      if(phase==='cancelled')return;
      abort();
      done(result);
    }
    async function stop(){
      if(phase!=='recording'){finish({error:'cancelled'});return}
      phase='transcribing';
      const frequency=context.sampleRate;
      release();
      if(count<frequency*.3||voiced<2){finish({error:'silence'});return}
      progress('transcribing');
      try{
        const pcm=await pcm16(chunks,count,frequency);
        chunks.length=0;
        if(phase==='cancelled')return;
        timeout=setTimeout(()=>aborter.abort(),24500);
        const res=await fetch('/api/transcribe',{method:'POST',headers:{'Content-Type':'application/json','X-Yearline':'stt'},
          body:JSON.stringify({lang,pcm}),signal:aborter.signal,redirect:'error',cache:'no-store'});
        if(!res.ok){finish({error:res.status===429?'limit':res.status===422?'silence':'service'});return}
        const data=await res.json();
        finish(typeof data.text==='string'&&data.text.trim()?data:{error:'silence'});
      }catch{finish({error:'service'})}
    }
    async function start(){
      if(phase!=='ready')return;
      phase='permission';
      progress(phase);
      try{
        context=new AudioContext();
        const [mic]=await Promise.all([
          navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false}).then(value=>{
            if(phase==='cancelled')value.getTracks().forEach(t=>t.stop());
            else stream=value;
            return value;
          }),
          context.resume(),context.audioWorklet.addModule('js/microphone.js')
        ]);
        if(phase==='cancelled')return;
        source=context.createMediaStreamSource(mic);
        worklet=new AudioWorkletNode(context,'yearline-microphone',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'});
        worklet.port.onmessage=({data})=>{
          if(phase!=='recording')return;
          chunks.push(data);count+=data.length;
          let sum=0;
          for(const v of data)sum+=v*v;
          const rms=Math.sqrt(sum/data.length);
          if(rms>.003)voiced++;
          const time=count/context.sampleRate;
          progress('recording',Math.max(0,Math.ceil(seconds-time)),Math.min(1,rms*13));
          if(time>=seconds)stop();
        };
        worklet.onprocessorerror=()=>finish({error:'device'});
        for(const track of mic.getTracks())track.onended=()=>finish({error:'device'});
        source.connect(worklet);
        worklet.connect(context.destination);
        phase='recording';progress(phase,seconds,0);
        timeout=setTimeout(stop,seconds*1000);
      }catch(e){finish({error:e.name==='NotAllowedError'?'permission':'device'})}
    }
    return {start,stop,abort};
  }
  return {supported,create};
})();
