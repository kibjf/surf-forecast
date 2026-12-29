import * as T from './three.module.min.js';
import {zhunanBeachZ} from './zhunan.js?v=scatter6';

// Local +x runs southwest along the beach, +z points out to sea.
// Generalised path and office footprints © OpenStreetMap contributors.
// Heights, foliage and facade details are procedural approximations.
export function buildForest(parent,height,rand){
  const root=new T.Group();
  root.position.set(2720,0,-600);
  parent.add(root);
  const ground=(x,z)=>height(2720+x,z-600);
  const dummy=new T.Object3D();
  const boxes=[], crowns=[], trunks=[];
  function put(batch,color,x,y,z,w,h,d,yaw=0,lean=0){
    dummy.position.set(x,y,z);
    dummy.scale.set(w,h,d);
    dummy.rotation.set(0,yaw,lean,'YXZ');
    dummy.updateMatrix();
    batch.push([dummy.matrix.clone(),new T.Color(color)]);
  }
  const box=(...args)=>put(boxes,...args);
  // White seafront office around a recessed roof deck, 34 by 23 m.
  const angle=.229;
  function hall(c,x,y,z,w,h,d){
    box(c,56+x*Math.cos(angle)+z*Math.sin(angle),y,-47-x*Math.sin(angle)+z*Math.cos(angle),w,h,d,angle);
  }
  const ivory=0xe4e1cf,cement=0x969487,glass=0x283f42;
  hall(cement,0,4,0,36,5,25);
  hall(ivory,0,8.6,0,33,4.4,21.5);
  hall(0x767675,0,10.8,0,33.4,.25,22);
  hall(ivory,0,11.1,7.6,34,.85,7);
  for(const side of [-1,1]){
    hall(ivory,side*14.5,11.12,-3.5,5,.86,15);
    hall(cement,side*17,6.9,0,.5,1,25);
    for(let i=0;i<5;i++)hall(glass,side*16.5,8.7,i*3.7-7,.12,1.6,2.4);
  }
  for(let i=0;i<11;i++){
    hall(glass,i*2.85-14.25,8.74,10.78,2.22,1.62,.15);
    hall(0xc3c0ae,i*2.85-14.25,9.67,11,2.48,.17,.67);
  }
  hall(ivory,-5,12.9,6.8,10,3.3,6.4);
  hall(glass,-5,13.25,10.05,8.4,1.62,.15);
  hall(ivory,-5,14.68,6.8,11,.36,7.4);
  for(let i=0;i<5;i++){
    hall(0xb8b6ad,-10+i*4,11.52,-6,2.4,1.22,2.1);
    hall(0x595e5b,-10+i*4,12.15,-6,1.4,.08,1.4);
  }
  // Path segments are shared with the canopy exclusion test.
  const lanes=[];
  function path(points,width,color,wood=false){
    for(let j=1;j<points.length;j++){
      const [x,z]=points[j-1],[X,Z]=points[j],dx=X-x,dz=Z-z;
      const len=Math.hypot(dx,dz),a=Math.atan2(-dz,dx);
      lanes.push([x,z,dx,dz,len*len,width]);
      const count=Math.ceil(len/(wood ? .46 : 2.5));
      for(let i=0;i<count;i++){
        const u=(i+.5)/count,b=x+dx*u,c=z+dz*u;
        const slope=(ground(b+dx/count/2,c+dz/count/2)-ground(b-dx/count/2,c-dz/count/2))/(len/count);
        box(wood&&i%3===0?0x957353:color,b,ground(b,c)+.15,c,len/count+(wood?-.015:.35),.27,width,a,Math.atan(slope));
      }
    }
  }
  path([[22,-14],[19,-25],[15,-44],[16,-61],[19,-73],[19,-85],[16,-97]],6,0xc2ad88);
  path([[17,-66],[29,-61],[40,-55]],3,0xa18f76);
  path([[15,-44],[-47,-28],[-133,-37],[-180,-44],[-283,-45],[-344,-27],[-392,-31],[-447,-71]],3.2,0x998c78);
  path([[-413,-112],[-187,-93],[-124,-75],[-60,-83],[16,-97],[82,-89],[192,-109],[359,-94]],4.1,0x968976);
  path([[16,-97],[8,-119],[-4,-143],[-14,-167],[-19,-181]],3.2,0xa88666,true);
  path([[-19,-181],[-30,-216],[-32,-249]],5,0x79766b);
  // Low huts in the inland clearing, and a shaded timber patio.
  for(const [x,z,w,d] of [[-22,-158,14,10],[-9,-186,12,9],[-23,-197,17,9],[-9,-206,13,11]]){
    const y=ground(x,z);
    box(0xb6aa91,x,y+1.5,z,w,3.5,d);
    box(0xd2cec2,x,y+3.45,z,w+1,.38,d+1.5);
    box(0x382d23,x,y+1.4,z+d/2,w*.74,2.8,.1);
    box(0x967554,x,y+.08,z+d/2+2,w,.26,4);
    for(const side of [-1,1])box(0x6c523d,x+side*(w/2-.45),y+1.65,z+d/2+.48,.22,3.3,.22);
  }
  for(const x of [11.8,13.9])box(0x524938,x,ground(x,-61)+1.2,-61,.14,2.5,.14);
  box(0x386353,12.85,ground(13,-61)+1.8,-61,2.5,1.43,.2);
  box(0xb9c3a7,12.85,ground(13,-61)+1.8,-60.88,2.21,1.16,.08);
  // Staggered crowns of different ages, with lower salt-pruned scrub on
  // the seaward margin. Open the sandy corridor only where the trail runs.
  const colors=[0x244632,0x2d5032,0x355737,0x436038,0x294d37,0x496439];
  for(let i=0;i<7450;i++){
    const x=-500+rand()*970,z=zhunanBeachZ(x+2720)+600-29-rand()*218;
    if(x>31&&x<81&&z> -67&&z< -22 || x> -37&&x<4&&z< -144&&z> -219 ||
       x> -355&&x< -280&&z> -36)continue;
    if(lanes.some(([a,b,dx,dz,L,w])=>{
      const u=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/L));
      return (x-a-u*dx)**2+(z-b-u*dz)**2<(w/2+3.35)**2;
    }))continue;
    const y=ground(x,z),r=3+rand()*3.8;
    const h=(5+rand()*6)*(.53+.47*T.MathUtils.smoothstep(-z,32,64));
    put(trunks,0x564939,x,y+h*.39,z,.36,h*.92,.36,0,(rand()-.5)*.35);
    put(crowns,colors[i%6],x,y+h,z,r,r*(.75+rand()*.55),r*.92,rand()*6,rand()*.4);
  }
  for(let i=0;i<790;i++){
    const x=rand()*400-191;
    if(x>11&&x<26)continue;
    const z=zhunanBeachZ(x+2720)+600-25-rand()*12,r=.55+rand()*1.97;
    put(crowns,i%2?0x557335:0x456530,x,ground(x,z)+.4,z,r*1.45,r*.73,r,rand()*6);
  }
  // North-bank shelterbelt. Leave the harbour basin and turbine pads open.
  for(let i=0;i<2200;i++){
    const x=-910-rand()*650,z=zhunanBeachZ(2720+x)+600-45-rand()*210;
    if(Math.hypot(x+1007,z-69)<19 || Math.hypot(x+1361,z-206)<17)continue;
    const r=5+rand()*7;
    put(crowns,colors[i%6],x,ground(x,z)+r*.55,z,r,r*.92,r,rand()*6);
  }
  for(const [batch,geo] of [[boxes,new T.BoxGeometry()],[trunks,new T.CylinderGeometry(.42,.62,1,5)],[crowns,new T.IcosahedronGeometry(1,0)]]){
    const mesh=new T.InstancedMesh(geo,new T.MeshStandardMaterial({roughness:.93}),batch.length);
    batch.forEach(([matrix,c],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,c)});
    root.add(mesh);
  }
}
