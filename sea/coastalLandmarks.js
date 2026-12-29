import {spurs} from './scattering.js?v=scatter6';
// Coordinates in each beach's tangent frame (metres), not survey elevations.
// Layout generalised from © OpenStreetMap contributors, ODbL, and visual
// references. The meshes are procedural, with no map imagery or textures.
const {sin,cos,atan2,hypot,PI,abs,min,max}=Math;
export function buildSpurs({box,rock,rand}){
  const basalt=[0x474947,0x535452,0x72716b,0x5a5650,0x66665f];
  function arm(x,z,X,Z,width,crest){
    const length=hypot(X-x,Z-z),a=atan2(Z-z,X-x);
    function point(t,b){
      return [x+(X-x)*t-b*sin(a),z+(Z-z)*t+b*cos(a)];
    }
    for(let i=0;i<length;i+=3){
      const [cx,cz]=point(i/length,0);
      box(0x696761,cx,crest/2-2,cz,3.2,crest+4,width,0,-a);
      box(i%2?0x989080:0x9f998e,cx,crest,cz,2.96,.17,width*.71,0,-a);
    }
    for(const side of [-1,1])for(let i=0;i<length;i+=1.25){
      for(let j=0;j<5;j++){
        const [cx,cz]=point((i+rand())/length,side*(width*.39+j*1.02+rand()*.64));
        const r=.83+rand()*.86;
        rock(basalt[Math.floor(rand()*5)],cx,crest-.42-j*.76+rand()*.5,cz,r,r*.86,r*1.1,rand(),rand()*6);
      }
    }
    for(let i=0;i<110;i++){
      const angle=i*2.4,dist=rand()*(width*.55+4);
      rock(basalt[i%5],X+sin(angle)*dist,crest-.35-max(0,dist-width*.37)*.61,Z+cos(angle)*dist,1.6,1.24,1.52,rand(),angle);
    }
  }
  // Local forked groyne, then the separate parallel river-mouth structures.
  for(const [x,z,X,Z,r,h] of spurs)arm(x,z,X,Z,2*r,h);
}

