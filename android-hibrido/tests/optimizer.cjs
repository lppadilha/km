const assert=require('node:assert/strict')
const {solve,stages}=require('../../optimizer')
const api=require('../../api/route-matrix')
const points=Array.from({length:16},(_,i)=>[-20-i/100,-50])
const matrix=points.map((_,i)=>points.map((_,j)=>({time:(17*i+23*j+i*j)%19,distance:(31*i+j*j+i*j)%27})))
function cost(ids,m){return [...ids,0].reduce((sum,id,i)=>sum+matrix[ids[i-1]||0][id][m],0)}
function all(ids){return ids.length?ids.flatMap(x=>all(ids.filter(y=>x!==y)).map(t=>[x,...t])):[[]]}
const ids=[5,1,6,3,4,2]
for(const m of ['time','distance']){
 for(const locked of [new Set(),new Set([1,4]),new Set(ids)]){
  const valid=all(ids).filter(a=>a.every((x,i)=>!locked.has(x)||x===ids[i]))
  const best=solve(matrix,ids,locked,m)
  assert.ok(valid.some(a=>a.join()===best.join()))
  assert.equal(cost(best,m),Math.min(...valid.map(a=>cost(a,m))))
 }
}
const order=points.slice(1).map((_,i)=>i+1)
assert.equal(new Set(solve(matrix,order,new Set(),'time')).size,15)
for(const max of [4,8]){
 const links=stages(points,max)
 assert.equal(links.length,16/max)
 let seen=[]
 for(const url of links){
  const p=new URL(url).searchParams
  assert.equal(seen.at(-1)??null,p.get('origin'))
  seen.push(...p.get('waypoints').split('|'),p.get('destination'))
 }
 assert.deepEqual(seen,[...points.slice(1),points[0]].map(p=>p.join()))
}
async function run(){
 const req={method:'POST',headers:{'x-route-plan':'1'},body:{points,origin:[-21,-51]}}
 const res={setHeader(){},end(obj){this.result=JSON.parse(obj)}}
 delete process.env.GEOAPIFY_API_KEY
 await api(req,res)
 assert.equal(res.statusCode,503)
 process.env.GEOAPIFY_API_KEY='fake'
 global.fetch=async(url,o)=>{
  assert.deepEqual(JSON.parse(o.body).sources[0].location,[-51,-21])
  assert.deepEqual(JSON.parse(o.body).targets[0].location,[-50,-20])
  return {ok:true,json:async()=>({sources_to_targets:matrix})}
 }
 await api(req,res)
 assert.equal(res.statusCode,200)
 assert.deepEqual(res.result.matrix[2][4],matrix[2][4])
 matrix[1][2]=null
 await api(req,res)
 assert.equal(res.statusCode,422)
 await api({...req,body:{points:[[0,0],[99,0]]}},res)
 assert.equal(res.statusCode,400)
 await api({...req,body:{points,origin:[-95,0]}},res)
 assert.equal(res.statusCode,400)
 console.log('Optimizer OK')
}
run()
