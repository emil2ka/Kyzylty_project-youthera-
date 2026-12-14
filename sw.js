// One offline set per installation path, including GitHub Pages subdirectories.
const scope=self.registration.scope;
const prefix='yearline:'+scope+':';
const version=prefix+'2026.12.14.12';
const files=[
  './','index.html','style.css','manifest.json','data/data.js','data/careers.js',
  'js/app.js','js/mark.js','js/i18n.js','js/icons.js','js/calc.js','assets/photo/hand.webp','assets/cities.webp',
  'assets/fonts/fonts.css','mentor.css','js/face.js','js/mentor.js','js/dictation.js','js/microphone.js','js/mentor-assets.js',
  'assets/mentor/studio.webp','assets/mentor/face.js','assets/mentor/rig.js','assets/mentor/clips.js',
  ...['ru','kk'].flatMap(lang=>['first','rent','intro','result'].map(id=>`assets/mentor/${id}-${lang}.mp3`)),
  ...['inter','inter-tight'].flatMap(font=>['latin','cyrillic','cyrillic-ext'].map(set=>`assets/fonts/${font}-${set}-wght-normal.woff2`)),
  ...[32,96,180,192,512].map(size=>`assets/app-${size}.png`),
  ...['coins','house','key','cap','train','laptop','books','aid','chat','briefcase'].map(n=>`assets/icons/${n}.png`),
  ...['aigerim','daniyar','gulnara','aliya','erlan','sabina'].map(n=>`assets/people/${n}-256.png`)
];
const urls=new Set(files.map(file=>new URL(file,scope).href));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(version);
    await cache.addAll([...urls].map(url=>new Request(url,{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    const old=keys.filter(k=>(k.startsWith(prefix)&&k!==version)||k.startsWith('qaldyq:'+scope+':'));
    await Promise.all(old.map(k=>caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  url.search='';url.hash='';
  if(event.request.method!=='GET'||!urls.has(url.href))return;
  event.respondWith(caches.open(version).then(async cache=>(await cache.match(url.href))||fetch(event.request)));
});
