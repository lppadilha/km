const parse=require('../store-location')
module.exports=async function resolvePin(req,res){
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Content-Type','application/json')
 try{
  if(req.method!=='POST'||req.headers['x-store-pin']!=='1')throw Error()
  const {link}=req.body||JSON.parse(await Array.fromAsync(req.setEncoding('utf8')).then(parts=>parts.join('')))
  let pin=parse(link)
  if(!pin?.short||pin.short.length>160)throw Error()
  const signal=AbortSignal.timeout(6500)
  for(let i=0;i<3&&pin?.short;i++){
   const response=await fetch(pin.short,{redirect:'manual',signal})
   await response.body?.cancel()
   pin=parse(response.headers.get('location')||'')
  }
  if(!pin||pin.short)throw Error()
  res.end(JSON.stringify(pin))
 }catch{res.statusCode=422;res.end('{}')}
}
