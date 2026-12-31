import {OUTER_SWELL_GLSL} from './outerSwell.js?v=set1';
import {FLOW_GLSL} from './surfFlow.js';
import * as THREE from './three.module.min.js';
import { mulberry32 } from './waves.js?v=scatter6';

// Local surf-zone approximation for Holiday Forest. A crest travels down a
// sloping bed at sqrt(g h). Integrating this speed gives a quadratic trajectory,
// with the same clock for the folding surface, advancing bore and impact spray.
export const SHORE_GLSL = /* glsl */ `
${FLOW_GLSL}
uniform float uGameFlow,uBayBreak,uWaterShift,uLipTide,uBreakActivity;
uniform vec3 uLines; // Zhunan, Zhongjiao, Wuwei (also in game)
uniform vec2 uWashFit; // Zhongjiao, Wuwei
uniform vec2 uLipShape; // forward throw, foam spread
uniform vec4 uSurf; // breaking height, period, alongshore delay (s/m), ground shift
uniform vec4 uBreaker; // distance, wavelength, shore-normal phase speed, surf similarity
uniform vec4 uApproach; // relative height, wavelength, speed 20 m farther out, deceleration
uniform vec4 uLocal; // shoreline shift, roughness, foam, seeded phase
uniform float uReach;
uniform float uSpan;
float surfBlend(float d) {
  float start=max(46.,1.22*uBreaker.x);
  return 1.-smoothstep(start,start+29.,d);
}
uniform vec2 uCoastCurve;
uniform float uTime;
float beachLine(float x) {
  float dx=x-2720.0;
  if(uCoastCurve.x>0.) return uWaterShift-600.+dx*(dx*uCoastCurve.x+uCoastCurve.y);
  // zhunanBeachZ in the Holiday Forest section, south of the harbor notch.
  return uWaterShift - 550.0 - 45.0*sin(x*0.00085) - 22.0*cos(x*0.0021)
         + 46.0*(1.0-smoothstep(1985.0,2705.0,x));
}
// Match the original encounter at the board, then blend out to the
// forecast shoulder. The same function drives the lip, spray and surface.
uniform float uBoardX; // alongshore metres from the spot origin
uniform vec4 uShoulder; // span, coherence, contact stretch, peel reduction
float shelfWeight(float s){
  if(uGameFlow<.5)return 1.;
  return mix(.30*uLines.z,1.,smoothstep(0.,clamp(.62*uBreaker.y,12.,24.),abs(s-uBoardX)));
}
float shoreClock(float x) {
  float s = x-2720.0;
  float r = uLocal.y, phase = uLocal.w;
  float along = s*(0.063+0.11*r);
  // Modulate timing without changing the mean forecast period. Short wind
  // waves interrupt long crests at different positions in successive sets.
  float clock = uTime - s*uSurf.z - 4.0 + 0.20*uSurf.y*sin(phase);
  // Keep long sections of the incident swell coherent in the bay.
  float coherence=max(uBayBreak,dot(uWashFit,vec2(.72,.82)))*(1.-uGameFlow);
  coherence=max(coherence,uShoulder.y*shelfWeight(s));
  r*=1.-.89*coherence;
  return clock + (0.13+0.37*r)*sin(along+0.25*uTime+phase)
         + (0.025+0.19*r)*sin(0.43*s-0.56*uTime+phase*2.5)
         + 0.06*uSurf.y*sin(1.83*clock/uSurf.y+phase);
}
// A finite wave packet per cycle. Both spray and mesh sample this same
// continuous envelope. The shoulder peels after the leading peak.
float packet(float x,float n) {
  float span=clamp(uBreaker.y*(1.27-.62*uLocal.y)*mix(.78,1.25,uSpan),11.,60.);
  float dx=x-2720., shelf=shelfWeight(dx);
  float a=uLocal.w+2.39996*n;
  float shoulder=0.;
  if(shelf>0.){
    float stretch=1.+dot(uLines,vec3(.45,.32,.28));
    float w=dx*6.283185/(span*uShoulder.x*stretch);
    float s=w+.42*sin(.49*w+1.23*a);
    float face=.53*cos(s+a)+.29*cos(.48*s+2.17*a)+.18*sin(1.51*s-1.73*a);
    shoulder=.13+.87*smoothstep(-.83,.63,face);
    // Keep an unbroken shoulder between peaks but let only the higher
    // portions spill. A separate packet still seeds each new wave.
    shoulder+=dot(uLines,vec3(.09,.26,.24))*(1.-shoulder);
    if(shelf>=1.)return shoulder;
  }
  // Stretch the encounter's short peak laterally while leaving its
  // strength and arrival time at the surfer unchanged.
  if(uGameFlow>.5)dx=mix(uBoardX,dx,uShoulder.z);
  float u=dx*6.283185/span;
  u+=.98*sin(.46*u+1.23*a)+.31*cos(1.09*u-.72*a);
  float beam=.41*cos(u+a)+.28*sin(1.61*u-1.73*a)+.31*cos(.43*u+2.17*a);
  beam+=.24*(uSpan-.5)+.13*sin(.18*u-.87*a);
  return mix(smoothstep(-.60,.46,beam),shoulder,shelf);
}
float peel(float x,float strength) {
  return (1.-strength)*min(1.2,.16*uSurf.y)*(1.-uShoulder.w*shelfWeight(x-2720.));
}
float breakerHeight(float x, float cycle) {
  float r=uLocal.y, p=uLocal.w, s=x-2720.;
  float set = 1.0 + (0.16-0.06*r)*cos((1.57+0.37*sin(p))*cycle+0.027*s+p)
      + (0.022+0.064*r)*sin((0.105+0.17*r)*s+cycle*1.82+p)
      + 0.06*r*sin(0.56*s-cycle*2.35+p*3.0);
  if(uGameFlow<.5) set=mix(set,1.+.082*cos(1.57*cycle+.017*s+p)+.016*sin(.12*s+1.82*cycle+p),max(uBayBreak,dot(uWashFit,vec2(.76,.84))));
  set=mix(set,1.+.11*cos(1.57*cycle+.024*s+p)+.024*sin(.085*s+1.82*cycle+p),uShoulder.y*shelfWeight(s));
  // Preserve the lulls and rip channels after shaping the shoulder.
  if(uGameFlow>.5)set*=groupPower(cycle,s,p)*(1.-.38*jetCore(s,p,uLocal.x));
  return uSurf.x*set;
}
float travel(float age, float H) {
  float ratio = H/max(0.0001,uSurf.x);
  float speed = uBreaker.z*sqrt(ratio);
  float accel = age<0.0 ? (uApproach.z*uApproach.z-uBreaker.z*uBreaker.z)/40.0 : uApproach.w;
  // Integrate local celerity as the crest slows down, retaining a shallow bore
  // at the shoreline instead of accelerating back out to sea.
  float t = min(age,max(0.0,speed-1.4)/max(0.01,accel));
  return uBreaker.x*ratio - speed*t + 0.5*accel*t*t - min(1.4,speed)*(age-t);
}
// Pitching starts before the lip free-falls through roughly 80% of H.
float fallTime(float H) { return 0.34 + sqrt(2.0*0.80*H/9.81); }
float pitchPower(float x,float strength,float center){
  return uBayBreak*smoothstep(.28,.83,strength)*surfBlend(center)*(1.-smoothstep(73.,89.,abs(x-2720.)));
}
`;

