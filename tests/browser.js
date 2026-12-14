// End-to-end smoke tests on installed Chrome. No requests to external providers.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const http=require('node:http');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const careers=require('../data/careers.js');
const root=path.resolve(process.env.APP_ROOT||path.join(__dirname,'..'));
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.mp3':'audio/mpeg','.webp':'image/webp','.woff2':'font/woff2'};
const errors=[];
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  const file=url.pathname.slice('/yearline/'.length)||'index.html';
  try{
    assert.ok(url.pathname.startsWith('/yearline/')&&!file.includes('..'));
    const body=await fs.readFile(path.join(root,file));
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]});res.end(body);
  }catch{res.writeHead(404);res.end();}
});
const value=str=>str.replace(/\s+/g,' ');
const text=async(p,selector)=>value(await p.locator(selector).first().innerText());
function observe(p){
  p.on('pageerror',e=>errors.push(e.message));
  p.on('requestfailed',r=>errors.push(r.url()+r.failure().errorText));
  p.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()]);});
  p.setDefaultTimeout(5000);
}
async function layout(p,step){
  const problems=await p.evaluate(()=>{
    const nodes=[...document.querySelectorAll('button, h1, h2, h3, .number, input, a, .bottomSum, .screenInner')];
    return nodes.filter(n=>{
      const box=n.getBoundingClientRect();
      return box.width>0&&(box.left< -2||box.right>innerWidth+2||n.clientWidth&&n.scrollWidth>n.clientWidth+3 && n.tagName!=='INPUT');
    }).map(n=>n.className+' '+n.innerText.slice(0,40));
  });
  assert.deepEqual(problems,[],`${step} overflow ${JSON.stringify(problems)}`);
  assert.ok(!/undefined|NaN|\\[object Object\\]/.test(await text(p,'body')));
}
async function flow(browser,source,width,height){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  observe(p);
  const click=sel=>p.locator(sel+':visible').first().click();
  const page=n=>click((width>760?'#top nav ':'#dock ')+`[data-page="${n}"]`);
  const get=sel=>text(p,sel);
  await p.goto(source);
  await layout(p,width+' home');
  assert.equal(await get('.scene.k .number'),'122 000 ₸');
  const mark=p.locator('#top .brand .ylMark');
  assert.equal(await mark.locator('path').count(),5);
  assert.equal(await mark.evaluate(el=>el.getAnimations({subtree:true}).length),0);
  for(const n of [1,2,3,4,5,0]){
    await p.locator('[data-slider]').fill(String(n));
    assert.equal(await mark.evaluate(el=>[...el.children].findIndex(path=>path.getAttribute('fill')==='var(--teal)')+1),n||5);
  }
  await click('[data-split]');
  assert.equal(await get('.scene.a .number'),'190 000 ₸');
  assert.match(await get('.resultLine'),/68 000 ₸/);
  await click('[data-split]');
  await p.locator('[data-slider]').press('End');
  assert.equal(await get('.scene.k .number'),'202 000 ₸');
  await p.locator('[data-slider]').press('Home');
  await click('.screen [data-page="1"].btn');
  await layout(p,width+' budget');
  assert.match(await get('.threshold p'),/372 000 ₸/);
  assert.match(await get('.threshold p'),/188 000 ₸/);
  await click('[data-rates]');
  assert.equal(await get('#estimate-k'),'135 485 ₸');
  assert.equal(await get('#estimate-a'),'219 835 ₸');
  await p.fill('#area','40');
  assert.equal(await get('#estimate-k'),'154 840 ₸');
  assert.equal(await get('#estimate-a'),'251 240 ₸');
  await click('#rates [type=submit]');
  assert.equal(await get('.k .bottomSum .number'),'87 160 ₸');
  assert.equal(await get('.a .bottomSum .number'),'58 760 ₸');
  await click('[data-undo]');
  assert.equal(await get('.k .bottomSum .number'),'122 000 ₸');
  assert.equal(await get('.a .bottomSum .number'),'70 000 ₸');
  await click('[data-match]');
  assert.match(await get('.threshold h2'),/поровну/);
  await click('[data-undo]');
  await click('[data-mode-a="shared"]');
  await click('[data-mode-k="shared"]');
  assert.match(await get('.threshold h2'),/8 000 ₸/);
  await click('[data-period="y"]');
  assert.equal(await get('.k .bottomSum .number'),'2 184 000 ₸');
  await click('[data-period="m"]');
  await click('[data-reset]');
  await click('[data-edit="a"]');
  for(const raw of ['','-4','1e3','100000001']){
    await p.fill('[name=salary]',raw);
    assert.ok(await p.isDisabled('#edit [type=submit]'));
  }
  await p.fill('[name=salary]','0');
  await p.fill('[name=rent]','120 000 ₸');
  await click('#edit [type=submit]');
  assert.equal(await get('.a .bottomSum .number'),'−130 000 ₸');
  await click('[data-lang="kk"]');
  await click('[data-appearance]');
  assert.equal(await get('.a .bottomSum .number'),'−130 000 ₸');
  await layout(p,width+' kk budget');
  await click('[data-jobs]');
  await click('#modal [data-job="3"]');
  assert.match(await get('.pageTitle .jobButton'),/Электрик/);
  await page(2);
  await layout(p,width+' practice');
  for(let i=0;i<careers.length;i++){
    await click(`.skillGrid [data-job="${i}"]`);
    await click(`[data-answer="${(careers[i].answer+1)%3}"]`);
    assert.equal(await p.locator('.feedback.wrong').count(),1);
    await click(`[data-answer="${careers[i].answer}"]`);
    assert.equal(await p.locator('.feedback.right').count(),1);
    await layout(p,`${width} kk ${careers[i].id}`);
  }
  await click('.skillGrid [data-job="0"]');
  await page(3);
  await layout(p,width+' route');
  assert.equal(await p.locator('a[href="tel:+77162901035"]').count(),1);
  assert.equal(await p.locator('a[href="tel:+77162721112"]').count(),1);
  await p.fill('#own','<img src=x> | тест');
  await click('[data-person="1"]');
  await click('[data-lang="ru"]');
  assert.equal(await p.inputValue('#own'),'<img src=x> | тест');
  assert.equal(await p.locator('#letter img').count(),0);
  for(const sel of ['[data-saveletter]','[data-saveplan]']){
    const [download]=await Promise.all([p.waitForEvent('download'),click(sel)]);
    const content=await fs.readFile(await download.path(),'utf8');
    assert.ok(content.includes('<img src=x> | тест'));
    if(sel==='[data-saveplan]')assert.ok(content.includes('https://shokan.edu.kz/ru/'));
  }
  await click('[data-reminder]');
  const [calendar]=await Promise.all([p.waitForEvent('download'),click('#remind button')]);
  assert.match(await fs.readFile(await calendar.path(),'utf8'),/BEGIN:VCALENDAR/);
  await p.goBack();
  assert.equal(await p.locator('.task').count(),1);
  await p.reload();
  assert.equal(await p.locator('.skillGrid .done').count(),8);
  assert.ok(!await p.evaluate(()=>JSON.stringify(localStorage).includes('src=x')));
  await page(0);
  await click('#top [data-prizes]');
  assert.equal(await p.locator('.reward.done').count(),11);
  await p.keyboard.press('Escape');
  await p.close();
  console.log('OK ·',width,height,'· обе локали, задания, бюджеты, форма, файлы и прогресс');
}
async function mentorFlow(browser,url,width,height,kk=false){
  const p=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  observe(p);
  const small=width<=900||width/height<=1.2;
  const click=key=>p.locator(`[data-call="${key}"]:visible`).first().click();
  let turns=0;
  await p.route('**/api/mentor',async route=>{
    const data=route.request().postDataJSON();
    assert.equal(data.question,'Тест вопроса');
    assert.equal(data.career,'programmer');
    assert.equal(data.voice,false);
    assert.ok(!('salary' in data));
    turns++;
    await route.fulfill({json:{text:'Ответ <img src=x> без разметки.'}});
  });
  await p.goto(url);
  if(kk)await p.click('[data-lang=kk]');
  await p.locator('[data-jobs]:visible').first().click();
  await p.click('#modal [data-job="2"]');
  await p.locator('[data-erlan]:visible').first().click();
  assert.equal(new URL(p.url()).hash,'#erlan');
  assert.ok(await p.locator('main').evaluate(el=>el.inert));
  await layout(p,'avatar '+width);
  await click('sound');
  await click('chat');
  await click('suggest');
  assert.equal(await text(p,'.mentorCity.k .number'),'152 000 ₸');
  assert.equal(await text(p,'.mentorCity.a .number'),'150 000 ₸');
  await click('rent');
  await layout(p,'rent '+width);
  assert.match(await text(p,'.undoRent'),/118 000 ₸/);
  assert.equal(await text(p,'.mentorCity.a .number'),'270 000 ₸');
  await click('undo');
  assert.equal(await text(p,'.mentorCity.a .number'),'150 000 ₸');
  await click('edit-a');
  await p.fill('[name=salary]','350000');
  await p.click('#edit button[type=submit]');
  await p.waitForFunction(()=>document.querySelector('.mentorCity.a .number').innerText.startsWith('100'));
  if(small)await p.click('.moneyPane [data-call=dismiss]');
  await click('chat');
  await p.fill('#askErlan','+7 777 123 45 67');
  await p.click('#mentorForm button');
  assert.ok(await text(p,'.chatNotice'));
  await p.fill('#askErlan','Тест вопроса');
  await p.click('#mentorForm button');
  await p.waitForFunction(()=>document.querySelector('#caption').textContent.includes('Ответ'));
  assert.equal(await p.locator('#caption img').count(),0);
  assert.equal(turns,1);
  await click('menu');await click('route');
  assert.equal(await p.inputValue('#own'),'Тест вопроса');
  assert.equal(await p.locator('#call').count(),0);
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('Тест вопроса')),false);
  await p.close();
  console.log('OK · Ерлан, аренда, ручной ввод, диалог и маршрут',width,height,kk?'kk':'ru');
}

