'use strict';
const {createHmac}=require('node:crypto');
const limits=new Map();
function permit(key,max){
  const now=Date.now();
  if(limits.size>1000)for(const [k,v] of limits)if(v.expiry<now)limits.delete(k);
  let counter=limits.get(key);
  if(!counter||counter.expiry<now)limits.set(key,counter={n:0,expiry:now+3600000});
  return ++counter.n<=max;
}
function validOrigin(req,action){
  const h=req.headers;
  return !!h.host&&h.origin==='https://'+h.host&&h['x-yearline']===action&&/^application\/json(?:;|$)/i.test(h['content-type']||'');
}
async function allowed(req,scope='mentor'){
  const ip=String(req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'local').split(',')[0];
  const id=createHmac('sha256',process.env.OPENROUTER_API_KEY||process.env.XAI_API_KEY).update(ip).digest('hex');
  if(!permit(scope+':'+id,10)||!permit(scope+':global',60))return false;
  const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=process.env;
  if(!url||!key)return true;
  const r=await fetch(url+'/rest/v1/rpc/yearline_turn',{method:'POST',redirect:'error',
    headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{}),'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(3500)});
  return r.ok&&(await r.json())===true;
}
module.exports={validOrigin,allowed};
