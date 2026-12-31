import {outerSurface} from '../sea/outerSwell.js?v=set1';
import * as T from '../sea/three.module.min.js';
import {shortboardSurfer} from './model.js?v=ww4';
import {outsideDistance,surfAt,clamp} from './session.js?v=ww4';
import {waterline} from './beach.js?v=coast7';

const v=(...p)=>new T.Vector3(...p);
export function waitingSurfer(scene){
  const {rig,body,head,board,oval,paint,segment,suit,skin,ink,torso,shoulders}=shortboardSurfer(scene);
  board.rotation.y=Math.PI;
  board.position.z=.13;
  body.position.set(0,.119,-.055);
  const orange=paint(0xff621f),gold=paint(0xffc747);
  orange.emissiveIntensity=.48;
  torso.material=shoulders.material=orange;
  for(const side of [-1,1]){
    oval(body,gold,side*.065,.421,-.132,.052,.009,.008).rotation.z=side*.15;
  }
  oval(rig,suit,0,.111,-.05,.169,.091,.129);
  oval(head,skin,0,.109,.134,.019,.026,.018);
  for(const s of [-1,1]){
    oval(head,ink,s*.042,.127,.126,.012,.007,.005);
    oval(body,orange,s*.183,.427,0,.079,.095,.092);
    const hip=v(s*.094,.118,-.041),knee=v(s*.284,-.054,.288),ankle=v(s*.272,-.473,.205);
    segment(suit,.088,.062)(hip,knee);
    segment(suit,.063,.034)(knee,ankle);
    oval(rig,skin,ankle.x,-.519,.25,.044,.044,.112).rotation.x=.48;
    const shoulder=v(s*.196,.52,.017),elbow=v(s*.23,.264,-.089),hand=v(s*.194,.067,.075);
    segment(orange,.074,.051)(shoulder,elbow);
    segment(suit,.054,.031)(elbow,hand);
    oval(rig,skin,hand.x,.056,.102,.041,.023,.058);
    for(let i=0;i<4;i++)oval(rig,skin,hand.x+s*(i-1.5)*.019,.048,.161,.01,.012,.036-i*.002);
  }
  // Sample the local face at both rails, the tail and the nose. Horizontal
  // coordinates stay anchored to the same tide-relative goal in both modes.
  function update(field,env,t,shift,boardX){
    const profile=field.shoreProfile;
    const f={id:'wuwei',site:field.site,profile,env};
    const distance=outsideDistance(profile,env.waves.tp);
    const z=waterline(f,0)+distance;
    const yaw=.86+.12*Math.sin(.42*t);
    const c=Math.cos(yaw),s=Math.sin(yaw);
    function sample(across,along){
      const x=across*c+along*s,zz=z+along*c-across*s;
      const d=zz-waterline(f,x);
      const start=Math.max(46,1.22*profile.distance);
      const k=profile.breaking?clamp((d-start)/29):1;
      const blend=k*k*(3-2*k);
      const sea=field.height(2720+x+shift,zz,t);
      if(blend===1)return outerSurface(f,x,d,t,sea);
      const surf=surfAt(f,x,d,t,true,boardX??0,boardX==null).y;
      return outerSurface(f,x,d,t,surf*(1-blend)+sea*blend);
    }
    const nose=sample(0,.78),tail=sample(0,-.68),left=sample(-.23,0),right=sample(.23,0);
    rig.visible=true;
    rig.position.set(2720+shift,.012+.35*(left+right)+.15*(nose+tail),z);
    const pitch=clamp(Math.atan2(tail-nose,1.46),-.45,.45);
    const roll=clamp(Math.atan2(right-left,.46),-.33,.33);
    rig.rotation.set(pitch,yaw,roll,'YXZ');
    body.rotation.set(.119-.68*pitch+.018*Math.sin(t*2),0,-.69*roll);
    head.rotation.set(-.1+.045*Math.sin(t*1.3),-.55+.41*Math.sin(t*.6),0);
  }
  return {rig,update};
}
