'use strict';

const $ = selector => document.querySelector(selector);
const main = $('#main'), modal = $('#modal');
const read = (key, fallback) => {
  try { return JSON.parse(localStorage.getItem('yearline:'+key)) ?? fallback; }
  catch { return fallback; }
};
const store = (key, value) => {
  try { localStorage.setItem('yearline:'+key, JSON.stringify(value)); } catch {}
};
const saved = read('progress', []);
const earned = new Set(Array.isArray(saved) ? saved : []);
const pages = ['start','budget','practice','route'];
const state = {
  lang: read('lang','ru') === 'kk' ? 'kk' : 'ru',
  dark: read('dark',false) === true, page:Math.max(0,pages.indexOf(location.hash.slice(1))),
  index:location.hash==='#erlan'?careers.findIndex(c=>c.id==='programmer'):0, year:0, edits:{}, annual:false, choice:null, question:0, drafts:{}, person:0
};
let timer, toastID, undo;
const t = pair => localized(pair,state.lang);
const icon = name => `<svg class="icon" width="20" height="20" aria-hidden="true" viewBox="0 0 256 256" fill="currentColor">${glyphs[name]}</svg>`;
const art = n => `<img class="art" src="assets/icons/${n}.png" alt="">`;
const label = id => t(careers[id].label);
const current = () => careers[state.index];
const job = () => DATA.professions.find(p=>p.id===current().id);
const title = () => job().name[state.lang];
const cityID = c => c==='k'?'kokshetau':'astana';
const city = c => DATA.cities[cityID(c)].name[state.lang];
const money = formatTenge;
const calc = () => simulation(DATA,current(),state.year,state.edits);
const left = (s,c) => c==='k'?s.leftA:s.leftB;
const button = (act,text,cls='btn',attrs='')=>`<button type="button" class="${cls}" data-${act} ${attrs}>${text}</button>`;
const link = (url,text,ic='arrow-up-right',cls='link') => `<a class="${cls}" href="${url}" ${url.startsWith('https:')?'target="_blank" rel="noopener noreferrer"':''}>${text}${icon(ic)}</a>`;
const aria = text => `aria-label="${text}" title="${text}"`;
const pressed = val => `aria-pressed="${Boolean(val)}"`;
const shortYear = n => n===0?t('Старт|Басы'):`+${n}`;
const year = n=>n===0?t('Первая работа|Алғашқы жұмыс'):t(`Через ${n} ${n===1?'год':n<5?'года':'лет'}|${n} жылдан кейін`);
const sum = (n,cls='')=>`<span class="number ${cls} ${Math.abs(n)>=1e7?'large':''}">${money(n)}</span>`;
const more = (s,annual=false) => {
  if(!s.diff) return t('В обоих городах поровну|Екі қалада да бірдей');
  const where = s.more==='a'?t('в Кокшетау|Көкшетауда'):t('в Астане|Астанада');
  const diff = money(s.diff*(annual?12:1));
  return t(`На ${diff} больше ${where}|${where} ${diff} артық`);
};
const panelTitle = (heading,desc) => `<div class="pageTitle"><div><h1>${heading}</h1><p>${desc}</p></div>${jobButton()}</div>`;
const dataNote = () => button('info',`${icon('info')}${t('Пример · как считаем|Мысал · есептеу жолы')}`,'quiet');
const jobs = () => `<div class="jobs">${[0,1,2].map(i=>button(`job="${i}"`,`${art(careers[i].art)}${label(i)}`,'',pressed(i===state.index))).join('')}${button('jobs',`${state.index>2?label(state.index):t('Ещё 5|Тағы 5')} ${icon('caret-down')}`,'',pressed(state.index>2))}</div>`;
const jobButton = () => button('jobs',`${art(current().art)}<strong>${title()}</strong>${icon('caret-down')}`,'jobButton');
const avatar = (id) => `<img class="avatar" alt="" src="assets/people/${['aigerim','daniyar','gulnara','aliya','erlan','sabina'][id]}-256.png">`;
const rolePair = () => current().id==='nurse'?[2,3]:current().id==='programmer'?[4,5]:[0,1];
const people = ['Айгерим|Айгерім','Данияр','Гульнара|Гүлнар','Алия|Әлия','Ерлан','Сабина'];
const navItems=()=>[['compass',t('Обзор|Шолу')],['wallet',t('Бюджет|Бюджет')],['strategy',t('Проба|Сынақ')],['map-trifold',t('Маршрут|Бағыт')]];
const nav = () => navItems().map(([ic,text],i)=>button(`page="${i}"`,`${icon(ic)}<span>${text}</span>`,'navItem',i===state.page?'aria-current="page"':'')).join('');
const brand = () => yearlineMark(state.year)+'Yearline';
const introEffects = new Set();
function syncMark(){
  for(const effect of introEffects)effect.cancel();
  introEffects.clear();
  document.querySelectorAll('.ylMark').forEach(mark=>{
    mark.querySelectorAll('path').forEach((part,i)=>{
      part.setAttribute('fill',i+1===(state.year||5)?'var(--teal)':'currentColor');
    });
  });
}
const rewardKeys = () => ['year','budget',...careers.map(c=>c.id),'plan'];
function header(){
  const kk = state.lang==='kk';
  document.documentElement.lang=state.lang;
  document.documentElement.dataset.theme = state.dark?'dark':'light';
  $('meta[name="theme-color"]').content=state.dark?'#10141c':'#f4f6f8';
  document.title='Yearline · '+t('Кокшетау и Астана|Көкшетау мен Астана');
  $('#top').innerHTML=`<div class="topbar">
    ${button('page="0"',brand(),'brand')}
    <nav>${nav()}</nav>
    <div class="tools">
      ${button('prizes',`${icon('trophy')} ${rewardKeys().filter(k=>earned.has(k)).length}`,'prizes',aria(t('Мои достижения|Жетістіктерім')))}
      <div class="locale">${button('lang="ru"','Рус','',pressed(!kk))}${button('lang="kk"','Қаз','',pressed(kk))}</div>
      ${button('appearance',icon(state.dark?'sun':'moon'),'round',aria(t('Сменить тему|Түсті өзгерту')))}
    </div></div>`;
  $('#dock').innerHTML=nav();
}
function timeline(){
  return `<div class="timeline">
    ${button('play',icon(timer?'pause':'play'),'round primary',aria(timer?t('Пауза|Кідірту'):t('Показать пять лет|Бес жылды көрсету')))}
    <div class="scrubber" style="--progress:${state.year*20}%">
      <div class="ticks">${Array.from({length:6},(_,n)=>button(`year="${n}"`,`<i></i><span>${shortYear(n)}</span>`,n<=state.year?'seen':'',pressed(n===state.year)+' '+aria(year(n)))).join('')}</div>
      <input type="range" min="0" max="5" step="1" value="${state.year}" aria-label="${t('Годы работы|Жұмыс жылдары')}" aria-valuetext="${year(state.year)}" data-slider>
    </div></div>`;
}
function scenic(c,s){
  const value=left(s,c);
  return button(`inspect="${c}"`,`<span class="place"><i></i>${city(c)} ${icon('arrow-up-right')}</span>
    <span class="glassTotal">${sum(value)}<small>${t('в месяц|айына')}</small></span>`,'scene '+c);
}
function callLink(cls){
  return button('erlan',`<span class="erlanPic"></span><span><small>${t('Ерлан · ИИ-наставник|Ерлан · ЖИ-тәлімгер')}</small><b>${t('Поговорить с Ерланом|Ерланмен сөйлесу')}</b></span>${icon('waveform')}`,cls+' callLink');
}
function mobile(s){
  return `<div class="screenInner">
    <div class="miniBar"><div class="brand">${brand()}</div>${button('prizes',icon('trophy'),'round',aria(t('Мои достижения|Жетістіктерім')))}</div>
    <div class="mobileTitle"><h1>${t('Два будущих|Екі болашақ')}</h1>${jobButton()}</div>
    <div class="scenePair">${scenic('k',s)}${scenic('a',s)}</div>
    <div class="controls glass">
      <div class="period"><strong>${year(state.year)}</strong>${button('info',icon('info')+t('Пример|Мысал'),'quiet')}</div>
      ${timeline()}
    </div>
    <div class="resultLine">${more(s)}</div>
    ${button('page="1"',t('Настроить бюджет|Бюджетті баптау')+icon('arrow-right'),'btn primary wide')}
    <div class="mobileEvents">
      ${callLink('life')}
      ${button('story="k"',`${art(current().art)}<span><small>${city('k')} · ${year(state.year)}</small><b>${t(current().events[state.year])}</b></span>${icon('caret-right')}`,'life')}
      ${button('story="a"',`${art(scenarios[state.year][0])}<span><small>${city('a')} · ${year(state.year)}</small><b>${t(scenarios[state.year][1])}</b></span>${icon('caret-right')}`,'life')}
      ${button('split',icon('users')+(s.a.mode==='shared'?t('В Астане одному|Астанада жалғыз'):t('В Астане вдвоём|Астанада екеуара')),'btn wide')}
    </div>
    <div class="insetNav">${nav()}</div>
  </div>`;
}
const scenarios = [
  ['train','Переезд в Астану|Астанаға көшу','Посчитай разовые расходы|Бір реттік шығындарды есепте'],
  ['key','Поиск соседа|Бірге тұратын адам іздеу','Можно делить аренду|Жалдау ақысын бөлісуге болады'],
  ['books','Курсы после работы|Жұмыстан кейінгі курс','Новое направление|Жаңа бағыт'],
  ['briefcase','Смена места работы|Жұмыс ауыстыру','Обсудить условия|Шарттарды талқылау'],
  ['house','Жильё ближе к центру|Орталыққа жақын үй','Проверить цену аренды|Жалдау ақысын тексеру'],
  ['cap','Смена роли в команде|Топтағы рөлдің өзгеруі','Взять больше задач|Көбірек міндет алу']
];
function floatCards(c,s){
  const {salary,rent,transport} = s[c], total = rent+transport+Math.max(0,left(s,c))||1;
  const [object,event,detail] = c==='k'?[current().art,current().events[state.year],`${t('На руки|Таза жалақы')} · ${money(salary)}`]:scenarios[state.year];
  return `<div class="floatGroup ${c}">
    ${button(`inspect="${c}"`,`
      <span class="name"><i></i>${city(c)} ${icon('arrow-up-right')}</span>
      ${sum(left(s,c))}
      <span class="muted">${t('остаётся в месяц · пример|айына қалады · мысал')}</span>
      <span class="split"><i style="flex:${Math.max(0,left(s,c))/total}"></i><i style="flex:${rent/total}"></i><i style="flex:${transport/total}"></i></span>`,'floatCard amount')}
    ${button(`story="${c}"`,`${art(object)}<span><small>${city(c)} · ${year(state.year)}</small><b>${t(event)}</b><span class="muted">${t(detail)}</span></span>`,'floatCard event')}
    ${c==='k'?callLink('floatCard mentor'):
      button('split',`${art('key')}<span><small>${t('Жильё в Астане|Астанадағы баспана')}</small><b>${s.a.mode==='shared'?t('Снимать одному|Жалғыз тұру'):t('Снять вдвоём|Бірге жалдау')}</b><span class="muted">${money(s.a.mode==='shared'?s.a.fullRent:Math.round(s.a.fullRent/2))} ${t('в месяц|айына')}</span></span>${icon('arrows-left-right')}`,'floatCard shared')}
  </div>`;
}
function overview(s){
  return `<section class="overview">
    <div class="intro"><h1>${t('Кокшетау или Астана?|Көкшетау әлде Астана?')}</h1>
      <p>${t('Выбери профессию и сравни первые пять лет работы в двух городах.|Мамандық таңдап, екі қаладағы алғашқы бес жұмыс жылыңды салыстыр.')}</p>
      ${jobs()}
    </div>
    <div class="stage">
      <div class="hand"><div class="screen">${mobile(s)}</div></div>
      ${floatCards('k',s)}${floatCards('a',s)}
    </div>
    <div class="below">${dataNote()}<span>YOUTHERA 2026</span></div>
  </section>`;
}
const modes = [['solo','Целиком|Толық'],['shared','Вдвоём|Екеуара'],['family','Без аренды|Ақысыз']];
function segment(arr,selected,type) {
  return `<div class="segmented">${arr.map(([key,text])=>button(`${type}="${key}"`,t(text),'',pressed(key===selected))).join('')}</div>`;
}
function costs(c,s){
  const b=s[c], factor=state.annual?12:1;
  const value=left(s,c)*factor;
  const rows=[
    [t('Зарплата на руки|Таза жалақы'),b.salary,''],
    [t('Моя часть аренды|Менің жалдау ақым'),b.rent,'−'],
    [t('Проезд|Жол ақысы'),b.transport,'−']
  ];
  return `<article class="card cityCard ${c}">
    <div class="panorama"><span class="place"><i></i>${city(c)}</span>
      ${button(`edit="${c}"`,icon('pencil-simple')+t('Свои суммы|Өз сомам'),'btn')}
    </div>
    <div class="pad">
      <div class="blockLabel">${t('Аренда|Жалдау')} · ${money(b.fullRent)} ${t('в месяц|айына')}</div>
      ${segment(modes,b.mode,'mode-'+c)}
      <div class="breakdown">${rows.map(([text,n,sign])=>`<div class="spread"><span>${text}</span><strong>${sign}${money(n*factor)}</strong></div>`).join('')}</div>
      <div class="bottomSum">
        <span>${value<0?t('Не хватает|Жетіспейді'):t('Остаётся|Қалады')} ${state.annual?t('за год|жылына'):t('в месяц|айына')}</span>
        ${sum(value,value<0?'loss':'')}
      </div>
    </div></article>`;
}
function threshold(s){
  const salary = s.salaryTarget<0?t('Даже при нулевой зарплате в Астане останется больше.|Астанада жалақы нөл болса да көбірек қалады.'):
    t(`При зарплате <b>${money(s.salaryTarget)}</b> в месяц в Астане остатки сравняются.|Астанадағы айлық жалақы <b>${money(s.salaryTarget)}</b> болса, қалдықтар теңеседі.`);
  const rent = s.rentTarget<0?t('Одной экономии на аренде не хватит.|Тек жалдау ақысын үнемдеу жеткіліксіз.'):
    t(`Другой вариант — платить за жильё в Астане <b>${money(s.rentTarget)}</b> в месяц со своей стороны.|Немесе Астанадағы баспанаға айына өз үлесің ретінде <b>${money(s.rentTarget)}</b> төлеу керек.`);
  return `<div class="card threshold">
    <div class="row">${art('coins')}<div><small>${t('Разница|Айырма')} · ${state.annual?t('за 12 месяцев|12 айға'):t('за месяц|айына')}</small><h2>${more(s,state.annual)}</h2></div></div>
    <p>${s.diff?`${salary} ${rent}`:t('Сейчас в двух городах остаётся одинаковая сумма. Измени один расход и сравни ещё раз.|Қазір екі қалада да бірдей сома қалады. Бір шығынды өзгертіп, қайта салыстыр.')}</p>
    <div class="actions">
    ${s.diff && s.salaryTarget>=0 && s.salaryTarget<=MAX_AMOUNT?button('match',icon('scales')+t('Уравнять остатки|Қалдықты теңестіру'),'btn'):''}
    ${button('split',icon('users')+(s.a.mode==='shared'?t('В Астане одному|Астанада жалғыз'):t('В Астане вдвоём|Астанада екеуара')),'btn')}
    </div>
  </div>`;
}
function budgetPage(s){
  return `<section class="page">
    ${panelTitle(t('Сколько останется?|Қанша қалады?'),t('Из зарплаты вычитаем только жильё и проезд. Еда и другие расходы впереди.|Жалақыдан тек баспана мен жол ақысын шегереміз. Тамақ пен өзге шығындар әлі бар.'))}
    <div class="card toolbar">
      <strong>${year(state.year)}</strong>${timeline()}
      ${segment([['m','Месяц|Ай'],['y','Год|Жыл']],state.annual?'y':'m','period')}
    </div>
    <div class="spread toolsNote">
      ${dataNote()}
      <div class="actions">${undo?button('undo',icon('arrow-counter-clockwise')+t('Отменить|Болдырмау'),'quiet'):''}
      ${Object.keys(state.edits).length?button('reset',icon('arrows-clockwise')+t('Сбросить|Тазарту'),'quiet'):''}</div>
    </div>
    <div class="grid cities">${['k','a'].map(c=>costs(c,s)).join('')}</div>
    <div class="rentReference">
      ${button('rates',icon('house')+t('Сравнить аренду по площади|Ауданы бойынша жалдау ақысын салыстыру')+icon('caret-right'),'link')}
      <small>${t('Бюро национальной статистики · ноябрь 2026|Ұлттық статистика бюросы · 2026 жылғы қараша')}</small>
    </div>
    <div class="grid bottomGrid">${threshold(s)}
      <div class="card invite">
        ${art(current().art)}
        <small>${title()}</small><h2>${t(current().title)}</h2>
        ${button('page="2"',t('Пройти пробу|Сынақтан өту')+icon('arrow-right'),'btn primary')}
      </div>
    </div>
    <div class="card eventList"><div class="spread"><h2>${t('Пять лет работы|Бес жұмыс жылы')}</h2><small>${t('Пример, не прогноз|Болжам емес, мысал')}</small></div>
    <div class="events">${current().events.map((event,i)=>button(`year="${i}"`,`
      <span>${year(i)}</span>${art(i===0?current().art:['','key','books','laptop','briefcase','cap'][i])}<b>${t(event)}</b>`,'',pressed(state.year===i))).join('')}</div>
    <p class="hint">${t('Временная шкала меняет только учебные зарплаты. Каждое событие — возможный сюжет без гарантии повышения.|Уақыт шкаласында тек шартты жалақы өзгереді. Оқиғалар жұмыста өсуге кепілдік бермейді.')}</p></div>
  </section>`;
}
function practice(s){
  const p=current(), ok=state.choice===p.answer, attempted=state.choice!==null;
  const count=careers.filter(item=>earned.has(item.id)).length;
  return `<section class="page">
    ${panelTitle(t('Попробуй профессию|Мамандықты сынап көр'),t('Одна рабочая ситуация. Решай в своём темпе, попыток сколько угодно.|Бір жұмыс жағдайын шешіп көр. Асықпа, қалағаныңша қайталай аласың.'))}
    <div class="grid twoCol">
      <div class="card task">
        <div class="row">${art(p.art)}<div><small>${title()}</small><h2>${t(p.title)}</h2></div></div>
        <p class="story">${t(p.story)}</p>
        ${p.id==='teacher'?`<div class="miniSums">${['k','a'].map(c=>`<div class="${c}"><small>${city(c)} · ${t('на руки|таза')}</small>${sum(s[c].salary)}</div>`).join('')}</div>`:''}
        ${p.options.map((option,i)=>button(`answer="${i}"`,`<span>${'ABC'[i]}</span>${t(option)}${i===state.choice?icon(ok?'check-circle':'x'):''}`,'option '+(i===state.choice?(ok?'right':'wrong'):''),pressed(state.choice===i))).join('')}
        ${attempted?`<div class="feedback ${ok?'right':'wrong'}" role="status"><strong>${ok?t('Верно!|Дұрыс!'):t('Попробуй ещё раз|Тағы бір рет байқап көр')}</strong><p>${ok?t(p.lesson):t('Перечитай условие и выбери другой вариант. Можно открыть объяснение.|Шартты қайта оқып, басқа жауапты таңда. Түсіндірмені ашуға болады.')}</p>
        ${ok?'':`<details><summary>${t('Объяснение|Түсіндірме')}</summary>${t(p.lesson)}</details>`}</div>`:''}
        <div class="actions">${ok?button('page="3"',t('К местным возможностям|Жергілікті мүмкіндіктер')+icon('arrow-right'),'btn primary'):button('page="1"',icon('arrow-left')+t('Бюджет|Бюджет'),'btn')}
        ${button('jobs',t('Другая профессия|Басқа мамандық'),'quiet')}</div>
      </div>
      <aside class="stack">
        ${callLink('card')}
        <div class="card collection">
          <div class="spread"><h2>${t('Мои навыки|Дағдыларым')}</h2><b>${count} / ${careers.length}</b></div>
          <div class="meter"><i style="width:${count/8*100}%"></i></div>
          <div class="skillGrid">${careers.map((v,i)=>button(`job="${i}"`,icon(v.icon)+`<span>${label(i)}</span>${earned.has(v.id)?icon('check-circle'):''}`,earned.has(v.id)?'done':'',pressed(i===state.index))).join('')}</div>
          ${button('prizes',icon('trophy')+t('Все достижения|Барлық жетістіктер'),'link')}
        </div>
        <div class="card askCard">${avatar(rolePair()[0])}<small>${t('Идея для встречи|Кездесу идеясы')}</small>
          <h3>${t(p.ask)}</h3>${button('mentor',t('Подготовить вопрос|Сұрақ дайындау')+icon('arrow-right'),'link')}
        </div>
      </aside>
    </div>
  </section>`;
}
function sources(){
  const center=`https://www.enbek.kz/${state.lang}/zaniatost/czn-contacts/02/02400/show`;
  const uni=`https://shokan.edu.kz/${state.lang}/`;
  const program=current().program;
  const hh = 'https://kokshetau.hh.kz/search/vacancy?text='+encodeURIComponent(job().name.ru.split(' / ')[0]);
  return `<aside class="stack programs">
    <section class="card local">
      <div class="panorama k"><span class="place">${icon('map-pin')}${city('k')}</span></div>
      <div class="pad">
        <h2>${t('Карьерный центр Кокшетау|Көкшетау қаласының Мансап орталығы')}</h2>
        <p>${t('Ул. Сулейменова, 23/1 · Для граждан|Сүлейменов көшесі, 23/1 · Азаматтарға')}</p>
        <p>${t('Спроси, где школьнику познакомиться с этой работой и какие есть программы для подростков.|Оқушы осы жұмыспен қайда таныса алатынын және жасөспірімдерге қандай бағдарламалар барын сұра.')}</p>
        <div class="actions">${link('tel:+77162901035','+7 (716) 290 10 35','phone','btn primary')}${link(center,t('Адрес на Enbek|Enbek мекенжайы'))}</div>
        <small>${t('Звонок по твоему выбору. Обсуди его со взрослым.|Қоңырау шалу өз еркіңде. Алдымен ересекпен ақылдас.')}</small>
      </div>
    </section>
    ${program?`<div class="card pad">
      <div class="row">${art('cap')}<div><small>Ualikhanov University · ${program[0]}</small><h3>${t(program[1])}</h3></div></div>
      <div class="actions">${link(uni+'educational-programs/'+program[2]+'/',t('Программа|Бағдарлама'))}${link(uni+'undergraduate/',t('Приёмная комиссия|Қабылдау комиссиясы'))}</div>
      ${link('tel:+77162721112','+7 (7162) 72 11 12','phone','btn')}
    </div>`:''}
    <div class="card pad">
      <h3>${t('Посмотреть вакансии|Бос жұмыс орындары')}</h3>
      ${link(`https://www.enbek.kz/${state.lang}/search/vacancy?tag=school`,t('Школьникам · Enbek|Оқушыларға · Enbek'))}
      ${link(hh,t('По профессии · hh.kz|Мамандық бойынша · hh.kz'))}
      <p class="hint">${t('На внешнем сайте проверь город, возраст и условия. Вакансии для взрослых помогут узнать требования после учёбы.|Сыртқы сайттан қаланы, жас шегін және шарттарды тексер. Ересектерге арналған бос орындар оқу аяқталған соң не қажет екенін көрсетеді.')}</p>
    </div>
  </aside>`;
}
const questions = () => [current().ask,
  'Где в Кокшетау можно увидеть эту работу вживую вместе с классом?|Көкшетауда бұл жұмысты сыныппен бірге қайда көре аламыз?',
  'Чему лучше научиться до первой практики?|Алғашқы тәжірибеге дейін нені үйренген дұрыс?'];
function letter(){
  const q=state.drafts[current().id]?.trim() || t(questions()[state.question]);
  return t(`Здравствуйте! Нашему классу интересна профессия «${title()}». Помогите, пожалуйста, организовать в Кокшетау разговор со специалистом на 15 минут в вашем присутствии.|Сәлеметсіз бе! Сыныбымызға «${title()}» мамандығы қызық. Көкшетауда өзіңіз қатысатын маманмен 15 минуттық кездесу ұйымдастыруға көмектесіңізші.`)+'\n\n'+q+'\n\n'+t('Подскажите, получится ли провести такую встречу? Спасибо!|Мұндай кездесу өткізуге бола ма? Рақмет!');
}
function printablePlan(){
  const s = calc();
  return `<article class="printPlan">
    <div class="spread"><span class="brand">${brand()}</span><span>YOUTHERA · ${city('k')}</span></div>
    <h1>${title()}</h1><p>${year(state.year)} · ${t('Пример месячного бюджета|Айлық бюджет мысалы')}</p>
    <div class="grid">${['k','a'].map(c=>`<div class="${c}"><h2>${city(c)}</h2>${sum(left(s,c))}
    <p>${money(s[c].salary)} − ${money(s[c].rent)} − ${money(s[c].transport)}</p></div>`).join('')}</div>
    <h3>${more(s)}</h3>
    <p>${t('Зарплата на руки за вычетом аренды и проезда. Еда и другие расходы не учтены. Начальные суммы учебные. Аренду можно оценить по ставкам БНС за ноябрь 2026 года.|Таза жалақыдан жалдау және жол ақысы шегерілді. Тамақ пен өзге шығындар есептелмеді. Бастапқы сомалар шартты. Жалға алу құнын 2026 жылғы қарашадағы ҰСБ дерегі бойынша есептеуге болады.')}</p>
    <h2>${t('Мой следующий шаг|Келесі қадамым')}</h2>
    ${job().paths.map(step=>`<p>${step[state.lang]}</p>`).join('')}
    ${earned.has(current().id)?`<h3>${icon('check-circle')} ${t(current().skill)}</h3>`:''}
    <div class="contact"><h3>${t('Карьерный центр Кокшетау|Көкшетау қаласының Мансап орталығы')}</h3>
    <p>${t('Ул. Сулейменова, 23/1|Сүлейменов көшесі, 23/1')} · +7 (716) 290 10 35</p>
    ${current().program?`<p>Ualikhanov University · ${current().program[0]} · +7 (7162) 72 11 12</p>`:''}</div>
    <h2>${t('Черновик для учителя|Мұғалімге арналған хат жобасы')}</h2><p class="printLetter"></p>
  </article>`;
}

function route(){
  return `<section class="page">
    ${panelTitle(t('Первый шаг в Кокшетау|Көкшетаудағы алғашқы қадам'),t('Выбери, что тебе ближе — разговор с классом или консультация в городе.|Сыныппен кездесуді немесе қаладағы кеңесті таңда.'))}
    <div class="grid twoCol">
      <div class="stack">
        <section class="card roadmap">
          <h2>${t('Путь в профессию|Мамандыққа жол')}</h2>
          ${[2,0,1].map((n,i)=>`<div class="path"><span>${i+1}</span><p>${job().paths[n][state.lang]}</p></div>`).join('')}
        </section>
        <section class="card letterCard" id="letterCard">
          <div class="row">${art('chat')}<div><small>${t('Встреча через учителя|Мұғалім арқылы кездесу')}</small><h2>${t('Вопрос специалисту|Маманға сұрақ')}</h2></div></div>
          <div class="roles">${rolePair().map((id,i)=>button(`person="${i}"`,`${avatar(id)}<span><b>${t(people[id])}</b><small>${i?t('Профориентатор|Кәсіби бағдар беруші'):t('Специалист|Маман')}</small></span>`,'role',pressed(state.person===i))).join('')}</div>
          <small>${t('Персонажи подсказывают вопросы. Это примеры, встречи с ними не назначаются.|Кейіпкерлер сұрақ таңдауға көмектеседі. Олармен кездесу жоспарланбайды.')}</small>
          <div class="prompts">${questions().map((q,i)=>button(`question="${i}"`,t(q),'prompt',pressed(state.question===i && !state.drafts[current().id]?.trim()))).join('')}</div>
          <label for="own">${t('Свой вопрос без имён и контактов|Аты-жөн мен байланыс деректерінсіз өз сұрағың')}</label>
          <textarea id="own" rows="2" maxlength="280" autocomplete="off" placeholder="${t('Или оставь один из примеров выше|Немесе жоғарыдағы сұрақты қалдыр')}"></textarea>
          <h3>${t('Черновик для учителя|Мұғалімге арналған хат жобасы')}</h3>
          <div class="letter" id="letter"></div>
          <div class="actions">
            ${button('copy',icon('copy')+t('Скопировать|Көшіру'),'btn primary')}
            ${button('saveLetter',icon('download-simple')+t('Скачать письмо|Хатты жүктеу'))}
          </div>
          <p class="hint">${t('Передай текст учителю самостоятельно. Ничего не отправлено. Договорись о групповой встрече в присутствии взрослого.|Хатты мұғалімге өзің бер. Ештеңе жіберілмеді. Ересек адам қатысатын топтық кездесу туралы келіс.')}</p>
        </section>
        <div class="card actions pad">
          ${button('savePlan',icon('download-simple')+t('Скачать мой маршрут|Бағытымды жүктеу'),'btn primary')}
          ${button('print',icon('file-text')+t('Печать / PDF|Басып шығару / PDF'))}
          ${button('reminder',icon('calendar-plus')+t('Напоминание|Еске салу'))}
        </div>
      </div>${sources()}
    </div>
    ${printablePlan()}
    <p class="hint footer">${t('Открытые контакты проверены 14.12.2026. Организации не подтверждали участие в проекте.|Ашық деректер 14.12.2026 күні тексерілді. Ұйымдар жобаға қатысатынын растаған жоқ.')}</p>
  </section>`;
}
function refreshLetter(){
  if(!$('#letter'))return;
  $('#letter').textContent=letter();
  $('.printLetter').textContent=letter();
  document.querySelectorAll('[data-question]').forEach((el,i)=>el.setAttribute('aria-pressed',String(state.question===i&&!$('#own').value.trim())));
}
function saveFile(name,data,type='text/plain;charset=utf-8'){
  if(window.webkit?.messageHandlers?.yearlineShare){
    window.webkit.messageHandlers.yearlineShare.postMessage({name,data});return;
  }
  const url=URL.createObjectURL(new Blob([data],{type}));
  const a=document.createElement('a');
  a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function exportPlan(){
  const s=calc();
  const summary=['Yearline · '+title(),year(state.year),t('Сценарий на месяц. Учебные или введённые суммы. Еда и другие расходы не учтены.|Бір айға арналған мысал. Шартты не өзің енгізген сома. Тамақ және өзге шығындар есепке алынбаған.'),
    ...['k','a'].map(c=>`${city(c)} · ${money(s[c].salary)} − ${money(s[c].rent)} − ${money(s[c].transport)} = ${money(left(s,c))}`),
    more(s),t('Зарплата в Астане для равенства|Теңесу үшін Астанадағы жалақы')+' · '+(s.salaryTarget<0?'—':money(s.salaryTarget)),
    '',...job().paths.map(p=>p[state.lang]),...(earned.has(current().id)?[t(current().skill)]:[]),
    '',t('Карьерный центр Кокшетау|Көкшетау қаласының Мансап орталығы')+' · +7 (716) 290 10 35',
    ...Array.from(document.querySelectorAll('aside a[href^="https:"]'),a=>a.textContent+' · '+a.href),
    '',t('Черновик для учителя · передай самостоятельно|Мұғалімге арналған хат жобасы · өзің бер'),letter()];
  saveFile('Yearline-'+current().id+'.txt',summary.join('\n'));
  award('plan');
}
function reminderForm(){
  const next = new Date();next.setDate(next.getDate()+1);
  const day = d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
  openModal(t('Личное напоминание|Жеке еске салу'),`<form id="remind"><p>${t('Напомнить себе показать черновик учителю. Это не запись на встречу.|Хат жобасын мұғалімге көрсетуді еске салу. Бұл кездесуге жазылу емес.')}</p>
    <label>${t('Дата|Күні')}<input required type="date" min="${day(new Date())}" value="${day(next)}" name="day"></label>
    <button class="btn primary">${icon('calendar-plus')}${t('Скачать для календаря|Күнтізбеге жүктеу')}</button></form>`);
}
function calendar(date){
  const uid=Date.now()+'-'+current().id+'@yearline.local';
  const summary=t('Показать учителю вопрос|Мұғалімге сұрақты көрсету')+' · '+title();
  const dt=new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Yearline//Kokshetau//EN','BEGIN:VEVENT','UID:'+uid,'DTSTAMP:'+dt,
    'DTSTART;VALUE=DATE:'+date.replaceAll('-',''),'SUMMARY:'+summary,'END:VEVENT','END:VCALENDAR',''];
  saveFile('Yearline.ics',lines.map(line=>line.replace(/(.{23})(?=.)/gu,'$1\r\n ')).join('\r\n'),'text/calendar;charset=utf-8');
}
function openModal(heading,body){
  if(timer){stop();draw();}
  modal.innerHTML=`<div class="spread"><h2 id="modal-title">${heading}</h2>${button('close',icon('x'),'round',aria(t('Закрыть|Жабу')))}</div>${body}`;
  modal.showModal();
  modal.scrollTop=0;
}
function showJobs(){
  openModal(t('Выбери профессию|Мамандық таңда'),`<div class="picker">${careers.map((p,i)=>button(`job="${i}"`,`
    <span class="symbol">${icon(p.icon)}</span><span><b>${DATA.professions.find(j=>j.id===p.id).name[state.lang]}</b><small>${t(p.title)}</small></span>
    ${i===state.index?icon('check'):icon('caret-right')}`,'',pressed(i===state.index))).join('')}</div>`);
}
function edit(c){
  const b=calc()[c];
  const inputs=[['salary',t('Зарплата на руки|Таза жалақы'),b.salary],['rent',t('Аренда целиком|Толық жалдау ақысы'),b.fullRent],['transport',t('Проезд|Жол ақысы'),b.transport]];
  openModal(city(c),`<form id="edit" data-city="${c}">
    <p>${title()} · ${year(state.year)}</p>
    <p class="hint">${t('Суммы за месяц в тенге. Зарплата изменится только для этой профессии и года. Аренда и проезд — для всех лет и профессий в этом городе.|Бір айға теңгемен. Жалақы тек осы мамандық пен жыл үшін өзгереді. Жалдау және жол ақысы осы қалада барлық жылдар мен мамандықтар үшін өзгереді.')}</p>
    ${inputs.map(([k,label,n])=>`<label>${label}<input type="text" name="${k}" value="${n}" inputmode="numeric" autocomplete="off" required></label>`).join('')}
    <p class="hint">${t('Условия жилья|Баспана шарты')} · ${t(modes.find(m=>m[0]===b.mode)[1])}</p>
    <div id="preview" aria-live="polite"></div>
    <div class="actions"><button class="btn primary" type="submit">${t('Применить|Қолдану')}</button>${button('close',t('Отмена|Бас тарту'))}</div>
  </form>`);
  getEdits();
}
function getEdits(){
  const form=$('#edit'), c=form.dataset.city;
  const data={},preview=$('#preview');
  let valid=true;
  for(const input of form.querySelectorAll('input')){
    const n=validAmount(input.value);
    data[input.name]=n;
    input.setAttribute('aria-invalid',String(n===null));
    if(n===null)valid=false;
  }
  form.querySelector('[type=submit]').disabled=!valid;
  if(!valid){
    preview.textContent=t('Укажи целую сумму от 0 до 100 000 000 ₸ в каждом поле.|Әр өріске 0 мен 100 000 000 ₸ аралығындағы бүтін соманы енгіз.');
    return null;
  }
  const mode=calc()[c].mode;
  const b=budget(data,mode,cityID(c));
  preview.textContent=`${money(b.salary)} − ${money(b.rent)} − ${money(b.transport)} = ${money(calcLeft(b.salary,b.rent,b.transport))}`;
  return data;
}
function compareRates(){
  const rates=DATA.rentalRates;
  openModal(t('Аренда по площади|Ауданға қарай жалдау ақысы'),`<form id="rates">
    <p>${t('Сравни одинаковую площадь в двух городах. Берём среднюю плату за 1 м² благоустроенного жилья в ноябре 2026 года.|Екі қаладағы ауданы бірдей баспананы салыстыр. 2026 жылғы қарашадағы абаттандырылған тұрғын үйдің 1 м² үшін орташа жалдау ақысын қолданамыз.')}</p>
    <label class="areaControl"><span class="spread">${t('Площадь квартиры|Пәтер ауданы')} <output id="areaValue" for="area"></output></span>
      <input name="area" id="area" type="range" min="20" max="90" step="1" value="35"></label>
    <div class="rentEstimates">${['k','a'].map(c=>`<div class="spread"><span><b>${city(c)}</b><small>${money(rates[cityID(c)])} / м²</small></span><strong id="estimate-${c}"></strong></div>`).join('')}</div>
    <p class="hint">${t('Это оценка за месяц. Цена конкретной квартиры зависит от района и состояния. Обновим полную аренду в обоих городах для всех профессий и лет. Твоя доля останется прежней.|Бұл айлық есеп. Нақты баға аудан мен үйдің жағдайына байланысты. Екі қалада да барлық мамандық пен жыл үшін толық жалдау ақысы өзгереді. Сенің үлесің сақталады.')}</p>
    ${link(rates.source,t('БНС Казахстана, таблица 2 (XLSX)|ҚР ҰСБ, 2-кесте (XLSX)'))}
    <div class="actions"><button class="btn primary" type="submit">${t('Применить к бюджету|Бюджетке қолдану')}</button>${button('close',t('Отмена|Бас тарту'))}</div>
  </form>`);
  updateEstimates();
}
function updateEstimates(){
  const area=Number($('#area').value);
  $('#areaValue').textContent=area+' м²';
  const edits={...state.edits};
  for(const c of ['k','a']){
    const key=cityID(c), rent=area*DATA.rentalRates[key];
    $('#estimate-'+c).textContent=money(rent);
    edits[key]={...edits[key],rent};
  }
  return edits;
}
function about(){
  openModal(t('Как считаем|Қалай есептейміз'),`<div class="explain">
    <p>${t('Учебный пример для старшеклассников. Все исходные суммы условные. Вакансии и цены с сайтов автоматически не подгружаются.|Жоғары сынып оқушыларына арналған мысал. Барлық бастапқы сома шартты. Сайттардан бос жұмыс орындары мен бағалар автоматты түрде жүктелмейді.')}</p>
    <strong>${t('Остаток = зарплата на руки − твоя аренда − проезд|Қалдық = таза жалақы − сенің жалдау ақың − жол ақысы')}</strong>
    <p>${t('Продукты, коммунальные услуги, депозит и переезд в расчёт не входят. Год — 12 одинаковых месяцев. Вдвоём платишь половину с округлением до тенге. Без аренды твоя доля равна нулю.|Тамақ, коммуналдық төлемдер, кепіл мен көшу шығыны есепке алынбаған. Бір жылда 12 бірдей ай. Екеуара тұрсаң, жартысын теңгеге дейін дөңгелектеп төлейсің. Ақысыз тұрсаң, үлесің нөлге тең.')}</p>
    <p>${t('Пять лет — вымышленный сценарий роста зарплаты при постоянных расходах. События не меняют бюджет автоматически. Сравнивай также интерес к работе, время и близких.|Бес жыл тұрақты шығын мен жалақы өсімінің шартты мысалын көрсетеді. Оқиғалар бюджетті автоматты түрде өзгертпейді. Жұмысқа қызығушылықты, уақытты және жақындарыңды да ескер.')}</p>
    <p>${t('Суммы и вопросы хранятся до перезагрузки страницы. В браузере остаются только язык, тема и достижения. При переходе по ссылке действуют правила внешнего сайта.|Сомалар мен сұрақтар бет қайта жүктелгенге дейін сақталады. Браузерде тек тіл, түс және жетістіктер қалады. Сыртқы сілтемеде сол сайттың ережесі қолданылады.')}</p>
    ${button('page="1"',t('Открыть бюджет|Бюджетті ашу')+icon('arrow-right'),'btn primary')}
  </div>`);
}
function prizes(){
  const rewards=[['year','train','Посмотри пятый год|Бесінші жылды қара'],['budget','coins','Измени условия бюджета|Бюджет шарттарын өзгерт'],
    ...careers.map(c=>[c.id,c.art,c.skill]),['plan','cap','Скачай свой маршрут|Бағытыңды жүкте']];
  openModal(t('Мои достижения|Жетістіктерім'),`<p class="hint">${t('На этом устройстве. Реши задачу, чтобы открыть навык.|Осы құрылғыда. Дағдыны ашу үшін тапсырманы орында.')}</p>
    <div class="rewards">${rewards.map(([key,item,text],i)=>`<div class="reward ${earned.has(key)?'done':''}">${art(item)}<span><b>${t(text)}</b><small>${i>=2 && i<10?label(i-2):'Yearline'}</small></span>${icon(earned.has(key)?'check-circle':'lock-key')}</div>`).join('')}</div>
    <div class="actions">${button('page="2"',t('К заданиям|Тапсырмаларға'),'btn primary')}${button('clear',t('Стереть прогресс|Жетістіктерді өшіру'),'quiet')}</div>`);
}
function toast(message){
  $('#toast').textContent=message;
  clearTimeout(toastID);
  toastID=setTimeout(()=>$('#toast').textContent='',3000);
}
function award(key){
  if(earned.has(key))return;
  earned.add(key);store('progress',[...earned]);
  header();
  const learned=careers.find(c=>c.id===key);
  toast(learned?t(learned.skill):t('Открыто достижение|Жетістік ашылды'));
}
function update(c,changes){
  undo=state.edits;
  const key=cityID(c),cityEdits={...state.edits[key]};
  const {salary,...rest}=changes;
  if(salary!==undefined){
    const id=current().id;
    cityEdits.salaries={...cityEdits.salaries,[id]:{...cityEdits.salaries?.[id],[state.year]:salary}};
  }
  state.edits={...state.edits,[key]:{...cityEdits,...rest}};
  if(JSON.stringify(calc())!==JSON.stringify(simulation(DATA,current(),state.year,undo)))award('budget');
  draw();
  $('#live').textContent=more(calc());
}
function draw(){
  header();
  main.innerHTML=[overview,budgetPage,practice,route][state.page](calc());
  if(state.page===3){
    $('#own').value=state.drafts[current().id]||'';
    refreshLetter();
  }
}
function stop(){
  clearInterval(timer);
  timer=null;
}
function go(page,historyChange=false){
  stop();
  modal.close();
  if(state.page!==page&&!historyChange)history.pushState(null,'','#'+pages[page]);
  state.page=page;
  draw();
  main.focus({preventScroll:true});
  window.scrollTo(0,0);
}
function moveYear(n,auto=false){
  state.year=n;
  syncMark();
  if(!auto||n===5)stop();
  if(!auto&&n===5)award('year');
  const slider=$('[data-slider]');
  // Preserve the live range control through a drag or keyboard interaction.
  const source=document.createElement('template');
  source.innerHTML=(state.page===0?overview:budgetPage)(calc());
  const next=source.content.querySelector('[data-slider]');
  const focused=slider===document.activeElement;
  slider.value=n;slider.setAttribute('aria-valuetext',year(n));
  const liveTimeline=slider.closest('.timeline');
  liveTimeline.querySelector('.ticks').innerHTML=next.parentElement.querySelector('.ticks').innerHTML;
  liveTimeline.querySelector('.scrubber').style.setProperty('--progress',`${n*20}%`);
  liveTimeline.querySelector('[data-play]').replaceWith(source.content.querySelector('[data-play]'));
  const selectors=state.page===0?
    ['.period','.resultLine','.scenePair','.floatGroup.k','.floatGroup.a','.mobileEvents']:
    ['.toolbar>strong','.cities','.threshold','.eventList'];
  for(const selector of selectors){
    const old=$(selector),fresh=source.content.querySelector(selector);
    if(old&&fresh)old.replaceWith(fresh);
  }
  if(focused)slider.focus({preventScroll:true});
  $('#live').textContent=`${year(n)}. ${more(calc())}`;
}
document.addEventListener('submit',e=>{
  e.preventDefault();
  if(e.target.id==='edit'){
    const changes=getEdits();
    if(changes){modal.close();update(e.target.dataset.city,changes);}
  }else if(e.target.id==='rates'){
    const edits=updateEstimates();
    modal.close();undo=state.edits;state.edits=edits;
    if(JSON.stringify(calc())!==JSON.stringify(simulation(DATA,current(),state.year,undo)))award('budget');
    draw();$('#live').textContent=more(calc());
    $('[data-rates]').focus({preventScroll:true});
  }else if(e.target.id==='remind'){
    calendar(e.target.elements.day.value);
    modal.close();
    toast(t('Добавь файл в свой календарь|Файлды күнтізбеңе қос'));
  }
});
document.addEventListener('input',e=>{
  if(e.target.matches('[data-slider]'))moveYear(Number(e.target.value));
  if(e.target.closest('#edit'))getEdits();
  if(e.target.id==='area')updateEstimates();
  if(e.target.id==='own'){state.drafts[current().id]=e.target.value;refreshLetter();}
});
document.addEventListener('click', async e=>{
  const el=e.target.closest('button');
  if(!el)return;
  const d=el.dataset;
  if(!('play' in d)&&timer) {stop();draw();}
  if('page' in d)go(Number(d.page));
  else if('close' in d)modal.close();
  else if('appearance' in d){
    state.dark=!state.dark;store('dark',state.dark);header();
  }else if('lang' in d){
    state.lang=d.lang;store('lang',state.lang);draw();
  }else if('jobs' in d)showJobs();
  else if('job' in d){
    modal.close();
    if(state.index!==Number(d.job)){
      state.index=Number(d.job);state.choice=null;state.question=0;state.person=0;
    }
    draw();if(state.page>1)window.scrollTo(0,0);
  }else if('year' in d)moveYear(Number(d.year));
  else if('play' in d){
    if(timer)stop();
    else {
      if(state.year>=5)state.year=0;
      timer=setInterval(()=>moveYear(state.year+1,true),2000);
    }
    moveYear(state.year,true);
  }else if('edit' in d)edit(d.edit);
  else if('inspect' in d){
    go(1);
    if(matchMedia('(max-width:760px)').matches&&d.inspect==='a')$('.cityCard.a').scrollIntoView({block:'center'});
  }else if('story' in d){
    openModal(`${city(d.story)} · ${year(state.year)}`,`<div class="explain">
      <h3>${d.story==='k'?t(current().events[state.year]):t(scenarios[state.year][1])}</h3>
      <p>${d.story==='k'?t(current().ask):t('Как изменится твой остаток, если разделить расходы на жильё с другом?|Баспана ақысын досыңмен бөліссең, қанша ақша қалады?')}</p>
      <p class="hint">${t('Учебный сценарий. Событие не меняет суммы автоматически.|Бұл мысал. Оқиға соманы автоматты түрде өзгертпейді.')}</p>
      ${d.story==='k'?button('mentor',t('К встрече|Кездесуге'),'btn primary'):button('page="1"',t('Проверить бюджет|Бюджетті тексеру'),'btn primary')}</div>`);
  }else if('period' in d){state.annual=d.period==='y';draw();}
  else if('modeK' in d)update('k',{mode:d.modeK});
  else if('modeA' in d)update('a',{mode:d.modeA});
  else if('split' in d)update('a',{mode:calc().a.mode==='shared'?'solo':'shared'});
  else if('match' in d)update('a',{salary:calc().salaryTarget});
  else if('undo' in d){state.edits=undo;undo=null;draw();}
  else if('reset' in d){undo=state.edits;state.edits={};draw();}
  else if('info' in d)about();
  else if('rates' in d)compareRates();
  else if('answer' in d){
    state.choice=Number(d.answer);
    if(state.choice===current().answer)award(current().id);
    draw();
    $('.feedback').scrollIntoView({block:'nearest'});
  }else if('mentor' in d){
    go(3);$('#letterCard').scrollIntoView({block:'start'});
  }else if('person' in d){
    state.person=Number(d.person);state.question=state.person;draw();
  }else if('question' in d){
    state.question=Number(d.question);state.drafts[current().id]='';$('#own').value='';refreshLetter();
  }else if('copy' in d){
    try{
      await navigator.clipboard.writeText(letter());
      toast(t('Скопировано. Передай учителю самостоятельно.|Көшірілді. Мұғалімге өзің бер.'));
    }catch{
      const selection=window.getSelection();
      selection.selectAllChildren($('#letter'));
      toast(t('Текст выделен. Выбери «Скопировать».|Мәтін белгіленді. «Көшіру» батырмасын бас.'));
    }
  }else if('saveletter' in d)saveFile('Yearline-'+current().id+'-letter.txt',letter());
  else if('saveplan' in d)exportPlan();
  else if('print' in d)window.print();
  else if('reminder' in d)reminderForm();
  else if('prizes' in d)prizes();
  else if('clear' in d)openModal(t('Стереть достижения?|Жетістіктерді өшіру керек пе?'),`<div class="actions">${button('confirm',t('Стереть|Өшіру'),'btn primary')}${button('close',t('Отмена|Бас тарту'))}</div>`);
  else if('confirm' in d){earned.clear();state.choice=null;store('progress',[]);draw();modal.close();}
});
modal.addEventListener('click',e=>{
  if(e.target!==modal)return;
  const r=modal.getBoundingClientRect();
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close();
});
window.addEventListener('popstate',()=>go(Math.max(0,pages.indexOf(location.hash.slice(1))),true));
document.addEventListener('visibilitychange',()=>{if(document.hidden&&timer){stop();draw();}});
draw();
if(location.hash==='#install'){
  history.replaceState(null,'','#start');
  if(!navigator.standalone&&!matchMedia('(display-mode: standalone)').matches){
    openModal(t('Yearline на iPhone|iPhone-ға Yearline орнату'),
      `<div class="installInfo">
        <span class="brand">${brand()}</span>
        <ol><li>${t('В Safari открой меню и нажми «Поделиться».|Safari мәзірінен «Бөлісу» түймесін бас.')}</li>
        <li>${t('Выбери «На экран Домой». Если пункта нет, раскрой список действий.|«Басты экранға» тармағын таңда. Көрінбесе, әрекеттер тізімін аш.')}</li>
        <li>${t('Включи «Открывать как веб-приложение» и нажми «Добавить».|Веб-қолданба ретінде ашуды қос та, «Қосу» түймесін бас.')}</li></ol>
        <p class="hint">${t('Открой приложение с главного экрана при подключении к интернету, чтобы загрузить примеры для работы без сети.|Мысалдарды желісіз пайдалану үшін қолданбаны басты экраннан интернет қосулы кезде аш.')}</p>
        ${button('close',t('Открыть Yearline|Yearline ашу'),'btn primary wide')}
      </div>`);
  }
}
// Одна волна по пяти годам при первом открытии. Выбор года прерывает её.
if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
  document.querySelectorAll('.brand .ylMark').forEach(mark=>{
    mark.querySelectorAll('path').forEach((part,i)=>{
      const effect=part.animate([{fill:'currentColor'}, {fill:'var(--teal)',offset:.38}, {fill:i===4?'var(--teal)':'currentColor'}],
        {duration:490,delay:i*265,fill:'backwards',easing:'ease-in-out'});
      introEffects.add(effect);
      effect.onfinish=()=>introEffects.delete(effect);
    });
  });
}
if('serviceWorker' in navigator&&location.protocol!=='file:'&&window.isSecureContext){
  navigator.serviceWorker.register('./sw.js').catch(()=>toast(t('Офлайн-режим недоступен|Офлайн режим қолжетімсіз')));
}