async function dictationFlow(browser,remote){
  const p=await browser.newPage({viewport:{width:390,height:844}});
  observe(p);
  const click=key=>p.locator(`[data-call="${key}"]:visible`).first().click();
  // Supply a synthetic tone through a real MediaStream. No hardware permissions.
  await p.addInitScript(()=>{
    window.streams=[];
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      if(window.deny)throw new DOMException('no','NotAllowedError');
      const tone=new AudioContext(),osc=tone.createOscillator(),dest=tone.createMediaStreamDestination();
      osc.connect(dest);osc.start();
      window.streams.push(dest.stream);
      return dest.stream;
    }});
  });
  let sent=0;
  await p.route('**/api/transcribe',route=>{
    ++sent;
    const json=route.request().postDataJSON();
    assert.equal(json.lang,'ru');
    const audio=Buffer.from(json.pcm,'base64');
    assert.ok(audio.length>9600&&audio.length<=576000);
    assert.ok(audio.some(n=>n!==0));
    return route.fulfill({json:{text:'Проверка голоса'}});
  });
  await p.goto(remote+'#erlan');
  await click('mic');
  assert.equal(await p.evaluate(()=>streams.length),0);
  await click('record');
  await p.waitForSelector('.capturing');
  await p.waitForFunction(()=>document.querySelector('#voiceStatus').textContent.includes('17'));
  await click('mic');
  await p.waitForSelector('#askErlan');
  assert.equal(await p.inputValue('#askErlan'),'Проверка голоса');
  assert.equal(await p.evaluate(()=>streams[0].getAudioTracks()[0].readyState),'ended');
  assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('Проверка голоса')),false);
  await p.click('.callPane [data-call=dismiss]');
  await click('mic');await click('record');
  await p.waitForSelector('.capturing');
  await p.keyboard.press('Escape');
  assert.equal(await p.evaluate(()=>streams[1].getAudioTracks()[0].readyState),'ended');
  await p.evaluate(()=>window.deny=true);
  await click('mic');await click('record');
  await p.waitForSelector('.chatNotice:not(:empty)');
  assert.match(await text(p,'.chatNotice'),/Нет доступа/);
  assert.equal(await p.inputValue('#askErlan'),'Проверка голоса');
  assert.equal(sent,1);
  await p.close();
  console.log('OK · Голос, остановка записи, отмена без передачи, отказ в доступе');
}

