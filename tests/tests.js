// Запуск: node tests/tests.js
// Проверяем функции расчёта, в том числе «странные» входные данные, которые может ввести жюри.
var calc = require('../js/calc.js');
var data = require('../data/data.js');

var passed = 0;
var failed = 0;

function check(name, actual, expected) {
  if (actual === expected) {
    passed++;
    console.log('  ok   ' + name);
  } else {
    failed++;
    console.log('  FAIL ' + name + ' — ожидали ' + JSON.stringify(expected) + ', получили ' + JSON.stringify(actual));
  }
}

console.log('toAmount — разбор ввода');
check('обычное число', calc.toAmount(250000), 250000);
check('строка с пробелами', calc.toAmount('250 000'), 250000);
check('строка со знаком тенге', calc.toAmount('180 000 ₸'), 180000);
check('пустое поле', calc.toAmount(''), 0);
check('null', calc.toAmount(null), 0);
check('буквы', calc.toAmount('abc'), 0);
check('отрицательное число', calc.toAmount(-5000), 0);
check('огромное число обрезается', calc.toAmount(1e15), calc.MAX_AMOUNT);
check('огромная строка обрезается', calc.toAmount('99999999999999999999'), calc.MAX_AMOUNT);
check('Infinity', calc.toAmount(Infinity), 0);
check('NaN', calc.toAmount(NaN), 0);
check('дробное округляется', calc.toAmount(1000.6), 1001);

console.log('calcLeft — сколько остаётся');
check('300к − 100к − 10к', calc.calcLeft(300000, 100000, 10000), 190000);
check('живу с родителями: аренда 0', calc.calcLeft(300000, 0, 10000), 290000);
check('аренда больше зарплаты → минус', calc.calcLeft(150000, 240000, 10000), -100000);
check('всё пустое', calc.calcLeft('', '', ''), 0);

console.log('compareCities — сравнение');
var r = calc.compareCities({ salary: 300000, rent: 120000, transport: 8000 }, { salary: 450000, rent: 240000, transport: 12000 });
check('остаётся в городе A', r.leftA, 172000);
check('остаётся в городе B', r.leftB, 198000);
check('разница', r.diff, 26000);
check('где больше', r.more, 'b');
check('поровну', calc.compareCities({ salary: 1, rent: 0, transport: 0 }, { salary: 1, rent: 0, transport: 0 }).more, 'equal');

console.log('median — медиана среза');
check('нечётное количество', calc.median([100, 300, 200]), 200);
check('чётное количество', calc.median([100, 200, 300, 400]), 250);
check('одна огромная цена не ломает медиану', calc.median([100000, 110000, 120000, 9000000]), 115000);
check('пустой список', calc.median([]), 0);
check('пустые значения пропускаются', calc.median(['', 0, 150000]), 150000);

console.log('formatTenge — вывод');
check('пробелы между тысячами', calc.formatTenge(1234567), '1 234 567 ₸');
check('минус', calc.formatTenge(-5000), '−5 000 ₸');

console.log('data.js — у каждой цифры есть источник и дата');
data.professions.forEach(function (p) {
  ['kokshetau', 'astana'].forEach(function (city) {
    var s = p.salary[city];
    check(p.id + ' / ' + city + ': зарплата > 0', s.value > 0, true);
    check(p.id + ' / ' + city + ': есть дата и источник', Boolean(s.date && s.source), true);
  });
  check(p.id + ': есть название на қаз и рус', Boolean(p.name.ru && p.name.kk), true);
  check(p.id + ': 3 местных шага', p.paths.length, 3);
});
['kokshetau', 'astana'].forEach(function (city) {
  check(city + ': аренда с датой и источником', Boolean(data.cities[city].rent.date && data.cities[city].rent.source), true);
  check(city + ': транспорт с датой и источником', Boolean(data.cities[city].transport.date && data.cities[city].transport.source), true);
});

console.log('\nИтого: ' + passed + ' прошло, ' + failed + ' упало');
if (failed > 0) process.exit(1);
