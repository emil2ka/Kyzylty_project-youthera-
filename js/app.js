// app.js — экраны и переходы. Расчёты — в calc.js, тексты — в i18n.js, цифры — в data/data.js.
// Экраны переключаются через адрес после # (например #result/nurse), поэтому кнопка «Назад» на телефоне работает.

var CITY_A = 'kokshetau';
var CITY_B = 'astana';

// Состояние. Здесь нет ничего личного: язык, выбранная профессия и цифры, которые человек ввёл сам.
var state = {
  lang: localStorage.getItem('lang') || '',
  withParents: false,
  own: null // null = цифры сайта; иначе {kokshetau: {salary, rent, transport}, astana: {...}}
};

var app = document.getElementById('app');

// ---------- маленькие помощники ----------

function tr(key, vars) { return t(state.lang || 'ru', key, vars); }

// Экранирование, чтобы любой текст выводился как текст, а не как HTML.
function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function findProfession(id) {
  for (var i = 0; i < DATA.professions.length; i++) {
    if (DATA.professions[i].id === id) return DATA.professions[i];
  }
  return null;
}

function profName(p) { return p.name[state.lang] || p.name.ru; }
function cityName(id) { return DATA.cities[id].name[state.lang] || DATA.cities[id].name.ru; }

// Есть ли где-то тестовые цифры — тогда честно показываем плашку.
function hasTestData() {
  var test = false;
  [CITY_A, CITY_B].forEach(function (c) {
    if (DATA.cities[c].rent.test || DATA.cities[c].transport.test) test = true;
  });
  DATA.professions.forEach(function (p) {
    if (p.salary[CITY_A].test || p.salary[CITY_B].test) test = true;
  });
  return test;
}

// Цифры для расчёта: свои (если человек их ввёл) или цифры сайта.
function inputsFor(p, city) {
  if (state.own) return state.own[city];
  var rent = DATA.cities[city].rent.value;
  if (city === CITY_A && state.withParents) rent = 0;
  return { salary: p.salary[city].value, rent: rent, transport: DATA.cities[city].transport.value };
}

function go(hash) { location.hash = hash; }

function header() {
  var other = state.lang === 'kk' ? 'ru' : 'kk';
  var html = '<header class="top"><span class="logo">' + esc(tr('appTitle')) + '</span>';
  if (state.lang) {
    html += '<button class="lang-switch" data-lang="' + other + '">' + (other === 'kk' ? 'Қаз' : 'Рус') + '</button>';
  }
  html += '</header>';
  if (state.lang && hasTestData()) html += '<p class="banner">' + esc(tr('testBanner')) + '</p>';
  if (!navigator.onLine) html += '<p class="banner offline">' + esc(tr('offline')) + '</p>';
  return html;
}

// ---------- экраны ----------

function screenLang() {
  return header() +
    '<main class="screen center">' +
    '<h1>Қанша қалады. Көкшетау<br><span class="muted">Сколько остаётся. Кокшетау</span></h1>' +
    '<p>Тілді таңда · Выбери язык</p>' +
    '<button class="big" data-lang="kk">Қазақша</button>' +
    '<button class="big" data-lang="ru">Русский</button>' +
    '</main>';
}

function screenProfessions() {
  var html = header() + '<main class="screen"><p class="intro">' + esc(tr('intro')) + '</p>' +
    '<h1>' + esc(tr('chooseProfession')) + '</h1><div class="grid">';
  DATA.professions.forEach(function (p) {
    html += '<button class="card" data-go="result/' + p.id + '"><span class="icon">' + p.icon + '</span>' + esc(profName(p)) + '</button>';
  });
  return html + '</div></main>';
}

