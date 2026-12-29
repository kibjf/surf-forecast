import * as T from './three.module.min.js';
import {alongshore} from './config.js?v=scatter6';

const rad=Math.PI/180,unit=x=>Math.min(1,Math.max(0,x));
// Approximate solar coordinates in the local beach frame, UTC+8.
export function sunVector(spot,date,hour,site){
  const days=Date.parse(date+'T00:00:00+08:00')/86400000+hour/24-10957.5;
  const anomaly=(357.529+.98560028*days)*rad;
  const lon=(280.459+.98564736*days+1.915*Math.sin(anomaly)+.020*Math.sin(2*anomaly))*rad;
  const tilt=(23.439-.00000036*days)*rad;
  const dec=Math.asin(Math.sin(tilt)*Math.sin(lon));
  const ra=Math.atan2(Math.cos(tilt)*Math.sin(lon),Math.cos(lon));
  const ha=(280.460618+360.985647366*days+spot.lon)*rad-ra;
  const lat=spot.lat*rad;
  const east=-Math.cos(dec)*Math.sin(ha);
  const north=Math.sin(dec)*Math.cos(lat)-Math.cos(dec)*Math.cos(ha)*Math.sin(lat);
  const up=Math.sin(dec)*Math.sin(lat)+Math.cos(dec)*Math.cos(ha)*Math.cos(lat);
  const a=(site?site.bearing-90:alongshore)*rad;
  return new T.Vector3(north*Math.cos(a)+east*Math.sin(a),up,east*Math.cos(a)-north*Math.sin(a));
}
// Visual weights only. Amount sets streak length and opacity, while
// probability scales density. Missing probability leaves the amount intact.
export function rainProfile(w){
  const mm=w?.precipitation,prob=w?.precipitation_probability;
  const intensity=Number.isFinite(mm)&&mm>0?unit(Math.log1p(mm)/Math.log(11)):0;
  const chance=Number.isFinite(prob)?unit(prob/100):1;
  return {intensity,density:Math.sqrt(intensity)*chance};
}
export function daylight(spot,date,hour,site,w){
  const sunDir=sunVector(spot,date,hour,site);
  const daylight=unit((sunDir.y+.115)*3.4);
  const twilight=1-unit(Math.abs(sunDir.y-.03)*4.2);
  const precipitation=rainProfile(w);
  const rain=precipitation.density;
  const cover=unit((w?.cloud_cover??32)/100);
  const grey=unit(.77*cover+.5*rain);
  const light=unit((w?.shortwave_radiation??Math.max(0,sunDir.y)*900)/760);
  const sun=unit(sunDir.y*16)*(.35+.92*light)*(1-.91*grey);
  const vis=w?.visibility;
  const fogDensity=Math.max(.00013,Number.isFinite(vis)?3.91/Math.max(100,vis):.00018+.0017*rain);
  const color=(day,overcast,night,warm)=>new T.Color(night).lerp(
    new T.Color(day).lerp(new T.Color(overcast),grey),daylight)
    .lerp(new T.Color(warm),twilight*(1-grey)*.74);
  const cloudLayers=['low','mid','high'].map((l,i)=>unit((w?.['cloud_cover_'+l]??[42,28,18][i])/100));
  return {sunDir,fogDensity,cloudLayers,precipitation,
    zenith:color(0x236cb2,0x475e72,0x061326,0x525576),
    horizon:color(0xbcdff6,0x94a6b3,0x20334a,0xff9754),
    haze:color(0xb7d9e9,0x81939f,0x152b41,0xf2a172),
    cloudLit:color(0xffffff,0xabb5bc,0x273852,0xffba86),
    cloudShade:color(0x95aec3,0x455465,0x111c2c,0x694859),
    sunColor:new T.Color(0xfff5e4).lerp(new T.Color(0xff9141),twilight).multiplyScalar(sun),
    sunIntensity:2.7,hemiIntensity:.36+daylight*(.56+.43*light),
    exposure:.39+daylight*(.49+.22*light)};
}
export function describe(w){
  if(!w)return '此時段缺少天氣資料，僅估算日照';
  const fmt=(x,d=0)=>Number.isFinite(x)?x.toFixed(d):'—';
  return ['降雨機率 '+fmt(w.precipitation_probability)+'%','降水 '+fmt(w.precipitation,1)+' mm','總雲量 '+fmt(w.cloud_cover)+'%',
    '低／中／高雲 '+['low','mid','high'].map(l=>fmt(w['cloud_cover_'+l])).join('／')+'%',
    '能見度 '+fmt((w.visibility??NaN)/1000,1)+' km','短波輻射 '+fmt(w.shortwave_radiation)+' W/m²',
    '日出 '+(w.sunrise?.slice(11)||'—'),'日落 '+(w.sunset?.slice(11)||'—')].join(' · ');
}
