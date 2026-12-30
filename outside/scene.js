import {driftingFoam} from './drift.js?v=coast7';
import {guide} from './guide.js';
import {armMotion,diveMotion} from './motion.js';
import * as T from '../sea/three.module.min.js';
import {waterline,groundAt,normalAt} from './beach.js?v=coast7';
import {surfAt,clamp} from './session.js?v=coast7';
const {sin,cos,PI,max,min,abs}=Math;
const vec=(...a)=>new T.Vector3(...a);

import {waterLens} from './submerge.js?v=roller1';

export function surfer(scene){
  const submerge=waterLens(scene),drift=driftingFoam(scene);
  const rig=new T.Group(),body=new T.Group();
  rig.add(body);
  scene.add(rig);
  // Soft reflected water light preserves suit seams under heavy cloud.
  const paint=(color,roughness=.58)=>new T.MeshStandardMaterial({
    color,roughness,emissive:new T.Color(color),emissiveIntensity:.16
  });
  function mesh(parent,shape,mat){
    const obj=new T.Mesh(shape,mat);parent.add(obj);return obj;
  }
  const sphere=new T.SphereGeometry(1,18,12);
  function oval(parent,mat,x,y,z,w,h,d){
    const o=mesh(parent,sphere,mat);
    o.position.set(x,y,z);o.scale.set(w,h,d);return o;
  }
  const board=new T.Group();
  rig.add(board);
  // Continuous domed deck and tucked rails. The nose kicks up as it narrows.
  const pts=[],colors=[],ids=[];
  const rings=88,steps=64;
  for(let i=0;i<=rings;i++){
    const t=i/rings,z=.66-1.86*t;
    const radius=.247*Math.pow(Math.max(0.0001,1-((t-.40)/.60)**2),.74)*(.74+.26*min(1,t*5));
    for(let j=0;j<=steps;j++){
      const a=2*PI*j/steps,x=radius*sin(a);
      const y=.029*cos(a)+.1*t**6+.045*(1-t)**7;
      pts.push(x,y,z);
      const c=new T.Color(abs(sin(a))>.94?0x029c99:cos(a)<0?0x1d5553:0xfff8df);
      colors.push(c.r,c.g,c.b);
      const k=pts.length/3-1;
      if(i&&j)ids.push(k-steps-2,k-steps-1,k,k-steps-2,k,k-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setIndex(ids);
  geo.setAttribute('position',new T.Float32BufferAttribute(pts,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  mesh(board,geo,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.4}));
  const wood=paint(0xa37a50),ink=paint(0x103e41),mint=paint(0x00b3a7);
  const line=Array.from({length:44},(_,i)=>{const t=.32+.67*i/43;return vec(0,.029+.1*t**6+.045*(1-t)**7,.66-1.86*t)});
  mesh(board,new T.TubeGeometry(new T.CatmullRomCurve3(line),50,.0026,6,false),wood);
  const badge=oval(board,ink,0,.055,-.792,.045,.0026,.045);
  badge.rotation.x=.16;
  for(let i=-1;i<=1;i++){
    const bar=mesh(board,new T.BoxGeometry(.009,.003,.043-abs(i)*.013),mint);
    bar.position.set(.016*i,.059,-.792);bar.rotation.set(.16,-.32,0);
  }
  const suit=paint(0x183344),seam=paint(0x385c69),skin=paint(0xc9875e),nail=paint(0xe5ac88);
  const hair=paint(0x261e20),stripe=paint(0xe0fe63);
  const outline=[[.05,-.064],[.126,-.038],[.158,.047],[.144,.154],[.15,.25],[.179,.352],[.19,.429],[.142,.505],[.062,.548]];
  const torso=mesh(body,new T.LatheGeometry(outline.map(([r,h])=>new T.Vector2(r,h)),32),suit);
  torso.scale.z=.73;
  oval(body,seam,0,.433,0,.222,.136,.132);
  oval(body,stripe,0,.39,-.117,.128,.013,.011);
  oval(body,suit,0,.27,-.119,.011,.22,.009);
  oval(body,skin,0,.566,0,.07,.104,.075);
  const head=new T.Group();body.add(head);head.position.y=.59;
  oval(head,skin,0,.105,.025,.106,.143,.112);
  oval(head,hair,0,.155,-.013,.121,.123,.119);
  oval(head,hair,0,.095,-.063,.098,.099,.07);
  for(let i=-3;i<=3;i++)oval(head,hair,i*.029,.217-.004*i*i,.035,.038,.063,.077);
  // Wetsuit panel seams, zipper, ear contours and hair strands.
  function piping(parent,points,r,mat){
    mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points),18,r,6,false),mat);
  }
  for(const side of [-1,1]){
    oval(head,skin,side*.104,.1,.003,.02,.038,.023);
    piping(body,[vec(side*.049,.546,-.055),vec(side*.122,.487,-.109),vec(side*.177,.433,-.082)],.005,mint);
    piping(body,[vec(side*.134,.349,-.07),vec(side*.117,.239,-.088),vec(side*.107,.11,-.082)],.004,seam);
    for(let i=0;i<5;i++){
      const a=side*(.015+i*.018);
      oval(head,paint(i%2?0x352621:0x211d1d),a,.23-i*.01,-.042,.019,.041,.084).rotation.x=-.4;
    }
  }
  oval(body,wood,0,.503,-.12,.009,.023,.007);
  const axis=vec(0,1,0);
  function segment(mat,r1,r2){
    const part=mesh(rig,new T.LatheGeometry([
      new T.Vector2(r1,-.5),new T.Vector2(r1*1.07,-.28),
      new T.Vector2((r1+r2)*.54,.025),new T.Vector2(r2,.5)],18),mat);
    const joint=oval(rig,mat,0,0,0,r2,r2,r2);
    return (a,b,visible=true)=>{
      joint.visible=part.visible=visible;
      joint.position.copy(b);
      part.position.lerpVectors(a,b,.5);
      part.scale.y=a.distanceTo(b);
      part.quaternion.setFromUnitVectors(axis,vec().subVectors(b,a).normalize());
    };
  }
  const limbs=[-1,1].map(side=>{
    const thigh=segment(suit,.083,.063),shin=segment(suit,.065,.038);
    const upper=segment(seam,.072,.052),lower=segment(suit,.054,.033);
    const foot=oval(rig,skin,0,0,0,.045,.037,.107);
    const hand=new T.Group();rig.add(hand);
    oval(hand,skin,0,0,.043,.046,.022,.065);
    const fingers=[];
    for(let i=0;i<4;i++){
      const len=[.081,.087,.079,.061][i],x=side*(i-1.5)*.021;
      const finger=new T.Group();hand.add(finger);fingers.push(finger);
      finger.position.set(x,0,.078);
      oval(finger,skin,0,-.003,len*.45,.0108,.011,len*.59);
      oval(finger,nail,0,.005,len-.01,.0068,.002,.0085);
    }
    oval(hand,skin,-side*.049,-.005,.062,.016,.016,.047).rotation.y=-side*.45;
    const cuff=segment(ink,.041,.037),band=segment(mint,.039,.039);
    for(let i=0;i<5;i++){
      oval(foot,skin,(i-2)*.32*side,-.08,.79-.042*i,.23-.019*i,.54,.33-.022*i);
    }
    const calf=oval(rig,seam,0,0,0,.066,.14,.064);
    const shoulderCap=oval(rig,seam,0,0,0,.085,.092,.091);
    const oldWrist=vec(),from=vec();
    let previousTime=-1,lastStart=-1;
    return (phase,p,t,g,dive,eyeMode)=>{
      const walk=side*sin(phase)*(1-p),lift=max(0,side*cos(phase))*(1-p);
      const point=(x,y,z)=>vec(side*x,y,z).applyQuaternion(body.quaternion).add(body.position);
      const hip=point(.091,0,0),knee=point(.108,-.438,.15*walk+.08*lift);
      const ankle=point(.119,-.873+.125*lift+.083*abs(walk),.321*walk);
      ankle.lerp(vec(.058*side,.09+.024*sin(t*3.6+side*1.45),-1.09),p);
      ankle.y+=.12*dive.press;
      const plant=side<0?dive.foot:0;
      ankle.lerp(vec(-.053,.163,-.56),plant);
      if(side>0)ankle.y+=.30*dive.foot;
      if(p>.99){
        const axis=ankle.clone().sub(hip);
        const len=min(.872,axis.length());axis.normalize();
        ankle.copy(hip).addScaledVector(axis,len);
        const bend=vec(side*.38,-1,.45);
        bend.addScaledVector(axis,-bend.dot(axis)).normalize();
        knee.lerpVectors(hip,ankle,.5).addScaledVector(bend,Math.sqrt(max(0,.437**2-len*len/4)));
      }
      thigh(hip,knee);shin(knee,ankle);
      calf.position.lerpVectors(knee,ankle,.35);
      calf.quaternion.setFromUnitVectors(axis,vec().subVectors(knee,ankle).normalize());
      foot.position.copy(ankle);foot.position.z+=.06-.15*p;foot.position.y-=.034;
      foot.rotation.x=-plant*1.27;foot.rotation.y=PI*p;
      const shoulder=point(.195,.445,0);
      const start=g.track[side===1?'left':'right'],age=g.t-start;
      const {wrist:reach,catchWater,recovery,reach:extension}=armMotion(age);
      const grip=dive.grip;
      shoulder.z+=(.057*extension-.059*recovery)*(1-grip);
      shoulder.y+=.075*recovery*(1-grip);
      reach.x*=side;
      reach.lerp(vec(side*.165,.061,.315),grip);
      const wrist=point(.255,-.103,side===1?.133:-.243*walk).lerp(reach,p);
      // Blend a rapid re-stroke from the previous pose rather than teleporting.
      if(start!==lastStart){from.copy(oldWrist);lastStart=start}
      if(previousTime>=0&&g.t>=previousTime&&age<.13)wrist.lerp(from,1-smooth(age/.13));
      oldWrist.copy(wrist);previousTime=g.t;
      const elbow=point(.263,.15,side===1?-.115:-.11*walk);
      const delta=vec().subVectors(wrist,shoulder);
      // Two-link arm with an outward, high-elbow recovery.
      const len=min(.649,delta.length());
      delta.normalize();
      wrist.copy(shoulder).addScaledVector(delta,len);
      const pole=vec(side*(.52+.28*catchWater),.33+1.22*recovery+.38*catchWater,-.82+.52*recovery);
      pole.addScaledVector(delta,-pole.dot(delta)).normalize();
      const bend=Math.sqrt(max(0,.325**2-(len*.5)**2));
      elbow.lerp(shoulder.clone().addScaledVector(delta,len*.5).addScaledVector(pole,bend),p);
      shoulderCap.visible=!eyeMode;shoulderCap.position.copy(shoulder);
      upper(shoulder,elbow,!eyeMode);lower(elbow,wrist);
      cuff(elbow.clone().lerp(wrist,.74),wrist);
      band(elbow.clone().lerp(wrist,.81),elbow.clone().lerp(wrist,.855));
      hand.position.copy(wrist);
      hand.rotation.set((1-p)*1.25+p*(.105+1.44*catchWater+.41*recovery)*(1-grip),
        side*(1.51*grip-.11*(1-grip)),side*(.12+.39*recovery-.22*grip),'YXZ');
      fingers.forEach((finger,i)=>{
        finger.rotation.x=.09+.22*recovery+.15*catchWater+1.14*grip;
        finger.rotation.y=side*(i-1.5)*(.042+.068*recovery);
      });
    };
  });
  const shade=mesh(rig,new T.CircleGeometry(1,32),new T.MeshBasicMaterial({color:0x302821,transparent:true,opacity:.24,depthWrite:false}));
  shade.scale.set(.39,.84,1);shade.rotation.x=-PI/2+.098;
  const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
  // Keep spray on the surface even when the board is submerged.
  const foam=new T.InstancedMesh(new T.SphereGeometry(1,6,4),
    new T.MeshBasicMaterial({color:0xeafffa,transparent:true,opacity:.69,depthWrite:false}),96);
  foam.frustumCulled=false;scene.add(foam);
  const drop=new T.Object3D();
  function spray(g,x,z,water,t){
    foam.visible=true;
    foam.position.set(x,water+.034,z);foam.rotation.y=-g.yaw;
    let count=0;
    for(let i=0;i<96;i++){
      const side=i%2?1:-1;
      const age=g.t-g.track[side>0?'left':'right'];
      const power=clamp(g.depth*1.8+g.impact+g.wash);
      const a=(t*1.72+i*.618)%1,b=sin(i*25.37),c=cos(i*47.23);
      const paddle=.3*clamp(1-abs(age-.14)*21)+clamp(1-abs(age-.452)*10);
      const size=(.032*power+.019*paddle+.008*clamp(g.v))*(1+.44*b)*(1-a*a);
      if(size<.002)continue;
      drop.position.set(side*(.268+.24*b*power+.17*a+.14*c),
        4*a*(1-a)*(.18*paddle+.065*power+.01),(.71-.94*smooth((age-.14)/.28))+c*(.10+.68*power)-a*(.15+.19*g.v));
      drop.scale.set(size,size*.73,size*1.6);
      drop.updateMatrix();foam.setMatrixAt(count++,drop.matrix);
    }
    foam.count=count;foam.instanceMatrix.needsUpdate=true;
  }
  let lastRun,lastTime,heave;
  return {hide(){drift(null);rig.visible=false;foam.visible=false;submerge(null,-1,0,0)},pose(camera,shift,g,entry,first){
    rig.visible=true;
    const p=smooth((entry-3.45)/1.55),u=clamp(entry/5);
    const localX=g.x+2.7*(1-u)**2,x=2720+localX;
    const distance=g.d-(g.start+5)*(1-u);
    const z=waterline(g.f,localX)+distance;
    const ground=groundAt(g.f,localX,z);
    const phase=entry*7.45, t=g.clock+entry-5;
    const wave=surfAt(g.f,localX,distance,t,true,g.x).y;
    const blend=g.f.profile.breaking?smooth((g.d-max(46,1.22*g.f.profile.distance))/29):1;
    const water=wave*(1-blend)+g.f.field.height(x+shift,z,t)*blend;
    drift(g,shift,t);spray(g,x+shift,z,water,t);
    const y=ground+(water+.047-ground)*p;
    const dive=clamp(g.depth*2.2),flip=sin(g.roll/2);
    const motion=diveMotion(g);
    const {press,foot,tuck,rise}=motion;
    const stroke=(sin(PI*clamp((g.t-g.track.left)/.6))-sin(PI*clamp((g.t-g.track.right)/.6)))*(1-motion.grip);
    const noseX=localX-.72*sin(g.yaw);
    const noseD=z+.72*cos(g.yaw)-waterline(g.f,noseX);
    const slope=surfAt(g.f,noseX,noseD,t,true,g.x).y-wave;
    const pitch=clamp(-slope*.66,-.18,.18)*p+.025*sin(t*2)*p+
      (g.wash?.22*sin(g.roll):(.37*press-.055*foot-.29*rise)*clamp(g.d/6))+.14*g.impact;
    // Keep the rail and lens clear of the sandy bottom at low tide.
    const boardY=p===1?max(ground+.062,y-g.depth):y-g.depth;
    rig.position.set(x+shift,boardY,z);
    rig.rotation.set(pitch,-g.yaw-.48*(1-u),g.roll+.032*sin(t*3)*p+.083*stroke,'YXZ');
    shade.rotation.x=-PI/2+Math.atan(g.f.site?.slope??.098);
    shade.visible=ground>.02&&p===0;
    shade.position.set(.085,.017,-.12);
    body.position.set(0,(.945+.028*cos(phase*2))*(1-p)+(.154+.327*press+.076*foot-.021*tuck)*p,(-.235+.101*press+.048*foot)*p);
    body.rotation.set(.09+1.22*p+.174*press+.155*tuck,.09*sin(phase)*(1-p)+.115*stroke,.036*cos(phase)*(1-p)+.08*stroke);
    head.rotation.set(-.98*p+.50*tuck-g.tilt*.48,-.84*g.look,0,'YXZ');
    board.position.set(.214*(1-p),.986*(1-p),.25*(1-p)+.52*flip);
    board.rotation.set(.07*(1-p)-.44*flip,PI,1.46*(1-p)+flip*1.7,'YXZ');
    const eyeMode=first&&entry>=4.85;
    for(const limb of limbs)limb(phase,p,t,g,motion,eyeMode);
    // Bounded vertical lag keeps the lens just above a rising face.
    const dt=t-lastTime;
    if(lastRun!==g||dt<0||dt>.4)heave=water;
    else heave+=(water-heave)*(1-Math.exp(-dt/.23));
    lastRun=g;lastTime=t;
    const surface=p*(1-dive)*(1-flip);
    const lag=clamp(heave-water,-.14,.24)*surface;
    const back=4.7-.63*p,look=g.yaw+.28*(1-u)+g.look;
    camera.position.set(x+shift+sin(look)*back,max(ground+1.92,1.53+water*.69+lag)-.35*clamp(g.depth),z-cos(look)*back);
    camera.lookAt(x+shift-sin(look)*1.6,y+.89-.89*p+g.tilt*3,z+cos(look)*1.6);
    head.visible=body.visible=!eyeMode;
    camera.near=eyeMode?.032:.15;
    camera.fov=eyeMode?(camera.aspect<1?87:68):(camera.aspect<1?64:50);
    if(eyeMode){
      // Keep the eye in board space while crossing the free surface.
      const eye=vec(.025*stroke,.416+.24*press-.207*dive+.01*sin(t*3),.19+.09*press-.25*flip);
      camera.position.copy(eye.applyQuaternion(rig.quaternion)).add(rig.position);
      camera.position.y=max(ground+.108,camera.position.y+lag);
      camera.quaternion.copy(rig.quaternion);
      camera.rotateY(PI-g.look);camera.rotateX(-.285+surface*(.145+.55*clamp(-slope*.66,-.18,.18))-.13*press+.24*sin(g.roll)+g.tilt);
      camera.rotateZ(.039*stroke);
    }
    camera.updateProjectionMatrix();
    const remaining=g.target-g.d;
    const normal=normalAt(g.f,g.x);
    const goalX=clamp(g.x-remaining*sin(normal)*cos(normal),-90,90);
    const goalZ=waterline(g.f,goalX)+g.target;
    this.target=guide(camera,2720+goalX+shift,z,goalZ-z);
    const depth=eyeMode?water-camera.position.y:-1;
    submerge(camera,depth,t,flip,eyeMode?clamp(g.impact*1.55)*smooth((.12-depth)/.19):0);
    return depth;

  }};
}
