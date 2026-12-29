function storeLocation(value){
 if(typeof value!=='string')return
 const pair=/^([+-]?\d{1,3}(?:[.,]\d+)?)\s*(?:[,;]|\s+)\s*([+-]?\d{1,3}(?:[.,]\d+)?)$/
 function parse(s){
  const text=s.trim().replace(/^\((.*)\)$/,'$1').replace(/°/g,'')
  const m=pair.exec(text)
  if(m){
   const lat=Number(m[1].replace(',','.')),lng=Number(m[2].replace(',','.'))
   if(Math.abs(lat)<=90&&Math.abs(lng)<=180)return {lat,lng}
  }
  const dms=s.trim().match(/^(\d{1,2})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:[.,]\d+)?)["″]?\s*([NS])[\s,;]*(\d{1,3})°\s*(\d{1,2})['′]\s*(\d{1,2}(?:[.,]\d+)?)["″]?\s*([EWO])$/i)
  if(dms){
   function degrees(i){
    const min=+dms[i+1],sec=Number(dms[i+2].replace(',','.'))
    if(min>=60||sec>=60)return NaN
    return (+dms[i]+min/60+sec/3600)*(/[SWO]/i.test(dms[i+3])?-1:1)
   }
   const lat=degrees(1),lng=degrees(5)
   if(Math.abs(lat)<=90&&Math.abs(lng)<=180)return {lat,lng}
  }
 }
 const raw=value.normalize('NFKC').replace(/\p{Cf}/gu,'').replace(/[−–‑‐]/g,'-').trim()
 const direct=parse(raw)
 if(direct)return direct
 try{
  const u=new URL(raw.match(/https:\/\/[^\s]+/i)?.[0]||raw)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return
  if((u.hostname==='maps.app.goo.gl'&&/^\/[\w-]+\/?$/.test(u.pathname))||
     (u.hostname==='goo.gl'&&/^\/maps\/[\w-]+\/?$/.test(u.pathname)))return {short:u.origin+u.pathname}
  if(!/^(?:(?:www|maps)\.)?google\.(?:com|com\.br)$/.test(u.hostname))return
  if(!u.hostname.startsWith('maps.')&&!/^\/maps(?:\/|$)/.test(u.pathname))return
  const path=decodeURIComponent(u.pathname+u.search)
  const marker=path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/)
  if(marker)return parse(marker[1]+','+marker[2])
  for(const name of ['destination','daddr','q','query','ll','center']){
   const hit=parse((u.searchParams.get(name)||'').replace(/^loc:/,'').split('(')[0])
   if(hit)return hit
  }
  const parts=u.pathname.split('/')
  if(['place','search','dir'].includes(parts[2])){
   const pin=parse(decodeURIComponent(parts[parts[2]==='dir'?4:3]||'').replace(/\+/g,' '))
   if(pin)return pin
  }
  const view=path.match(/@(-?[\d.]+,-?[\d.]+)/)
  const center=view&&parse(view[1])
  if(center)return {...center,approx:true}
 }catch{}
}
if(typeof module!=='undefined')module.exports=storeLocation
