'use strict';
const {validOrigin,allowed}=require('./_limits');
const rate=16000, maxBytes=18*rate*2;

// Only accept fixed-rate mono PCM. The server determines duration and constructs
// the file so clients cannot submit remote URLs or arbitrary compressed audio.
function wav(pcm){
  const h=Buffer.alloc(44);
  h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);
  h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);
  h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*2,28);
  h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);
  h.write('data',36);h.writeUInt32LE(pcm.length,40);
  return Buffer.concat([h,pcm]);
}
async function transcribe(audio,lang,key,signal){
  const headers={Authorization:'Bearer '+key};
  let url,body;
  if(lang==='kk'){
    url='https://openrouter.ai/api/v1/audio/transcriptions';
    headers['Content-Type']='application/json';
    body=JSON.stringify({model:'elevenlabs/scribe-v2',language:'kk',input_audio:{data:audio.toString('base64'),format:'wav'}});
  }else{
    url='https://api.x.ai/v1/stt';
    body=new FormData();
    body.set('model','grok-voice-transcribe-2.0');
    body.set('language','ru');
    body.set('format','true');
    body.append('keyterm','Кокшетау');
    body.append('keyterm','Астана');
    body.set('file',new Blob([audio],{type:'audio/wav'}),'question.wav');
  }
  const r=await fetch(url,{method:'POST',headers,body,signal,redirect:'error'});
  if(!r.ok)throw Error('transcription');
  const {text}=await r.json();
  return typeof text==='string'?text.replace(/\s+/g,' ').trim():'';
}
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','private, no-store');
  const fail=(n,code)=>res.status(n).json({error:code});
  if(req.method!=='POST')return fail(405,'method');
  if(!validOrigin(req,'stt'))return fail(403,'origin');
  const {lang,pcm}=req.body||{};
  if(!['ru','kk'].includes(lang)||typeof pcm!=='string'||Object.keys(req.body).length!==2)return fail(400,'input');
  if(pcm.length>maxBytes*4/3 || Number(req.headers['content-length'])>maxBytes*4/3+128)return fail(413,'length');
  const samples=Buffer.from(pcm,'base64');
  if(samples.length<rate*.6||samples.length%2||samples.toString('base64')!==pcm)return fail(400,'audio');
  const key=lang==='kk'?process.env.OPENROUTER_API_KEY:process.env.XAI_API_KEY;
  if(!key)return fail(503,'offline');
  try{
    if(!await allowed(req,'stt'))return fail(429,'limit');
    const text=await transcribe(wav(samples),lang,key,AbortSignal.timeout(18000));
    if(!text)return fail(422,'silence');
    return res.status(200).json({text:text.slice(0,280),truncated:text.length>280});
  }catch{return fail(503,'unavailable')}
};
