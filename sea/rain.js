import * as T from './three.module.min.js';
import {mulberry32} from './waves.js?v=scatter6';

const cache=new Map();
export async function hourlyWeather(spot,date,hour){
  const key=spot.lat+','+spot.lon;
  let item=cache.get(key);
  if(!item||Date.now()-item.at>30*60*1000){
    const query=new URLSearchParams({latitude:spot.lat,longitude:spot.lon,
      hourly:'precipitation,precipitation_probability,cloud_cover,cloud_cover_low,cloud_cover_mid,cloud_cover_high,visibility,shortwave_radiation',
      daily:'sunrise,sunset',timezone:'Asia/Taipei',forecast_days:6,past_days:1});
    const request=fetch('https://api.open-meteo.com/v1/forecast?'+query,
      {referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8500)})
      .then(async response=>{
        if(!response.ok)throw Error('rain unavailable');
        const {hourly,hourly_units,daily}=await response.json();
        if(hourly_units?.precipitation!=='mm')throw Error('unexpected units');
        return new Map(hourly.time.map((t,i)=>{
          const day=daily?.time.indexOf(t.slice(0,10));
          const row={sunrise:daily?.sunrise[day],sunset:daily?.sunset[day]};
          for(const key of Object.keys(hourly))row[key]=hourly[key][i];
          return [t,row];
        }));
      }).catch(()=>{cache.delete(key);return new Map()});
    item={at:Date.now(),request};
    cache.set(key,item);
  }
  const value=(await item.request).get(date+'T'+String(hour).padStart(2,'0')+':00');
  return value??null;
}

export function createRain(scene){
  const n=6600,random=mulberry32(732);
  const seed=Float32Array.from({length:n*3},()=>random());
  const pos=new T.BufferAttribute(new Float32Array(n*6),3).setUsage(T.DynamicDrawUsage);
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',pos);
  const mat=new T.LineBasicMaterial({color:0xe4f4ff,transparent:true,depthWrite:false});
  const lines=new T.LineSegments(geo,mat);
  lines.visible=false;lines.frustumCulled=false;lines.renderOrder=12;
  scene.add(lines);
  let count=0,streak=0;
  function set({density,intensity}){
    count=Math.round(n*density);
    lines.visible=count>0;
    geo.setDrawRange(0,count*2);
    streak=.3+.7*Math.sqrt(intensity);
    mat.opacity=.085+.425*Math.sqrt(intensity);
  }
  function update(camera,t,speed,dir,depth){
    lines.visible=count>0&&depth<0;
    if(!lines.visible)return;
    const dx=Math.cos(dir)*speed*.57,dz=Math.sin(dir)*speed*.57;
    const wrap=x=>x-Math.floor(x);
    lines.position.copy(camera.position);
    for(let i=0;i<count;i++){
      const j=3*i,fall=6+seed[j]*3;
      const x=(wrap(seed[j]+(t*dx-camera.position.x)/23)-.5)*23;
      const y=(wrap(seed[j+1]-(t*fall+camera.position.y)/14)-.5)*14;
      const z=(wrap(seed[j+2]+(t*dz-camera.position.z)/23)-.5)*23;
      const length=streak*(.012+.014*seed[j+2]);
      pos.setXYZ(i*2,x,y,z);
      pos.setXYZ(i*2+1,x+dx*length,y-fall*length,z+dz*length);
    }
    pos.needsUpdate=true;
  }
  return {set,update};
}
