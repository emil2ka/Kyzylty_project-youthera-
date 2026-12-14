'use strict';
// The worklet delivers 40 ms mono blocks. A call owns one audio context and
// one microphone stream. Only an utterance and its short lead-in leave it.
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

  function create(lang,{progress,done,continuous=false}){
    let context,stream,worklet,source,timer,phase='ready',count=0,voiced=0;
    let floor=.002,burst=0,gap=0,skip=0,canInterrupt=false;
    let playback,playID=0,startAt=0,transcription,overlap=false;
    const chunks=[],lead=[],aborter=new AbortController();
    function stopPlayer(){
      ++playID;
      if(!playback)return;
      playback.onended=null;playback.stop();playback.disconnect();playback=null;
    }
    function reset(){
      clearTimeout(timer);
      transcription?.abort();transcription=null;
      overlap=false;
      chunks.length=lead.length=0;
      burst=gap=count=voiced=0;
    }
    function release(){
      clearTimeout(timer);
      stopPlayer();
      if(worklet){worklet.port.onmessage=null;worklet.onprocessorerror=null;worklet.port.close();worklet.disconnect()}
      source?.disconnect();
      stream?.getTracks().forEach(t=>{t.onended=null;t.stop()});
      context?.close().catch(()=>{});
      worklet=source=stream=context=null;
    }
    function abort(){
      phase='cancelled';aborter.abort();release();reset();
    }
    function finish(result){
      if(phase==='cancelled')return;
      abort();done(result);
    }
    function listen(quietFrames=0){
      if(!context||phase==='cancelled'||phase==='recording'||phase==='transcribing')return;
      reset();phase='listening';skip=quietFrames;
      progress(phase);
      timer=setTimeout(()=>finish({error:'idle'}),75000);
    }
    function pause(){
      if(phase==='cancelled')return;
      reset();stopPlayer();phase='waiting';
    }
    // Use the same unlocked Web Audio context for successive responses on iOS.
    async function play(src,started,ended){
      pause();
      const id=playID;
      try{
        const raw=src.startsWith('data:')?
          Uint8Array.from(atob(src.slice(src.indexOf(',')+1)),c=>c.charCodeAt(0)).buffer:
          await (await fetch(src,{signal:aborter.signal})).arrayBuffer();
        if(playID!==id)return;
        const buffer=await context.decodeAudioData(raw);
        if(playID!==id)return;
        if(context.state==='suspended')await context.resume();
        if(playID!==id)return;
        playback=context.createBufferSource();
        playback.buffer=buffer;playback.connect(context.destination);
        playback.onended=()=>{
          if(playID!==id)return;
          playback.disconnect();playback=null;
          phase='waiting';ended(true);
        };
        startAt=context.currentTime;
        playback.start();phase='speaking';skip=7;
        started();
      }catch{if(id===playID)ended(false)}
    }
    function elapsed(){return context?context.currentTime-startAt:0}
    async function stop(){
      if(phase!=='recording'){finish({error:'cancelled'});return}
      phase='transcribing';clearTimeout(timer);
      const frequency=context.sampleRate;
      if(!continuous)release();
      // Keep 160 ms of trailing audio, not the whole pause.
      if(continuous&&gap>4){
        const n=Math.min(gap-4,chunks.length);
        count-=n*chunks[0].length;chunks.length-=n;
      }
      if(count<frequency*.3||voiced<(continuous?5:2)){
        if(!continuous){finish({error:'silence'});return}
        phase='waiting';listen();return;
      }
      const pending=new AbortController();
      transcription=pending;
      progress('transcribing');
      try{
        const pcm=await pcm16(chunks,count,frequency);
        if(transcription!==pending)return;
        chunks.length=0;
        timer=setTimeout(()=>pending.abort(),24500);
        const res=await fetch('/api/transcribe',{method:'POST',headers:{'Content-Type':'application/json','X-Yearline':'stt'},
          body:JSON.stringify({lang,pcm}),signal:pending.signal,redirect:'error',cache:'no-store'});
        if(transcription!==pending)return;
        if(!res.ok&&res.status!==422){finish({error:res.status===429?'limit':'service'});return}
        const data=res.ok?await res.json():{};
        if(transcription!==pending)return;
        transcription=null;
        const result=typeof data.text==='string'&&data.text.trim()?{...data,overlap}:{error:'silence'};
        if(!continuous){finish(result);return}
        reset();phase='waiting';done(result);
      }catch{if(transcription===pending)finish({error:'service'})}
    }
    function onBlock({data}){
      if(!['listening','recording','speaking'].includes(phase))return;
      const overVoice=phase==='speaking';
      if(overVoice&&!canInterrupt)return;
      if(skip>0){
        // Keep the first syllable when the user starts right after the reply.
        if(!overVoice)lead.push(data);
        skip--;return;
      }
      let sum=0;
      for(const v of data)sum+=v*v;
      const rms=Math.sqrt(sum/data.length);
      const level=Math.min(1,rms*13);
      if(phase!=='recording'){
        // Ignore isolated clicks. Keep the attack of the first syllable in
        // a rolling buffer. Require sustained louder speech for barge-in.
        const threshold=Math.max(overVoice ? .038 : .007,floor*(overVoice?5:3.2));
        lead.push(data);
        if(lead.length>9)lead.shift();
        if(rms>=threshold)burst++;
        else{
          burst=Math.max(0,burst-2);
          if(!overVoice)floor=Math.min(.014,.94*floor+.06*rms);
        }
        if(burst<(overVoice?7:3)){
          if(!overVoice)progress('listening',seconds,level);
          return;
        }
        clearTimeout(timer);
        overlap=overVoice;
        if(overVoice)stopPlayer();
        phase='recording';voiced=burst-1;
        lead.pop();chunks.push(...lead);count=lead.length*data.length;lead.length=0;
        timer=setTimeout(stop,seconds*1000);
      }
      chunks.push(data);count+=data.length;
      if(rms>(continuous?Math.max(.004,floor*1.7):.003)){voiced++;gap=0}
      else gap++;
      const time=count/context.sampleRate;
      progress('recording',Math.max(0,Math.ceil(seconds-time)),level);
      if(time>=seconds||(continuous&&gap>=16))stop();
    }
    async function start(){
      if(phase!=='ready')return;
      phase='permission';progress(phase);
      try{
        context=new AudioContext();
        const [mic]=await Promise.all([
          navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false}).then(value=>{
            if(phase==='cancelled')value.getTracks().forEach(t=>t.stop());
            else stream=value;
            return value;
          }),
          context.resume(),context.audioWorklet.addModule('js/microphone.js')
        ]);
        if(phase==='cancelled')return;
        if(document.hidden){finish({error:'cancelled'});return}
        canInterrupt=mic.getAudioTracks()[0]?.getSettings?.().echoCancellation===true;
        source=context.createMediaStreamSource(mic);
        worklet=new AudioWorkletNode(context,'yearline-microphone',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'});
        worklet.port.onmessage=onBlock;
        worklet.onprocessorerror=()=>finish({error:'device'});
        for(const track of mic.getTracks())track.onended=()=>finish({error:'device'});
        source.connect(worklet);worklet.connect(context.destination);
        if(continuous){listen();return}
        phase='recording';progress(phase,seconds,0);
        timer=setTimeout(stop,seconds*1000);
      }catch(e){finish({error:e.name==='NotAllowedError'?'permission':'device'})}
    }
    return {start,stop,abort,listen,play,pause,elapsed};
  }
  return {supported,create};
})();
