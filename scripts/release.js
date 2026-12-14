// Produces a distributable static site, and a single file for offline presentations.
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const vm = require('node:vm');
const root=path.resolve(__dirname,'..');
const dist=path.join(root,'dist');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const mime={'mp3':'audio/mpeg','png':'image/png','webp':'image/webp','woff2':'font/woff2'};
const inline=file=>'data:'+mime[file.split('.').at(-1)]+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64');
const cached=vm.runInNewContext(read('sw.js')+'\nfiles;',{
  self:{registration:{scope:'https://example.org/yr/'},addEventListener(){}},URL
}).filter(f=>f!=='./');
const licenses=['assets/mentor/Apache-2.0.txt','assets/Phosphor-LICENSE.txt','assets/fonts/inter-LICENSE','assets/fonts/inter-tight-LICENSE'];
fs.mkdirSync(dist,{recursive:true});
const zip=path.join(dist,'Yearline-site.zip');
if(fs.existsSync(zip))fs.unlinkSync(zip);
execFileSync('zip',['-q','-X',zip,...cached,'sw.js','assets/yearline.svg',...licenses],{cwd:root});
const assets=Object.fromEntries(cached.filter(f=>f.endsWith('.png')&&!f.startsWith('assets/app-')).map(f=>[f,inline(f)]));
const media=Object.fromEntries(cached.filter(f=>/\.(mp3|webp)$/.test(f)&&f.startsWith('assets/mentor/')).map(f=>[f,inline(f)]));
const scripts=['<script>window.yearlineFiles='+JSON.stringify(media)+'</script>'];
const html=read('index.html')
  .replace(/\s*<link rel="manifest".*?>/,'')
  .replace(/href="(assets\/app-\d+.png)"/g,(_,file)=>`href="${inline(file)}"`)
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,file)=>{
    const css=read(file).replace(/url\(([^)"']+)\)/g,(_,asset)=>'url("'+inline(path.join(path.dirname(file),asset))+'")');
    return `<style>${css}</style>`;
  })
  .replace(/<script defer src="([^"]+)"><\/script>/g,(_,file)=>{
    let js=read(file);
    if(file==='js/app.js'){
      js='const imageData='+JSON.stringify(assets)+';\n'+js
        .replace('src="assets/icons/${n}.png"', 'src="${imageData[`assets/icons/${n}.png`]}"')
        .replace(/src="assets\/people\/(.+?)-256.png"/,'src="${imageData[`assets/people/$1-256.png`]}"')
        .replace("if('serviceWorker' in navigator", "if(false && 'serviceWorker' in navigator");
    }
    scripts.push(`<script>${js}</script>`);
    return '';
  })
  .replace('</body>',()=>scripts.join('\n')+'</body>');
if(html.includes('src="assets/')||html.includes('src="js/'))throw Error('An asset was not embedded');
const copyright=licenses.map(read).join('\n').replaceAll('--','—');
fs.writeFileSync(path.join(dist,'Yearline.html'),html+`\n<!--\n${copyright}\n-->\n`);
console.log('dist/Yearline.html · dist/Yearline-site.zip');
