import {fit as wuwei} from './wuweiFit.js';
import {fit as zhongjiao} from './zhongjiaoFit.js';
import { fit } from './zhunanFit.js';
const unit = x => Math.max(0,Math.min(1,x));

// Match the tide chart's cubic curve. Do not extend the first/last partial day.
export function levelAt(events,hour) {
  const i = events.findIndex(e=>e.hour>=hour);
  const a = events[i-1], b = events[i];
  if (b?.hour === hour) return {level:b.height_cm/100, state:b.type};
  if (!a || !b || a.type===b.type || b.hour-a.hour>10) return {level:0,state:'潮位缺資料，採平均海面'};
  const u=(hour-a.hour)/(b.hour-a.hour);
  return {level:(a.height_cm+(b.height_cm-a.height_cm)*u*u*(3-2*u))/100,
    state:b.height_cm>a.height_cm?'漲潮':'退潮'};
}

import {tidalOffset} from './tidalProfile.js';
// Preserve the original channel and encounter coordinates independently of the rendered beach.
function beachShift(level) {
  let lo=0, hi=1;
  for (let i=0;i<22;i++) {
    const u=(lo+hi)/2;
    if (8*u*u*(3-2*u)-4<level) lo=u; else hi=u;
  }
  return 60-60*(lo+hi);
}

export function localConditions(slot,windDirDeg,date,events,sst,site) {
  const {hour,wspd_kt:wind,wave_m:H,wave_per_s:T}=slot;
  const {level,state}=levelAt(events,hour);
  const off=wind*Math.sin(windDirDeg*Math.PI/180);
  // Observed morning association only, gated by weak winds and direction.
  // Forecast air temperature is not a measured land/sea temperature contrast.
  const dawn=unit(Math.min(hour-4,10-hour,(18-wind)/9,(off+4)/4));
  const input={H,T,wind,off,level,dawn};
  const model=site?.id==='wuwei'?wuwei:site?.id==='zhongjiao'?zhongjiao:fit;
  function score(name) {
    const {offset,weights,range:[lo,hi]}=model[name];
    const value=Object.entries(weights).reduce((v,[k,w])=>v+w*input[k],offset);
    return unit(((name==='reach'?value:Math.expm1(value))-lo)/(hi-lo));
  }
  // Haze and panning limit the Wuwei signal. Use a small visual adjustment
  // and a fixed training median for its span. Never infer depths from pixels.
  const ww=model===wuwei, uncal=Boolean(site?.simple || (site && model===fit));
  const foam=uncal ? unit(.09+.14*H+wind/96) : ww ? .75*unit(.12+H*.24+wind/85)+.25*score('foam') : score('foam');
  const span=uncal ? .5 : ww ? .55814 : site ? score('span') : .5;
  const reach=site ? unit(Math.sqrt(H)*T/16) : score('reach');
  const gust=Math.max(0,(slot.gust_kt??wind)-wind);
  const exposure=unit((wind-0.55*off+0.28*gust-2)/30);
  // A small, separate sensitivity term. The archive lacks paired land
  // temperatures, so only reinforce already-offshore, light morning winds.
  const cooler=Number.isFinite(sst)&&Number.isFinite(slot.tmp_c) ? unit((sst-slot.tmp_c)/5) : 0;
  const breeze=dawn*unit(off/2)*cooler*unit((12-wind)/6);
  const rough=((ww||uncal) ? exposure : unit(0.52*score('rough')+0.48*exposure))*(1-0.12*breeze);
  // Reproducible phase per forecast slot. Phase does not change forecast Hs or T.
  let seed=17;
  for(const ch of date+'T'+hour) seed=(Math.imul(seed,31)+ch.charCodeAt(0))>>>0;
  return {seed,phase:((Math.imul(seed,2654435761)>>>0)/4294967296)*6.283185,
    off,dawn,breeze,rough,foam,span,reach,level,state,waterShift:tidalOffset(level,site),shift:site ? -level/site.slope : beachShift(level)};
}
