// calc.js — вся «математика» продукта. Без DOM, поэтому её можно проверить в Node (tests/tests.js).
// Логика простая: остаётся = зарплата − аренда − транспорт.

// Самое большое число, которое мы принимаем. Защищает от «999999999999999» на финале.
var MAX_AMOUNT = 100000000; // 100 млн ₸

// Превращает то, что ввёл пользователь, в целое число тенге.
// "250 000" -> 250000, "abc" -> 0, "" -> 0, -5 -> 0, 1e12 -> MAX_AMOUNT
function toAmount(value) {
  if (typeof value === 'number') {
    if (!isFinite(value)) return 0;
  } else {
    // убираем пробелы (в т.ч. неразрывные), знак ₸ и всё, кроме цифр
    value = String(value == null ? '' : value).replace(/[^\d]/g, '');
    if (value === '') return 0;
    value = Number(value);
  }
  if (value < 0) return 0;
  if (value > MAX_AMOUNT) return MAX_AMOUNT;
  return Math.round(value);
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
  return { leftA: leftA, leftB: leftB, diff: diff, more: more };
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

// В Node экспортируем функции для тестов. В браузере они просто глобальные.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { toAmount: toAmount, calcLeft: calcLeft, compareCities: compareCities, median: median, formatTenge: formatTenge, MAX_AMOUNT: MAX_AMOUNT };
}
