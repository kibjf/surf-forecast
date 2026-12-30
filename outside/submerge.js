import {dropletMaterial} from './railSpray.js';
import * as T from '../sea/three.module.min.js';
import {mulberry32} from '../sea/waves.js?v=scatter6';

// The lens is inside the ocean. Tint nearby surfaces and distant light
// separately; bubbles stay vertical even as the camera tumbles.
export function waterLens(scene){
  const material=new T.ShaderMaterial({
    uniforms:{depth:{value:0},time:{value:0},churn:{value:0},splash:{value:0},wet:{value:0},aspect:{value:1}},
    transparent:true,depthTest:false,depthWrite:false,side:T.BackSide,
    vertexShader:`
      varying vec3 ray;
      varying vec4 clipPos;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        clipPos=gl_Position;
      }`,
    fragmentShader:`
      uniform float depth,time,churn,splash,wet,aspect;
      varying vec3 ray;
      varying vec4 clipPos;
      void main(){
        vec2 uv=clipPos.xy/clipPos.w;
        vec3 d=normalize(ray);
        vec2 p=d.xz/(.65+abs(d.y));
        float shimmer=sin(25.*p.x+sin(p.y*13.+time)*3.+time)*sin(p.y*19.-time*2.);
        float light=smoothstep(-.6,.85,d.y+.11*shimmer);
        vec3 sea=mix(vec3(.012,.095,.12),vec3(.16,.63,.6),light);
        sea+=.075*pow(abs(shimmer),5.)+.2*churn;
        float mask=smoothstep(-.08,.08,depth-.08*d.y+.022*shimmer);
        float veil=splash*smoothstep(-.8,.67,shimmer+.36-1.6*d.y);
        // Sky light scatters through aerated water near the surface.
        float cloud=sin(8.*d.x+time*3.+shimmer)*sin(9.*d.y+time*2.);
        sea+=vec3(.11,.16,.14)*light*(.45+.55*cloud);
        vec3 tint=mix(sea,vec3(.89,.97,.98),veil);
        float alpha=.76*veil+mask*(.49+min(.26,depth*.24)+.13*churn);
        if(wet>.005 && depth<.04){
          // Camera-space menisci drift down the glass as the film drains.
          vec2 cell=uv*vec2(aspect,1.)*6.;
          cell.y+=1.55*(1.-wet);
          vec2 id=floor(cell);
          vec3 hash=fract(sin(vec3(dot(id,vec2(7.,13.)),dot(id,vec2(3.,11.)),dot(id,vec2(23.,5.))))*1375.4);
          vec2 q=(fract(cell)-.21-.58*hash.xy)*vec2(1.,.82);
          float r=length(q)/(.044+.145*hash.z);
          float rim=smoothstep(.45,.92,r)*(1.-smoothstep(.95,1.26,r));
          float glint=1.-smoothstep(.01,.065,length(q-vec2(.031,.062)));
          float drop=(.38*rim+.68*glint+.09*(1.-smoothstep(.4,1.,r)))*smoothstep(.57,.95,hash.x);
          drop*=smoothstep(.17,.81,length(uv))*sqrt(wet);
          float film=smoothstep(.62,1.,wet)*(.31+.22*shimmer);
          float a=clamp(drop+film,0.,.84);
          vec3 shine=mix(vec3(.035,.15,.18),vec3(.92,1.,1.),smoothstep(-.05,.045,q.y));
          tint=mix(tint,mix(shine,vec3(.64,.87,.9),film/(a+.001)),a/(a+alpha+.001));
          alpha+=a*(1.-alpha);
        }
        gl_FragColor=vec4(tint,clamp(alpha,0.,.94));
      }`
  });
  const lens=new T.Mesh(new T.SphereGeometry(1,32,18),material);
  lens.renderOrder=100;scene.add(lens);
  // Depth-tested haze hides the sky beyond the edge of the underwater terrain.
  const haze=new T.Mesh(new T.SphereGeometry(6,24,12),new T.MeshBasicMaterial({
    color:0x11575b,transparent:true,depthWrite:false,side:T.BackSide,fog:false
  }));
  haze.renderOrder=99;scene.add(haze);
  const bubbles=new T.InstancedMesh(new T.SphereGeometry(1,7,5),
    dropletMaterial(),180);
  bubbles.renderOrder=101;bubbles.frustumCulled=false;scene.add(bubbles);
  const random=mulberry32(42),seed=Array.from({length:180},()=>[random(),random(),random(),random()]);
  const o=new T.Object3D();
  return (camera,depth,t,flip,splash=0,wet=0)=>{
    haze.visible=depth>0;
    if(haze.visible){
      haze.position.copy(camera.position);
      haze.material.opacity=Math.min(1,depth*12);
    }
    bubbles.visible=depth>-.08;
    lens.visible=bubbles.visible||splash>.001||wet>.005;
    material.uniforms.wet.value=wet;
    if(camera)material.uniforms.aspect.value=camera.aspect;
    material.uniforms.splash.value=splash;
    if(!lens.visible)return;
    lens.position.copy(camera.position);bubbles.position.copy(camera.position);
    material.uniforms.depth.value=depth;material.uniforms.time.value=t;material.uniforms.churn.value=flip;
    if(!bubbles.visible)return;
    bubbles.count=Math.floor(88+92*Math.min(1,flip+depth*1.35));
    for(let i=0;i<bubbles.count;i++){
      const [x,y,z,r]=seed[i];
      const h=((y+t*(.3+r*.3))%1-.5)*2;
      const size=(.002+.009*r*r)*(1+flip)*Math.min(1,(depth+.08)*6);
      o.position.set((x-.5)*1.62+.073*Math.sin(t*3+i),h,z*1.42-.12);
      o.scale.set(size,size*.82,size);o.updateMatrix();bubbles.setMatrixAt(i,o.matrix);
    }
    bubbles.instanceMatrix.needsUpdate=true;
  };
}
