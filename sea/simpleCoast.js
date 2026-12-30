import * as T from './three.module.min.js';

// Illustrative transects only. No buildings, harbour reflections, or local
// camera fits. The bearings are approximate seaward directions, in degrees.
const directions={houlong:302,songbai:292,feicui:46,shimen:355,wushi:106};
export function simpleSite(id){
  if(!Object.hasOwn(directions,id))return;
  const west=id==='houlong'||id==='songbai';
  return {id,simple:true,bearing:directions[id],slope:west ? .041 : .064,
    curvature:.000001,skew:0,outline:[[-2000,0],[0,0],[2000,0]]};
}
export function simpleCoast(scene,site){
  const plane=new T.PlaneGeometry(3200,380,80,95);
  plane.rotateX(-Math.PI/2);
  const pos=plane.attributes.position;
  const colors=[];
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),z=pos.getZ(i);
    const y=Math.min(5,(x*x*site.curvature-z)*site.slope);
    pos.setY(i,y);
    const c=new T.Color(0x796a56).lerp(new T.Color(0xcfb88e),T.MathUtils.smoothstep(y,0,3));
    colors.push(c.r,c.g,c.b);
  }
  plane.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  plane.computeVertexNormals();
  const mesh=new T.Mesh(plane,new T.MeshLambertMaterial({vertexColors:true}));
  mesh.material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vSand;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vSand=vec3(position.xz,(modelMatrix*vec4(position,1.)).y);`);
    shader.fragmentShader='varying vec3 vSand;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float grain=fract(sin(dot(floor(vSand.xy*25.),vec2(19.3,77.9)))*1237.);
      float damp=1.-smoothstep(.05,1.15,vSand.z+.04*sin(.32*vSand.x+.4*vSand.y));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.38,.48,.54),damp)*(.85+.3*grain);`);
  };
  scene.add(mesh);
  return {setVisible(value){mesh.visible=value},update(x,shift,dt,speed,level){mesh.position.set(2720+shift,-level,-600)}};
}
