import * as T from '../sea/three.module.min.js';
import {flowAt} from '../sea/surfFlow.js';
import {waterline} from './beach.js?v=coast7';
import {mulberry32} from '../sea/waves.js?v=scatter6';
import {surfAt} from './session.js?v=coast7';

// Short-lived foam patches advected in shore coordinates, re-seeded
// around the player as they leave the surf zone.
export function driftingFoam(scene){
  const count=86,random=mulberry32(9007);
  const pts=Array.from({length:count},()=>({age:100}));
  const foam=new T.InstancedMesh(new T.SphereGeometry(1,6,3),
    new T.MeshBasicMaterial({color:0xd4fafa,transparent:true,opacity:.51,depthWrite:false}),count*3);
  foam.frustumCulled=false;scene.add(foam);
  const dot=new T.Object3D();
  let previous,run;
  return (g,shift,t)=>{
    foam.visible=!!g?.f.profile.breaking;
    if(!foam.visible)return;
    const reset=run!==g;
    const dt=reset?0:Math.max(0,Math.min(.2,t-previous));
    previous=t;run=g;
    let i=0;
    for(const pt of pts){
      pt.age+=dt;
      if(reset||pt.age>=9){
        pt.x=g.x+(random()-.5)*28;
        pt.d=Math.max(.75,g.d+random()*17-3);
        pt.age=reset?8*random():0;
        pt.size=.014+random()*.033;
      }
      const current=flowAt(g.f,pt.x,pt.d,t);
      pt.x+=current.along*dt;
      pt.d+=current.out*dt;
      if(pt.d<.5||pt.d>g.f.profile.distance*1.65+4)continue;
      const y=surfAt(g.f,pt.x,pt.d,t,true,g.x).y;
      const z=waterline(g.f,pt.x)+pt.d;
      const size=pt.size*Math.sin(Math.PI*pt.age/9);
      for(let j=0;j<3;j++){
        const a=j*.14,s=size*(1-j*.23);
        dot.position.set(2720+pt.x+shift-a*current.along+.03*Math.sin(i),y+.013,z-a*current.out+.03*Math.cos(i));
        dot.scale.set(s,.29*s,s*1.25);dot.updateMatrix();foam.setMatrixAt(i++,dot.matrix);
      }
    }
    foam.count=i;foam.instanceMatrix.needsUpdate=true;
  };
}
