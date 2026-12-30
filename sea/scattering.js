import {jetties,zhunanBeachZ} from './zhunan.js?v=scatter6';
import {sites,shoreline} from './sites.js?v=spots1';

// Local metres relative to (2720,-600). Last two entries are half width
// and crest elevation. Use the same endpoints for drawing and scattering.
export const spurs=[
  [-454,79,-432,163,6,2.45],[-448,110,-466,149,4.5,2.15],
  [-1023,151,-966,336,4.5,3.1],[-1125,161,-1085,363,4.5,3.1]
];
export const houlongArms=[
  [-173,-78,-293,161,8,3.6],
  [-293,161,-323,316,6,3.4],
  [-293,161,-408,250,5.5,3.2],
  [-562,1,-547,223,7,3.6],
  [-547,223,-569,628,7.5,3.8]
];
export const songbaiArms=[
  [223,165,175,366,7.5,3.8],
  [175,366,197,578,8,3.9],
  [484,-120,407,340,7.5,3.6],
  [590,-40,565,85,5.5,3.0]
];
export const feicuiArms=[
  [-952,118,-714,136,8.5,3.8],
  [-785,-145,-782,-49,5.5,3.2],
  [-782,-49,-740,-95,5,3.0]
];
export const wushiArms=[
  [-232,12,-259,142,8,3.8],
  [-259,142,-567,121,9,3.8],
  [-567,121,-605,491,11,4.2],
  [-567,121,-782,218,6.5,3.4],
  [-1045,3,-965,145,6.5,3.4],
  [-1059,641,-825,465,8,3.8]
];
export const blocks=[[-100,-6,-42,-10],[24,-12,106,-15]];
const smooth=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)};
export const capacity=6;
export function barriers(id,level,H){
  const result=[];
  // Effective amplitude coefficients are visual estimates for rough armour.
  // A submerged crest passes more energy. Dry blocks cannot return a wave.
  function add([x,z,X,Z,w,crest],reflection,wet=1,ends=1){
    const exposed=smooth(.55+(crest-level)/Math.max(.5,H*1.6));
    const strength=wet*(.16+.84*exposed);
    if(strength>.001)result.push({line:[x,z,X,Z],props:[w,reflection*strength,.87*strength,ends]});
  }
  if(id==='zhongjiao'){
    for(const arm of spurs)add(arm,.42);
  }else if(id==='zhunan'){
    for(const jetty of jetties)add([...jetty,14,6.5],.48);
    for(const [a,b,c,d] of blocks){
      const bed=.1*(zhunanBeachZ(2720+(a+c)/2)+600-(b+d)/2-2.2);
      add([a,b,c,d,1.7,bed+1.9],.29,smooth((level-bed+.66*H)/Math.max(.35,.66*H)),2);
    }
  }else if(id==='wuwei'){
    const knots=[-424,-388,-299,-222,-197,-160,-100];
    const face=x=>shoreline(sites.wuwei,x)+1-14*smooth((x+188)/101);
    for(let i=1;i<knots.length;i++){
      const a=knots[i-1],b=knots[i],bed=.072*(shoreline(sites.wuwei,b)-face(b));
      add([a,face(a),b,face(b),1,1.8],.32,smooth((level-bed+.62*H)/Math.max(.4,.62*H)),i===1?-1:i===knots.length-1?1:0);
    }
    if(result.length>1)result[result.length-1].props[3]=1;
  }else if(id==='houlong'){
    for(const arm of houlongArms)add(arm,.45);
  }else if(id==='songbai'){
    for(const arm of songbaiArms)add(arm,.45);
  }else if(id==='feicui'){
    for(const arm of feicuiArms)add(arm,.42);
  }else if(id==='wushi'){
    for(const arm of wushiArms)add(arm,.46);
  }else if(id==='shimen'){
    const knots=[-240,-120,0,120,240];
    for(let i=1;i<knots.length;i++){
      const a=knots[i-1],b=knots[i];
      add([a,shoreline(sites.shimen,a)-18,b,shoreline(sites.shimen,b)-18,2,3.4],.28,.75,0);
    }
  }
  return result;
}

// Single scattering, locally plane incident wave. Back-project the incident
// and mirror rays to finite wall faces. The tip term uses excess path length,
// cylindrical spreading and a wavelength-dependent penumbra. No multiple bounces.
export const SCATTER_GLSL = /* glsl */ `
uniform int uWallCount;
uniform vec4 uWalls[${capacity}];
uniform vec4 uArmor[${capacity}];
float wallRange(vec2 p,vec4 wall){
  vec2 v=wall.zw-wall.xy, q=p-wall.xy;
  return length(q-v*clamp(dot(q,v)/dot(v,v),0.,1.));
}
void scatterWave(vec2 p, vec2 K, float phase, vec4 wall, vec4 props,
                 inout vec4 response){
  vec2 edge=wall.zw-wall.xy;
  float L=length(edge),k=length(K),lambda=6.283185/k;
  vec2 axis=edge/L,n=vec2(-axis.y,axis.x),dir=K/k;
  float along=dot(p-wall.xy,axis),side=dot(p-wall.xy,n);
  if(side<0.) n=-n;
  float d=max(0.,abs(side)-props.x);
  float mu=dot(dir,n),s=dot(dir,axis);
  float run=d/max(.045,abs(mu));
  float hit=along-s*run;
  float reach=clamp(2.6*lambda,26.,155.);
  float fade=1.-smoothstep(.55*reach,reach,run);
  float pen=min(.4*L,2.+.32*sqrt(lambda*d));
  float aperture=smoothstep(-pen,pen,min(hit,L-hit));
  float coupling=smoothstep(.02,.24,abs(mu));
  float loss=fade*aperture*coupling;
  if(mu<0. && loss>0.){
    vec2 Kr=K-2.*dot(K,n)*n;
    float angle=phase-2.*dot(K,n)*d;
    float gain=props.y*loss*sqrt(-mu)/(1.+run/(.95*lambda+12.));
    response.xyz+=gain*vec3(cos(angle),-sin(angle)*Kr);
  }
  if(mu>0.)response.w=min(response.w,1.-props.z*loss);
  if(props.w==0.)return;
  // The seaward cap still reflects head-on swell along a jetty axis.
  if(props.x>3. && along>L && s<-.05){
    float t=(along-L)/(-s);
    float off=abs(abs(side)-mu*t);
    float width=props.x+.22*sqrt(lambda*t);
    float cap=(1.-smoothstep(.55*width,1.3*width,off))*(1.-smoothstep(.45*reach,reach,t));
    float angle=phase-2.*k*s*(along-L);
    vec2 Kr=K-2.*k*s*axis;
    response.xyz+=props.y*cap*(-s)*sqrt(props.x/(props.x+t))*vec3(cos(angle),-sin(angle)*Kr);
  }
  vec2 r=p-((props.w<0. || (props.w==2. && along<L*.5))?wall.xy:wall.zw);
  float radius=max(.1,length(r));
  if(radius>=reach)return;
  vec2 radial=r/radius;
  float forward=dot(radial,dir);
  float fan=smoothstep(-.55,.82,forward);
  float spread=inversesqrt(1.+5.*radius/lambda);
  float gain=props.z*spread*(.12+.47*fan)*(1.-smoothstep(.52*reach,reach,radius));
  float angle=phase+k*radius-dot(K,r)-.785398;
  response.xyz+=gain*vec3(cos(angle),-sin(angle)*k*radial);
}
`;
