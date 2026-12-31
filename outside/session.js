import {flowAt,groupPower,channel} from '../sea/surfFlow.js';
import {conditions} from '../sea/config.js?v=ww4';
import {shoreProfile} from '../sea/shoaling.js';
import {breakerShape} from '../sea/breakerShape.js?v=ww4';
import {sites} from '../sea/sites.js?v=spots1';
import {waterline,normalAt,diveLimit} from './beach.js?v=coast7';
import {mulberry32} from '../sea/waves.js?v=scatter6';

const {min,max,sin,cos,sqrt,abs,exp,PI}=Math;
export const clamp=(x,a=0,b=1)=>min(b,max(a,x));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
const mix=(a,b,t)=>a+(b-a)*t;
export function forecasts(data,id='zhunan'){
  const site=sites[id];
  const key={zhunan:'竹南假日之森',wuwei:'無尾港',zhongjiao:'中角',
    houlong:'後龍',songbai:'松柏港',feicui:'翡翠灣',shimen:'石門婚紗廣場',wushi:'烏石'}[id];
  const spot=data.spots.find(s=>s.key===key);
  return spot.days.flatMap(({date,slots})=>{
    const events=spot.days.flatMap(day=>(day.tides||[]).map(e=>{
      const [h,m]=e.time.split(':').map(Number);
      return {...e,hour:h+m/60+(Date.parse(day.date)-Date.parse(date))/3600000};
    })).filter(e=>Number.isFinite(e.height_cm)&&Number.isFinite(e.hour)).sort((a,b)=>a.hour-b.hour);
    return slots.filter(s=>[s.hour,s.wave_m,s.wave_per_s,s.wave_dir_deg,s.dir_deg,s.wspd_kt].every(Number.isFinite)&&s.wave_m>=0&&s.wave_per_s>0).map(slot=>{
      const env=conditions(slot,date,events,parseFloat(spot.sst),site);
      const profile=shoreProfile(env.waves.hs,env.waves.tp,env.waves.dirDeg,site?.slope);
      profile.curl=breakerShape(profile,site,env.local);
      return {id,site,date,slot,env,profile,key:id+date+'-'+slot.hour};
    });
  });
}

