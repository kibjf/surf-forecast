import * as T from './three.module.min.js';
import {mulberry32} from './waves.js?v=scatter6';
import {sites,shoreline} from './sites.js?v=spots1';
import {buildHoulong,buildSongbai,buildShimen,buildFeicui,buildWushi} from './spotLandmarks.js?v=spots1';

const smooth=T.MathUtils.smoothstep, lerp=T.MathUtils.lerp;
const {sin,cos,abs,max,min,PI}=Math;

// Sculpted Guishan Island profile centered dead-ahead offshore of Wushi beach (~107 deg ESE).
function wushiGuishan(){
  const profile=new T.SplineCurve([
    [0,-4],[.04,1.5],[.14,3.5],[.22,8],[.30,17],[.38,29],[.46,45],[.53,60],
    [.60,68],[.65,67],[.69,62],[.73,52],[.76,34],[.79,22],[.82,21],[.86,32],
    [.90,37],[.94,32],[.97,15],[1,-4]
  ].map(([x,y])=>new T.Vector2(x,y)));
  const positions=[],colors=[],indices=[],rows=36;
  const trees=new T.Color(0x3f665f),stone=new T.Color(0x8c9084),mist=new T.Color(0x8ba7b4);
  for(let i=0;i<=180;i++){
    const {x:u,y:h}=profile.getPoint(i/180);
    const width=14+1.55*max(0,h)+18*sin(PI*u);
    const east=smooth(u,.65,.79);
    for(let j=0;j<=rows;j++){
      const v=2*j/rows-1,t=abs(v);
      const fold=.55*sin(75*u+4*v)+.3*sin(165*u-2*v)+.15*cos(290*u+3*v);
      const face=1-Math.pow(t,1.3+east*.8);
      const y=h*face-6*t**6+min(1,h/10)*(1.2*sin(80*u)+5.5*t*fold)*face;
      const along=(.5-u)*460,depth=v*width+12*sin(10*u);
      positions.push(-10+along,y,2350+depth);
      const cliff=smooth(u,.66,.78)*smooth(t,.25,.75);
      const c=trees.clone().lerp(stone,cliff*(.65+.25*fold))
        .multiplyScalar(.86+.22*fold+.18*face).lerp(mist,.14+.22*(1-face));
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

// Sculpted Keelung Islet volcanic cone (~86 deg E, right-center horizon from Green Bay).
function keelungIslet(){
  const geo=new T.ConeGeometry(135,58,28,12);
  const pos=geo.attributes.position,colors=[];
  const rock=new T.Color(0x525c58),green=new T.Color(0x3a5a46),mist=new T.Color(0x90a8b4);
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
    const a=Math.atan2(z,x),r=Math.hypot(x,z);
    const s=1+.22*cos(2*a)+.11*sin(5*a+y*.08);
    pos.setXYZ(i,x*s*1.35,y+24+2.4*sin(4*a+r*.03),z*s*.78);
    const h=smooth(y,-28,26);
    const c=rock.clone().lerp(green,h*.75).lerp(mist,.24);
    colors.push(c.r,c.g,c.b);
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const group=new T.Group();
  group.position.set(-1320,0,2480);
  group.add(new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true})));
  // Tiny white summit lighthouse beacon.
  const lh=new T.Mesh(new T.CylinderGeometry(1.4,1.8,6.5,8),new T.MeshLambertMaterial({color:0xf2f3ee}));
  lh.position.set(0,55,0);
  group.add(lh);
  return group;
}

