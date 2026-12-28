function storeLocation(value){
 const pair=/^([+-]?\d{1,3}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)$/
 function parse(s){
  const m=pair.exec(s.trim())
  if(m&&Math.abs(+m[1])<=90&&Math.abs(+m[2])<=180)return {lat:+m[1],lng:+m[2]}
 }
 const raw=value.trim()
 if(pair.test(raw))return parse(raw)
 try{
  const u=new URL(raw)
  if(u.protocol!=='https:'||u.username||u.password||u.port)return
  if((u.hostname==='maps.app.goo.gl'&&/^\/[\w-]+\/?$/.test(u.pathname))||
     (u.hostname==='goo.gl'&&/^\/maps\/[\w-]+\/?$/.test(u.pathname)))return {short:u.origin+u.pathname}
  if(!/^(?:(?:www|maps)\.)?google\.(?:com|com\.br)$/.test(u.hostname))return
  if(!u.hostname.startsWith('maps.')&&!/^\/maps(?:\/|$)/.test(u.pathname))return
  const path=decodeURIComponent(u.pathname+u.search)
  const marker=path.match(/!3d(-?[\d.]+)!4d(-?[\d.]+)/)
  if(marker)return parse(marker[1]+','+marker[2])
  for(const name of ['q','query','destination','ll']){
   const hit=parse((u.searchParams.get(name)||'').replace(/^loc:/,'').split('(')[0])
   if(hit)return hit
  }
  const pin=decodeURIComponent(u.pathname).match(/\/(?:place|search)\/([+-]?[\d.]+,\s*\+?-?[\d.]+)(?:\/|$)/)
  if(pin)return parse(pin[1].replace(',+',','))
  const view=path.match(/@(-?[\d.]+,-?[\d.]+)/)
  const center=view&&parse(view[1])
  if(center)return {...center,approx:true}
 }catch{}
}
if(typeof module!=='undefined')module.exports=storeLocation
