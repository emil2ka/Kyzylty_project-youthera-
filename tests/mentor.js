'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const vm=require('node:vm');
const handler=require('../api/mentor');
const directory=require('../api/directory');
const {erlanClips}=vm.runInNewContext(readFileSync('assets/mentor/clips.js','utf8')+'\n;({erlanClips})');
for(const name of ['first','intro','result','rent'])for(const lang of ['ru','kk']){
  const id=`${name}-${lang}`;
  const c=erlanClips[id];
  assert.ok(c.duration>2&&c.text.trim());
  assert.equal(c.times.length,c.chars.length);
  assert.ok(c.times.every(([a,b])=>a<=b&&b<=c.duration+.1));
  assert.ok(readFileSync(`assets/mentor/${id}.mp3`).length>10000);
}
function response(){
  return {setHeader(){},status(n){this.code=n;return this},json(body){this.body=body;return this}};
}
const headers={host:'example.org',origin:'https://example.org','content-type':'application/json','x-yearline':'mentor'};
const body={question:'С чего начинать?',career:'programmer',voice:true,lang:'ru'};
async function api(overrides={},custom={}){
  const res=response();
  await handler({method:'POST',headers,...custom,body:{...body,...overrides}},res);
  return res;
}
async function run(){
  // Never use real credentials or network in these tests.
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SECRET_KEY;
  process.env.OPENROUTER_API_KEY='test-only';
  process.env.XAI_API_KEY='test-only';
  const calls=[];
  global.fetch=async(url,opts)=>{
    calls.push([url,opts.body&&JSON.parse(opts.body)]);
    if(url.includes('openrouter.ai'))return Response.json({choices:[{message:{content:'Начни с расписания.',reasoning:'private'}}]});
    if(url.includes('api.x.ai'))return Response.json({content_type:'audio/mpeg',audio:'AA==',duration:1,audio_timestamps:{graph_chars:['Н'],graph_times:[[0,.04]]}});
    if(url.includes('yearline_turn'))return Response.json(false);
    if(url.includes('yearline_programs'))return Response.json([{career:'teacher'}]);
    throw Error('unexpected request');
  };
  assert.equal((await api({},{method:'GET'})).code,405);
  assert.equal((await api({},{headers:{...headers,origin:'https://external.test'}})).code,403);
  for(const value of [{question:' '},{question:'a'.repeat(281)},{question:'demo@example.kz'},{question:'+7 777 777 77 77'},{previous:'https://a.ru'},{reply:'demo@example.org'},{career:'unknown'},{lang:'en'},{voice:'true'},{call:'true'}]){
    assert.equal((await api(value)).code,400);
  }
  assert.equal(calls.length,0);
  const result=await api({text:'custom TTS',model:'other',salary:10});
  assert.equal(result.body.text,'Начни с расписания.');
  assert.ok(!JSON.stringify(result.body).includes('private'));
  assert.equal(calls[0][1].model,'meta/muse-ember-1.1:free');
  assert.equal(calls[1][1].text,result.body.text);
  assert.equal(calls[1][1].voice_id,'leo');
  assert.equal(calls[1][1].language,'ru');
  const silent=await api({voice:false,lang:'kk'});
  assert.equal(silent.code,200);
  assert.equal(calls.length,3);
  assert.equal(silent.body.audio,undefined);
  const live=await api({call:true,lang:'kk'});
  assert.equal(live.code,200);
  assert.match(calls[3][1].messages[0].content,/звонок/);
  assert.equal(calls[3][1].reasoning.effort,'minimal');
  assert.equal(calls[3][1].provider.sort,'latency');
  assert.equal(calls[4][0],'https://api.x.ai/v1/tts');
  assert.equal(calls[4][1].language,'kk');
  assert.equal(calls[4][1].voice_id,'leo');
  const offline=await directory({method:'GET'},response());
  assert.equal(offline.body.programs,null);
  process.env.SUPABASE_URL='https://test.supabase.co';
  process.env.SUPABASE_SECRET_KEY='test-only';
  assert.equal((await api()).code,429);
  const online=await directory({method:'GET'},response());
  assert.equal(online.body.programs[0].career,'teacher');
  assert.equal(calls.length,7);
  console.log('OK · 8 записей, таймкоды, фильтры запросов, облачные ответы и лимит');
}
run().catch(e=>{console.error(e);process.exitCode=1});