function screenResult(p) {
  var html = header() + '<main class="screen">' +
    '<button class="link" data-go="prof">' + esc(tr('otherProfession')) + '</button>' +
    '<h1>' + p.icon + ' ' + esc(profName(p)) + '</h1>' +
    '<div id="calc-out"></div>' +
    '<label class="check"><input type="checkbox" id="with-parents"' + (state.withParents ? ' checked' : '') + (state.own ? ' disabled' : '') + '> ' + esc(tr('liveWithParents')) + '</label>' +
    '<details id="own"' + (state.own ? ' open' : '') + '><summary>' + esc(tr('ownNumbers')) + '</summary>' +
    '<p class="muted">' + esc(tr('ownNumbersHint')) + '</p>' + ownInputs(p) +
    '<button class="link" id="reset">' + esc(tr('reset')) + '</button></details>' +
    '<button class="big primary" data-go="talk/' + p.id + '">' + esc(tr('talkButton', { prof: profName(p) })) + '</button>' +
    '<button class="big" data-go="paths/' + p.id + '">' + esc(tr('pathsButton')) + '</button>' +
    '<details><summary>' + esc(tr('sources')) + '</summary>' + sourcesList(p) + '</details>' +
    '</main>';
  return html;
}

// Поля «свои цифры»: по три на каждый город.
function ownInputs(p) {
  var html = '<div class="own-grid">';
  [CITY_A, CITY_B].forEach(function (city) {
    var v = inputsFor(p, city);
    html += '<fieldset><legend>' + esc(cityName(city)) + '</legend>';
    [['salary', 'rowSalary'], ['rent', 'rowRent'], ['transport', 'rowTransport']].forEach(function (f) {
      var label = tr(f[1]).replace(/^[−=]\s*/, '');
      html += '<label>' + esc(label) + '<input inputmode="numeric" data-city="' + city + '" data-field="' + f[0] + '" value="' + v[f[0]] + '"></label>';
    });
    html += '</fieldset>';
  });
  return html + '</div>';
}

function sourcesList(p) {
  var items = [];
  [CITY_A, CITY_B].forEach(function (city) {
    var c = DATA.cities[city];
    items.push([cityName(city) + ' — ' + tr('rowSalary'), p.salary[city]]);
    items.push([cityName(city) + ' — ' + tr('rowRent').replace('− ', ''), c.rent]);
    items.push([cityName(city) + ' — ' + tr('rowTransport').replace('− ', ''), c.transport]);
  });
  return '<ul class="sources">' + items.map(function (it) {
    return '<li>' + esc(tr('sourceLine', { what: it[0], source: it[1].source, date: it[1].date })) + '</li>';
  }).join('') + '</ul>';
}

// Таблица «Кокшетау | Астана» и вывод простыми словами. Вызывается при каждом изменении цифр.
function updateResult(p) {
  var a = inputsFor(p, CITY_A);
  var b = inputsFor(p, CITY_B);
  var r = compareCities(a, b);

  function row(label, va, vb, cls) {
    return '<tr class="' + (cls || '') + '"><th>' + esc(label) + '</th><td>' + formatTenge(va) + '</td><td>' + formatTenge(vb) + '</td></tr>';
  }

  var html = '<table class="compare"><thead><tr><th>' + esc(tr('perMonth')) + '</th><th>' + esc(cityName(CITY_A)) + '</th><th>' + esc(cityName(CITY_B)) + '</th></tr></thead><tbody>' +
    row(tr('rowSalary'), toAmount(a.salary), toAmount(b.salary)) +
    row(tr('rowRent'), toAmount(a.rent), toAmount(b.rent)) +
    row(tr('rowTransport'), toAmount(a.transport), toAmount(b.transport)) +
    row(tr('rowLeft'), r.leftA, r.leftB, 'total');
  var vA = p.salary[CITY_A].vacancies, vB = p.salary[CITY_B].vacancies;
  if (!state.own && vA != null && vB != null) {
    html += '<tr><th>' + esc(tr('rowVacancies')) + '</th><td>' + vA + '</td><td>' + vB + '</td></tr>';
  }
  html += '</tbody></table>';

  // Вывод без оценок «хорошо/плохо»: только факты.
  var summary;
  if (r.more === 'equal') {
    summary = tr('summaryEqual', { left1: formatTenge(r.leftA) });
  } else {
    summary = tr('summaryMore', {
      left1: formatTenge(r.leftA), left2: formatTenge(r.leftB), diff: formatTenge(r.diff),
      city: cityName(r.more === 'a' ? CITY_A : CITY_B)
    });
  }
  html += '<p class="summary">' + esc(summary) + '</p>';
  if (r.leftA < 0) html += '<p class="warn">' + esc(tr('summaryNegative', { city: cityName(CITY_A) })) + '</p>';
  if (r.leftB < 0) html += '<p class="warn">' + esc(tr('summaryNegative', { city: cityName(CITY_B) })) + '</p>';
  html += '<p class="muted">' + esc(tr('neutralNote')) + '</p>';

  document.getElementById('calc-out').innerHTML = html;
}

