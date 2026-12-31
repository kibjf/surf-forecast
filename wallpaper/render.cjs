const {chromium}=require('playwright');
const fs=require('node:fs/promises'),path=require('node:path'),http=require('node:http');
const source='https://kibjf.github.io/surf-forecast/data.json';
function select(data,now){
 const spot=data.spots.find(s=>s.key.includes('假日'));
 const slots=spot.days.flatMap(d=>d.slots.filter(s=>[s.wave_m,s.wave_per_s,s.wspd_kt].every(Number.isFinite)).map(s=>({
 date:d.date,hour:s.hour,delta:Math.abs(Date.parse(d.date+'T'+s.time+':00+08:00')-now)})));
 const best=slots.sort((a,b)=>a.delta-b.delta)[0];
 if(!best||!(best.delta<=3*3600000))throw Error('No forecast for requested time');
 return {spot,date:best.date,hour:best.hour};
}
async function render(data,times,live,dir){
 const browser=await chromium.launch({channel:process.env.BROWSER||'chrome',args:['--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:402,height:874},deviceScaleFactor:3});
 page.on('pageerror',console.error);
 let failed=false;
 page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,300));if(m.text().includes('Shader Error'))failed=true}});
 await page.route('https://wallpaper.local/**',r=>{
   const name=new URL(r.request().url()).pathname;
   if(!/^\/(wallpaper\/scene\.html|(?:outside|sea)\/[\w.-]+\.js)$/.test(name))return r.abort();
   return r.fulfill({path:path.join(__dirname,'..',name)});
 });
 await page.goto('https://wallpaper.local/wallpaper/scene.html');
 for(const now of times){
   const {spot,date,hour}=select(data,now);
   console.log(await page.evaluate(args=>window.paint(...args),[spot,date,hour,live]));
   if(failed)throw Error('Shader failed');
   const jpg=await page.screenshot({type:'jpeg',quality:96});
   if(!dir)return jpg;
   await fs.writeFile(path.join(dir,'zhunan-'+hour+'.jpg'),jpg);
   await page.screenshot({path:path.join(dir,'preview-'+hour+'.jpg'),scale:'css',quality:90});
 }
 } finally {await browser.close()}
}
async function latest(){
 const response=await fetch(source,{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('forecast HTTP '+response.status);
 const data=await response.json();
 console.log(data.generated_at);
 return render(data,[Date.now()],true);
}
async function main(){
 const [mode,out,...times]=process.argv.slice(2);
 if(mode==='preview')return render(require('../data.json'),times.map(t=>Date.parse(t+':00+08:00')),false,out);
 if(mode==='series'){const r=await fetch(source);const data=await r.json();console.log(data.generated_at);return render(data,times.map(t=>Date.parse(t+':00+08:00')),true,out)}
 if(mode==='current')return fs.writeFile(out,await render(require('../data.json'),[Date.now()],true));
 if(mode==='latest')return fs.writeFile(out,await latest());
 if(mode!=='serve')throw Error('Use preview, latest or serve');
 let pending,stamp=0;
 http.createServer(async(req,res)=>{
   if(req.url!=='/zhunan.jpg'||req.method!=='GET')return res.writeHead(404).end();
   try{
     if(!pending||Date.now()-stamp>300000){stamp=Date.now();pending=latest()}
     const body=await pending;
     res.writeHead(200,{'Content-Type':'image/jpeg','Cache-Control':'no-store'}).end(body);
   }catch(e){console.error(e);pending=null;res.writeHead(503).end()}
 }).listen(8792,process.env.BIND||'127.0.0.1');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={select};