// Generate a short deterministic reply that Web Audio really decodes and plays.
function voiceSample(){
  const rate=16000,bytes=rate*2;
  const wav=Buffer.alloc(44+bytes);
  wav.write('RIFF');wav.writeUInt32LE(36+bytes,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
  wav.write('data',36);wav.writeUInt32LE(bytes,40);
  for(let i=0;i<rate;i++)wav.writeInt16LE(Math.round(200*Math.sin(i*.1)),44+2*i);
  return wav.toString('base64');
}
async function callFlow(browser,remote){
  const p=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  observe(p);
  const click=key=>p.locator(`[data-call="${key}"]:visible`).first().click();
  const state=phase=>p.waitForSelector('#call[data-voice='+phase+']');
  const texts=['Қандай пәнді таңдаймын?', 'Тағы не істеймін?', 'Сау бол!'];
  const questions=[],uploads=[];
  const audio=voiceSample();
  await p.route('**/api/transcribe',route=>{
    const {lang,pcm}=route.request().postDataJSON();
    assert.equal(lang,'kk');
    uploads.push(Buffer.from(pcm,'base64').length/32000);
    return route.fulfill({json:{text:texts[uploads.length-1]}});
  });
  await p.route('**/api/mentor',route=>{
    const data=route.request().postDataJSON();
    assert.ok(data.call&&data.voice);
    assert.equal(data.lang,'kk');
    assert.equal(data.previous,questions.at(-1)||'');
    assert.equal(data.question,texts[questions.length]);
    questions.push(data.question);
    return route.fulfill({json:{audio,text:'Математиканы қолданып көр.',duration:1}});
  });
  await p.goto(remote);
  await p.click('[data-lang=kk]');
  await p.locator('[data-erlan]:visible').first().click();
  await p.evaluate(()=>{
    window.streams=[];
    Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
      const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination();
      const gain=ctx.createGain(),osc=ctx.createOscillator();
      gain.gain.value=0;osc.connect(gain);gain.connect(dest);osc.start();
      await ctx.resume();
      window.pulse=segments=>{
        let t=ctx.currentTime+.05;
        for(const [volume,seconds] of segments){gain.gain.setValueAtTime(volume,t);t+=seconds}
        gain.gain.setValueAtTime(0,t);
      };
      const track=dest.stream.getAudioTracks()[0];
      track.getSettings=()=>({echoCancellation:true});
      window.streams.push(track);
      return dest.stream;
    }});
  });
  await click('mic');
  await layout(p,'Звонок · kk');
  assert.equal(await p.evaluate(()=>streams.length),0);
  await click('live');
  await state('listening');
  await p.evaluate(()=>pulse([[.15,.04]]));
  await p.waitForTimeout(920);
  assert.equal(uploads.length,0);
  // Two turns and a spoken hang-up, without touching the UI between them.
  await p.evaluate(()=>pulse([[.15,.36],[0,.32],[.15,.44]]));
  await state('recording');
  await p.waitForSelector('#call.speaking');
  assert.equal(uploads.length,1);
  assert.ok(uploads[0]>=1.1&&uploads[0]<2.1);
  await state('listening');
  await p.evaluate(()=>pulse([[0,.3],[.15,.56]]));
  await state('recording');
  await p.waitForSelector('#call.speaking');
  assert.deepEqual(questions,texts.slice(0,2));
  await p.evaluate(()=>pulse([[0,.36],[.2,.55]]));
  await state('recording');
  await p.waitForSelector('#call',{state:'detached'});
  assert.equal(uploads.length,3);
  assert.equal(questions.length,2);
  assert.deepEqual(await p.evaluate(()=>streams.map(t=>t.readyState)),['ended']);

  // Accept the intro naturally. The first-job story plays locally with no LLM turn.
  texts.push('Иә!');
  await p.locator('[data-erlan]:visible').first().click();
  await click('mic');await click('live');await state('listening');
  await p.evaluate(()=>pulse([[.15,.32]]));
  await p.waitForSelector('#call.speaking');
  assert.match(await text(p,'#spoken'),/сыныбыма/);
  assert.equal(questions.length,2);
  await click('mic');
  assert.equal(await p.evaluate(()=>streams[1].readyState),'ended');

  // A late recognition must never submit after the user leaves or switches apps.
  await p.evaluate(()=>{
    const realFetch=window.fetch;
    window.fetch=(url,opts)=>url==='/api/transcribe'?new Promise(resolve=>{
      window.pending=opts.signal;
      window.late=()=>resolve(Response.json({text:'Кеш жауап'}));
    }):realFetch(url,opts);
  });
  await click('mic');await click('live');await state('listening');
  await p.evaluate(()=>pulse([[.15,.45]]));
  await p.waitForFunction(()=>!!window.pending);
  await p.evaluate(()=>window.dispatchEvent(new Event('yearline-background')));
  assert.equal(await p.evaluate(()=>pending.aborted),true);
  await p.evaluate(()=>late());
  assert.deepEqual(await p.evaluate(()=>streams.map(t=>t.readyState)),['ended','ended','ended']);
  assert.equal(await p.locator('.inVoiceCall').count(),0);
  assert.equal(questions.length,2);
  await p.close();
  console.log('OK · Звонок kk, две реплики, паузы, перебивание, завершение голосом и отмена в фоне');
}