export function outsideDistance(profile,period){
  return Math.round(27+1.33*(profile.distance||7)+period*1.4);
}
// CPU counterpart of shoreBreak.js. Evaluate each packet on the same
// local clock as the mesh, including lateral peel and the falling lip.
export function surfAt(f,x,d,t,visual=false,boardX=x,preview=false){
  const {profile:p,env:{waves:{tp:T},local:{rough:r,phase:v,span,reach,foam}}}=f;
  const b=p.breaking;
  const activity=f.env.local.breakActivity??1;
  if(!b||activity===0)return {y:0,fronts:[]};
  // Visual samples only: keep the board on the original encounter clock.
  // Mirror shelfWeight(), packet() and breakerHeight() in shoreBreak.js.
  const wuwei=f.id==='wuwei';
  const line=wuwei?(p.curl?.lines?.[2]??0):0;
  // Mirror the Wuwei shoulder at board contact, not just in the distance.
  const shelf=(visual||line>0)&&p.curl?.shoulder;
  if(!visual)boardX=x;
  const weight=preview?1:shelf?mix(.30*line,1,smooth(0,clamp(.62*b.length,12,24),abs(x-boardX))):0;
  const coherence=shelf?shelf[1]*weight:0;
  const chop=r*(1-.89*(preview?max(coherence,p.curl.power,.82*p.curl.shoreWash):coherence));
  const clock0=t-x*p.delay-4+.20*T*sin(v);
  const clock=clock0+(.13+.37*chop)*sin(x*(.063+.11*r)+.25*t+v)+(.025+.19*chop)*sin(.43*x-.56*t+2.5*v)+.06*T*sin(1.83*clock0/T+v);
  const plunge=smooth(.28,.70,p.similarity)*(1-smooth(2,3.3,p.similarity));
  const fronts=[];
  let y=0;
  for(let n=Math.floor(clock/T)-(visual&&!preview?2:1);n<=Math.floor(clock/T)+2;n++){
    const a=v+2.39996*n;
    const widthAlong=clamp(b.length*(1.27-.62*r)*mix(.78,1.25,span),11,60);
    let u=(shelf?mix(boardX,x,shelf[2]):x)*2*PI/widthAlong;
    u+=.98*sin(.46*u+1.23*a)+.31*cos(1.09*u-.72*a);
    let strength=smooth(-.60,.46,.41*cos(u+a)+.28*sin(1.61*u-1.73*a)+.31*cos(.43*u+2.17*a)+.24*(span-.5)+.13*sin(.18*u-.87*a));
    if(weight>0){
      const w=x*2*PI/(widthAlong*shelf[0]*(1+.28*line));
      const s=w+.42*sin(.49*w+1.23*a);
      const face=.53*cos(s+a)+.29*cos(.48*s+2.17*a)+.18*sin(1.51*s-1.73*a);
      const shoulder=.13+.87*smooth(-.83,.63,face);
      strength=mix(strength,shoulder+.24*line*(1-shoulder),weight);
    }
    const age=clock-n*T-(1-strength)*min(1.2,.16*T)*(shelf?1-shelf[3]*weight:1);
    let set=(1+(.16-.06*r)*cos((1.57+.37*sin(v))*n+.027*x+v)+(.022+.064*r)*sin((.105+.17*r)*x+n*1.82+v)+.06*r*sin(.56*x-n*2.35+3*v));
    if(preview)set=mix(set,1+.082*cos(1.57*n+.017*x+v)+.016*sin(.12*x+1.82*n+v),max(p.curl.power,.84*p.curl.shoreWash));
    if(weight>0)set=mix(set,1+.11*cos(1.57*n+.024*x+v)+.024*sin(.085*x+1.82*n+v),coherence);
    const ratio=preview?set:set*groupPower(n,x,v)*(1-.38*channel(x,v,f.env.local.shift).core);
    const H=b.height*ratio,speed=b.normalSpeed*sqrt(ratio);
    const accel=age<0?(p.approach.normalSpeed**2-b.normalSpeed**2)/40:p.acceleration;
    const ta=min(age,max(0,speed-1.4)/max(.01,accel));
    const center=p.distance*ratio-speed*ta+.5*accel*ta*ta-min(1.4,speed)*(age-ta);
    const q=d-center,outer=smooth(0,20,center-p.distance);
    const width=max(.65,mix(b.length,p.approach.length,outer)*mix(.089,.061,plunge));
    const stage=age/(.34+sqrt(1.6*H/9.81));
    const rise=smooth(-2,.05,stage),impact=smooth(.92,1.24,stage);
    const drawUp=line*smooth(-3,-.25,stage)*(1-impact);
    const faceWidth=width*mix(1.8,mix(.52,1.55,smooth(-.35,.55,q/width)),rise)*(1-.29*drawUp*(1-smooth(-.4,.25,q/width)));
    const ridge=exp(-((q/faceWidth)**2));
    const tip=exp(-((q/(width*.30))**2));
    const crest=ridge*(.49+.27*rise)+tip*(.11*rise-plunge*clamp(4.905*max(0,age-.34)**2/H,0,.8));
    const wake=exp(-max(0,q)/((1.05+2.45*foam+1.15*line)*width))*smooth(-.6,.15,q/width);
    const bore=(.24*ridge+.22*wake)*mix(.58+.25*reach,1,smooth(0,12,center));
    // Same moving inside front as shoreBreak.js. Its wash fades out
    // near the sand and offshore. A spent patch cannot hit a second time.
    const length=mix(b.length,p.approach.length,outer);
    const life=(visual||wuwei)&&!preview?1-smooth(1.82,2.82,abs(age)/T):1-smooth(1.65,2,abs(age)/T);
    const wash=smooth(-1.3-(1.3+1.9*reach)*H,1,center);
    const energy=mix(.24,1.1,strength)*mix(H,p.approach.height*ratio,outer)*wash*life;
    const scallop=.28*sin(.51*x+1.63*n)+.14*sin(1.17*x-.87*n);
    const innerGap=center-d-(.43-.094*(.79+scallop)*line)*length;
    const inside=line*life*wash*smooth(.16,.65,strength)*smooth(.3,3,d)*(1-smooth(.55,1.06,d/max(1,p.distance)));
    const speedNow=max(1.4,speed-accel*ta);
    if(inside>0){
      if(visual)y+=.25*H*inside*exp(-1.65*(innerGap/(.094*length))**2);
      else fronts.push({n:'inside'+n,inner:true,gap:innerGap,stage:2,energy:.96*H*inside,
        strength,speed:speedNow,plunge:0,foam:inside});
    }
    if(visual){
      const roller=exp(-((q/(width*(1+.35*line)*mix(.31,.71,smooth(-.23,.34,q/width))))**2));
      const size=smooth(.05,.73,strength)*smooth(0,8,center)*(1-smooth(1.58,2.28,age/T));
      const wall=bore+size*(preview?max(p.curl.power,.88*line):1)*((.32+.18*line)*roller-.11*wake-.085*exp(-(((q+.64*width)/(.43*width))**2)));
      // Match the local face and impact mound under the board.
      // The free-falling lip overhead is separate from the flotation surface.
      let face=crest,boil=0;
      if(p.curl?.power>0){
        const start=max(46,1.22*p.distance);
        const pitch=p.curl.power*smooth(.28,.83,strength)*(1-smooth(start,start+29,center))*(1-smooth(73,89,abs(x)));
        const draw=smooth(-2.4,.21,stage);
        const section=q/(width*mix(mix(1.75,.285,draw),1.65,smooth(-.08,.16,q/width)));
        face=mix(crest,(.47+.36*draw)*exp(-section*section)-.105*draw*exp(-(((q+.91*H*p.curl.reach)/(.66*H))**2)),pitch);
        const toe=(q+H*p.curl.reach*(.86-.42*smooth(1,1.8,stage)))/(.49*H*p.curl.spread);
        boil=.31*pitch*smooth(.89,1.08,stage)*(1-smooth(1.23,1.92,stage))*exp(-toe*toe);
      }
      y+=energy*(mix(face*(1+.25*drawUp)-(.16+.12*drawUp)*exp(-(((q+1.6*width)/(1.55*width))**2)),wall,impact)+boil);
      continue;
    }
    y+=energy*mix(crest-.16*exp(-(((q+1.6*width)/(1.55*width))**2)),bore,impact);
    const lipTide=wuwei?(f.env.local.lipTide??1):1;
    const lip=lipTide*1.48*energy*strength*smooth(-.12,.9,stage)*(1-impact)*plunge*(1-.32*r);
    const front={n,gap:center-d-lip,stage,energy,strength,speed:speedNow,plunge};
    if(wuwei){
      front.lipTide=lipTide;
      const breaking=smooth(.16+.66*plunge,1.12,stage);
      front.foam=life*wash*smooth(.08,.71,strength)*breaking;
      front.energy*=1+.25*drawUp+.18*line*front.foam;
      // Leading whitewater reaches the nose before the crest centre.
      front.gap-=.38*width*front.foam*line;
      // The turbulent wake slows a board, but never rolls it again.
      front.drag=front.foam*wake*smooth(0,.45,q/width);
    }
    fronts.push(front);
  }
  if(activity<1){
    y*=activity;
    for(const front of fronts)front.energy*=activity;
  }
  return {y,fronts};
}