function screenTalk(p) {
  var grades = ['8', '9', '10', '11'];
  return header() + '<main class="screen">' +
    '<button class="link" data-go="result/' + p.id + '">' + esc(tr('back')) + '</button>' +
    '<h1>' + esc(tr('talkTitle', { prof: profName(p) })) + '</h1>' +
    '<ul class="safety"><li>' + esc(tr('talkSafety1')) + '</li><li>' + esc(tr('talkSafety2')) + '</li><li>' + esc(tr('talkSafety3')) + '</li></ul>' +
    '<form id="talk-form" novalidate>' +
    '<label>' + esc(tr('fieldProfession')) + '<input value="' + esc(profName(p)) + '" readonly></label>' +
    '<label>' + esc(tr('fieldGrade')) + '<select name="grade"><option value=""></option>' +
    grades.map(function (g) { return '<option>' + g + '</option>'; }).join('') + '</select></label>' +
    '<label>' + esc(tr('fieldSchool')) + '<input name="school" maxlength="30" autocomplete="off" placeholder="' + esc(tr('fieldSchoolPlaceholder')) + '"></label>' +
    '<label>' + esc(tr('fieldTime')) + '<select name="time"><option value=""></option>' +
    '<option value="weekday">' + esc(tr('timeWeekday')) + '</option>' +
    '<option value="weekend">' + esc(tr('timeWeekend')) + '</option>' +
    '<option value="online">' + esc(tr('timeOnline')) + '</option></select></label>' +
    '<p class="warn" id="form-error" hidden>' + esc(tr('required')) + '</p>' +
    '<button class="big primary" type="submit">' + esc(tr('submit')) + '</button>' +
    '</form></main>';
}

function screenDone(p, code, demo) {
  var contact = DATA.booking.complaints;
  var coordinator = DATA.booking.coordinator[state.lang] || DATA.booking.coordinator.ru;
  return header() + '<main class="screen">' +
    '<h1>✅ ' + esc(tr('doneTitle')) + '</h1>' +
    '<p>' + esc(tr('doneText', { prof: profName(p), code: code })) + '</p>' +
    (demo ? '<p class="banner">' + esc(tr('demoText', { coordinator: coordinator })) + '</p>' : '') +
    '<p class="muted">' + esc(contact ? tr('complaints', { contact: contact }) : tr('complaintsNone')) + '</p>' +
    '<button class="big" data-go="paths/' + p.id + '">' + esc(tr('pathsButton')) + '</button>' +
    '<button class="link" data-go="prof">' + esc(tr('otherProfession')) + '</button>' +
    '</main>';
}

function screenPaths(p) {
  return header() + '<main class="screen">' +
    '<button class="link" data-go="result/' + p.id + '">' + esc(tr('back')) + '</button>' +
    '<h1>' + esc(tr('pathsTitle', { prof: profName(p) })) + '</h1>' +
    '<ol class="paths">' + p.paths.map(function (s) { return '<li>' + esc(s[state.lang] || s.ru) + '</li>'; }).join('') + '</ol>' +
    '<p>' + esc(tr('pathsNote')) + '</p>' +
    '<button class="big primary" data-go="talk/' + p.id + '">' + esc(tr('talkButton', { prof: profName(p) })) + '</button>' +
    '</main>';
}

