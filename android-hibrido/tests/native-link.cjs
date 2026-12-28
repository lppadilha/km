const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const root=require('node:path').resolve(__dirname,'../..')
const source=fs.readFileSync(fs.existsSync(root+'/pwa/native-link.js')?root+'/pwa/native-link.js':root+'/native-link.js','utf8')
const host='km-one-teal.vercel.app'
function run(origin,sourceWindow,hello,expected,early){
 let receive,count=0
 const window={addEventListener:(type,f)=>receive=f}
 const context=vm.createContext({window,top:window,location:{origin:'https://'+host,hostname:host},setTimeout,clearTimeout})
 const handler=vm.runInContext(source+';nativeLink',context)
 const p={close(){},onmessage:null}
 function listen(){handler.listen(()=>count++,()=>{})}
 if(!early)listen()
 receive({data:'',ports:[p],isTrusted:true,origin,source:sourceWindow})
 assert.equal(count,0)
 p.onmessage?.({data:hello})
 if(early)listen()
 assert.equal(count,expected)
}
for(const early of [true,false]){
 for(const origin of ['android-app://'+host+'/br.local.fiorino.hibrido','android-app://'+host,'null','https://'+host]){
  run(origin,null,'fiorino-native-v1',1,early)
  run(origin,null,'wrong',0,early)
 }
 run('null',{},'fiorino-native-v1',0,early)
 run('https://example.org',{},'fiorino-native-v1',0,early)
}
console.log('20 channel tests OK')
