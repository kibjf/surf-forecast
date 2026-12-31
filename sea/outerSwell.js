// Blend a coherent incoming train across Wuwei's transition between
// independent shoreline packets and the spectral field. Invert travel()
// at the mean crest speed so the incoming phase meets the shoaling face.
export function swellHeight(f){
  if(f.site?.id!=='wuwei'||!f.profile.breaking)return 0;
  const hs=f.env.waves.hs;
  return Math.min(hs,1.45*f.profile.approach.height)*(1-.65*f.env.local.rough);
}
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
export function outerSurface(f,x,d,t,water){
  const height=swellHeight(f);
  if(!height)return water;
  const {breaking:b,approach:a,distance,delay}=f.profile;
  const r=d-distance;
  if(r<=0||r>=110)return water;
  const weight=smooth(r/21)*(1-smooth((r-56)/54));
  const accel=(a.normalSpeed**2-b.normalSpeed**2)/40;
  const travel=2*r/(b.normalSpeed+Math.sqrt(Math.max(.01,b.normalSpeed**2+2*accel*r)));
  const seed=f.env.local.phase;
  const count=(t-4-x*delay+travel)/f.env.waves.tp+.2*Math.sin(seed);
  const phase=2*Math.PI*count+.27*Math.sin(.071*x+.64*count+seed);
  const set=1+.23*Math.cos(1.45*count+.041*x+seed)+.1*Math.sin(.87*count-.09*x);
  const swell=.5*height*set*(Math.cos(phase)+.17*Math.cos(2*phase));
  return water+weight*(swell-.84*water);
}

export const OUTER_SWELL_GLSL=`
uniform float uOuterHeight;
float outerSurface(float x,float d,float water){
  float r=d-uBreaker.x;
  if(uOuterHeight<=0.||r<=0.||r>=110.)return water;
  float weight=smoothstep(0.,21.,r)*(1.-smoothstep(56.,110.,r))
    *(1.-smoothstep(115.,180.,abs(x)));
  float accel=(uApproach.z*uApproach.z-uBreaker.z*uBreaker.z)/40.;
  float transit=2.*r/(uBreaker.z+sqrt(max(.01,uBreaker.z*uBreaker.z+2.*accel*r)));
  float count=(uTime-4.-x*uSurf.z+transit)/uSurf.y+.2*sin(uLocal.w);
  float phase=6.2831853*count+.27*sin(.071*x+.64*count+uLocal.w);
  float envelope=1.+.23*cos(1.45*count+.041*x+uLocal.w)+.1*sin(.87*count-.09*x);
  float swell=.5*uOuterHeight*envelope*(cos(phase)+.17*cos(2.*phase));
  return water+weight*(swell-.84*water);
}
`;
