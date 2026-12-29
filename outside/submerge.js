import * as T from '../sea/three.module.min.js';
import {mulberry32} from '../sea/waves.js?v=scatter6';

// The lens is inside the ocean. Tint nearby surfaces and distant light
// separately; bubbles stay vertical even as the camera tumbles.
export function waterLens(scene){
  const material=new T.ShaderMaterial({
    uniforms:{depth:{value:0},time:{value:0},churn:{value:0},splash:{value:0}},
    transparent:true,depthTest:false,depthWrite:false,side:T.BackSide,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float depth,time,churn,splash;
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        vec2 p=d.xz/(.65+abs(d.y));
        float shimmer=sin(25.*p.x+sin(p.y*13.+time)*3.+time)*sin(p.y*19.-time*2.);
        float light=smoothstep(-.6,.85,d.y+.11*shimmer);
        vec3 sea=mix(vec3(.012,.095,.12),vec3(.16,.63,.6),light);
        sea+=.075*pow(abs(shimmer),5.)+.2*churn;
        float mask=smoothstep(-.08,.08,depth-.08*d.y);
        float veil=splash*smoothstep(-.8,.67,shimmer+.36-1.6*d.y);
        gl_FragColor=vec4(mix(sea,vec3(.89,.97,.98),veil),.76*veil+mask*(.43+min(.26,depth*.21)+.13*churn));
      }`
  });
  const lens=new T.Mesh(new T.SphereGeometry(1,32,18),material);
  lens.renderOrder=100;scene.add(lens);
  const bubbles=new T.InstancedMesh(new T.SphereGeometry(1,7,5),
    new T.MeshBasicMaterial({color:0xb4f8fb,transparent:true,opacity:.43,depthWrite:false}),180);
  bubbles.renderOrder=101;bubbles.frustumCulled=false;scene.add(bubbles);
  const random=mulberry32(42),seed=Array.from({length:180},()=>[random(),random(),random(),random()]);
  const o=new T.Object3D();
  return (camera,depth,t,flip,splash=0)=>{
    bubbles.visible=depth>-.08;
    lens.visible=bubbles.visible||splash>.001;
    material.uniforms.splash.value=splash;
    if(!lens.visible)return;
    lens.position.copy(camera.position);bubbles.position.copy(camera.position);
    material.uniforms.depth.value=depth;material.uniforms.time.value=t;material.uniforms.churn.value=flip;
    if(!bubbles.visible)return;
    bubbles.count=flip?180:82;
    for(let i=0;i<bubbles.count;i++){
      const [x,y,z,r]=seed[i];
      const h=((y+t*(.3+r*.3))%1-.5)*2;
      const size=(.002+.011*r*r)*(1+flip)*Math.min(1,(depth+.08)*6);
      o.position.set(2*x-1+.04*Math.sin(t*3+i),h,z*1.85-.3);
      o.scale.set(size,size*.82,size);o.updateMatrix();bubbles.setMatrixAt(i,o.matrix);
    }
    bubbles.instanceMatrix.needsUpdate=true;
  };
}
