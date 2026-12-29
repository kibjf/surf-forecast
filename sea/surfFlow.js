// Game-scale circulation, not an observed current field. x is positive
// toward the surfer's left. A feeder converges into each offshore jet.
const {sin,cos,abs,exp,PI}=Math;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
export function channel(x,phase,shift){
  const center=21*sin(phase)+.39*shift;
  const dx=x-center-68*Math.round((x-center)/68);
  return {dx,core:exp(-dx*dx/60)};
}
export function groupPower(n,x,p){
  const a=2*PI*n/(7.1+1.1*sin(p))+.014*x+p+.29*sin(.49*n+p);
  const u=clamp((cos(a)+.72)/1.15);
  return .42+.78*u*u*(3-2*u);
}
export function flowAt(f,x,d,t){
  const {env,profile}=f;
  if(!profile.breaking)return {along:0,out:0,group:1,jet:0};
  const {phase:p,shift}=env.local;
  const {core,dx}=channel(x,p,shift);
  const zone=d/Math.max(5,profile.distance);
  const n=(t-x*profile.delay-4)/env.waves.tp+.20*sin(p);
  const group=groupPower(Math.round(n),x,p);
  const power=clamp(profile.breaking.height*.69,.15,1.36);
  const width=exp(-.85*(zone-.82)**2);
  const incident=env.waves.dirDeg*PI/180;
  const drift=.52*cos(incident)+.012*env.wind*cos(env.windDirDeg*PI/180);
  const feed=-.42*sin(dx*PI/34)*exp(-2*(zone-.5)**2);
  const jet=core*power*(.72+.23*groupPower(n-1,x,p))*clamp(zone*2.3)*exp(-.5*(zone-1.1)**2);
  return {along:power*(drift*width+feed),out:jet-.115*power*width*(1-core),jet,group};
}
// Same envelope and channel profile for rendered crests and collisions.
export const FLOW_GLSL=`
float jetCore(float s,float p,float shift){
  float dx=mod(s-21.*sin(p)-.39*shift+34.,68.)-34.;
  return exp(-dx*dx/60.);
}
float groupPower(float n,float x,float p){
  float a=6.2831853*n/(7.1+1.1*sin(p))+.014*x+p+.29*sin(.49*n+p);
  return .42+.78*smoothstep(-.72,.43,cos(a));
}
`;