// Builds a realistic spinning 3-blade coastal or offshore wind turbine.
function createTurbine({x,y,z,yaw=0,hubH=68,bladeR=34,greenBase=false,offshore=false,phase=0}){
  const g=new T.Group();
  g.position.set(x,y,z);
  g.rotation.y=yaw;
  const whiteMat=new T.MeshStandardMaterial({color:0xf0f2f0,roughness:.55});
  if(offshore){
    const yellow=new T.MeshStandardMaterial({color:0xe5b21a,roughness:.6});
    const mono=new T.Mesh(new T.CylinderGeometry(2.6,3.0,16,12),yellow);
    mono.position.y=6;
    g.add(mono);
    const plat=new T.Mesh(new T.CylinderGeometry(4.0,4.0,1.2,12),yellow);
    plat.position.y=13.5;
    g.add(plat);
  }else if(greenBase){
    const mint1=new T.Mesh(new T.CylinderGeometry(2.2,2.6,4.5,12),new T.MeshStandardMaterial({color:0x66b368,roughness:.65}));
    mint1.position.y=2.25;
    g.add(mint1);
    const mint2=new T.Mesh(new T.CylinderGeometry(2.0,2.2,4.0,12),new T.MeshStandardMaterial({color:0xa4d69c,roughness:.6}));
    mint2.position.y=6.5;
    g.add(mint2);
  }
  const startY=offshore?14:greenBase?8.5:0;
  const mastH=hubH-startY;
  const mast=new T.Mesh(new T.CylinderGeometry(1.05,2.05,mastH,12),whiteMat);
  mast.position.y=startY+mastH/2;
  g.add(mast);
  const nacelle=new T.Mesh(new T.BoxGeometry(2.8,2.9,7.6),whiteMat);
  nacelle.position.set(0,hubH,-1.1);
  g.add(nacelle);
  const rotor=new T.Group();
  rotor.position.set(0,hubH,2.9);
  rotor.rotation.z=phase;
  const spinner=new T.Mesh(new T.ConeGeometry(1.45,3.4,12),whiteMat);
  spinner.rotation.x=PI/2;
  spinner.position.z=1.3;
  rotor.add(spinner);
  const bladeGeo=new T.BoxGeometry(1.25,bladeR,.24);
  for(let k=0;k<3;k++){
    const b=new T.Mesh(bladeGeo,whiteMat);
    const a=k*2*PI/3;
    b.position.set(sin(a)*bladeR*.5,cos(a)*bladeR*.5,0);
    b.rotation.z=-a;
    rotor.add(b);
  }
  g.add(rotor);
  return {group:g,rotor};
}

