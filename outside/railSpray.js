import * as T from '../sea/three.module.min.js';
import {mulberry32} from '../sea/waves.js?v=scatter6';

const sat=x=>Math.max(0,Math.min(1,x));
const up=new T.Vector3(0,1,0);

// A transparent core, a reflective rim and a small sky highlight.
// The same scattering approximation works for bubbles seen from below.
export function dropletMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 n;
      void main(){
        n=normalMatrix*mat3(instanceMatrix)*normal;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 n;
      void main(){
        vec3 N=normalize(n);
        float rim=pow(1.-abs(N.z),1.4);
        float sky=smoothstep(-.25,.52,N.y);
        float sun=pow(max(0.,dot(N,vec3(-.36,.48,.8))),19.);
        vec3 col=mix(vec3(.19,.46,.51),vec3(.85,.98,1.),sky)+rim*.42+sun;
        gl_FragColor=vec4(col,.16+.21*sky+.34*rim+.45*sun);
      }`
  });
}

// World-space drops: the board can turn or dive underneath a splash it just made.
export function railSpray(scene){
  const capacity=384,rand=mulberry32(9021);
  const drops=new T.InstancedMesh(new T.SphereGeometry(1,9,6),
    dropletMaterial(),capacity);
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
  drops.frustumCulled=false;scene.add(drops);
  const pool=Array.from({length:capacity},()=>({p:new T.Vector3(),v:new T.Vector3(),life:0}));
  const obj=new T.Object3D(),dir=new T.Vector3(),pt=new T.Vector3();
  const rails=[-1,1].map(side=>({side,carry:0,clearance:0,hand:0}));
  let cursor=0,lastRun,lastTime,lastShift,hit=0,wasWet=false;
  function burst(count,side,origin,angle,power,hand){
    const c=Math.cos(angle),s=Math.sin(angle);
    for(let j=0;j<count;j++){
      const d=pool[cursor++%capacity],mist=rand()<.68;
      const across=side*(.15+rand()*.92)*(.52+power);
      const back=(rand()-.72)*(hand?1.3:.86)*(.55+power);
      d.p.copy(origin);
      d.p.x+=.048*(rand()-.5);d.p.z+=.085*(rand()-.5);
      d.v.set(c*across-s*back,(.43+rand()*1.32)*(.46+1.52*power),s*across+c*back);
      d.radius=(mist?.002+rand()*.004:.006+rand()*.008)*(.54+.56*power);
      d.life=d.span=Math.min(.76,.085+2*d.v.y/9.81);
    }
  }
  return function update(g,t,rig,shift,water,slope,hands,ready){
    if(!g){drops.visible=false;lastRun=null;return}
    const reset=g!==lastRun||t<lastTime||t-lastTime>.35;
    const dt=reset?0:t-lastTime,dx=reset?0:shift-lastShift;
    lastRun=g;lastTime=t;lastShift=shift;
    if(reset){
      for(const d of pool)d.life=0;
      hit=0;wasWet=false;
    }
    hit*=Math.exp(-dt*6);
    const active=ready&&g.depth<.27&&!g.wash;
    let count=0;
    for(const d of pool){
      if(d.life<=0)continue;
      d.life-=dt;
      d.p.x+=dx;d.p.addScaledVector(d.v,dt);d.p.y-=4.905*dt*dt;d.v.y-=9.81*dt;
      if(d.life<=0||d.p.y<water-.55){d.life=0;continue}
      obj.position.copy(d.p);
      obj.quaternion.setFromUnitVectors(up,dir.copy(d.v).normalize());
      const r=d.radius*sat(d.life*8);
      obj.scale.set(r,r*(1+.68*d.v.length()),r);
      obj.updateMatrix();drops.setMatrixAt(count++,obj.matrix);
    }
    drops.visible=count>0;drops.count=count;drops.instanceMatrix.needsUpdate=true;
    for(const rail of rails){
      const side=rail.side;
      pt.set(side*.16,-.013,.81).applyQuaternion(rig.quaternion).add(rig.position);
      const level=water+slope*1.125;
      const gap=pt.y-level,closing=dt?(rail.clearance-gap)/dt:0;
      const contact=sat((.12-gap)*10)*sat((gap+.24)*8);
      const slam=sat((closing-.12)*1.35)*contact;
      if(reset)rail.carry=0;
      if(active&&dt){
        const power=sat(.27*g.v+.83*slam+.95*g.impact);
        hit=Math.max(hit,slam,g.impact);
        rail.carry+=dt*(contact*(75*g.v+395*slam)+290*g.impact);
        if(!wasWet&&g.t>.2)rail.carry+=14;
        pt.y=Math.min(rig.position.y+.18,level+.043+.045*power);
        // The contact line climbs forward as the nose punches through.
        const advance=.13*power;
        pt.z+=Math.cos(g.yaw)*advance;pt.x-=Math.sin(g.yaw)*advance;
        const n=Math.floor(rail.carry);
        burst(n,side,pt,g.yaw,power,false);rail.carry-=n;
      }
      rail.clearance=gap;
      pt.copy(hands[side]).applyQuaternion(rig.quaternion).add(rig.position);
      const h=pt.y-water;
      if(active&&wasWet&&dt&&g.t-g.track[side>0?'left':'right']<.6){
        const enter=rail.hand>0&&h<=0,exit=rail.hand<=0&&h>0;
        if(enter||exit){
          pt.y=water+.018;
          burst(enter?30:17,side,pt,g.yaw,enter?.58:.36,true);
        }
      }
      rail.hand=h;
    }
    wasWet=active;
    return hit;
  };
}
