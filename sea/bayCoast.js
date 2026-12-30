import {buildSpurs,buildWuwei} from './coastalLandmarks.js?v=wuwei1';
import * as T from './three.module.min.js';
import {mulberry32} from './waves.js?v=scatter6';
import {sites,shoreline} from './sites.js';

const smooth=T.MathUtils.smoothstep;
const {sin,cos,abs,max,min}=Math;
// Distant view from Wuwei. The profile runs west to east (screen left to right).
// Cross sections sweep from the southern cliffs to the far side of the ridge.
function guishanIsland(){
  const profile=new T.SplineCurve([
    [0,-4],[.025,2],[.11,4],[.17,9],[.25,15],[.32,24],[.39,29],
    [.47,43],[.54,54],[.61,61],[.65,60],[.69,57],[.72,50],[.74,36],
    [.765,22],[.793,15],[.82,16],[.85,25],[.88,31],[.913,32],
    [.941,29],[.958,23],[.978,9],[1,-4]
  ].map(([x,y])=>new T.Vector2(x,y)));
  const positions=[],colors=[],indices=[],rows=48;
  const trees=new T.Color(0x456c68), stone=new T.Color(0x92968a), mist=new T.Color(0x8ca6b3);
  for(let i=0;i<=240;i++){
    const {x:u,y:h}=profile.getPoint(i/240);
    const width=13+1.38*max(0,h)+17*sin(Math.PI*u);
    const east=smooth(u,.65,.79);
    for(let j=0;j<=rows;j++){
      const v=2*j/rows-1, t=abs(v);
      const ridge=u+.045*v+.009*sin(13*u+4*v);
      const fold=.57*sin(83*ridge)+.31*sin(184*ridge+v)+.12*cos(342*ridge-3*v);
      const face=1-Math.pow(t,1.34+east*.86);
      const y=h*face-7*t**6+min(1,h/9)*(1.25*sin(88*u)+.54*sin(239*u)+6*t*fold)*face;
      const along=(.5-u)*435, depth=v*width+14*sin(11*u)+5*fold*t;
      positions.push(1280+.857*along+.515*depth,y,2110-.515*along+.857*depth);
      const cliff=smooth(u,.66,.76)*smooth(t,.26,.76);
      const c=trees.clone().lerp(stone,cliff*(.65+.26*fold))
        .multiplyScalar(.85+.24*fold+.2*face).lerp(mist,.13+.23*(1-face));
      colors.push(c.r,c.g,c.b);
      const k=i*(rows+1)+j;
      if(i&&j)indices.push(k-rows-2,k-1,k,k-rows-2,k,k-rows-1);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}));
}

