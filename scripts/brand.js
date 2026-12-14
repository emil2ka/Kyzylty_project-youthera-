// Exports from the same hand-drawn vector paths as the browser component.
const {chromium}=require('playwright-core');
const fs=require('node:fs/promises');
const path=require('node:path');
const mark=require('../js/mark');
const root=path.resolve(__dirname,'..');
const ink='#101722', mint='#008f81';
async function build(){
  const svg=mark(0,ink,mint).replace('aria-hidden="true"','role="img" aria-label="Yearline"');
  await fs.writeFile(path.join(root,'assets/yearline.svg'),svg+'\n');
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',headless:true});
  try{
    const page=await browser.newPage();
    async function png(name,size,content){
      await page.setViewportSize({width:size,height:size});
      await page.setContent(`<style>body{margin:0}svg{display:block;width:100%;height:100%}</style>${content}`);
      await page.screenshot({path:path.join(root,name),omitBackground:true});
    }
    await png('docs/brand/Yearline.png',1024,svg);
    for(const size of [32,96,180,192,512]){
      const small=size===32;
      const padding=small?9:16;
      const tile=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <rect width="100" height="100" rx="${small?22:0}" fill="${ink}"/>
        <g transform="translate(${padding} ${padding}) scale(${1-2*padding/100})">${mark(0,'#ffffff','#36ddba')}</g>
      </svg>`;
      await png('assets/app-'+size+'.png',size,tile);
    }
  }finally{await browser.close();}
}
build().catch(error=>{console.error(error);process.exitCode=1;});