export const SURFACE_GLSL = /* glsl */ `
${SHORE_GLSL}
${OUTER_SWELL_GLSL}
uniform float uFlat;
varying float vTrail;
varying vec4 vShore; // blend, foam, curling lip, beach distance
void shoalingWave(inout vec3 wp,float windEta,vec2 scattered,out vec4 shore,out float trail) {
  float x = wp.x-uSurf.w;
  float d = wp.z-beachLine(x);
  float blend = surfBlend(d) *
                (1.0-smoothstep(115.0,180.0,abs(x-2720.0)));
  shore = vec4(blend,0.,0.,d);
  trail=0.;
  if (uSurf.x <= 0.001) { shore.x=0.0; return; }
  if (blend <= 0.0){wp.y=outerSurface(x-2720.,d,wp.y);return;}
  float plunge = smoothstep(0.28,0.70,uBreaker.w)*(1.0-smoothstep(2.0,3.3,uBreaker.w));
  float clock = shoreClock(x);
  float cycle = floor(clock/uSurf.y);
  float elevation = 0.0, offset = 0.0, swash=0.;
  // Retain adjacent sets across period boundaries, including the last run-up.
  for (int i=-2; i<=2; i++) {
    if(i==-2 && uGameFlow<.5)continue;
    float n = cycle+float(i);
    float strength=packet(x,n);
    float age = clock-n*uSurf.y-peel(x,strength);
    float H = breakerHeight(x,n);
    float center = travel(age,H);
    float q = d-center;
    float outer = smoothstep(0.,20.,center-uBreaker.x);
    float localLength = mix(uBreaker.y,uApproach.y,outer);
    float width = max(0.65,localLength*mix(0.089,0.061,plunge));
    float stage = age/fallTime(H);
    float rise = smoothstep(-2.0,0.05,stage);
    float roll = smoothstep(-0.12,0.90,stage);
    float drop = clamp(4.905*pow(max(0.,age-0.34),2.)/max(H,0.001),0.0,0.8);
    float impact = smoothstep(0.92,1.24,stage);
    float wash = smoothstep(-1.3-(1.3+1.9*uReach)*H,1.0,center);
    float life = uGameFlow>.5 ? 1.-smoothstep(1.82,2.82,abs(age)/uSurf.y)
                              : 1.-smoothstep(1.65,2.,abs(age)/uSurf.y);
    float energy = mix(.24,1.1,strength) * H * mix(1.0,uApproach.x,outer) * wash
      * life;
    // Steepen the shoreward face, then pitch a narrow section of the crest
    // over it. The horizontal displacement folds the actual mesh back on
    // itself. Its tip falls faster than the shoulder and merges into the bore.
    // Draw the face up before the lip falls. Only change the wave near
    // breaking, leaving the incoming swell and forecast period intact.
    float drawUp=uLines.z*smoothstep(-3.,-.25,stage)*(1.-impact);
    float faceWidth = mix(1.8, mix(0.52,1.55,smoothstep(-0.35,0.55,q/width)),rise)*width;
    faceWidth*=1.-.29*drawUp*(1.-smoothstep(-.4,.25,q/width));
    float ridge = exp(-pow(abs(q)/faceWidth,2.0));
    float tip = exp(-pow(abs(q)/(0.30*width),2.0));
    float throwLip = strength*roll*(1.0-impact)*plunge*(1.-0.32*uLocal.y);
    throwLip*=uLipTide;
    float crest = ridge*(0.49+0.27*rise) + tip*(0.11*rise-plunge*drop);
    float pitch=pitchPower(x,strength,center);
    if(pitch>0.){
      // Round incoming shoulder, then draw water off the face into the crest.
      float draw=smoothstep(-2.4,.21,stage);
      float front=mix(1.75,.285,draw);
      float section=q/(width*mix(front,1.65,smoothstep(-.08,.16,q/width)));
      float hollow=exp(-pow(abs(q+.91*H*uLipShape.x)/(.66*H),2.));
      crest=mix(crest,(.47+.36*draw)*exp(-section*section)-.105*draw*hollow,pitch);
      throwLip*=1.-pitch;
    }
    crest*=1.+.25*drawUp;
    float wake = exp(-max(0.0,q)/((1.05+2.45*uLocal.z+1.15*uLines.z)*width))*smoothstep(-0.6,0.15,q/width);
    float trough = exp(-pow(abs(q+1.6*width)/(1.55*width),2.0));
    float bore = (0.24*ridge+0.22*wake)*mix(0.58+0.25*uReach,1.0,smoothstep(0.0,12.0,center));
    // A steep aerated leading edge, hollow ahead and thinner trailing wake.
    // Keep the board sampler in outside/session.js in phase with the mesh.
    float cap=0.;
    if(uGameFlow>.5 || pitch>0.){
      float roller=exp(-pow(abs(q)/(width*(1.+.35*uLines.z)*mix(.31,.71,smoothstep(-.23,.34,q/width))),2.));
      float size=smoothstep(.05,.73,strength)*smoothstep(0.,8.,center)*(1.-smoothstep(1.58,2.28,age/uSurf.y));
      if(uGameFlow<.5)size*=max(pitch,.88*uLines.z);
      bore+=size*((.32+.18*uLines.z)*roller-.11*wake-.085*exp(-pow(abs(q+.64*width)/(.43*width),2.)));
      cap=impact*size*roller;
      float churn=sin(2.7*x+3.1*q+uTime*4.)*cos(4.1*x-2.5*q-uTime*5.4);
      elevation+=min(.19,.061*energy)*cap*churn;
      shore.z=max(shore.z,cap*wash*life);
    }
    // Low, rounded secondary lines between the Wuwei shorebreaks.
    float ww=uWashFit.y*(1.-uGameFlow);
    float secondary=(q+.43*localLength)/(.094*localLength);
    float ripple=exp(-secondary*secondary)-.34*exp(-.29*secondary*secondary);
    elevation+=ww*life*wash*H*.19*ripple*smoothstep(0.,8.,d)*(1.-smoothstep(.2,1.,stage));
    // A smaller inside line forms in the wash at Wuwei. Its position
    // follows this crest and local wavelength, not a fixed shoreline stripe.
    float inside=uLines.z*life*wash*smoothstep(.16,.65,strength)
      *smoothstep(.3,3.,d)*(1.-smoothstep(.55,1.06,d/max(1.,uBreaker.x)));
    // Uneven run-up across the sand; the same offset drives board contact.
    float scallop=.28*sin(.51*(x-2720.)+1.63*n)+.14*sin(1.17*(x-2720.)-.87*n);
    float innerFront=secondary-(.79+scallop)*uLines.z;
    float pulse=exp(-innerFront*innerFront*1.65)*inside;
    elevation+=.25*H*pulse;
    shore.y=max(shore.y,1.43*pulse);
    elevation += energy*mix(crest-(.16+.12*drawUp)*trough,bore,impact);
    offset -= 1.48*energy*tip*throwLip;
    shore.z = max(shore.z,strength*tip*(0.13*rise+0.75*throwLip)*wash);
    float froth = max(ridge,0.87*wake)*smoothstep(mix(0.16,0.82,plunge),1.12,stage);
    // The falling sheet touches down ahead of the face. Only then does
    // the froth widen and merge back into the rolling whitewater.
    if(pitch>0.){
      float splash=smoothstep(.89,1.08,stage)*(1.-smoothstep(1.23,1.92,stage));
      float toe=(q+H*uLipShape.x*(.86-.42*smoothstep(1.,1.8,stage)))/(.49*H*uLipShape.y);
      float boil=splash*exp(-toe*toe)*pitch;
      float frothNoise=sin(3.6*x+q*2.9+uTime*3.6)*cos(2.3*x-q*3.7-uTime*2.);
      elevation+=energy*(.31+.11*frothNoise)*boil;
      shore.z=max(shore.z,boil);
      froth=mix(froth,max(.98*ridge,.49*wake)*smoothstep(.9,1.25,stage),pitch);
      froth=max(froth,boil);
    }
    // Fade residual foam before retiring a crest from the rolling window.
    if(uGameFlow>.5){
      froth=mix(froth,max(.96*ridge,.54*wake),impact);
      froth=max(froth,1.25*cap);
    }
    // Leave a lacy, decaying wash behind each bore. Limit it to water
    // the crest actually crossed. Stop it moving seaward after run-up.
    // A thin sheet of run-up lingers after the crest has crossed the waterline.
    float push=smoothstep(-4.*H,0.,center)*(1.-smoothstep(0.,3.*H,center));
    swash=max(swash,push*life*(.35+.65*strength));
    float behind=d-max(0.,center);
    float tail=exp(-max(behind,0.)/(width*(3.2+2.4*uWashFit.x)));
    tail*=smoothstep(-.3,.85,behind/width)*(1.-smoothstep(.81,1.06,d/max(1.,uBreaker.x)));
    float residual=tail*smoothstep(.68,1.65,stage)*smoothstep(.06,.65,strength);
    trail=max(trail,residual*life*(1.-smoothstep(0.,5.*H,-center)));
    // Holiday Forest: shallow sand patches start spilling before the
    // main break. Track each passing crest and let the wash decay behind it.
    if(uFlat>0.){
      float sand=.56*sin(.097*x+.14*d)+.29*sin(.31*x-.17*d)+.15*cos(.58*x+.26*d);
      float extent=uBreaker.x+uFlat*clamp(1.32*localLength,13.,34.)*(1.+.27*sand);
      float shoal=1.-smoothstep(.62*extent,extent,d);
      float passed=smoothstep(-.64,.16,q/width)*exp(-max(q,0.)/(.54*localLength));
      float spilling=passed*shoal*life*smoothstep(-6.*H,0.,center)*(.28+.72*strength);
      trail=max(trail,spilling);
    }
    froth*=1.-uWashFit.y*(1.-uLines.z)*(.17+.49*(1.-smoothstep(.42,.96,strength)));
    // A moving roller and its fading wake, not a stationary foam band.
    float surge=impact*(1.-smoothstep(1.58,2.28,age/uSurf.y));
    froth=max(froth,uLines.z*surge*max(1.52*ridge,.96*wake));
    // Slow the decay of the spent wash without sustaining a solid crest.
    trail=max(trail,uLines.z*life*tail*smoothstep(.62,1.45,stage)*wash*(.45+.79*strength));
    froth *= life;
    shore.y = max(shore.y,froth*wash*smoothstep(.08,.71,strength));
  }
  if(uGameFlow>.5){
    float lane=jetCore(x-2720.,uLocal.w,uLocal.x);
    shore.y*=1.-.65*lane;
  }
  // Local surf zone only. Let wind chop and reflected swell survive.
  float swell=.22*wp.y*smoothstep(0.,max(10.,uBreaker.x),d);
  elevation=mix(swell,elevation,uBreakActivity);
  offset*=uBreakActivity;
  shore.yz*=uBreakActivity;
  trail*=uBreakActivity;
  float agitation = sin(3.7*x + d*4.7 - uTime*6.7)*sin(1.37*x-d*2.3+uTime*4.6);
  // Retain directional wind chop from the spectral surface inside the surf zone.
  float windSea = windEta*smoothstep(0.0,13.0,d)*mix(.6,.95,uLocal.y);
  // The bore replaces the main train, so return the scattered component
  // once here. Wind chop already includes the directional transmission.
  elevation=elevation*(1.-scattered.y)+scattered.x;
  offset*=1.-scattered.y;
  shore.yz*=1.-scattered.y;
  trail*=blend*(1.-scattered.y);
  wp.y = mix(wp.y, elevation + windSea + min(0.12,uSurf.x*0.09)*agitation*shore.y, blend);
  float shoreFit=dot(uWashFit,vec2(1.))*(1.-uGameFlow)*blend;
  if(shoreFit>0. && d<6.){
    float band=shoreFit*(1.-smoothstep(.0,5.,d));
    float scallop=.81+.12*sin(.56*x+.56*uTime)+.07*cos(1.13*x-.89*uTime);
    float run=min(.53,.25*uSurf.x)*swash*scallop;
    wp.y=mix(wp.y,run+.013*agitation,band);
    float depth=d*mix(.072,.055,uWashFit.x)+wp.y;
    float rim=1.-smoothstep(.01,.135,abs(depth));
    shore.y=max(shore.y,band*(.59+.33*swash)*rim);
    trail=max(trail,band*(.4+.54*swash)*(1.-smoothstep(.08,.47,depth)));
  }
  wp.y=outerSurface(x-2720.,d,wp.y);
  wp.z += blend*offset;
}
`;

