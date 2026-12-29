module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Type','application/json')
 const send=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body))}
 const fail=(status,error)=>send(status,{error})
 if(req.method!=='POST')return fail(405,'Use POST.')
 if(req.headers['x-route-plan']!=='1'||(req.headers['sec-fetch-site']&&req.headers['sec-fetch-site']!=='same-origin'))return fail(403,'Origem inválida.')
 let points,origin
 try{
  const raw=req.body??(await Array.fromAsync(req.setEncoding('utf8'))).join('')
  const payload=typeof raw==='string'?JSON.parse(raw):raw
  points=payload?.points
  origin=payload?.origin
 }catch{return fail(400,'Dados inválidos.')}
 const validPoint=p=>
  Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180
 if(!Array.isArray(points)||points.length<2||points.length>16||!points.every(validPoint)||
    (origin!==undefined&&!validPoint(origin)))return fail(400,'Confira a origem e as coordenadas da loja e dos destinos.')
 const key=process.env.GEOAPIFY_API_KEY?.trim()
 if(!key)return fail(503,'Configure GEOAPIFY_API_KEY na Vercel e publique novamente.')
 const locations=points.map(([lat,lon])=>({location:[lon,lat]}))
 // Row zero starts at the driver. Column zero always returns to the store.
 const sources=locations.slice()
 if(origin)sources[0]={location:[origin[1],origin[0]]}
 try{
  const response=await fetch('https://api.geoapify.com/v1/routematrix?apiKey='+encodeURIComponent(key),{
   method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),
   body:JSON.stringify({mode:'drive',traffic:'approximated',sources,targets:locations})
  })
  if(response.status===429)return fail(429,'Limite da Geoapify atingido. Tente mais tarde.')
  if([401,403].includes(response.status))return fail(502,'Confira a chave da Geoapify na Vercel.')
  if(!response.ok)throw Error()
  const rows=(await response.json()).sources_to_targets
  const valid=n=>Number.isFinite(n)&&n>=0
  const matrix=points.map((_,i)=>points.map((_,j)=>{
   if(i===j)return {time:0,distance:0}
   const cell=rows?.[i]?.[j]
   if(!valid(cell?.time)||!valid(cell.distance))return null
   return {time:cell.time,distance:cell.distance}
  }))
  if(matrix.some(row=>row.includes(null)))return fail(422,'Há trechos sem acesso de carro. Confira os pinos dos destinos.')
  return send(200,{matrix})
 }catch{return fail(502,'Falha ao consultar a Geoapify. Tente novamente.')}
}
