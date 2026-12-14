'use strict';
const assert=require('node:assert/strict');
const transcribe=require('../api/transcribe');
delete process.env.SUPABASE_URL;
delete process.env.SUPABASE_SECRET_KEY;
process.env.OPENROUTER_API_KEY='test-router';
process.env.XAI_API_KEY='test-xai';
const body={pcm:Buffer.alloc(32000,4).toString('base64'),lang:'ru'};
const headers={host:'example.org',origin:'https://example.org','x-yearline':'stt','content-type':'application/json'};
async function run(data={},req={}){
  const res={setHeader(k,v){assert.match(v,/no-store/)},status(code){this.code=code;return this},json(value){this.value=value;return this}};
  await transcribe({method:'POST',headers,body:{...body,...data},...req},res);
  return res;
}
async function main(){
  const calls=[];
  global.fetch=async(url,options)=>{
    calls.push({url,...options});
    return Response.json({text:'  Проверка   звука  ',words:[{private:true}]});
  };
  assert.equal((await run({},{method:'GET'})).code,405);
  assert.equal((await run({},{headers:{...headers,origin:'https://other.example'}})).code,403);
  for(const data of [{lang:'en'},{pcm:1},{model:'custom'},{pcm:'AA'},{pcm:'!'.repeat(16000)},{pcm:Buffer.alloc(10001).toString('base64')}]){
    assert.equal((await run(data)).code,400);
  }
  assert.equal((await run({pcm:Buffer.alloc(576002).toString('base64')})).code,413);
  assert.equal(calls.length,0);
  const result=await run();
  assert.deepEqual(result.value,{text:'Проверка звука',truncated:false});
  assert.equal(calls[0].url,'https://api.x.ai/v1/stt');
  const form=calls[0].body;
  assert.equal(form.get('model'),'grok-voice-transcribe-2.0');
  assert.equal(form.get('language'),'ru');
  assert.equal([...form.keys()].at(-1),'file');
  const wav=Buffer.from(await form.get('file').arrayBuffer());
  assert.equal(wav.toString('ascii',0,4),'RIFF');
  assert.equal(wav.readUInt32LE(24),16000);
  assert.equal(wav.readUInt32LE(40),32000);
  assert.equal(wav.subarray(44).toString('base64'),body.pcm);
  assert.equal((await run({lang:'kk'})).code,200);
  assert.equal(calls[1].url,'https://api.x.ai/v1/stt');
  assert.equal(calls[1].headers.Authorization,'Bearer test-xai');
  const kk=calls[1].body;
  assert.equal(kk.get('model'),'grok-voice-transcribe-2.0');
  assert.equal(kk.get('language'),'kk');
  assert.equal(kk.has('format'),false);
  assert.ok(kk.getAll('keyterm').includes('Көкшетау'));
  assert.deepEqual(Buffer.from(await kk.get('file').arrayBuffer()),wav);
  delete process.env.XAI_API_KEY;
  assert.equal((await run({lang:'kk'})).code,503);
  assert.equal(calls.length,2);
  process.env.XAI_API_KEY='test-xai';
  global.fetch=async()=>Response.json({text:''});
  assert.equal((await run()).code,422);
  global.fetch=async()=>{throw Error('private')};
  assert.deepEqual((await run()).value,{error:'unavailable'});
  for(let i=0;i<6;i++)assert.equal((await run()).code,503);
  assert.equal((await run()).code,429);
  console.log('OK · STT, Grok на двух языках, WAV, ограничения и отказ сервиса');
}
main().catch(e=>{console.error(e);process.exitCode=1});