// Seed spray along each pitching section, with separate lifetimes and launch
// velocities. Analytic positions make pausing and switching views deterministic.
export function createShoreSpray(scene, uniforms) {
  const count = 4800 + 9600;
  const random = mulberry32(711);
  const seeds = Float32Array.from({length:count*3},()=>random());
  // Two more seed banks track the current and preceding turbulent fronts.
  for(let i=4800;i<count;i++)seeds[3*i]+=Math.floor(i/4800);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.BufferAttribute(seeds,3));
  const material = new THREE.ShaderMaterial({
    uniforms, transparent:true, depthWrite:false,
    vertexShader: /* glsl */ `
      ${SHORE_GLSL}
      uniform vec4 uGust;
      varying float opacity;
      varying vec2 grain;
      void main() {
        grain=position.yz;
        float bank=floor(position.x);
        if(uBreakActivity<=0. || (bank>0. && uGameFlow<.5 && uBayBreak<=0.)){
          gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.; opacity=0.;return;
        }
        float x = 2720.0+(fract(position.x)-0.5)*150.0;
        // Recycle a subset near the swimmer, in fixed shore coordinates.
        // Keep distant spray spread across the remaining width of the bay.
        if(uGameFlow>.5 && position.y<.59){
          x=2720.+uBoardX+mod(x-2720.-uBoardX+14.,28.)-14.;
        }
        float clock = shoreClock(x);
        float n = floor(clock/uSurf.y)-max(0.,bank-1.);
        float H = breakerHeight(x,n);
        float launch = fallTime(H)*(0.93+0.42*position.y);
        float strength=packet(x,n);

        float pitch=pitchPower(x,strength,travel(fallTime(H),H));
        if(pitch>.015 && bank==0.){
          // Start at the lip's touchdown, then throw a fan through the
          // advancing aerated front. Fine drops rise above heavier clumps.
          float delay=.24*position.y;
          float a=clock-n*uSurf.y-peel(x,strength)-fallTime(H)*.96-delay;
          float life=sqrt(H)*(.34+.39*position.z);
          if(a<=0. || a>=life){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;opacity=0.;return;}
          float h=H*mix(.24,1.1,strength);
          float z=beachLine(x)+travel(fallTime(H)*.96+delay,H)-h*uLipShape.x*(.8+.34*position.y);
          z-=a*sqrt(h)*uLipShape.y*(1.6+2.5*position.y);
          float y=.14*h+4.905*a*(life-a);
          vec4 eye=viewMatrix*vec4(x+uSurf.w+a*(position.y-.5)*1.8*uLipShape.y,y,z,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(390.*projectionMatrix[1][1]*h*(.009+.135*pow(1.-position.z,2.))/max(.5,-eye.z),1.,68.);
          opacity=uBreakActivity*pitch*(.43+.41*position.z)*sin(3.14159*a/life)*smoothstep(.1,.7,-eye.z);
          return;
        }
        if(bank>0.){
          float age=clock-n*uSurf.y-peel(x,strength);
          float center=travel(age,H);
          float size=smoothstep(.05,.73,strength)*smoothstep(0.,8.,center)*(1.-smoothstep(1.58,1.83,age/uSurf.y));
          if(uGameFlow<.5)size*=max(pitch,.88*uLines.z);
          float power=size*smoothstep(1.,1.4,age/fallTime(H))*smoothstep(.22,1.6,H);
          if(power<.01){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;opacity=0.;return;}
          float a=fract(age/(.32+.39*position.z)+position.y);
          float arc=4.*a*(1.-a);
          float h=H*mix(.24,1.1,strength);
          float z=beachLine(x)+center-h*(.24*a+.11*position.z);
          float y=h*(.39+.24*size-.28*a*a)+arc*min(.87,h*.29)*position.z;
          vec2 windDrift=vec2(0.);
          if(uGameFlow>.5){
            float seed=fract(position.x*735.29);
            float lift=arc*(.05+.25*seed)*min(h,1.45);
            y+=lift+.05*h*sin(3.7*x+4.1*uTime);
            z-=lift*(1.15+.6*seed);
            windDrift=uGust.xy*min(14.,uGust.z)*lift*.12;
          }
          vec4 eye=viewMatrix*vec4(x+uSurf.w+windDrift.x,y,z+windDrift.y,1.);
          gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(380.*projectionMatrix[1][1]*min(h,3.)*(.014+.16*pow(position.y,4.))/max(.4,-eye.z),1.,78.);
          opacity=uBreakActivity*power*arc*(.57-.38*position.y)*smoothstep(.12,.63,-eye.z);
          if(uGameFlow>.5){
            float mist=fract(997.43*position.x);
            gl_PointSize*=.32+1.14*mist*mist;
            opacity*=1.23-.44*mist;
          }
          return;
        }
        float age = clock - n*uSurf.y - launch - peel(x,strength);
        float life = (0.27+0.46*position.z)*sqrt(H)*mix(0.55,1.0,smoothstep(0.28,0.70,uBreaker.w));
        if (age<0.0 || age>life || H<0.05) {
          gl_Position=vec4(2.,2.,2.,1.); gl_PointSize=1.0; opacity=0.0; return;
        }
        float z = beachLine(x)+travel(launch,H)-H*(0.45+position.z*0.75);
        z -= age*sqrt(H)*(1.4+position.y*2.0);
        float y = H*0.31+4.905*age*(life-age);
        vec3 world = vec3(x+uSurf.w+age*(position.y-0.5),y,z);
        vec4 eye = viewMatrix*vec4(world,1.0);
        gl_Position = projectionMatrix*eye;
        gl_PointSize = clamp(260.0*projectionMatrix[1][1]*H*(0.05+position.y*0.23)/max(1.0,-eye.z),1.0,28.0);
        opacity = uBreakActivity*smoothstep(.1,.8,strength)*(0.24+0.40*uLocal.z)*sin(3.14159*age/life);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uOceanMap;
      uniform float uBayBreak,uGameFlow;
      uniform vec2 uWashFit;
      varying vec2 grain;
      varying float opacity;
      void main() {
        float r = length(gl_PointCoord-0.5);
        float alpha=opacity*(1.-.48*uWashFit.y);
        if(uBayBreak>0.){
          float fleck=texture2D(uOceanMap,.43*gl_PointCoord+grain).b;
          r+=uBayBreak*(fleck-.5)*.17;
          alpha*=mix(1.,.31+.67*fleck,uBayBreak);
        }
        if(uGameFlow>.5){
          float tuft=texture2D(uOceanMap,grain+gl_PointCoord*.65).b;
          r+=.14*(tuft-.5);
          alpha*=.72+.54*tuft;
        }
        gl_FragColor = vec4(0.96,0.99,1.,alpha*(1.0-smoothstep(0.06,0.5,r)));
      }
    `
  });
  const spray = new THREE.Points(geometry,material);
  spray.frustumCulled=false;
  spray.renderOrder=2;
  scene.add(spray);
  return spray;
}
