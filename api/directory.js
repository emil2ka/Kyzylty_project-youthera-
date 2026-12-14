'use strict';
// Only expose the six public fields, even when using the server credential.
module.exports=async(req,res)=>{
  if(req.method!=='GET')return res.status(405).end();
  const {SUPABASE_URL:url,SUPABASE_SECRET_KEY:key}=process.env;
  res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=3600');
  if(url&&key){
    try{
      const endpoint='/rest/v1/yearline_programs?published=eq.true&select=career,code,title_ru,title_kk,slug,verified_on&limit=30';
      const result=await fetch(url+endpoint,{headers:{apikey:key,...(key.startsWith('eyJ')?{Authorization:'Bearer '+key}:{})},redirect:'error',signal:AbortSignal.timeout(3200)});
      if(result.ok){
        const data=await result.json();
        if(Array.isArray(data))return res.status(200).json({programs:data});
      }
    }catch{/* The offline catalog is bundled with Yearline. */}
  }
  return res.status(200).json({programs:null});
};
