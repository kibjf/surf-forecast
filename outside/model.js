import * as T from '../sea/three.module.min.js';
const {sin,cos,PI,min,max,abs}=Math;
const vec=(...a)=>new T.Vector3(...a);

// Same dimensions for the player and the surfer waiting outside.
export function shortboardSurfer(scene){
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
  const shoulders=oval(body,seam,0,.433,0,.222,.136,.132);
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
  return {rig,body,board,head,axis,mesh,oval,segment,skin,nail,suit,seam,mint,ink,paint,torso,shoulders};
}
