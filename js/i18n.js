// Interface strings are paired at their point of use. Free text never goes through this function.
function localized(pair, lang) {
  const [ru,kk] = pair.split('|');
  return lang === 'kk' ? (kk ?? ru) : ru;
}