export function createExtraCoast(scene,id){
  const site=sites[id];
  const root=new T.Group();
  const seeds={houlong:4127,songbai:5231,feicui:6343,shimen:7457,wushi:8563};
  const rand=mulberry32(seeds[id]??9103);
  const edge=x=>shoreline(site,x);

  function height(x,d){
    const z=edge(x)-d;
    const baseBeach=min(4.2,d*site.slope);
    if(id==='houlong'){
      const dune=smooth(d,24,78)*(1.1+.5*sin(x*.05+d*.04)+.3*cos(x*.14));
      const plain=smooth(d,70,220)*1.8+smooth(d,680,1500)*28*(1+.25*sin(x*.006+d*.004));
      const land=baseBeach+dune+plain;
      const quay=smooth(x,-555,-510)*(1-smooth(x,-155,-115))*smooth(-z,75,105)*(1-smooth(-z,240,295));
      return lerp(land,4.2,quay);
    }
    if(id==='songbai'){
      const dune=smooth(d,28,85)*(.9+.4*sin(x*.04+d*.03));
      const plain=smooth(d,80,260)*1.3+smooth(d,920,1700)*18*(1+.2*sin(x*.005));
      const land=baseBeach+dune+plain;
      // Reclaimed fish-market peninsula & harbor staging pad.
      const pad=smooth(x,185,220)*(1-smooth(x,355,395))*smooth(d,0,28)*(1-smooth(d,240,290));
      const southPad=smooth(x,360,400)*(1-smooth(x,500,545))*smooth(-z,80,115)*(1-smooth(-z,210,255));
      return lerp(land,4.2,max(pad,southPad));
    }
    if(id==='feicui'){
      const beach=min(3.6,d*site.slope)+smooth(d,34,76)*.95;
      const wanliHills=smooth(d,155,820)*168*(1+.28*sin(x*.006+d*.004)+.14*cos(x*.019-d*.007));
      const yehliu=smooth(x,1020,1450)*smooth(d,-240,140)*86*(1+.26*sin(x*.012)+.18*cos(d*.025));
      const matcha=13*Math.exp(-(((x-486)/75)**2)-(((z-185)/55)**2));
      const seHead=smooth(-x,960,1260)*smooth(d,0,160)*72*(1+.2*sin(x*.016+d*.02));
      const creek=1-smooth(abs(x+785+.12*(z+145)),22,44);
      const terrace=smooth(x,-660,-580)*(1-smooth(x,590,660))*smooth(d,42,64)*(1-smooth(d,135,175));
      const land=beach+wanliHills+yehliu+matcha+seHead-creek*(1-smooth(d,220,380))*9;
      return lerp(land,4.6,terrace);
    }
    if(id==='shimen'){
      // Broad flat dark volcanic intertidal reef shelf (-22..+18m from swash),
      // rising sharply to the Wedding Plaza seawall (4.8m) & Highway 2 (5.0m),
      // then steep Datun/Zhuzi hills right behind the roadside shops.
      const reefBump=.38*sin(x*.13+d*.17)+.22*cos(x*.31-d*.24);
      const reef=d<20 ? lerp(-2.8,.42,smooth(d,-55,14))+(d>-26?reefBump*smooth(d,-32,4):0) : 4.8;
      const wallStep=smooth(d,16,25);
      const low=lerp(reef,4.85,wallStep);
      const plazaPad=(1-smooth(abs(x),145,220))*smooth(d,22,28)*(1-smooth(d,62,74));
      const hills=smooth(d,66,520)*125*(1+.24*sin(x*.008+d*.006)+.14*cos(x*.023-d*.01));
      const fugui=smooth(-x,620,940)*smooth(d,-220,160)*44*(1+.2*sin(x*.014)+.14*cos(d*.02));
      const linshan=smooth(x,1450,1950)*smooth(d,-160,180)*52*(1+.22*sin(x*.012));
      return lerp(low+hills+fugui+linshan,4.9,plazaPad);
    }
    // wushi: very wide flat dark volcanic sand beach + reclaimed harbor peninsula + towering Xueshan wall.
    const beach=min(3.9,d*site.slope)+smooth(d,55,118)*.8;
    const xueshan=smooth(d,390,1450)*390*(1+.28*sin(x*.0045+d*.003)+.15*cos(x*.014-d*.005)+.06*sin(x*.038));
    const harborPad=smooth(x,-590,-555)*(1-smooth(x,-235,-205))*smooth(d,0,26)*(1-smooth(d,260,315));
    const villagePlain=smooth(x,-960,-840)*(1-smooth(x,540,660))*smooth(d,115,155)*(1-smooth(d,370,425));
    const creek=1-smooth(abs(x-406),16,32);
    const land=beach+xueshan-creek*(1-smooth(d,160,290))*5.5;
    return lerp(lerp(land,4.2,villagePlain),4.0,harborPad);
  }

  // Dense indexed terrain grid with authentic spot-specific palettes and dynamic tide-wet shader.
  const verts=[],rgb=[],faces=[],xs=[],ds=[];
  for(let x=-2200;x<=2400;x+=abs(x)<420?3:abs(x)<1100?10:28)xs.push(x);
  for(let d=-110;d<=1950;d+=d<90?3:d<360?8:28)ds.push(d);

  const palettes={
    houlong: {wet:0x59534a,dry:0x9b9080,scrub:0x5c6939,green:0x2b4d32,hill:0x4b6a38},
    songbai: {wet:0x5d574e,dry:0xa29886,scrub:0x636e3b,green:0x2d4e34,hill:0x4e6c38},
    feicui:  {wet:0xa28d6c,dry:0xd7c39f,scrub:0x69763c,green:0x2a5435,hill:0x244c30},
    shimen:  {wet:0x2c2f31,dry:0x4e5052,scrub:0x5b6c39,green:0x284d32,hill:0x21442b},
    wushi:   {wet:0x393836,dry:0x5c5a57,scrub:0x4c6135,green:0x24472e,hill:0x1f4129}
  }[id];
  const cWet=new T.Color(palettes.wet),cDry=new T.Color(palettes.dry);
  const cScrub=new T.Color(palettes.scrub),cGreen=new T.Color(palettes.green),cHill=new T.Color(palettes.hill);
  const cGold=new T.Color(0xc7b18a),cStone=new T.Color(0x887f6b),cLagoon=new T.Color(0x235252);

  for(const x of xs){
    for(const d of ds){
      const z=edge(x)-d,y=height(x,d),i=verts.length/3,n=ds.length;
      verts.push(x,y,z);
      const grain=.84+rand()*.28+.09*sin(x*.025+d*.065);
      let c;
      if(id==='shimen'){
        // Pocket sand coves left and right of the dark volcanic reef shelf.
        const cove=smooth(abs(x-210),90,25)*smooth(d,-15,12)*(1-smooth(d,16,24));
        c=cWet.clone().lerp(cDry,smooth(d,-10,16)).lerp(cGold,cove*.85)
          .lerp(cScrub,smooth(d,24,42)).lerp(cGreen,smooth(d,55,95)).lerp(cHill,smooth(d,140,360));
      }else if(id==='wushi'){
        c=cWet.clone().lerp(cDry,smooth(d,4,26)).lerp(cScrub,smooth(d,102,126))
          .lerp(cGreen,smooth(d,128,185)).lerp(cHill,smooth(d,380,750));
        // Reflective Lanyang wetland lagoon patch west of the harbor.
        const pond=smooth(x,-830,-790)*(1-smooth(x,-660,-625))*smooth(-z,415,445)*(1-smooth(-z,565,595));
        c.lerp(cLagoon,pond*.9);
      }else if(id==='feicui'){
        c=cWet.clone().lerp(cDry,smooth(d,2,18)).lerp(cScrub,smooth(d,46,66))
          .lerp(cGreen,smooth(d,78,150)).lerp(cHill,smooth(d,240,560));
        const cliff=smooth(x,1220,1620)*smooth(y,10,48)*.55;
        c.lerp(cStone,cliff);
      }else{
        c=cWet.clone().lerp(cDry,smooth(d,3,22)).lerp(cScrub,smooth(d,46,72))
          .lerp(cGreen,smooth(d,76,145)).lerp(cHill,smooth(d,260,520));
      }
      c.multiplyScalar(grain);
      rgb.push(c.r,c.g,c.b);
      if(i>=n && i%n)faces.push(i-n-1,i-1,i,i-n-1,i,i-n);
    }
  }
  const meshGeo=new T.BufferGeometry();
  meshGeo.setAttribute('position',new T.Float32BufferAttribute(verts,3));
  meshGeo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  meshGeo.setIndex(faces);
  meshGeo.computeVertexNormals();
  const terrainMat=new T.MeshStandardMaterial({vertexColors:true,roughness:1});
  terrainMat.onBeforeCompile=shader=>{
    shader.vertexShader='varying float vFreeboard; varying vec2 vGround;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvGround=position.xz;vFreeboard=(modelMatrix*vec4(position,1.)).y;');
    shader.fragmentShader='varying float vFreeboard; varying vec2 vGround;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float wet=1.-smoothstep(.05,.84,vFreeboard+.035*sin(.38*vGround.x));
      diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.55,.62),wet);
      vec2 p=floor(vGround*21.);
      float grain=fract(sin(dot(p,vec2(13.27,71.91)))*3714.);
      diffuseColor.rgb*=1.+(grain-.5)*.34*(1.-smoothstep(25.,150.,length(vViewPosition)));
    `);
  };
  root.add(new T.Mesh(meshGeo,terrainMat));

  // Shared instanced geometry catalog (same crisp primitives as bayCoast.js).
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
  const shapes={
    round:new T.CylinderGeometry(.5,.5,1,32),
    rock:new T.DodecahedronGeometry(1),
    box:new T.BoxGeometry(),
    pole:new T.CylinderGeometry(.5,.5,1,9),
    oval:new T.SphereGeometry(1,14,8),
    arm:new T.CylinderGeometry(.34,.62,1,6),
    gable:gableGeo,
    wedge:wedgeGeo
  };
  const batches={},obj=new T.Object3D();
  function add(shape,color,x,y,z,w,h,l,rx=0,ry=0,rz=0,order='XYZ'){
    obj.position.set(x,y,z);obj.rotation.set(rx,ry,rz,order);obj.scale.set(w,h,l);obj.updateMatrix();
    (batches[shape]??=[]).push([obj.matrix.clone(),new T.Color(color)]);
  }
  const box=(...a)=>add('box',...a),rock=(...a)=>add('rock',...a);

  // Coastal vegetation & windbreak forest with spot-specific clearings.
  const treeCount=id==='shimen'?2400:3200;
  for(let i=0;i<treeCount;i++){
    const x=(rand()-.5)*(i<1800?950:2500),d=42+rand()**1.8*360,z=edge(x)-d;
    if(id==='houlong' && (d<58 || (x>-620 && x<-130 && d<270)))continue;
    if(id==='songbai' && (d<58 || (x>150 && x<560 && d<240) || (x>-220 && x<150 && d<95)))continue;
    if(id==='feicui' && (d<65 || (x>-680 && x<620 && d<155) || (x>-960 && x<-740 && d<240)))continue;
    if(id==='shimen' && (d<68 || (x>-160 && x<160 && d<86)))continue;
    if(id==='wushi' && (d<104 || (x>-960 && x<-195 && d<480) || (x>45 && x<355 && d>155 && d<215) || (x>380 && x<535 && d<175)))continue;
    const y=height(x,d);
    if(y<2.2)continue;
    const r=(1.3+rand()*3.6)*(.4+smooth(d,50,120));
    const tone=[0x23442d,0x365c34,0x4d6b36,0x2c4b2b,0x426135][i%5];
    rock(tone,x,y+r*.45,z,r,r*1.25,r*.95,rand()*.35,rand()*6);
  }

  // Dispatch spot-specific detailed coastal landmarks, harbors, and buildings.
  const ctx={box,rock,add,edge,height,rand};
  const rotors=[];
  if(id==='houlong'){
    buildHoulong(ctx);
    // Formosa 1 offshore wind turbines on the WNW Taiwan Strait horizon.
    for(let i=0;i<7;i++){
      const t=createTurbine({x:-820+i*275,y:0,z:1950+(i%2)*240,yaw:.12,hubH:76,bladeR:38,offshore:true,phase:i*.9});
      root.add(t.group);rotors.push(t.rotor);
    }
  }else if(id==='songbai'){
    buildSongbai(ctx);
    // 7 signature white-with-mint-green-collar coastal turbines (including P1 on the South Pier caisson!).
    const sbTurbines=[
      [-777,-187,false],[-322,-67,false],[215,-118,false],
      [465,226,true],[582,-59,false],[950,-24,false],[1342,35,false]
    ];
    sbTurbines.forEach(([tx,tz,onPier],i)=>{
      const ty=onPier?3.9:height(tx,edge(tx)-tz);
      const t=createTurbine({x:tx,y:ty,z:tz,yaw:.25,hubH:68,bladeR:34,greenBase:true,phase:i*1.1});
      root.add(t.group);rotors.push(t.rotor);
    });
  }else if(id==='shimen'){
    buildShimen(ctx);
  }else if(id==='feicui'){
    buildFeicui(ctx);
    root.add(keelungIslet());
  }else if(id==='wushi'){
    buildWushi(ctx);
    root.add(wushiGuishan());
  }

  const solid=new T.MeshStandardMaterial({roughness:.9});
  for(const [shape,batch] of Object.entries(batches)){
    const m=new T.InstancedMesh(shapes[shape],solid,batch.length);
    batch.forEach(([matrix,c],i)=>{m.setMatrixAt(i,matrix);m.setColorAt(i,c)});
    root.add(m);
  }
  scene.add(root);
  return {
    ground:(x,z)=>height(x,edge(x)-z),
    setVisible(v){root.visible=v},
    update(x,shift,dt,speed,level){
      root.position.set(2720+shift,-level,-600);
      if(rotors.length&&dt>0){
        const spin=dt*(.45+.12*speed);
        for(const r of rotors)r.rotation.z-=spin;
      }
    }
  };
}