export function danger(w){
  if(w.inner)return {label:"內側白花",risk:.08*smooth(.19,.8,w.energy)};
  if(w.stage< -1.1)return {label:'湧浪',risk:.02};
  const lip=w.lipTide??1;
  const curl=w.stage<1.22 && w.strength*lip>.43;
  const risk=curl ? .52+.25*w.plunge+.17*smooth(.4,1.9,w.energy) : .08+.48*smooth(.22,1.6,w.energy);
  return {label:curl?'捲浪':w.stage<0?'隆起':w.energy>.82?'厚白花':'白花',risk:clamp(risk*(curl?Math.sqrt(lip):1))*smooth(-1.3,-.22,w.stage)};
}
export class Run{
  constructor(f){
    this.f=f;
    this.start=clamp((f.profile.distance||10)*.35,3.6,7);
    this.target=outsideDistance(f.profile,f.slot.wave_per_s);
    this.buddy=f.id==='wuwei';
    this.goalZ=this.buddy?waterline(f,0)+this.target:0;
    this.t=0;this.d=this.start;this.x=f.origin??0;this.v=0;this.yaw=normalAt(f,this.x);
    this.stamina=100;this.air=100;this.depth=0;this.hold=0;
    this.strokes=0;this.dives=0;this.perfect=0;this.flips=0;
    this.lastStroke=-10;this.side=0;this.lastTap=-10;this.lastDive=-10;
    this.turn=0;this.recoil=0;this.lost=0;this.roll=0;this.wash=0;this.impact=0;this.taps=0;this.hit=new Set();
    this.flow=flowAt(f,this.x,this.d,this.clock);
    this.glance=0;this.look=0;this.lift=0;this.tilt=0;
    this.pulls=[];
    this.note='';this.until=0;this.result='';this.track={left:-10,right:-10};
  }
  heading(yaw){return this.buddy?Math.atan2(sin(yaw),cos(yaw)):clamp(yaw,-1.32,1.32)}
  get remaining(){return this.buddy?Math.hypot(this.x,this.goalZ-this.z):max(0,this.target-this.d)}
  get clock(){return (this.f.startClock??3)+this.t}
  get z(){return waterline(this.f,this.x)+this.d}
  get diving(){return this.t-this.lastDive<1.75+.13*this.taps}
  say(text,duration=1){this.note=text;this.until=this.t+duration}
  act(action){
    if(this.result||this.wash>0)return;
    if(action==='dive'){
      const first=!this.diving;
      if(!first&&(this.t-this.lastDive>.84||this.t-this.lastTap>.37||this.taps>=4))return;
      const cost=first?4:2.5;
      if(this.stamina<cost||this.air<20){this.say('先浮起換氣，休息一下');return}
      if(first){this.pulls.length=0;this.lastDive=this.t;this.taps=0;this.dives++;this.v+=.27}
      this.stamina-=cost;this.taps++;this.lastTap=this.t;
      return;
    }
    if(this.diving||this.t-this.lastStroke<.16||this.t-this.track[action]<.32)return;
    const side=action==='left'?1:-1,dt=this.t-this.lastStroke;
    const alternate=side!==this.side,steady=alternate&&dt>=.235&&dt<.68;
    this.strokes++;this.track[action]=this.t;this.lastStroke=this.t;this.side=side;
    this.pulls.push({start:this.t,side,power:(steady?.57:alternate?.37:.27)*(.38+.62*clamp(this.stamina/28)),torque:alternate?.42:.72});
    // The pull builds angular velocity. Drag damps rotation, not the heading.

    this.yaw=this.heading(this.yaw+side*.009);
    this.stamina=max(0,this.stamina-(steady?.74:1.16));
    if(this.stamina<6)this.say('放慢划頻，恢復體力',.8);
  }
  encounter(w){
    const {label,risk}=danger(w);
    if(w.stage< -1.1||w.energy<.19)return;
    const foam=this.buddy?(w.foam??0):0;
    const need=clamp(.19+.48*w.energy+.44*risk+.18*foam,.28,1.56);
    const cover=clamp(this.depth/need);
    if(this.diving&&cover>.88&&(risk>.06||w.inner)){
      this.perfect++;this.say('完美潛越  ·  PERFECT',1.2);this.v+=.28;return;
    }
    const chance=clamp(risk*(1+.37*abs(this.yaw)+.25*(1-this.stamina/100))*(1-.96*cover),0,.96);
    // Salt the separate inside line by cycle; string keys otherwise
    // coerce to NaN and give every inside hit the very same roll.
    const cycle=w.inner?Number(w.n.slice(6))+100003:w.n;
    const roll=mulberry32(this.f.env.local.seed^Math.imul(cycle+71,7919))();
    if(roll<chance){
      this.pulls.length=0;this.flips++;this.wash=this.washMax=2.25+min(2.2,w.energy);
      this.push=clamp(2.7+3*w.energy+foam*(1.2+2*w.energy),3,16);this.lastDive=-10;this.taps=0;
      this.turn=0;this.recoil=0;this.stamina=max(0,this.stamina-9);this.v=0;this.say(label+'翻板  ·  等待浮出',this.wash);
    }else if(risk>.04||w.stage>=1.22){
      const loss=(1-cover)*clamp(w.energy*.84,0,1);
      this.pulls.length=0;this.v*=.18*(1-loss);this.impact=loss;
      const shove=foam*(w.inner?1.2:1.78+2.58*w.energy);
      this.recoil=(this.buddy?this.recoil:0)+(1-cover)*clamp(.52+1.85*w.energy+shove,.55,foam?8:4.6);
      this.say(this.diving?'潛越稍淺':label+'  ·  往岸推退',.9);
    }
  }
  step(dt){
    if(this.result)return;
    const previous=this.d;
    this.t+=dt;
    this.look+=(this.glance-this.look)*(1-exp(-10*dt));
    this.tilt+=(this.lift-this.tilt)*(1-exp(-10*dt));
    this.flow=flowAt(this.f,this.x,this.d,this.clock);
    this.x=clamp(this.x+dt*this.flow.along,-90,90);
    this.d+=dt*this.flow.out;
    for(const pull of this.pulls){
      const age=this.t-pull.start;
      const impulse=smooth(.12,.42,age)-smooth(.12,.42,age-dt);
      this.v=min(2.65,this.v+impulse*pull.power);
      this.turn=clamp(this.turn+impulse*pull.side*pull.torque,-1.35,1.35);
    }
    while(this.pulls.length&&this.t-this.pulls[0].start>.43)this.pulls.shift();
    const {env,profile}=this.f;
    const wind=env.windDirDeg*PI/180;
    this.impact=max(0,this.impact-1.7*dt);
    if(this.wash>0){
      this.wash=max(0,this.wash-dt);
      const p=1-this.wash/this.washMax;
      this.roll=2*PI*smooth(0,1,p);this.depth=min(1.45,diveLimit(this.f,this.d)+.02)*sin(PI*p);
      this.d-=this.push*dt/this.washMax;
    }else{
      this.roll=0;
      const age=this.t-this.lastDive;
      if(this.diving){
        const limit=diveLimit(this.f,this.d);
        const target=min(limit,.4*this.taps)*smooth(0,.57,age)*(1-smooth(.89+.13*this.taps,1.68+.13*this.taps,age));
        this.depth+=(target-this.depth)*(1-exp(-19*dt));
      }else{
        this.depth=0;
        this.stamina=min(100,this.stamina+dt*(this.t-this.lastStroke>.65?6.2:.86));
      }
      this.yaw=this.heading(this.yaw+this.turn*dt);
      this.turn*=exp(-5.4*dt);
      const pushed=this.recoil*(1-exp(-3.35*dt));
      this.recoil-=pushed;
      this.d-=pushed;
      const forward=this.v*cos(this.yaw);
      const oldX=this.x;
      this.v*=exp(-.74*dt);
      this.d+=dt*(forward+clamp(.028*env.wind*sin(wind),-.32,.25)-.045);
      this.x=clamp(this.x+dt*(-this.v*sin(this.yaw)+.031*env.wind*cos(wind)),-90,90);
      // A sideways paddle changes clearance on a curved bay. The feeder
      // above already follows the shoreline, so only correct board drift.
      if(this.f.site)this.d+=waterline(this.f,oldX)-waterline(this.f,this.x);
    }
    this.d=max(1.65,this.d);
    this.lost+=max(0,previous-this.d);
    this.air=clamp(this.air+(this.depth>.13||this.wash>0?-16:30)*dt,0,100);
    if(!this.air){this.result='氧氣耗盡';return}
    const {fronts}=surfAt(this.f,this.x,this.d,this.clock);
    this.next=null;
    if(this.buddy&&!this.wash){
      const wake=fronts.reduce((peak,w)=>max(peak,(w.drag||0)*w.energy),0);
      this.v*=exp(-dt*1.68*wake*(1-smooth(.05,.63,this.depth)));
    }
    for(const w of fronts){
      if(this.hit.has(w.n))continue;
      if(w.gap<=0){
        this.hit.add(w.n);
        if(!this.wash&&w.gap> -1.6)this.encounter(w);
      }else if((!this.next||this.buddy&&w.gap<this.next.gap)&&w.stage> -3.5&&w.energy>(w.inner?.19:.22)&&w.gap<22&&this.d<profile.distance*1.35+7){
        this.next={...w,eta:w.gap/max(1,w.speed+this.v)};
      }
    }
    // Coasting alongside the waiting surfer: drag the legs to stop.
    if(this.buddy&&this.remaining<=5&&this.t-this.lastStroke>.4)this.v*=exp(-dt*2);
    const arrived=this.buddy?this.remaining<=5:this.d>=this.target;
    this.hold=arrived&&!this.wash&&!this.diving?this.hold+dt:0;
    if(this.hold>=5)this.result='成功出 Outside';
    else if(this.t>=240)this.result='挑戰時間到';
  }
}
