// Public browser key. Restrict by HTTP referrer and API in Google Cloud.
module.exports=(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.json({key:process.env.GOOGLE_MAPS_BROWSER_KEY||null})
}