// ---------- запись на разговор ----------

// Короткий номер заявки, чтобы координатор и школьник говорили об одной и той же заявке. Не связан с личностью.
function requestCode() {
  var chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  var code = '';
  for (var i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return code;
}

function submitTalk(p, form) {
  var grade = form.grade.value;
  var school = form.school.value.trim();
  var time = form.time.value;
  if (!grade || !school || !time) {
    document.getElementById('form-error').hidden = false;
    return;
  }
  var code = requestCode();
  var demo = !DATA.booking.formUrl;
  if (!demo) {
    // Открываем Google Форму с уже подставленными ответами. Школьник нажимает «Отправить» там.
    var url = DATA.booking.formUrl
      .replace('{profession}', encodeURIComponent(p.name.ru))
      .replace('{grade}', encodeURIComponent(grade))
      .replace('{school}', encodeURIComponent(school))
      .replace('{time}', encodeURIComponent(time + ' / ' + code));
    window.open(url, '_blank', 'noopener');
  }
  app.innerHTML = screenDone(p, code, demo);
  window.scrollTo(0, 0);
}

// ---------- маршрутизация ----------

function render(keepScroll) {
  var parts = location.hash.replace('#', '').split('/');
  var page = parts[0];
  var p = findProfession(parts[1]);
  document.documentElement.lang = state.lang === 'kk' ? 'kk' : 'ru';
  document.title = tr('appTitle');

  if (!state.lang) { app.innerHTML = screenLang(); return; }
  if (page === 'result' && p) { app.innerHTML = screenResult(p); updateResult(p); }
  else if (page === 'talk' && p) app.innerHTML = screenTalk(p);
  else if (page === 'paths' && p) app.innerHTML = screenPaths(p);
  else app.innerHTML = screenProfessions();
  if (!keepScroll) window.scrollTo(0, 0);
}

// Один обработчик кликов на всё приложение.
app.addEventListener('click', function (e) {
  var el = e.target.closest('[data-go], [data-lang], #reset');
  if (!el) return;
  if (el.dataset.lang) {
    state.lang = el.dataset.lang;
    localStorage.setItem('lang', state.lang);
    if (!location.hash || location.hash === '#') go('prof'); else render();
  } else if (el.dataset.go) {
    if (el.dataset.go.indexOf('result/') === 0 && el.closest('.grid')) { state.own = null; state.withParents = false; }
    go(el.dataset.go);
  } else if (el.id === 'reset') {
    state.own = null;
    render();
  }
});

app.addEventListener('input', function (e) {
  var p = findProfession(location.hash.split('/')[1]);
  if (!p) return;
  if (e.target.id === 'with-parents') return;
  if (e.target.dataset.city) {
    // Первое изменение: копируем текущие цифры в «свои», дальше меняем только их.
    if (!state.own) state.own = { kokshetau: inputsFor(p, CITY_A), astana: inputsFor(p, CITY_B) };
    state.own[e.target.dataset.city][e.target.dataset.field] = e.target.value;
    document.getElementById('with-parents').disabled = true;
    updateResult(p);
  }
});

app.addEventListener('change', function (e) {
  if (e.target.id !== 'with-parents') return;
  state.withParents = e.target.checked;
  render(true);
});

app.addEventListener('submit', function (e) {
  e.preventDefault();
  var p = findProfession(location.hash.split('/')[1]);
  if (p) submitTalk(p, e.target);
});

window.addEventListener('hashchange', render);
window.addEventListener('online', render);
window.addEventListener('offline', render);
render();

// Офлайн: после первого открытия страница сохраняется в телефоне (работает только по https, не с file://).
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js');
}
