import {CatmullRomCurve3,Vector3} from '../sea/three.module.min.js';

function phase(a,b,t){
  const u=Math.max(0,Math.min(1,(t-a)/(b-a)));
  return u*u*(3-2*u);
}
// Wrist positions in board space. Fingertips enter before the elbow,
// pull under the shoulder, then trail the elbow back over the water.
const path=new CatmullRomCurve3([
  [.279,.071,.49],[.302,.105,.677],[.259,.035,.811],
  [.262,-.135,.649],[.268,-.277,.407],[.277,-.317,.175],
  [.296,-.249,-.094],[.309,-.087,-.283],[.342,.037,-.274],
  [.415,.092,-.116],[.436,.129,.127],[.385,.116,.352],[.279,.071,.49]
].map(a=>new Vector3(...a)));
export function armMotion(age){
  const u=Math.max(0,Math.min(1,age/.70));
  const catchWater=phase(.12,.31,u)*(1-phase(.59,.77,u));
  const recovery=phase(.51,.74,u)*(1-phase(.81,1,u));
  const reach=phase(0,.13,u)*(1-phase(.18,.47,u));
  return {wrist:path.getPoint(u),catchWater,recovery,reach};
}
export function diveMotion(g){
  const t=g.t-g.lastDive,end=1.68+.13*g.taps;
  const grip=phase(0,.16,t)*(1-phase(end-.21,end+.04,t));
  const press=phase(.09,.42,t)*(1-phase(.44,.84,t));
  const foot=phase(.18,.49,t)*(1-phase(.63,1.02,t));
  const tuck=phase(.45,.85,t)*(1-phase(end-.5,end,t));
  const rise=phase(.8,end-.43,t)*(1-phase(end-.37,end,t));
  return {grip,press,foot,tuck,rise};
}