export function buildWuwei({box,rock,add,edge,height,rand}){
  const concrete=0x87877e,dark=0x283337;
  function ribbon(points,width,color){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[X,Z]=points[i],a=atan2(Z-z,X-x);
      const len=hypot(X-x,Z-z),n=Math.ceil(len/2);
      for(let j=0;j<n;j++){
        const u=(j+.5)/n,cx=x+(X-x)*u,cz=z+(Z-z)*u;
        const y=height(cx,edge(cx)-cz);
        box(color,cx,y-.17,cz,len/n+.42,.56,width,0,-a);
      }
    }
  }
  // The last section of Gangbian Rd is a narrow winding forest access.
  ribbon([[-16,-310],[-15,-266],[-9,-225],[-8,-160],[-8,-141],[-14,-126],[-16,-110],[-12,-94],[-11,-77],[-14,-57],[-20,-29]],4.4,0x938c80);
  ribbon([[-340,-158],[-155,-152],[-78,-158],[-8,-190],[1,-198],[1,-237],[24,-238],[62,-240]],6,0x757677);
  const track=[];
  for(let x=-184;x<=340;x+=4)track.push([x,edge(x)-29]);
  ribbon(track,4.6,0xaaa294);
  // Houses stay behind the forest, away from the swash.
  const homes=[[15,-178,25,10],[32,-194,25,8],[30,-206,14,8],[33,-224,15,13],
    [46,-215,13,10],[12,-251,12,11],[-41,-177,11,7],[-73,-169,31,7],
    [-25,-220,11,22],[0,-290,15,34],[49,-263,16,17]];
  homes.forEach(([x,z,w,l],i)=>{
    const y=6.1,h=i%3===0?6.3:3.65,a=i%2?.28:-.19;
    box(i%2?0xbab4a1:0xe0d9c6,x,y+h/2-.5,z,w,h+1,l,0,a);
    box([0xb7bcb7,0x95725f,0x79888a,0xd3d2cb][i%4],x,y+h+.14,z,w+.85,.36,l+.88,0,a);
    for(let j=2;j<w-1;j+=3.25){
      const dx=j-w/2;
      box(dark,x+dx*cos(a)+l*.5*sin(a),y+h-1.65,z-dx*sin(a)+l*.5*cos(a),1.7,1.52,.15,0,a);
    }
    if(i%2===0)add('pole',0xbabcb6,x+2,y+h+1.11,z,1.5,1.75,1.5);
  });
  // Small gardens and windbreaks break up the open village clearing.
  for(let i=0;i<370;i++){
    const x=rand()*270-135,z=-158-rand()*188;
    if(abs(x+10)<11 || (x> -38 && x<66 && z> -288) ||
       abs(z+158+.43*(x+78))<7 || (x< -78 && z> -167) ||
       homes.some(([u,v,w,l])=>abs(x-u)<w/2+5 && abs(z-v)<l/2+5))continue;
    const y=height(x,edge(x)-z),r=1.6+rand()*3.7;
    add('pole',0x625443,x,y+r*.55,z,.5,r*1.3,.5);
    rock(i%2?0x486230:0x354f2f,x,y+r*1.16,z,r,r*1.24,r,.3,i);
  }
  // Rounded dark cobbles, with a finer strip of wet sand near the water.
  const tones=[0x383d40,0x52545a,0x656563,0x7c7870,0x424643];
  for(let i=0;i<4700;i++){
    const x=(rand()-.5)*(i<2200?100:460),d=5+20*Math.sqrt(rand());
    const r=.065+.32*rand()**2;
    rock(tones[i%5],x,height(x,d),edge(x)-d,r*1.25,r*.5,r,rand()*.22,rand()*PI);
  }
  // Partly buried armour through the central cobble strip. Larger exposed
  // blocks follow the curved southern revetment in front of the old outpost.
  for(let i=0;i<275;i++){
    const x=192-2.24*i,exposed=min(1,max(0,(-x-87)/101));
    for(let j=0;j<2+Math.round(3*exposed);j++){
      const d=13+3*j-exposed*14+rand()*.9,xx=x+j%2;
      const y=height(xx,d)-1.37+exposed*1.99+rand()*.52;
      const a=i*1.3+rand();
      for(let k=0;k<4;k++){
        const b=a+k*2*PI/3,s=k?1.91:0;
        add('arm',i%2?0x87877f:0x6e706c,xx-.85*sin(s)*cos(b),y+.85*cos(s),edge(xx)-d+.85*sin(s)*sin(b),1.26,2.24,1.26,0,b,s);
      }
    }
  }
  // Aozijiao former coast post, around 24.60909 N 121.86685 E.
  // The local seaward facade faces north, oblique to the central beach.
  const a=-.78,ox=-306,oz=84;
  function block(c,x,y,z,w,h,l){
    box(c,ox+x*cos(a)+z*sin(a),y,oz-x*sin(a)+z*cos(a),w,h,l,0,a);
  }
  block(0x656461,0,3.1,0,35,7,19);
  block(0x696a64,0,6.55,-5,23,1,14);
  block(0x51534f,0,9.1,-9,21,5,1.1);
  block(0x848e75,0,13,-3,21,4.9,12);
  block(0x676c63,0,15.54,-3,21.6,.3,12.6);
  block(0x7e8579,-8,8.7,0,5,4.5,6);
  block(dark,-8,9,3.1,3.05,1.2,.22);
  for(const x of [-5,0,5,10])block(concrete,x,8.7,2.3,.56,4.6,.72);
  for(let i=0;i<7;i++){
    const x=i*3-9;
    block(dark,x,13.5,3.04,1.77,i%3===0?.58:1.45,.19);
    block(0x595c55,x,14.25,3.2,2.05,.23,.57);
  }
  block(0x777773,-11.4,11,-4,2.2,10.3,14);
  block(0x898e81,6,16.2,-6,5.5,1.38,4.5);
  for(let i=0;i<155;i++){
    const x=rand()*20-10,y=10.9+rand()*4.3;
    if(abs(y-13.4)>.92)block(i%2?0x5b6455:0xa4a996,x,y,3.06,.24+rand(),.14+rand()*.48,.08);
  }
  ribbon([[-184,edge(-184)-29],[-217,37],[-245,71],[-288,95],[-301,91]],5.3,0x77756b);
  // A handful of parked vans along the beach access.
  for(const x of [-129,-112,-47,-39,13,62]){
    const z=edge(x)-24,y=height(x,24);
    box(x%2?0xd7d5c8:0x808785,x,y+.74,z,4.7,1.05,1.93);
    box(0x354750,x,y+1.47,z,3.86,.81,1.86);
    box(0xc7c9c6,x,y+1.94,z,3.96,.15,1.92);
    for(const dx of [-1.47,1.47])add('pole',0x242421,x+dx,y+.34,z,.69,2.04,.69,PI/2);
  }
}
