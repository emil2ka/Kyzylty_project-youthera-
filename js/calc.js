// calc.js — вся «математика» продукта. Без DOM, поэтому её можно проверить в Node (tests/tests.js).
// Логика простая: остаётся = зарплата − аренда − транспорт.

// Самое большое число, которое мы принимаем. Защищает от «999999999999999» на финале.
var MAX_AMOUNT = 100000000; // 100 млн ₸

// Для формы отличаем ошибку от намеренного нуля. Принимаем разделители тысяч и ₸.
function parseAmount(raw) {
  const text = String(raw ?? '').trim().replace(/\s*₸$/, '');
  if (!/^(?:[0-9]+|[0-9]{1,3}(?:[ \u00a0\u202f][0-9]{3})+)$/.test(text)) return null;
  return Number(text.replace(/\s/g, ''));
}

function toAmount(value) {
  const n = typeof value === 'number' ? value : parseAmount(value);
  if (n === null || n < 0 || !Number.isFinite(n)) return 0;
  return Math.min(MAX_AMOUNT, Math.round(n));
}

// Свои суммы — за месяц для одного человека. Сценарии меняют только аренду.
function budget(base, mode, city) {
  let rent = base.rent;
  if (mode === 'shared') rent = Math.round(rent / 2);
  if (mode === 'family') rent = 0;
  return { ...base, rent };
}

// Сколько остаётся в месяц. Может быть отрицательным — тогда честно показываем минус.
function calcLeft(salary, rent, transport) {
  return toAmount(salary) - toAmount(rent) - toAmount(transport);
}

// Сравнение двух городов. a и b — объекты {salary, rent, transport}.
// Возвращает, сколько остаётся в каждом, разницу и где больше.
function compareCities(a, b) {
  var leftA = calcLeft(a.salary, a.rent, a.transport);
  var leftB = calcLeft(b.salary, b.rent, b.transport);
  var diff = Math.abs(leftA - leftB);
  var more = 'equal';
  if (leftA > leftB) more = 'a';
  if (leftB > leftA) more = 'b';
  // Для равенства прибавляем разницу к зарплате там, где остаток меньше.
  const match = more === 'equal' ? null : toAmount(more === 'a' ? b.salary : a.salary) + diff;
  return { leftA, leftB, diff, more, match };
}

// Медиана — середина списка. Ей считаем срезы объявлений (она не «ломается» от одной огромной цены).
function median(numbers) {
  var list = numbers.map(toAmount).filter(function (n) { return n > 0; });
  if (list.length === 0) return 0;
  list.sort(function (x, y) { return x - y; });
  var mid = Math.floor(list.length / 2);
  if (list.length % 2 === 1) return list[mid];
  return Math.round((list[mid - 1] + list[mid]) / 2);
}

// 1234567 -> "1 234 567 ₸", -5000 -> "−5 000 ₸"
function formatTenge(n) {
  var sign = n < 0 ? '−' : '';
  var digits = String(Math.abs(Math.round(n)));
  var withSpaces = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return sign + withSpaces + ' ₸';
}

// Изменения зарплаты действуют только в выбранном году и профессии.
// Жильё и транспорт сохраняются для всех сценариев одного города.
function simulation(data, career, year, edits = {}) {
  const job = data.professions.find(p => p.id === career.id);
  function costs(city) {
    const own = edits[city] || {};
    const salary = own.salaries?.[career.id]?.[year] ??
      (job.salary[city].value + career[city][year] * 1000);
    const rent = own.rent ?? data.cities[city].rent.value;
    const transport = own.transport ?? data.cities[city].transport.value;
    return budget({salary, fullRent: rent, rent, transport, mode: own.mode || 'solo'}, own.mode, city);
  }
  const k = costs('kokshetau'), a = costs('astana');
  const diff = compareCities(k,a);
  const salaryTarget = diff.leftA + a.rent + a.transport;
  const rentTarget = a.salary - a.transport - diff.leftA;
  return {k, a, ...diff, salaryTarget, rentTarget};
}

function validAmount(text) {
  const n = parseAmount(text);
  return n !== null && n <= MAX_AMOUNT ? n : null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { parseAmount, validAmount, budget, toAmount, calcLeft, compareCities, median, formatTenge, MAX_AMOUNT, simulation };
}
