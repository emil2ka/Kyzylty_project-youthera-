'use strict';
(()=>{
  let session;
  const asset=name=>window.yearlineFiles?.['assets/mentor/'+name]||'assets/mentor/'+name;
  const action=(key,body,cls='',attrs='')=>button(`call="${key}"`,body,cls,attrs);
  const control=(key,glyph,name,cls='')=>action(key,icon(glyph),cls,aria(t(name)));
  const compact=matchMedia('(max-width:900px), (max-aspect-ratio: 6/5), (max-height:540px)');
  function connect(trigger){
    if(session)return;
    stop();
    const origin=location.hash==='#erlan'?'#start':location.hash||'#'+pages[state.page];
    if(trigger)history.pushState({call:true},'','#erlan');
    const root=document.createElement('section');
    root.id='call';
    root.setAttribute('role','dialog');
    root.setAttribute('aria-modal','true');
    root.setAttribute('aria-label',t('Разговор с Ерланом|Ерланмен әңгіме'));
    const underneath=[$('#top'),main,$('#dock')];
    underneath.forEach(el=>el.inert=true);
    document.body.append(root);
    document.body.classList.add('inCall');
    const $c=sel=>root.querySelector(sel);
    let muted=false,voice,recognizer,live,request,last,previous='',reply='',draft='',busy=false,away=false;
    const historyLog=[];
    const player=new Audio();
    player.preload='auto';
    const micName='Позвонить Ерлану|Ерланға қоңырау шалу';
    const closeName='Завершить разговор|Әңгімені аяқтау';
    const titleText=t('Ерлан · Программист|Ерлан · Бағдарламашы');
    const wave=[8,20,33,15,11,29,51,33,20,12,27,38,20,8];
    root.innerHTML=`
      <div class="camera">
      <div class="studio"><img class="portrait" alt="" draggable="false"><canvas width="1200" height="941" aria-hidden="true"></canvas></div>
      <div class="studioShade"></div>
      </div>
      <header class="callHead">
        ${control('end','caret-left',closeName,'frost')}
        <div class="brand">${yearlineMark(0,'#0d182a','#008e83')}Yearline</div>
        ${control('full','arrows-out','На весь экран|Толық экран','frost')}
        ${control('menu','dots-three','Меню разговора|Әңгіме мәзірі','frost')}
      </header>
      <div class="badgeMentor frost"><strong>${titleText}</strong><span><i></i>${t('ИИ-наставник|ЖИ-тәлімгер')}</span></div>
      ${action('budget',icon('wallet')+t('Бюджет|Бюджет'),'budgetTrigger frost')}
      <div class="captionArea">
        ${action('replay',wave.map((height,i)=>`<i style="--bar:${height/51*100}%;--delay:${-i*.165}s"></i>`).join(''),'soundWave',aria(t('Повторить ответ|Жауапты қайталау')))}
        <div id="caption" dir="auto"></div><div id="voiceStatus" role="status"></div>
      </div>
      <div class="callControls">
        ${control('mic','microphone',micName)}
        ${control('chat','chat-circle','Написать и посмотреть диалог|Хабарлама және әңгіме')}
        ${control('sound','speaker-high','Выключить звук|Дыбысты өшіру')}
        ${control('end','phone-disconnect',closeName,'hangup')}
      </div>
      <button class="dimmer" data-call="dismiss" tabindex="-1" ${aria(t('Закрыть|Жабу'))} hidden></button>
      <aside class="moneyPane frost"></aside>
      <section class="callPane frost" hidden></section>
      <div class="sr" id="spoken" aria-live="polite"></div>`;
    const dockLabels={
      mic:t('Позвонить|Қоңырау'),chat:t('Диалог|Әңгіме'),sound:t('Звук|Дыбыс'),end:t('Завершить|Аяқтау')
    };
    for(const el of root.querySelectorAll('.callControls button'))el.dataset.label=dockLabels[el.dataset.call];
    if(!root.requestFullscreen)$c('[data-call=full]').hidden=true;
    const caption=$c('#caption'),status=$c('#voiceStatus'),panel=$c('.callPane'),budgetPane=$c('.moneyPane'),dimmer=$c('.dimmer');
    const portrait=$c('.portrait');
    portrait.src=asset('studio.webp');
    const geo={talking:false,listening:false,letter:''};
    const dispose=mountFace($c('canvas'),portrait,()=>{geo.waiting=root.classList.contains('waiting');return geo});
    const hideBtn=control('dismiss','x','Закрыть|Жабу','paneClose');
    function updateBudget(){
      const s=calc(),shared=s.a.mode==='shared';
      const rent=shared?'solo':'shared';
      budgetPane.innerHTML=`
        <div class="moneyHeading"><h2>${t('Мой бюджет|Бюджетім')}</h2>${control('choose','faders-horizontal','Настройки бюджета|Бюджетті баптау')}${hideBtn}</div>
        <div class="budgetCareer">${title()} · ${year(state.year)}</div>
        <div class="amountHint">${t('Остаток в месяц · пример|Айлық қалдық · мысал')}</div>
        <div class="mentorCities">${['k','a'].map(c=>action('edit-'+c,`<b><i></i>${city(c)}</b>${sum(left(s,c))}`,'mentorCity '+c,aria(city(c)+' · '+money(left(s,c))))).join('')}</div>
        <div class="rentSwitch">
          ${action('rent',`<span>${t('Делить аренду в Астане|Астанада жалдау ақысын бөлісу')}</span><i></i>`,'',`role="switch" aria-checked="${shared}" data-mode="${rent}"`)}
          ${undo?action('undo',`${icon('arrow-counter-clockwise')}${t('Отменить|Болдырмау')} · ${more(s)}`,'undoRent'):''}
        </div>
        ${action('choose',t('Изменить суммы|Сомаларды өзгерту')+icon('arrow-right'),'callPrimary')}`;
    }
    function dismiss(){
      if($c('#askErlan'))draft=$c('#askErlan').value;
      root.classList.remove('budgetOpen','sheetOpen');
      panel.hidden=dimmer.hidden=true;
      panel.replaceChildren();
      root.querySelectorAll('.callHead,.callControls,.captionArea,.budgetTrigger,.moneyPane').forEach(el=>el.inert=false);
      root.focus({preventScroll:true});
    }
    function budgetView(){
      dismiss();
      if(compact.matches){
        root.classList.add('budgetOpen');dimmer.hidden=false;
        root.querySelectorAll('.callHead,.callControls,.captionArea,.budgetTrigger').forEach(el=>el.inert=true);
      }
      budgetPane.querySelector('[data-call=rent]').focus({preventScroll:true});
    }
    function sheet(heading,body,kind){
      dismiss();
      root.classList.add('sheetOpen');
      root.querySelectorAll('.callHead,.callControls,.captionArea,.budgetTrigger,.moneyPane').forEach(el=>el.inert=true);
      panel.hidden=dimmer.hidden=false;
      panel.dataset.kind=kind;
      panel.innerHTML=`<div class="moneyHeading"><h2>${heading}</h2>${hideBtn}</div>`+body;
      panel.querySelector('.paneClose').focus({preventScroll:true});
    }
    function menu(){
      sheet(t('Разговор с Ерланом|Ерланмен әңгіме'),`
        <p>${t('Ерлан — вымышленный программист из Кокшетау. Ответы ИИ могут быть неточными. Примеры работают без сети.|Ерлан — Көкшетаудан шыққан ойдан құрастырылған бағдарламашы. ЖИ қателесуі мүмкін. Мысалдар интернетсіз де жұмыс істейді.')}</p>
        ${action('chat',icon('chat-circle')+t('Вопросы и ответы|Сұрақтар мен жауаптар'),'sheetRow')}
        ${action('choose',icon('wallet')+title()+' · '+year(state.year),'sheetRow')}
        ${action('replay',icon('play-circle')+t('Повторить ответ|Жауапты қайталау'),'sheetRow')}
        ${action('route',t('К встрече со специалистом|Маманмен кездесуге')+icon('arrow-right'),'callPrimary')}`,'menu');
    }
    function choose(){
      sheet(t('Изменить суммы|Сомаларды өзгерту'),`<p>${title()} · ${year(state.year)}</p>`+
        ['k','a'].map(c=>action('edit-'+c,`<b>${city(c)}</b> ${sum(left(calc(),c))}${icon('arrow-right')}`,'sheetRow')).join('')+
        `<p>${t('Учитываем зарплату, жильё и проезд. Еда и другие расходы сюда не входят.|Жалақы, баспана мен жол ақысы есептеледі. Тамақ пен басқа шығындар кірмейді.')}</p>`,'choose');
    }
    const first=t('Как ты нашёл первую работу?|Алғашқы жұмысыңды қалай таптың?');
    const rentQuestion=t('А если в Астане снимать вдвоём?|Астанада пәтерді бірге жалдасақ ше?');
    function chat(focus=false,message=''){
      const offline=location.protocol==='file:'||!navigator.onLine;
      sheet(t('Спроси Ерлана|Ерланнан сұра'),`
        <div class="messages" tabindex="0"></div>
        <div class="quickQs">${action('example',first)}${action('suggest',rentQuestion)}</div>
        <form id="mentorForm">
          <label for="askErlan">${t('Твой вопрос|Сұрағың')}</label>
          <div><input type="text" maxlength="280" autocomplete="off" id="askErlan" required placeholder="${t('Напиши без имён и контактов|Аты-жөн, байланыс деректерін жазба')}">
          <button type="submit" ${aria(t('Отправить вопрос|Сұрақ жіберу'))}>${icon('paper-plane-tilt')}</button></div>
        </form>
        <p role="status" class="chatNotice"></p>
        <p>${offline?t('Без сети доступны готовые вопросы и бюджет.|Интернетсіз дайын сұрақтар мен бюджет қолжетімді.'):t('Отправка передаст вопрос и одну предыдущую пару реплик в OpenRouter. При включённом звуке xAI озвучит ответ. Yearline не сохраняет переписку после выхода.|Жібергенде сұрақ пен алдыңғы сұрақ-жауап OpenRouter-ге беріледі. Дыбыс қосылса, xAI жауапты оқиды. Шыққан соң Yearline әңгімені сақтамайды.')}</p>
        ${action('route',t('Подготовить вопрос специалисту|Маманға сұрақ дайындау')+icon('arrow-right'),'sheetRow')}`,'chat');
      const list=$c('.messages');
      for(const entry of historyLog){
        const el=document.createElement('div');
        el.className=entry.mine?'mine':'reply';
        el.textContent=entry.text;
        list.append(el);
      }
      list.scrollTop=list.scrollHeight;
      $c('.chatNotice').textContent=message;
      const input=$c('#askErlan');
      input.value=draft;
      if(focus)input.focus({preventScroll:true});
    }
    function clip(id){
      const key=id+'-'+state.lang;
      return {...erlanClips[key],id,src:asset(key+'.mp3')};
    }
    function log(text,mine=false){
      historyLog.push({text,mine});
      if(historyLog.length>24)historyLog.shift();
    }
    let animation,reader,queue=[],part=0;
    function stopVoice(){
      cancelAnimationFrame(animation);clearTimeout(reader);
      player.pause();player.onended=player.onerror=null;
      voice=null;geo.talking=false;geo.letter='';geo.stress=0;geo.progress=0;
      root.classList.remove('speaking');
    }
    function interrupt(keepLive=false){
      stopVoice();
      if(live){
        if(keepLive)live.pause();
        else{
          const old=live;live=null;old.abort();
          root.classList.remove('inVoiceCall');
          $c('.soundWave').inert=false;
          delete root.dataset.voice;
          $c('[data-call=mic]').removeAttribute('aria-pressed');
        }
      }
      request?.abort();request=null;busy=false;
      if(recognizer){
        const old=recognizer;recognizer=null;old.abort();
      }
      geo.listening=false;
      if(!live){
        const button=$c('[data-call=mic]');
        button.setAttribute('aria-label',t(micName));
        button.dataset.label=dockLabels.mic;
        button.title=t(micName);
        button.innerHTML=icon('microphone');
      }
      root.classList.remove('recording','waiting','capturing');
      if(caption.dataset.transient){
        delete caption.dataset.transient;
        display(part);
      }
      status.textContent='';
    }
    function display(index){
      if(!queue[index])return;
      part=index;
      caption.textContent=queue[index].text;
    }
    function readText(){
      if(live&&root.dataset.voice!=='reading'){
        root.dataset.voice='reading';
        status.textContent=t('Ответ текстом|Мәтіндік жауап');
      }
      if(part<queue.length-1)reader=setTimeout(()=>{display(part+1);readText()},Math.max(2050,queue[part].text.length*62));
      else if(live)reader=setTimeout(()=>live?.listen(),Math.max(1500,queue[part].text.length*52));
    }
    function tick(){
      if(!voice)return;
      const now=(live?live.elapsed():player.currentTime)+.045;
      const i=voice.times?.findIndex(pair=>pair[1]>=now)??-1;
      const position=i>=0?i:Math.floor(now/(voice.duration||player.duration||1)*voice.text.length);
      geo.letter=voice.chars?.[position]||voice.text[position]||'';
      geo.progress=now;
      const interval=voice.times?.[i];
      geo.stress=interval&&/[ауеэяоұіәөыи]/iu.test(geo.letter)?Math.min(1,(interval[1]-interval[0])*10):0;
      const next=queue.findIndex(item=>position<item.end);
      if(next!==part&&next>=0)display(next);
      animation=requestAnimationFrame(tick);
    }
    function say(reply,replay=false){
      interrupt(true);
      last=reply;
      if(!replay)log(reply.text);
      $c('#spoken').textContent=reply.text;
      queue=[];
      let total=0,chunk='';
      for(const word of reply.text.match(/\S+\s*/gu)||[]){
        if(chunk&&(chunk.length+word.length>62||chunk.length>27&&/[.!?]\s$/.test(chunk))){
          queue.push({text:chunk.trim(),end:total});chunk='';
        }
        chunk+=word;total+=word.length;
      }
      if(chunk)queue.push({text:chunk.trim(),end:total});
      display(0);
      if(!reply.src||muted){readText();return}
      voice=reply;
      if(live){
        const audio=live;
        root.dataset.voice='playing';
        audio.play(reply.src,()=>{
          if(live!==audio||voice!==reply)return;
          geo.talking=true;root.classList.add('speaking');tick();
          status.textContent=t('Ерлан говорит|Ерлан сөйлеп жатыр');
        },played=>{
          if(live!==audio||voice!==reply)return;
          stopVoice();
          if(played){display(queue.length-1);audio.listen(2)}
          else readText();
        });
        return;
      }
      player.src=reply.src;
      player.onended=()=>{stopVoice();display(queue.length-1)};
      const blocked=()=>{
        if(voice!==reply)return;
        stopVoice();readText();
        status.textContent=t('Нажми на волну для повтора|Қайталау үшін толқынды бас');
      };
      player.onerror=blocked;
      player.play().then(()=>{
        if(voice!==reply)return;
        geo.talking=true;root.classList.add('speaking');tick();
      }).catch(blocked);
    }
    function outcome(){
      const s=calc();
      if(s.a.mode==='shared'&&s.more==='b'&&s.diff===118000)say(clip('result'));
      else say({text:more(s)+'.'});
    }
    function local(question,kind){
      dismiss();log(question,true);previous='';reply='';
      if(!live)draft='';
      if(kind==='first'){
        say(clip('first'));
        if(live){previous=question;reply=last.text}
      }
      else{
        if(calc().a.mode==='shared')outcome();
        else say(clip('rent'));
        if(!live||!compact.matches)budgetView();
      }
    }
    async function ask(question){
      if(busy||!question)return;
      if(/@|(?:\d[\s()+.-]*){7}|https?:|www\.|t\.me\/|\.(?:kz|ru|com|org|net)\b/iu.test(question)){
        if(live){
          interrupt();draft=question;chat(false,t('Убери контакты и ссылки из вопроса.|Байланыстар мен сілтемелерді өшір.'));return;
        }
        $c('.chatNotice').textContent=t('Убери контакты и ссылки из вопроса.|Байланыстар мен сілтемелерді өшір.');return;
      }
      if(/(аренд|снимат|снять|пәтер|жалда|вдво[её]м|екеуара)/iu.test(question)&&/(астан|вдво[её]м|екеу|бөл|бірге)/iu.test(question)){
        local(question,'rent');return;
      }
      const accept=live&&last?.id==='intro'&&/^(?:да|давай|хочу|расскажи|да,? расскажи|иә|әрине|айта бер|айтып бер)[.!?,\s]*$/iu.test(question);
      if(accept||/первую работу|алғашқы жұмыс/iu.test(question)){local(question,'first');return}
      if(location.protocol==='file:'||!navigator.onLine){
        if(live){interrupt();chat(false,t(errors.offline));return}
        $c('.chatNotice').textContent=t('Выбери один из готовых вопросов выше.|Жоғарыдағы дайын сұрақтың бірін таңда.');return;
      }
      dismiss();interrupt(true);busy=true;request=new AbortController();
      const pending=request;
      root.classList.add('waiting');
      caption.dataset.transient='1';
      if(live){
        root.dataset.voice='waiting';
        caption.textContent=question.length<=92?question:'…'+question.slice(-91);
        status.textContent=t('Ерлан обдумывает ответ…|Ерлан ойланып жатыр…');
      }else caption.textContent=t('Ерлан обдумывает ответ…|Ерлан ойланып жатыр…');
      const timeout=setTimeout(()=>pending.abort(),43000);
      try{
        const r=await fetch('/api/mentor',{method:'POST',headers:{'Content-Type':'application/json','X-Yearline':'mentor'},
          body:JSON.stringify({question,previous,reply,call:!!live,career:current().id,lang:state.lang,voice:!muted}),signal:pending.signal});
        if(!r.ok)throw Error(String(r.status));
        const result=await r.json();
        if(request!==pending||away)return;
        if(!result.text)throw Error('response');
        if(result.audio)result.src='data:audio/mpeg;base64,'+result.audio;
        log(question,true);
        previous=question;reply=result.text;if(!live)draft='';
        say(result);
        if(!live&&!result.audio&&!muted)status.textContent=t('Ответ текстом|Мәтіндік жауап');
      }catch(error){
        if(request!==pending||away)return;
        if(live)draft=question;
        interrupt();
        display(part);
        chat(false,error.message==='429'?t('Лимит на этот час исчерпан. Выбери готовый вопрос.|Осы сағаттағы шекке жеттің. Дайын сұрақты таңда.'):t('Нет ответа от сервиса. Вопрос остался в поле. Попробуй ещё раз или выбери пример.|Қызмет жауап бермеді. Сұрағың сақталды. Қайталап көр немесе мысал таңда.'));
      }finally{clearTimeout(timeout)}
    }
    const errors={
      permission:'Нет доступа к микрофону. Разреши его в настройках или введи текст.|Микрофонға рұқсат жоқ. Баптаулардан рұқсат бер немесе мәтінді жаз.',
      silence:'Не удалось разобрать речь. Попробуй ещё раз.|Сөздер анық естілмеді. Қайталап көр.',
      device:'Микрофон недоступен. Проверь настройки или напиши вопрос.|Микрофон қолжетімсіз. Баптауларды тексер немесе сұрағыңды жаз.',
      service:'Grok не смог распознать речь. Попробуй ещё раз или напиши вопрос.|Grok сөзді тани алмады. Қайталап көр немесе сұрағыңды жаз.',
      limit:'Лимит записи исчерпан. Попробуй позже или введи текст.|Жазу шегіне жеттің. Кейінірек көр немесе мәтінді жаз.',
      offline:'Без сети доступны готовые вопросы. Для звонка нужен интернет.|Желі болмаса, дайын сұрақтарды таңда. Қоңырауға интернет қажет.'
    };
    function mic(){
      if(live){
        interrupt();
        status.textContent=t('Микрофон выключен|Микрофон өшірулі');
        return;
      }
      if(recognizer){recognizer.stop();return}
      interrupt();
      if(!YearlineDictation.supported()){
        chat(true,t(navigator.onLine&&location.protocol!=='file:'?errors.device:errors.offline));return;
      }
      sheet(t('Позвонить Ерлану|Ерланға қоңырау шалу'),`
        <p>${t('Просто говори. После паузы Ерлан ответит и снова будет слушать. На реплику есть 18 секунд. Чтобы закончить, скажи «Отбой» или нажми красную кнопку.|Сөйлей бер. Кідіргенде Ерлан жауап беріп, қайта тыңдайды. Әр сұраққа 18 секунд бар. Аяқтау үшін «Сау бол» деп айт немесе қызыл түймені бас.')}</p>
        <p>${t('Grok от xAI распознаёт голос и озвучивает ответ. Текст вопроса и предыдущая пара реплик автоматически передаются в Muse через OpenRouter. Не называй личные данные.|xAI Grok дауысты таниды және жауапты оқиды. Сұрағыңның мәтіні мен алдыңғы сұрақ-жауап OpenRouter арқылы Muse-ке автоматты түрде жіберіледі. Жеке деректерді айтпа.')}</p>
        ${action('live',icon('phone')+t('Начать звонок|Қоңырау шалу'),'callPrimary')}
        ${action('record',icon('microphone')+t('Продиктовать и проверить текст|Айтып, мәтінді тексеру'),'sheetRow')}
        ${action('chat',icon('chat-circle')+t('Написать вопрос|Сұрақ жазу'),'sheetRow')}`,'mic');
    }

    function startLive(){
      dismiss();interrupt();
      if(document.hidden)return;
      const button=$c('[data-call=mic]');
      let misses=0;
      const audio=YearlineDictation.create(state.lang,{
        continuous:true,
        progress(phase,seconds,level){
          if(live!==audio)return;
          const speaking=phase==='recording',listening=phase==='listening';
          if(speaking||listening)root.style.setProperty('--level',.17+(level||0)*1.5);
          if(speaking&&seconds<=5){
            const remaining=t(`Осталось ${seconds} с|${seconds} с қалды`);
            if(status.textContent!==remaining)status.textContent=remaining;
          }
          if(root.dataset.voice===phase)return;
          const afterReply=['playing','reading'].includes(root.dataset.voice);
          if(speaking||listening)stopVoice();
          root.dataset.voice=phase;
          root.classList.toggle('capturing',speaking||listening);
          root.classList.toggle('waiting',phase==='transcribing');
          geo.listening=speaking||listening;
          if(listening&&afterReply){
            status.textContent=t('Слушаю · говори дальше|Тыңдап тұрмын · айта бер');
            return;
          }
          caption.dataset.transient='1';
          if(speaking)caption.textContent=t('Слушаю тебя…|Сені тыңдап тұрмын…');
          if(listening)caption.textContent=t('Говори, я слушаю|Айта бер, тыңдап тұрмын');
          if(phase==='permission')caption.textContent=t('Ожидаю доступ к микрофону…|Микрофонға рұқсат күтіп тұрмын…');
          if(phase==='transcribing')caption.textContent=t('Распознаю речь…|Сөзді танып жатырмын…');
          status.textContent=phase==='permission'?'':t('Микрофон включён|Микрофон қосулы');
        },
        done({text,error,truncated,overlap}){
          if(live!==audio||away)return;
          if(error==='silence'&&++misses<3){
            audio.listen();
            caption.textContent=t('Повтори, пожалуйста|Қайталап жіберші');
            return;
          }
          if(error){
            interrupt();
            if(error==='cancelled')return;
            if(error==='idle'){
              status.textContent=t('Микрофон выключен после паузы|Үзілістен кейін микрофон өшті');
            }else chat(false,t(errors[error]||errors.service));
            return;
          }
          misses=0;
          const question=text.trim();
          if(/^(?:ерлан[, ]+)?(?:заверши(?:ть)? (?:звонок|разговор)|отключись|отбой|қоңырауды (?:аяқта|тоқтат)|сау бол)[.!?,\s]*$/iu.test(question)){
            leave();return;
          }
          if(truncated){
            interrupt();draft=question;
            chat(false,t('Вопрос длиннее 280 символов. Сократи его перед отправкой.|Сұрақ 280 таңбадан ұзын. Жібермес бұрын қысқарт.'));return;
          }
          // Suppress feedback if speaker echo still reached the microphone.
          const words=s=>s.toLocaleLowerCase().replace(/[^\p{L}\p{N} ]/gu,'').trim().split(/\s+/);
          const input=words(question),output=words(last?.text||'').join(' ');
          if(overlap&&input.length>=4&&output.includes(input.join(' '))){audio.listen();return}
          ask(question);
        }
      });
      live=audio;
      root.classList.add('inVoiceCall');
      $c('.soundWave').inert=true;
      button.dataset.label=t('Отключить|Өшіру');
      button.title=t('Выключить микрофон и остановить звонок|Микрофонды өшіріп, қоңырауды тоқтату');
      button.setAttribute('aria-label',button.title);
      button.setAttribute('aria-pressed','true');
      button.innerHTML=icon('microphone');
      audio.start();
    }

    function record(){
      dismiss();
      const button=$c('[data-call=mic]');
      let phaseBefore;
      const rec=YearlineDictation.create(state.lang,{
        progress(phase,seconds,level){
          if(recognizer!==rec)return;
          const listening=phase==='recording';
          if(listening){
            root.style.setProperty('--level',.14+level*1.4);
            const remaining=t(`Осталось ${seconds} с · нажми для остановки|Қалғаны ${seconds} с · тоқтату үшін бас`);
            if(status.textContent!==remaining)status.textContent=remaining;
          }else status.textContent='';
          if(phase===phaseBefore)return;
          phaseBefore=phase;
          root.classList.toggle('recording',listening);
          root.classList.toggle('waiting',phase==='transcribing');
          root.classList.toggle('capturing',listening);
          geo.listening=listening;
          caption.dataset.transient='1';
          caption.textContent=phase==='permission'?t('Ожидаю доступ к микрофону…|Микрофонға рұқсат күтіп тұрмын…'):
            listening?t('Слушаю тебя|Сені тыңдап тұрмын'):t('Распознаю речь…|Сөзді мәтінге айналдырып жатырмын…');
          const label=listening?'Остановить и распознать|Тоқтату және тану':'Отмена|Бас тарту';
          button.dataset.label=listening?t('Готово|Дайын'):t('Отмена|Бас тарту');
          button.title=t(label);button.setAttribute('aria-label',button.title);
          button.innerHTML=icon(listening?'stop':'x');
        },
        done({text,error,truncated}){
          if(recognizer!==rec)return;
          recognizer=null;interrupt();
          if(error==='cancelled')return;
          if(text)draft=text.slice(0,280);
          chat(false,error?t(errors[error]||errors.service):truncated?t('Оставлены первые 280 символов. Проверь вопрос.|Алғашқы 280 таңба қалды. Сұрақты тексер.'):t('Проверь текст и нажми отправить.|Мәтінді тексер де, жібер.'));
        }
      });
      recognizer=rec;rec.start();
    }
    function onFullscreen(){
      const el=$c('[data-call=full]');
      el.innerHTML=icon(document.fullscreenElement?'arrows-in':'arrows-out');
      el.title=document.fullscreenElement?t('Свернуть|Кішірейту'):t('На весь экран|Толық экран');
      el.setAttribute('aria-label',el.title);
    }
    document.addEventListener('fullscreenchange',onFullscreen);
    function leave(route=false,fromHistory=false){
      if(away)return;
      away=true;interrupt();dispose();session=null;
      if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});
      document.removeEventListener('fullscreenchange',onFullscreen);
      modal.removeEventListener('close',onEdit);
      compact.removeEventListener('change',dismiss);
      window.visualViewport?.removeEventListener('resize',resize);
      root.remove();underneath.forEach(el=>el.inert=false);
      document.body.classList.remove('inCall');
      if(!fromHistory)history.replaceState(null,'',origin);
      if(route){
        const question=historyLog.slice().reverse().find(item=>item.mine);
        if(question&&!state.drafts[current().id])state.drafts[current().id]=question.text;
        go(3);$('#letterCard').scrollIntoView({block:'start'});
      }else (trigger?.isConnected?trigger:$('[data-erlan]')||main).focus({preventScroll:true});
    }
    let beforeEdit;
    function onEdit(){
      if(away)return;
      updateBudget();
      if(beforeEdit&&beforeEdit!==state.edits)outcome();
      beforeEdit=null;
      if(compact.matches)budgetView();
    }
    function resize(){
      const h=window.visualViewport?.height||innerHeight;
      root.style.setProperty('--available',h+'px');
    }
    resize();
    window.visualViewport?.addEventListener('resize',resize);
    modal.addEventListener('close',onEdit);
    compact.addEventListener('change',dismiss);
    session={leave,dismiss,interrupt,root,get recording(){return !!(recognizer||live)}};
    root.addEventListener('submit',event=>{
      event.preventDefault();
      if(event.target.id==='mentorForm')ask($c('#askErlan').value.trim());
    });
    root.addEventListener('click',event=>{
      const el=event.target.closest('[data-call]');
      if(!el)return;
      const kind=el.dataset.call;
      switch(kind){
        case 'end':leave();break;
        case 'route':leave(true);break;
        case 'dismiss':dismiss();break;
        case 'full':
          if(document.fullscreenElement)document.exitFullscreen();
          else root.requestFullscreen?.().catch(()=>{status.textContent=t('Полный экран недоступен|Толық экран қолжетімсіз')});
          break;
        case 'sound':
          muted=!muted;
          el.innerHTML=icon(muted?'speaker-slash':'speaker-high');
          el.dataset.label=muted?t('Без звука|Дыбыссыз'):dockLabels.sound;
          el.title=muted?t('Включить звук|Дыбысты қосу'):t('Выключить звук|Дыбысты өшіру');
          el.setAttribute('aria-label',el.title);el.setAttribute('aria-pressed',String(muted));
          if(muted&&voice){live?.pause();stopVoice();readText()}
          else if(!muted&&!busy&&!recognizer&&!live)say(last,true);
          break;
        case 'mic':mic();break;
        case 'record':record();break;
        case 'live':startLive();break;
        case 'menu':interrupt();menu();break;
        case 'chat':interrupt();chat(true);break;
        case 'example':local(first,'first');break;
        case 'suggest':local(rentQuestion,'rent');break;
        case 'replay':if(!live){dismiss();say(last,true)}break;
        case 'budget':if(recognizer||live)interrupt();budgetView();break;
        case 'choose':interrupt();choose();break;
        case 'edit-k':case 'edit-a':
          dismiss();interrupt();beforeEdit=state.edits;edit(kind.at(-1));break;
        case 'rent':case 'undo':
          interrupt(true);
          if(kind==='rent')update('a',{mode:el.dataset.mode});
          else if(undo){state.edits=undo;undo=null;draw()}
          updateBudget();outcome();
          $c('[data-call=rent]').focus({preventScroll:true});break;
      }
    });
    updateBudget();
    root.tabIndex=-1;root.focus({preventScroll:true});
    say(clip('intro'));
  }
  document.addEventListener('click',e=>{
    const trigger=e.target.closest('[data-erlan]');
    if(trigger)connect(trigger);
  });
  document.addEventListener('keydown',e=>{
    if(!session||modal.open)return;
    if(e.key==='Escape'){
      if(session.recording)session.interrupt();
      else if(session.root.matches('.budgetOpen,.sheetOpen'))session.dismiss();
      else session.leave();
    }
  });
  addEventListener('popstate',()=>{
    if(location.hash==='#erlan')connect();
    else session?.leave(false,true);
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)session?.interrupt()});
  addEventListener('yearline-background',()=>session?.interrupt());
  addEventListener('offline',()=>{if(session?.recording)session.interrupt()});
  addEventListener('pagehide',()=>session?.leave(false,true));
  if(location.hash==='#erlan')connect();
})();