export function createBayCoast(scene,id){
  const site=sites[id], bay=id==='zhongjiao';
  const root=new T.Group(), rand=mulberry32(bay?7309:6197);
  const edge=x=>shoreline(site,x);
  const bluff=x=>bay ? max(smooth(x,128,240),smooth(-x,1120,1500)) : smooth(-x,195,440);
  // Simplified centreline from the two mapped carriageways. Positive x
  // follows the rocky end of the bay. The road turns inland at the beach.
  const road=x=>x<240 ? 54+(x-240)*1.22 : 54+.91*(x-240)-.12*max(0,x-455);
  function height(x,d){
    const s=bluff(x);
    const dune=smooth(d,18,70);
    const ground=min(4.8,d*site.slope)+dune*(1.3+0.8*sin(x*.068+d*.042)+.4*cos(x*.21-d*.11));
    const head=s*smooth(d,0,130)*(bay?33:78)*(1+.26*sin(x*.041)+.18*cos(x*.016+d*.037));
    const ridge=smooth(d,bay?145:410,1150)*(bay?119:88);
    const landscape=ground+head+ridge*(1+.25*sin(x*.009+d*.005)+.13*cos(x*.026-d*.008)+.025*sin(x*.07+d*.045));
    if(!bay){
      const z=edge(x)-d;
      const hamlet=smooth(x,-140,-95)*(1-smooth(x,148,185))*smooth(-z,130,156)*(1-smooth(-z,345,380));
      const yueming=smooth(x,325,355)*(1-smooth(x,485,520))*smooth(-z,315,345)*(1-smooth(-z,465,500));
      const apron=smooth(-x,163,211)*(1-smooth(-x,361,416))*smooth(d,0,22)*(1-smooth(d,83,126));
      const shore=T.MathUtils.lerp(landscape,5.92,apron);
      return T.MathUtils.lerp(T.MathUtils.lerp(shore,6.1,hamlet),6.0,yueming);
    }
    const z=edge(x)-d;
    const shoulder=smooth(x,148,174)*(1-smooth(x,820,910));
    const grade=4.8+.002*(x-175);
    const rise=grade*smooth(d,0,20)+max(0,head)*smooth(road(x)-z,32,145);
    const terrain=T.MathUtils.lerp(landscape,rise,shoulder*(1-smooth(road(x)-z,100,175)));
    const pad=smooth(x,-35,-18)*(1-smooth(x,174,193))*smooth(-z,53,64)*(1-smooth(-z,150,175));
    const plaza=smooth(x,25,44)*(1-smooth(x,75,91))*smooth(-z,26,42)*(1-smooth(-z,75,109));
    const terrace=smooth(x,43,59)*(1-smooth(x,99,110))*smooth(-z,5,31)*(1-smooth(-z,36,53));
    const river=1-smooth(abs(x+1072-.19*(z-165)),29,48);
    return T.MathUtils.lerp(terrain,5.25,max(pad,plaza,terrace*.54))-river*(1-smooth(d,200,350))*11;
  }
  // Single indexed terrain from submerged sand to forest ridges, denser at the beach.
  const verts=[],rgb=[],faces=[],xs=[],ds=[];
  for(let x=-2200;x<=2700;x+=abs(x)<280?1.5:abs(x)<800?6:19)xs.push(x);
  for(let d=-90;d<=2200;d+=d<80?2:d<300?6:24)ds.push(d);
  const wet=new T.Color(bay?0x90785e:0x55534e), sand=new T.Color(bay?0xd3b88c:0xa59b8b);
  const scrub=new T.Color(0x69713c), green=new T.Color(bay?0x345c39:0x294d36);
  for(const x of xs){
    for(const d of ds){
      const z=edge(x)-d,y=height(x,d), i=verts.length/3,n=ds.length;
      verts.push(x,y,z);
      const t=d+bluff(x)*24+sin(x*.18)*2-(bay?12*(1-smooth(abs(x),50,115)):0);
      const c=wet.clone().lerp(sand,smooth(d,2,16)).lerp(scrub,smooth(t,24,37))
        .lerp(green,smooth(t,39,68)).multiplyScalar(.78+rand()*.34+.12*sin(x*.028+d*.075));
      if(bay){
        const stony=smooth(x,75,116)*smooth(d,0,6);
        c.lerp(scrub,smooth(x,26,49)*(1-smooth(x,95,112))*smooth(-z,9,30)*.93);
        c.lerp(new T.Color(0x87847a),stony*(1-smooth(d,12,22)));
        c.lerp(scrub,stony*smooth(d,11,21)*(1-smooth(d,28,54))*(.7+.2*cos(x*.63)));
      }
      rgb.push(c.r,c.g,c.b);
      if(i>=n && i%n)faces.push(i-n-1,i-1,i,i-n-1,i,i-n);
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  mesh.setIndex(faces);mesh.computeVertexNormals();
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader='varying float vFreeboard; varying vec2 vGround;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvGround=position.xz;vFreeboard=(modelMatrix*vec4(position,1.)).y;');
    shader.fragmentShader='varying float vFreeboard; varying vec2 vGround;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // Wet sand follows the actual sea level, even when the beach recedes.
      float wet=1.-smoothstep(.05,.84,vFreeboard+.035*sin(.38*vGround.x));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.55,.62),wet);
      vec2 p=floor(vGround*21.);
      float grain=fract(sin(dot(p,vec2(13.27,71.91)))*3714.);
      diffuseColor.rgb *= 1.+(grain-.5)*.38*(1.-smoothstep(25.,145.,length(vViewPosition)));
    `);
  };
  root.add(new T.Mesh(mesh,mat));

  // Instance repeated natural and built features in just a few draw calls.
  const gableGeo=new T.BufferGeometry();
  gableGeo.setAttribute('position',new T.Float32BufferAttribute([
    -.5,-.5,.5, .5,-.5,.5, .5,.5,0,   -.5,-.5,.5, .5,.5,0, -.5,.5,0,
    .5,-.5,-.5, -.5,-.5,-.5, -.5,.5,0, .5,-.5,-.5, -.5,.5,0, .5,.5,0,
    .5,-.5,.5, .5,-.5,-.5, .5,.5,0,   -.5,-.5,-.5, -.5,-.5,.5, -.5,.5,0,
    -.5,-.5,-.5, .5,-.5,-.5, .5,-.5,.5, -.5,-.5,-.5, .5,-.5,.5, -.5,-.5,.5
  ],3));
  gableGeo.computeVertexNormals();
  const wedgeGeo=new T.BufferGeometry();
  wedgeGeo.setAttribute('position',new T.Float32BufferAttribute([
    -.5,-.5,.5, .5,-.5,.5, .5,.5,-.5,  -.5,-.5,.5, .5,.5,-.5, -.5,.5,-.5,
    .5,-.5,-.5, -.5,-.5,-.5, -.5,.5,-.5, .5,-.5,-.5, -.5,.5,-.5, .5,.5,-.5,
    .5,-.5,.5, .5,-.5,-.5, .5,.5,-.5,  -.5,-.5,-.5, -.5,-.5,.5, -.5,.5,-.5,
    -.5,-.5,-.5, .5,-.5,-.5, .5,-.5,.5, -.5,-.5,-.5, .5,-.5,.5, -.5,-.5,.5
  ],3));
  wedgeGeo.computeVertexNormals();
  const shapes={round:new T.CylinderGeometry(.5,.5,1,48),rock:new T.DodecahedronGeometry(1),box:new T.BoxGeometry(),
    pole:new T.CylinderGeometry(.5,.5,1,9),oval:new T.SphereGeometry(1,14,8),
    arm:new T.CylinderGeometry(.34,.62,1,6),gable:gableGeo,wedge:wedgeGeo};
  const batches={}, obj=new T.Object3D();
  function add(shape,color,x,y,z,w,h,l,rx=0,ry=0,rz=0,order='XYZ'){
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz,order);obj.scale.set(w,h,l);obj.updateMatrix();
    (batches[shape]??=[]).push([obj.matrix.clone(),new T.Color(color)]);
  }
  const box=(...args)=>add('box',...args), rock=(...args)=>add('rock',...args);
  for(let i=0;i<4300;i++){
    const x=(rand()-.5)*(i<2600?650:2200),d=32+rand()**2*230,z=edge(x)-d;
    if(!bay && (d<36 || (x>-105 && x<155 && d>148 && d<368) ||
      (x>342 && x<495 && z<-325 && z>-482) ||
      (x<-159 && x>-375 && d<78) || (abs(x+15)<10 && d<166)))continue;
    if(bay && (abs(x+1072-.19*(z-165))<48 || (x<-160&&d<73)))continue;
    if(bay && ((x>-75 && x<177 && d<163) || (x>165 && z>road(x)-53) || d<47))continue;
    const y=height(x,d), r=(1+rand()*3.6)*(bay?.73:1)*(.32+smooth(d,32,67));
    const tone=[0x284532,0x416436,0x617837,0x394f26,0x536d3b][i%5];
    rock(tone,x,y+r*.40,z,r,r*(bay?.98:1.36),r*.95,rand()*.38,rand()*6);
    if(i%3===0)rock(0x759043,x+.25*r,y+r*1.05,z,r*.76,r*.57,r*.69);
  }
  for(let i=0;i<1200;i++){
    const x=(rand()-.5)*440,d=9+rand()*20,r=(bay?.09:.24)*(.14+rand()**3);
    rock([0x988875,0x514f4e,0x746e64][i%3],x,height(x,d),edge(x)-d,r,.65*r,1.4*r,0,rand()*6);
  }
  // Rocky bay margins and the southern Su'ao headland.
  for(let i=0;i<850;i++){
    const x=bay?(i%2?1:-1)*(146+rand()*540):-220-rand()*680;
    if((bay && x<0) || (!bay && x>-425))continue;
    const d=rand()*36-11,r=bay?.32+rand()*1.4:.6+rand()*3.4;
    rock(i%2?0x635e53:0x494946,x,height(x,d),edge(x)-d,r*1.45,r*.9,r,rand(),rand()*4);
  }
  if(bay){
    buildSpurs({box,rock,rand});
    // Shore-facing layout estimated from the 00:12 drone view and the
    // highway pass near 00:40 (youtu.be/l5jBl_4QbkE). Dimensions approximate.
    const white=0xedece6, glass=0x435761, trim=0xbcbab0;
    function facade(x,z,w,depth,levels,y,paint=white){
      const h=levels*3.35;
      box(trim,x,y/2-.5,z,w,y+1,depth);
      box(paint,x,y+h/2,z,w,h,depth);
      for(let i=0;i<levels;i++){
        const fy=y+i*3.35;
        box(glass,x,fy+1.66,z+depth/2+.03,w-1.3,2.69,.12);
        const count=Math.round(w/2.8);
        for(let j=0;j<=count;j++)box(paint,x+(j/count-.5)*(w-1),fy+1.6,z+depth/2+.18,.22,3.25,.32);
        box(white,x,fy+.09,z+depth/2+.41,w+.3,.27,1.3);
        for(const side of [-1,1])for(let k=-1;k<=1;k++)
          box(glass,x+side*w/2,fy+1.7,z+k*depth*.29,.15,1.8,depth*.15);
      }
      box(white,x,y+h,z,w+.7,.35,depth+.7);
      box(0xa8aeac,x,y+h+.2,z,w-1,.14,depth-1);
    }
    // The place marker (25.2393334,121.6335155) projects to (50,-47)
    // in this beach frame. Keep the tower, training centre and shore deck
    // distinct. Heights and offsets are approximate, in metres.
    const disk=(c,x,y,z,w,h,d=w)=>add('round',c,x,y,z,w,h,d);
    const paving=0xe8d8bd,stone=0x77746a,rail=0x333e43;
    function walk(points,width){
      const curve=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,y,z)));
      const path=curve.getSpacedPoints(Math.ceil(curve.getLength()/1.1));
      for(let i=1;i<path.length;i++){
        const a=path[i-1],b=path[i],x=(a.x+b.x)/2,z=(a.z+b.z)/2,y=max((a.y+b.y)/2,height(x,edge(x)-z)+.18);
        const yaw=Math.atan2(a.z-b.z,b.x-a.x),l=a.distanceTo(b)+.28;
        box(stone,x,y/2-.23,z,l,y+.3,width+.36,0,yaw);
        box(paving,x,y,z,l,.19,width,0,yaw);
        for(const side of [-1,1]){
          const u=side*(width/2+.12);
          box(0x9a876f,x+sin(yaw)*u,y+.13,z+cos(yaw)*u,l,.37,.26,0,yaw);
        }
      }
    }
    // White surf centre behind the visitor building, overlooking the lot.
    facade(66,-103,23,10,2,5.35);
    box(0x81b1be,66,7.1,-97.8,21,2.9,.45);
    box(white,66,13.1,-103,25,.62,13,0,0,.071);
    box(white,66,9,-97,25,.46,2);
    box(0xc7bda7,62,5.29,-77,37,.19,36);
    // Rounded glazed pavilion and adjoining one-storey wing.
    disk(trim,68,3,-50,21,5,16);
    disk(glass,68,7.63,-50,20,4.4,15);
    disk(white,68,9.97,-50,22,1.08,17);
    for(let j=0;j<30;j++){
      const a=j*Math.PI/15;
      box(white,68+10.13*sin(a),7.51,-50+7.6*cos(a),.39,4.33,.55,0,a);
      box(rail,68+10.5*sin(a),10.94,-50+8*cos(a),.08,.93,.08);
      box(rail,68+10.5*sin(a),11.4,-50+8*cos(a),2.29,.08,.08,0,a);
    }
    facade(52,-51,20,11,1,5.4);
    box(white,52,9.32,-51,21,1,12);
    // Round lookout with an external stair and continuous balcony.
    const tx=64,tz=-57;
    disk(white,tx,11.4,tz,8.6,12.6);
    disk(glass,tx,17.5,tz,8.65,2.6);
    disk(white,tx,15.42,tz,11.6,.65);
    disk(white,tx,19.05,tz,11.95,.88);
    for(let j=0;j<64;j++){
      const a=j*Math.PI/32-2.4;
      if(j%4===0)box(white,tx+4.3*sin(a),17.3,tz+4.3*cos(a),.68,3.33,.24,0,a);
      const y=10.35+min(1,j/43)*5.05;
      const x=tx+5.64*sin(a),z=tz+5.64*cos(a);
      if(j<44)box(white,tx+5*sin(a),y,tz+5*cos(a),.62,.56,1.55,0,a);
      if(j%2===0)box(rail,x,y+.8,z,.075,1.1,.075);
      for(const h of [.59,1.31])box(rail,x,y+h,z,.6,.07,.07,0,a);
    }
    // Split path through coastal scrub to the circular seaside platform.
    walk([[72,5.58,-48],[80,5.32,-37],[91,4.25,-29],[99,3.7,-18]],3.3);
    walk([[55,5.57,-48],[57,5.55,-42],[69,5.03,-30],[81,4.07,-22],[96,3.7,-17]],3.1);
    walk([[100,3.68,-15],[91,2.65,-8],[78,1.12,-5]],2.45);
    disk(stone,100,1.55,-13,20,4);
    disk(paving,100,3.58,-13,19.4,.2);
    disk(rail,100,3.89,-13,5.4,.53);
    add('arm',0xf6e3b1,100,6.5,-13,3.6,4,3.6);
    for(const side of [-1,1])box(rail,100+1.5*side,6.35,-13,.13,6.5,.13,0,0,side*.49);
    walk([[26,3.66,-45],[31,4.32,-50],[40,5.5,-58],[49,5.54,-60]],3.5);
    walk([[42,5.5,-57],[36,5.43,-65],[28,5.32,-76],[36,5.6,-87]],3.6);
    walk([[49,5.52,-45],[42,4.5,-33],[32,2.45,-25],[34,1.16,-13]],4.1);
    // Low coastal ground cover between the two paved approaches.
    for(let i=0;i<270;i++){
      const t=rand(),x=68+t*26,z=-37+t*16+(rand()-.5)*6;
      const r=.45+rand()*.84;
      rock(i%3?0x496331:0x729045,x,height(x,edge(x)-z)+.22,z,r,r*.63,r);
    }
    for(let i=0;i<180;i++){
      const x=49+rand()*16,z=-19-rand()*13,r=.43+rand()*.77;
      rock(i%2?0x56703b:0x819b43,x,height(x,edge(x)-z)+.18,z,r,r*.79,r);
    }
    for(let i=0;i<78;i++){
      const x=28-i*3,z=edge(x)-43-4*sin(x*.052),y=max(3.35,height(x,edge(x)-z)+.25);
      box(0x986942,x,y,z,3.13,.25,3,0,-.17*cos(x*.052));
      for(const side of [-1,1]){
        box(0x664930,x,y,z+side*1.3,.16,2.3,.16);
        box(0xbd9a65,x,y+1,z+side*1.3,3.2,.14,.14,0,-.17*cos(x*.052));
      }
    }
    for(let i=0;i<14;i++)add('oval',[0x13b7bb,0xff9136,0xffe4a2][i%3],39+i*.65,3,-29,.295,1.34,.11,.17);
    // Distinct stepped skyline at the transition from sand to stone.
    facade(99,-53,19,14,3,4.5,0x999c98);
    facade(119,-10,21,15,3,3.3);
    box(white,112,15.2,-12,6.8,3.75,10);
    box(white,127,15,-12,4.8,3.4,11);
    box(white,119,15.9,-5,20,.65,1);
    facade(150,1,24,13,2,3.3);
    box(0x648d9a,150,10.35,1,24.6,.37,13.5);
    for(let i=0;i<10;i++)box(white,140+i*2.2,8.2,7.8,.29,3.3,.55);
    for(const x of [79,91,109,123,145])facade(x,-89,10,11,1+x%2,6.8,0xc5b6a3);
    // Three rounded parking islands and the lane to Haixing Road.
    box(0x7c7c79,21,5.32,-109,63,.38,43);
    for(const x of [3,21,39]){
      box(trim,x,5.54,-109,12,.08,21);
      for(const side of [-1,1])disk(trim,x,5.54,-109+10*side,12,.08);
      box(0x797976,x,5.59,-109,11.5,.07,21);
      for(const side of [-1,1]){
        disk(0x797976,x,5.59,-109+10*side,11.5,.07);
        for(let j=-4;j<=4;j++){
          const z=-109+j*2.55;
          box(white,x+side*3,5.64,z,5.2,.035,.1);
          if((j+4+x*side)%3!==0)continue;
          box(j%2?0xeae9e4:0x3b4447,x+side*3,6.14,z+1.24,4.3,1,1.94);
          box(glass,x+side*3,6.84,z+1.24,2.65,.55,1.75);
        }
      }
    }
    box(0x747575,19,5.34,-134,70,.42,8);
    box(0x747575,52,5.34,-111,6,.42,51);
    box(0x747575,108,5.34,-114,115,.42,8);
    for(let i=0;i<145;i++){
      const x=-64+rand()*225,z=-58-rand()*28;
      if((x>24 && x<81) || (x>85&&x<114&&z>-64))continue;
      rock(0x536937,x,height(x,edge(x)-z)+.7,z,2,1+rand()*2,2);
    }
    for(let i=0;i<360;i++){
      const x=87+rand()*81,d=rand()*12,r=.24+rand()*.48;
      rock(i%2?0x777572:0x9c988f,x,height(x,d),edge(x)-d,r,r*.64,r);
    }
    for(let i=0;i<230;i++){
      const x=74+rand()*91,d=18+rand()*20;
      if(x>106 && d<31 || x<106 && d<28 || abs(edge(x)-d+27-(x-85)*.78)<3)continue;
      rock(i%2?0x61753b:0x435830,x,height(x,d)+.48,edge(x)-d,1+rand(),.65+rand(),1.4);
    }
    box(0x747575,169,5.03,-74,10,1.1,73);
    // Four traffic lanes with a median, coastal barrier and cobble apron.
    for(let x=164;x<842;x+=4){
      const z=road(x),h=4.8+.002*(x-175),angle=-Math.atan((road(x+4)-z)/4);
      const strip=(offset,y,w,l,c,t)=>box(c,x+sin(angle)*offset,h+y,z+cos(angle)*offset,l,t,w,0,angle);
      strip(0,-.33,22,6.65,0x717573,1.2);
      strip(0,.4,.65,6.6,0xbab39a,.3);
      strip(10,.61,.6,6.6,0xd2d0c5,.85);
      for(const side of [-1,1]){
        strip(side*8.6,.29,.14,6.6,white,.04);
        strip(side*4.6,.29,.15,3,white,.04);
      }
      if(x%32===4)strip(9.3,4.1,.15,.15,0x8e9592,8);
      if(rand()<.2){
        const lane=rand()<.5?-6:6;
        strip(lane,.85,1.94,4.4,rand()<.6?white:0x333b41,1.13);
        strip(lane,1.63,1.75,2.7,glass,.57);
      }
    }
    for(let i=0;i<2700;i++){
      const x=163+rand()*497,d=rand()*22,r=.26+rand()*.68;
      rock(i%2?0x817f78:0x585957,x,height(x,d),edge(x)-d,r,r*.64,r);
    }
    for(const x of [331,360,390,417,452,480]){
      const z=road(x)-53;
      facade(x,z,18,14,2,height(x,edge(x)-z)+.65,0xd9caba);
    }
    // Twin Candlestick rocks east of the cape, seen to the right from shore.
    for(const [x,h] of [[-1670,54],[-1701,43]]){
      rock(0x686154,x,2,1357,23,12,19);
      rock(0x756d60,x,h*.43,1357,13,h*.62,12,.06,.32,.08);
    }
  }else{
    // Low screw pines on the berm behind the tide line.
    for(let i=0;i<84;i++){
      const x=rand()*225-115,d=26+rand()*11,y=height(x,d),z=edge(x)-d;
      if(abs(x+14)<7 || abs(d-29)<2.6)continue;
      add('pole',0x7b6147,x,y+.8,z,.19,1.9,.19,0,0,.15);
      for(let k=0;k<10;k++){
        const a=k*2.4;
        add('oval',k%2?0x647c34:0x415e32,x+.69*sin(a),y+1.7,z+.69*cos(a),.19,.085,1.19,0,a,0);
      }
    }
    for(let i=0;i<95;i++){
      const x=rand()*246-126,d=13+rand()*13;
      add('pole',i%3?0x79604a:0xb7a386,x,height(x,d)+.10,edge(x)-d,.18,.6+rand()*4,.17,0,rand()*.58,1.57);
    }
    buildWuwei({box,rock,add,edge,height,rand});
    root.add(guishanIsland());
  }
  const solid=new T.MeshStandardMaterial({roughness:.93});
  for(const [shape,batch] of Object.entries(batches)){
    const m=new T.InstancedMesh(shapes[shape],solid,batch.length);
    batch.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c)});
    root.add(m);
  }
  scene.add(root);
  return {
    ground:(x,z)=>height(x,edge(x)-z),
    setVisible(v){root.visible=v},
    update(x,shift,dt,speed,level){root.position.set(2720+shift,-level,-600)}
  };
}
