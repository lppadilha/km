const crypto=require('node:crypto')
const {GOOGLE_CLIENT_ID:id,GOOGLE_CLIENT_SECRET:secret,GOOGLE_PICKER_KEY:key,APP_ORIGIN:origin}=process.env
const redirect=origin+'/api/drive'
const scope='https://www.googleapis.com/auth/drive.file'
const cookie=(name,value,seconds)=>'__Host-km_'+name+'='+value+'; Path=/; Max-Age='+seconds+'; HttpOnly; Secure; SameSite=Lax'
function seal(token){
 const iv=crypto.randomBytes(12)
 const cipher=crypto.createCipheriv('aes-256-gcm',crypto.createHash('sha256').update(secret).digest(),iv)
 return Buffer.concat([iv,cipher.update(token),cipher.final(),cipher.getAuthTag()]).toString('base64url')
}
function unseal(value){
 const b=Buffer.from(value,'base64url')
 const cipher=crypto.createDecipheriv('aes-256-gcm',crypto.createHash('sha256').update(secret).digest(),b.subarray(0,12))
 cipher.setAuthTag(b.subarray(-16))
 return Buffer.concat([cipher.update(b.subarray(12,-16)),cipher.final()]).toString()
}
async function exchange(params){
 const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:id,client_secret:secret,...params})})
 return response.json()
}
module.exports=async(req,res)=>{
 res.setHeader('Cache-Control','private, no-store')
 res.setHeader('Referrer-Policy','no-referrer')
 const fail=status=>res.status(status).json({error:true})
 if(!id||!secret||!key||!origin)return fail(503)
 const cookies=Object.fromEntries((req.headers.cookie||'').split(/; */).map(pair=>pair.split('=')))
 const session=cookies['__Host-km_auth']
 if(req.method==='GET'){
  const {state,code}=req.query
  if(!state||state!==cookies['__Host-km_state'])return fail(400)
  const headers=[cookie('state','',0)]
  let result='cancel'
  try{
   if(code){
    const t=await exchange({code,redirect_uri:redirect,grant_type:'authorization_code'})
    if(!t.refresh_token||!t.scope?.split(' ').includes(scope))throw Error()
    headers.push(cookie('auth',seal(t.refresh_token),31536000))
    result='ok'
   }
  }catch{result='error'}
  res.setHeader('Set-Cookie',headers)
  return res.redirect(303,origin+'/?drive='+result)
 }
 if(req.method!=='POST'||req.headers.origin!==origin||req.headers['x-km']!=='drive')return fail(403)
 try{
  switch(req.query.action){
   case 'session':{
    if(!session)return fail(401)
    try{if(!unseal(session))return fail(401)}catch{return fail(401)}
    return res.json({connected:true})
   }
   case 'login':{
    const state=crypto.randomBytes(32).toString('hex')
    res.setHeader('Set-Cookie',cookie('state',state,600))
    const params=new URLSearchParams({client_id:id,redirect_uri:redirect,response_type:'code',access_type:'offline',prompt:'select_account consent',scope,state})
    return res.json({url:'https://accounts.google.com/o/oauth2/v2/auth?'+params})
   }
   case 'logout':
    res.setHeader('Set-Cookie',cookie('auth','',0))
    return res.json({ok:true})
   case 'token':{
    if(!session)return fail(401)
    let refresh_token
    try{refresh_token=unseal(session)}catch{return fail(401)}
    const t=await exchange({refresh_token,grant_type:'refresh_token'})
    if(!t.access_token)return fail(t.error==='invalid_grant'?401:502)
    return res.json({token:t.access_token,key,appId:id.split('-')[0]})
   }
   default:return fail(400)
  }
 }catch{return fail(502)}
}
