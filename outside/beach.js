import {shoreline} from '../sea/sites.js';
import {zhunanBeachZ} from '../sea/zhunan.js?v=scatter6';
import {evalZhunanWorldHeight} from '../sea/zhunanCoast.js?v=coast7';

// x is alongshore relative to the forecast point, before world recentering.
// d is measured seaward from the tide-adjusted line used in shoreBreak.js.
export function waterline(f,x){
  const mean=f.site?shoreline(f.site,x)-600:zhunanBeachZ(2720+x);
  return mean+(f.env.local.waterShift??f.env.local.shift);
}
export function groundAt(f,x,z){
  const height=f.site?f.ground(x,z+600):evalZhunanWorldHeight(2720+x,z);
  return height-f.env.local.level;
}
export function normalAt(f,x){
  return f.site?Math.atan(2*f.site.curvature*x+f.site.skew):0;
}
export function diveLimit(f,d){
  return Math.min(1.6,d*(f.site?.slope??.09)+.14);
}