async function test(){
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
  try{
    const local=pathToFileURL(path.join(root,'index.html')).href;
    for(const [w,h] of [[390,844],[1366,768]])await flow(browser,local,w,h);
    const p=await browser.newPage({reducedMotion:'reduce'});
    observe(p);
    await p.goto(local);
    for(const width of [320,360,600,761,820,1024,1280,1440,1920]){
      await p.setViewportSize({width,height:width<=360?568:900});
      for(const lang of ['ru','kk']){
        await p.click(`[data-lang="${lang}"]`);
        for(let n=0;n<=3;n++){
          await p.locator((width>760?'#top nav ':'#dock ')+`[data-page="${n}"]`).click();
          await layout(p,`${width} ${lang} page ${n}`);
        }
      }
    }
    await p.close();
    console.log('OK · ширины от 320 до 1920 px');
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const remote=`http://127.0.0.1:${server.address().port}/yearline/`;
    await dictationFlow(browser,remote);
    await callFlow(browser,remote);
    await mentorFlow(browser,remote,1366,768);
    await mentorFlow(browser,remote,390,844,true);
    const context=await browser.newContext();
    const offline=await context.newPage();
    observe(offline);
    await offline.goto(remote);
    await offline.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await offline.goto(remote+'index.html?source=offline#budget');
    await offline.click('[data-lang="kk"]');
    assert.equal(await text(offline,'.k .bottomSum .number'),'122 000 ₸');
    await offline.click('#top nav [data-page="3"]');
    await offline.waitForFunction(()=>[...document.images].every(i=>i.complete&&i.naturalWidth>0));
    await offline.reload();
    assert.equal(await offline.locator('#own').count(),1);
    assert.equal(await offline.evaluate(()=>[...document.images].filter(i=>!i.naturalWidth).length),0);
    await offline.goto(remote+'index.html#erlan');
    await offline.waitForSelector('#call');
    await offline.click('[data-call=chat]');
    await offline.click('[data-call=example]');
    await offline.waitForFunction(()=>document.querySelector('#spoken').innerText.includes('сыныбыма'));
    await offline.click('.hangup');
    await context.close();
    assert.deepEqual(errors,[]);
    console.log('OK · офлайн из подкаталога, без ошибок загрузки и JavaScript');
  }finally{server.close();await browser.close();}
}
test().catch(e=>{console.error(e,errors);process.exitCode=1;});
