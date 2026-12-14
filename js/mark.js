// Yearline. Полуокружность с центром (50, 12) и радиусами 48 и 22.
// Две засечки по диагонали и одна вертикальная, ширина зазора — 4,4.
function yearlineMark(year=0, ink='currentColor', accent='var(--teal)'){
  const tip='M2 3H28V12A22 22 0 0 0 32.96 25.93L14.54 44.35A48 48 0 0 1 2 12Z';
  const bend='M17.65 47.46L36.07 29.04A22 22 0 0 0 47.8 33.89V59.95A48 48 0 0 1 17.65 47.46Z';
  const stem='M37 62.76A52.4 52.4 0 0 0 63 62.76V96H37Z';
  const pieces=[tip,bend,stem,bend,tip].map((d,i)=>{
    const mirror=i>2?' transform="translate(100 0) scale(-1 1)"':'';
    return `<path${mirror} d="${d}" fill="${i+1===(year||5)?accent:ink}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" class="ylMark" viewBox="0 0 100 100" aria-hidden="true">${pieces.join('')}</svg>`;
}
if(typeof module!=='undefined'&&module.exports)module.exports=yearlineMark;
