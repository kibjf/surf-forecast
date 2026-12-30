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
  const dark=0x232f33, glass=0x33474f, steel=0xc4ccce, concrete=0x888a82;
  const occupied=[];
  function reserve(x,z,w,l){occupied.push([x,z,w/2+4.5,l/2+4.5])}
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
  // Helper for oriented local building coordinates (+z forward, +x right/local-x).
  function frame(ox,oz,a){
    const ca=cos(a),sa=sin(a);
    const put=(shape,c,x,y,z,w,h,l,rx=0,ry=0,rz=0,order='YXZ')=>
      add(shape,c,ox+x*ca+z*sa,y,oz-x*sa+z*ca,w,h,l,rx,a+ry,rz,order);
    return {
      put,
      box:(c,x,y,z,w,h,l,rx=0,ry=0,rz=0)=>put('box',c,x,y,z,w,h,l,rx,ry,rz,'YXZ'),
      gable:(c,x,y,z,w,h,l)=>put('gable',c,x,y,z,w,h,l,0,0,0,'YXZ'),
      wedge:(c,x,y,z,w,h,l)=>put('wedge',c,x,y,z,w,h,l,0,0,0,'YXZ'),
      pole:(c,x,y,z,w,h,l,rx=0,ry=0,rz=0)=>put('pole',c,x,y,z,w,h,l,rx,ry,rz,'YXZ'),
      round:(c,x,y,z,w,h,l)=>put('round',c,x,y,z,w,h,l,0,0,0,'YXZ'),
      rock:(c,x,y,z,w,h,l,rx=0,ry=0,rz=0)=>put('rock',c,x,y,z,w,h,l,rx,ry,rz,'YXZ')
    };
  }
  // Stainless-steel rooftop water tank on slender legs.
  function tank(f,x,y,z,r=.68,h=1.35){
    for(const sx of [-.34,.34])for(const sz of [-.34,.34])
      f.pole(0x6e7375,x+sx,y+.35,z+sz,.07,.72,.07);
    f.round(steel,x,y+.68+h/2,z,r*2,h,r*2);
    f.round(0xdbe0e2,x,y+.68+h+.08,z,r*1.85,.14,r*1.85);
  }
  // Reusable 1-2F Taiwanese coastal cottage / house builder.
  function house({x,z,w,l,h=3.4,a=0,wall=0xdad5c7,roof=0x8d9590,roofType='flat',
    pitch=.22,dado=0,trim=0,awning=null,shutter=false,tankAt=null,yard=null,ac=true,
    stoneWalls=false,windows=3}){
    reserve(x,z,w,l);
    const y=height(x,edge(x)-z), f=frame(x,z,a);
    // Optional paved yard / slate courtyard wall.
    if(yard){
      f.box(yard.color??0xb9b4a7,0,y+.06,l/2+yard.depth/2,w+2.4,.18,yard.depth);
      if(yard.wall){
        const yd=l/2+yard.depth;
        f.box(yard.wall,0,y+.55,yd,w+2.4,1.1,.35);
        for(const s of [-1,1])f.box(yard.wall,s*(w/2+1.05),y+.55,l/2+yard.depth/2,.35,1.1,yard.depth);
      }
      if(yard.hedge){
        for(let i=-w/2;i<=w/2;i+=1.2)f.rock(0x3a5b30,i,y+.68,l/2+yard.depth-.3,.75,.72,.75);
      }
    }
    // Main walls + foundation skirt.
    f.box(wall,0,y+h/2-.35,0,w,h+.7,l);
    if(dado)f.box(dado,0,y+.52,0,w+.08,1.05,l+.08);
    if(stoneWalls){
      for(let i=0;i<26;i++){
        const u=(rand()-.5)*(w-1),v=.45+rand()*(h-.9);
        f.box(i%2?0x3a3f42:0x585d60,u,y+v,l/2+.05,.85+rand()*.7,.32+rand()*.24,.06);
      }
    }
    // Roof variants: flat parapet, shed slope, or pitched gable with eaves.
    if(roofType==='flat'){
      f.box(roof,0,y+h+.08,0,w+.55,.22,l+.55);
      f.box(wall,0,y+h+.42,l/2+.16,w+.52,.52,.22);
      f.box(wall,0,y+h+.42,-l/2-.16,w+.52,.52,.22);
      for(const s of [-1,1])f.box(wall,s*(w/2+.16),y+h+.42,0,.22,.52,l+.3);
    }else if(roofType==='shed'){
      const rise=l*Math.tan(pitch);
      f.wedge(wall,0,y+h+rise/2,0,w,rise,l);
      f.box(roof,0,y+h+rise/2+.1,0,w+.85,.24,l/cos(pitch)+.9,pitch);
      if(trim)f.box(trim,0,y+h+.12,l/2+.42,w+.9,.26,.16);
    }else{
      const rise=(l/2)*Math.tan(pitch), slopeLen=(l/2)/cos(pitch)+.58;
      f.gable(wall,0,y+h+rise/2,0,w,rise,l);
      for(const s of [-1,1])
        f.box(roof,0,y+h+rise/2+.08,s*(l/4+.14),w+.9,.2,slopeLen,s*pitch);
      f.box(trim||roof,0,y+h+rise+.16,0,w+.95,.2,.34);
      if(trim)for(const s of [-1,1])f.box(trim,0,y+h+.08,s*(l/2+.45),w+.92,.24,.14);
    }
    // Front facade openings: windows, rolling shutter, or clerestory strip.
    if(stoneWalls){
      f.box(dark,0,y+h-.65,l/2+.06,w-2.2,.68,.12);
      for(let i=0;i<3;i++)f.box(0xd0cfc6,(i-1)*(w/3.2),y+h-.65,l/2+.09,.16,.72,.14);
      for(const s of [-1,1])f.box(0xcbcac1,s*(w/2-.55),y+h/2,l/2+.7,.36,h,.36);
      f.box(0xc7c6be,0,y+h+.08,l/2+.55,w+.8,.26,1.5);
    }else{
      const startX=shutter?-w/2+3.9:-w/2+2.1;
      if(shutter){
        f.box(0xc7cbc8,-w/2+2.1,y+1.32,l/2+.06,2.85,2.55,.14);
        for(let r=0;r<5;r++)f.box(0x9ca29f,-w/2+2.1,y+.45+r*.46,l/2+.12,2.78,.04,.05);
      }
      const span=max(2,w/2-1.6-startX), cnt=max(1,windows);
      for(let i=0;i<cnt;i++){
        const wx=cnt===1?(startX+w/2-1.6)/2:startX+i*span/(cnt-1);
        f.box(dark,wx,y+h-1.45,l/2+.06,1.65,1.28,.12);
        f.box(0xa7adaa,wx,y+h-1.45,l/2+.1,.1,1.26,.06);
        f.box(0xb9b8af,wx,y+h-.76,l/2+.18,1.86,.14,.32);
      }
      // Side windows for aerial/oblique richness.
      for(const s of [-1,1])f.box(dark,s*(w/2+.05),y+h-1.45,0,.1,1.2,min(2.4,l*.28));
    }
    if(ac)f.box(0xd5d7d2,w/2-.9,y+h-1.2,l/2+.28,.75,.52,.35);
    // Porch awning / corrugated canopy.
    if(awning){
      const aw=awning.w??w-.6, ad=awning.d??2.7, ay=y+(awning.h??2.55);
      f.box(awning.color,awning.x??0,ay,l/2+ad/2,aw,.14,ad,.14);
      if(awning.trim)f.box(awning.trim,awning.x??0,ay-.18,l/2+ad,aw+.06,.24,.12);
      const posts=awning.posts??3;
      for(let i=0;i<posts;i++){
        const px=(awning.x??0)+(i/(posts-1)-.5)*(aw-.5);
        f.pole(awning.postColor??0x8a8f91,px,y+(ay-y)/2,l/2+ad-.15,.11,ay-y,.11);
      }
    }
    if(tankAt)tank(f,tankAt[0],y+h+(roofType==='flat'?.2:.15),tankAt[1]);
  }

  // 1. Roads: narrow winding Gangbian forest access lane, County Road Yi-42
  // (嶺腳路 / 港邊路), coastal dike road (海堤道路) to NW terminus, and surfer pad.
  ribbon([[-16,-310],[-15,-266],[-9,-225],[-8,-160],[-8,-141],[-14,-126],[-16,-110],[-12,-94],[-11,-77],[-14,-57],[-20,-29]],4.5,0x8c877c);
  ribbon([[-340,-158],[-155,-152],[-78,-158],[-8,-190],[6,-205],[26,-228],[58,-268],[96,-304],[145,-322],[225,-342],[320,-368],[415,-404],[485,-428]],6.2,0x676a6c);
  // Concrete drainage channel with low stacked dark-slate stone walls along Yi-42 south edge.
  ribbon([[-12,-195],[2,-210],[22,-233],[52,-271]],1.25,0x494e51);
  // Coastal dike road extends NW to the dike terminus (~450 m NW) and SE toward Aozijiao.
  const track=[];
  for(let x=-184;x<=452;x+=4)track.push([x,edge(x)-29]);
  ribbon(track,4.8,0x939087);
  // Wide flat Y-junction gravel-and-concrete surfer parking apron at the beach entrance.
  for(let x=-32;x<=12;x+=4){
    const z=edge(x)-31, y=height(x,31);
    box(0x9a958b,x,y-.3,z,4.6,.72,10.5);
  }
  // Row of white vertical utility / solar-light poles on concrete pedestals along dike NW.
  for(let x=14;x<=350;x+=14){
    const z=edge(x)-32.6, y=height(x,32.6);
    box(0x9c9b93,x,y+.22,z,.52,.52,.52);
    add('pole',0xe6e8e4,x,y+2.45,z,.11,4.3,.11);
    box(0x3a4042,x,y+4.62,z,.42,.12,.22);
  }
  // Low-profile berm utility objects tucked along the scrub edge (no beachfront buildings).
  {
    const z1=edge(31)-34.5, y1=height(31,34.5);
    box(0x888982,31,y1+1.1,z1,3.1,2.3,2.9);
    box(0x4a4d4c,31,y1+2.32,z1,3.3,.18,3.1);
    const z2=edge(76)-47, y2=height(76,47);
    box(0xe6e8e3,76,y2+1.25,z2,5,2.6,3);
    box(0xcfd3ce,76,y2+2.6,z2,5.2,.18,3.2);
    const z3=edge(-134)-32, y3=height(-134,32);
    box(0x9d9a90,-134,y3+.06,z3,10.5,.28,5.2);
  }

  // 2. Cluster A: East Gangbian 1-story coastal cottages at the Yi-42 Y-junction
  // (~24.6088-24.6096 N, 121.8621-121.8633 E). North-side cottages face SW (-2.29) onto Yi-42.
  // A1: Easternmost white flat-roof concrete cottage with rolling metal shutter.
  house({x:17,z:-175,w:16,l:9,h:3.45,a:-2.29,wall:0xdcd8cc,roof:0xf0f1ec,roofType:'flat',
    shutter:true,windows:3,tankAt:[4.2,-1.6],yard:{depth:4.2,color:0xbab5a8}});
  // A2: Cream stucco cottage with dark-green dado, blue-trimmed canopy on yellow posts, hedge.
  house({x:27,z:-196,w:14.2,l:8.4,h:3.35,a:-2.29,wall:0xe5dcc4,dado:0x3d5742,roof:0x9e9b91,
    roofType:'shed',pitch:.12,windows:3,
    awning:{color:0xb8c2c4,trim:0x3a73a6,postColor:0xdab43b,d:2.9,h:2.55,posts:4},
    yard:{depth:4.8,color:0xc2bdb0,hedge:true}});
  // A3-A5: Western attached 1F cottages with pale-green/tan/rust corrugated roofs + green shed.
  house({x:38,z:-210,w:12.5,l:8.2,h:3.25,a:-2.27,wall:0xc9c2b2,roof:0x82a38d,roofType:'gable',
    pitch:.18,windows:2,awning:{color:0x2b2f2e,postColor:0x555857,d:2.5,h:2.45,posts:3},
    tankAt:[-2.5,-1.5]});
  house({x:49,z:-222,w:13.2,l:8.8,h:3.3,a:-2.27,wall:0xd5cec0,roof:0x8e5642,roofType:'gable',
    pitch:.2,trim:0xa63c32,windows:3});
  house({x:57,z:-235,w:11,l:8.6,h:3.2,a:-2.27,wall:0x8aad94,roof:0x7c9e87,roofType:'shed',
    pitch:.14,trim:0xa83b32,windows:2});
  // A6: South side modern/rustic dark-slate stone house facing NE (+0.86) onto Yi-42.
  house({x:13,z:-249,w:12.5,l:8.6,h:3.55,a:.86,wall:0x474c4f,roof:0xc7c6be,roofType:'flat',
    stoneWalls:true,yard:{depth:5.2,color:0xa8a499,wall:0x464b4e},ac:false});
  // A7: South-east row of 3 weathered 1F cottages/sheds facing NE toward the Y-junction.
  house({x:-21,z:-209,w:10.5,l:8.8,h:3.2,a:.82,wall:0xcfc9bc,roof:0x9ea4a2,roofType:'shed',pitch:.14,windows:2});
  house({x:-26,z:-221,w:10.2,l:8.6,h:3.25,a:.82,wall:0xd7d1c3,roof:0x708591,roofType:'gable',pitch:.18,windows:2,tankAt:[2,0]});
  house({x:-31,z:-233,w:9.6,l:8.2,h:3.1,a:.82,wall:0xbeb8ab,roof:0x8e5b48,roofType:'shed',pitch:.14,windows:2});
  // A8: East outlying woodland cottage & weathered shed south of Yi-42.
  house({x:-48,z:-184,w:10.2,l:6.8,h:3.2,a:.42,wall:0xd4cfc2,roof:0xc9c8c0,roofType:'flat',windows:2});
  house({x:-74,z:-173,w:22,l:7.2,h:3.15,a:.42,wall:0xaba79c,roof:0x8b6755,roofType:'gable',pitch:.18,windows:4});
  // A9: South upslope dark-roofed concrete structure/shrine.
  house({x:-25,z:-286,w:8.2,l:6.2,h:3.2,a:.55,wall:0xa9a79d,roof:0x4f5456,roofType:'gable',pitch:.24,windows:1,ac:false});

  // 3. Cluster B: Aquaculture Hatchery Farm, Twin Fish Ponds & Fude Temple
  // (~24.6088-24.6093 N, 121.8608-121.8621 E).
  {
    const a=.74, f=frame(42,-294,a), y=height(42,edge(42)+294);
    reserve(42,-294,30,22);
    // Concrete work apron & pale-green corrugated perimeter fence.
    f.box(0xb3b0a6,0,y+.08,0,32,.22,25);
    f.box(0x6f8d78,0,y+.95,12.2,30,1.7,.18);
    f.box(0x6f8d78,15.5,y+.95,0,.18,1.7,24);
    // Main twin-bay sawtooth/double-gable mint-green corrugated hatchery warehouse (26x18m).
    for(const sz of [-4.4,4.4]){
      f.box(0x88a892,0,y+2.2,sz,25.5,4.4,8.7);
      f.gable(0x88a892,0,y+5.4,sz,25.5,2,8.7);
      for(const s of [-1,1])
        f.box(0x7a9b85,0,y+5.48,sz+s*2.32,26.2,.2,4.9,s*.42);
      // Rusted red gable fascia & ridge vent.
      f.box(0x9a4637,0,y+6.5,sz,26.2,.22,.38);
      for(const s of [-1,1])f.box(0x9a4637,s*12.95,y+4.45,sz,.16,.24,8.9);
    }
    f.box(0x52645a,-5,y+1.7,8.82,4.2,3.1,.16);
    f.box(0x52645a,5,y+1.7,8.82,4.2,3.1,.16);
    // Four white cylindrical aquaculture tanks on the SW apron + rusty-red/white shipping container.
    for(let i=0;i<4;i++){
      f.round(0xe7e9e4,-11+i*2.6,y+1.05,-10.2,1.9,1.9,1.9);
      f.round(0xcfd3ce,-11+i*2.6,y+2.02,-10.2,1.7,.1,1.7);
    }
    f.box(0x9a473a,10.5,y+1.35,-10.4,6.1,2.6,2.45);
    f.box(0xd9d5cc,10.5,y+2.7, -10.4,6.1,.16,2.45);
    for(let k=-2.4;k<=2.4;k+=.8)f.box(0x7f382d,10.5+k,y+1.35,-9.14,.14,2.4,.08);
  }
  // Secondary mint-green hatchery shed set cleanly back from Yi-42.
  house({x:40,z:-270,w:15,l:10.5,h:3.9,a:.76,wall:0x86a58f,roof:0x789882,roofType:'gable',
    pitch:.22,trim:0x9b4637,windows:2,ac:false});
  // Twin rectangular dark-teal concrete aquaculture fish ponds (side-by-side).
  {
    const a=.35, f=frame(94,-326,a), y=height(94,edge(94)+326);
    reserve(94,-326,38,20);
    f.box(0x9d9b92,0,y+.35,0,35.5,1.1,16.2);
    for(const sx of [-8.7,8.7]){
      // Dark-teal pond water recessed cleanly inside raised concrete walls.
      f.box(0x1f5357,sx,y+.82,0,15.6,.22,13.8);
      // Aerator paddlewheel float & walkway detail.
      f.box(0xc9c6bc,sx-2.5,y+.98,1.5,1.8,.22,.75);
      f.pole(0x3a4345,sx-2.5,y+1.06,1.5,.45,1.6,.45,0,0,PI/2);
    }
    f.box(0xaba99f,0,y+.96,0,1.8,.28,16.2);
  }
  // Roadside Fude Land God Temple (福德廟) facing NE onto Yi-42.
  {
    const a=.35, f=frame(136,-334,a), y=height(136,edge(136)+334);
    reserve(136,-334,12,12);
    f.box(0xbab5a8,0,y+.08,1.8,9.5,.22,10.5);
    f.box(0xdcd0b7,0,y+1.7,0,5.6,3.4,4.8);
    f.box(0xa62e23,0,y+1.35,2.45,2.2,2.5,.16);
    for(const s of [-1,1])f.pole(0xa82e24,s*2.65,y+1.7,2.42,.24,3.3,.24);
    f.gable(0xc85234,0,y+4.15,0,6.2,1.6,5.4);
    for(const s of [-1,1])f.box(0xb5412b,0,y+4.22,s*1.52,7.1,.24,3.55,s*.52);
    f.box(0xdca83b,0,y+5.05,0,7.5,.28,.34);
    for(const s of [-1,1])f.box(0xdca83b,s*3.9,y+5.35,0,.7,.32,.26,0,0,s*.42);
    // Tiny red incense furnace (金爐).
    f.round(0xa63327,3.8,y+1.05,3.2,1.15,2.1,1.15);
    f.round(0xcd5838,3.8,y+2.25,3.2,1.5,.38,1.5);
  }
  // Ridge observation pillbox (澳仔角海防觀察哨／機槍堡) on green hillside spur above ponds.
  {
    const px=65, pz=-410, py=height(px,edge(px)-pz), f=frame(px,pz,.2);
    f.box(0x5b5e58,0,py+1.15,0,6.2,2.9,5.2);
    f.box(0x4c4f4a,0,py+2.68,0,6.6,.34,5.6);
    f.box(0x1b2123,0,py+1.75,2.64,3.4,.44,.16);
  }

  // 4. Distant Background Settlement: Yueming New Village (岳明新村) & Zhaobao Temple (招寶宮)
  // Visible beyond the Casuarina windbreak in elevated views (~360-470 m NW, 360-450 m inland).
  {
    const a=.36, y0=6;
    // Zhaobao Temple (岳明新村招寶宮) on NE side of Lingjiao Rd facing SW with red-brick courtyard & banyan.
    const tf=frame(396,-378,a-PI);
    tf.box(0x9f5a49,0,y0+.08,10,20,.24,11);
    tf.box(0xe6e3da,0,y0+1.8,0,15,3.6,12);
    tf.box(0xb53c28,0,y0+5.1,-1,12.5,3.2,10);
    tf.gable(0xb53c28,0,y0+7.7,-1,13.2,2.1,10.6);
    for(const s of [-1,1])tf.box(0xb83c28,0,y0+7.8,-1+s*2.9,14.8,.32,6.4,s*.42);
    tf.box(0xdca83b,0,y0+8.9,-1,15.4,.38,.45);
    for(const s of [-1,1])tf.box(0xdca83b,s*8.0,y0+9.35,-1,1.1,.38,.36,0,0,s*.45);
    // Giant roadside banyan tree beside the courtyard.
    tf.pole(0x5a4a3a,-11,y0+2.5,9,1.2,5,1.2);
    tf.rock(0x2d532c,-11,y0+6.6,9,5.4,4.1,5.2);
    // Two parallel resettlement rowhouse strips (1-2F off-white concrete + corrugated awnings & 2F additions).
    const awningTones=[0xa5abac,0xa9543d,0x6d93ad,0x6b8464];
    const addTones=[0x9fa39f,0xd8d0be,0x61676a,0x89a390];
    for(let row=0;row<2;row++){
      for(let i=0;i<11;i++){
        if(row===0 && i<3)continue;
        const rx=374+i*10.2-row*8, rz=-384-i*3.8-row*34;
        const f=frame(rx,rz,row===0?a-PI:a), has2F=(i+row*2)%2===0;
        f.box(i%2?0xdcd8ce:0xcac7be,0,y0+1.7,0,9.4,3.4,10.5);
        f.box(0xb1b2aa,0,y0+3.46,0,9.6,.18,10.7);
        f.box(awningTones[(i+row)%4],0,y0+2.45,6.4,9.2,.16,2.8,.16);
        if(has2F){
          f.box(addTones[(i+row)%4],0,y0+4.9,-1.2,8.8,2.9,7.8);
          f.box(i%3===0?0x9e4b3a:0x868c8c,0,y0+6.45,-1.2,9.2,.24,8.2,.08);
        }
        if(i%2===0)tank(f,2.6,y0+(has2F?6.55:3.55),-2.6,.55,1.1);
      }
    }
  }

  // Small gardens and windbreaks break up the open village clearing around Cluster A/B.
  for(let i=0;i<360;i++){
    const x=rand()*280-125,z=-158-rand()*200;
    if(abs(x+10)<10 || abs(z+158+.43*(x+78))<7 || (x<-78 && z>-167) ||
       (x>66 && x<150 && z<-295 && z>-350) ||
       occupied.some(([u,v,hw,hl])=>abs(x-u)<hw && abs(z-v)<hl))continue;
    const y=height(x,edge(x)-z),r=1.5+rand()*3.4;
    add('pole',0x625443,x,y+r*.55,z,.46,r*1.25,.46);
    rock(i%2?0x486230:0x354f2f,x,y+r*1.12,z,r,r*1.2,r,.3,i);
  }

  // 5. Cobble beach, tetrapod armour belt & parked surfer vans.
  const tones=[0x383d40,0x52545a,0x656563,0x7c7870,0x424643];
  for(let i=0;i<4700;i++){
    const x=(rand()-.5)*(i<2200?100:460),d=5+20*Math.sqrt(rand());
    const r=.065+.32*rand()**2;
    rock(tones[i%5],x,height(x,d),edge(x)-d,r*1.25,r*.5,r,rand()*.22,rand()*PI);
  }
  // Partly buried armour along the cobble dike, rising to heavy exposed tetrapods in front of Aozijiao.
  for(let i=0;i<310;i++){
    const x=265-2.22*i,exposed=min(1,max(0,(-x-87)/101));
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

  // 6. Aozijiao Former Coast Guard Outpost (嶺腳／澳仔角舊海防據點遺址, 24.60909 N 121.86685 E).
  // Aligned perpendicular to the ~105/285 deg coast: local +Z faces 15 deg NNE (seaward),
  // local +X faces 285 deg WNW (toward the surf beach), local -Z backs into the steep headland.
  {
    const f=frame(-306,84,.524), y0=5.92;
    const camoBase=0x6f8d67, camoLight=0x7c9b72, camoDark=0x2f3532, camoPale=0xb5beb8;
    const rawWall=0x6a6d6b, slab=0x6d726a, eave=0x5d645c;

    // Concrete seawall foundation plinth & flat dark-grey asphalt coastal pad.
    f.box(0x6b6d68,0,y0-3.4,1,33,6.8,26);
    f.box(0x525554,0,y0+.06,1.2,32,.18,24.5);
    // Low concrete seawall curb & coiled concertina razor wire along seaward rim (+Z).
    f.box(0x7c7e79,0,y0+.46,13.1,32,.86,.58);
    for(let x=-15;x<=15;x+=2.5){
      f.pole(0x5a6062,x,y0+1.15,13.15,.08,.75,.08);
      for(let k=0;k<3;k++)
        f.rock(k%2?0x8a9092:0x5d6365,x+k*.8-.8,y0+1.22,13.15,.46,.42,.36,k*.9,k*1.1);
    }

    // U-shaped massive weathered grey concrete hillside retaining walls with pour seams & weep holes.
    f.box(rawWall,0,y0+4.2,-12.6,29.5,8.6,1.6);
    for(const ly of [2.1,4.3,6.5])f.box(0x5a5d5b,0,y0+ly,-11.78,28.8,.09,.08);
    for(let x=-12;x<=12;x+=4)f.box(0x2d302f,x,y0+1.4,-11.76,.26,.26,.1);
    // West (+X) and East (-X) flanking retaining walls along the hillside cut.
    f.box(rawWall,13.6,y0+3.5,-7.6,1.5,7.2,10.4);
    f.box(rawWall,13.6,y0+1.5,-1.2,1.3,3.2,2.8);
    f.box(rawWall,-13.6,y0+3.7,-7.8,1.5,7.6,10.0);
    f.box(rawWall,-13.6,y0+1.4,-1.8,1.3,3.0,2.4);
    // Two bright red fire-sand boxes (消防砂) recessed against the west retaining wall.
    for(const bz of [-3.4,-1.4]){
      f.box(0xb8352a,12.35,y0+.58,bz,1.15,1.05,1.45);
      f.box(0x8e271f,12.35,y0+1.16,bz,1.22,.14,1.52,0,0,-.12);
    }

    // Helper for recessed military windows with dark glass, aluminum mullions & concrete rain hood.
    function milWin(x,y,z,w,h,face='w',mullions=1){
      if(face==='w'){
        f.box(dark,x+.05,y,z,.14,h,w);
        f.box(eave,x+.18,y+h/2+.1,z,.46,.16,w+.32);
        f.box(0x858a83,x+.12,y-h/2-.08,z,.24,.12,w+.16);
        for(let m=1;m<=mullions;m++)
          f.box(0x98a09c,x+.09,y,z-w/2+m*w/(mullions+1),.08,h-.08,.07);
      }else{
        f.box(dark,x,y,z+.05,w,h,.14);
        f.box(eave,x,y+h/2+.1,z+.18,w+.32,.16,.46);
        f.box(0x858a83,x,y-h/2-.08,z+.12,w+.16,.12,.24);
        for(let m=1;m<=mullions;m++)
          f.box(0x98a09c,x-w/2+m*w/(mullions+1),y,z+.09,.07,h-.08,.08);
      }
    }

    // WEST N-S PILOTI WING (hero silhouette from beach & surf lineup): x=+5.6, z=-9.5..+5.0 (w=6.8, l=14.6).
    // 1F open piloti colonnade (3 bays N-S, 2 bays E-W) + enclosed south guardroom/stairwell bay.
    for(const cx of [2.5,5.6,8.7]){
      for(const cz of [4.6,1.1,-2.4,-5.8])
        f.box(camoBase,cx,y0+1.8,cz,.52,3.6,.52);
      f.box(camoBase,cx,y0+3.35,-.6,.52,.45,11);
    }
    for(const cz of [4.6,1.1,-2.4,-5.8])f.box(camoBase,5.6,y0+3.35,cz,6.6,.45,.52);
    // Enclosed south stairwell/guardroom bay under the wing.
    f.box(camoBase,5.6,y0+1.8,-7.7,6.5,3.6,3.8);
    milWin(8.85,y0+2.15,-7.7,2.95,1.12,'w',2);
    f.box(0x1a2224,5.6,y0+1.3,-5.76,1.5,2.5,.16);
    // Modern white CCTV camera mounted on the NW piloti column.
    f.box(0xe6e8e6,8.95,y0+3.05,4.85,.35,.22,.48);

    // 2F solid rectangular block flush over the piloti colonnade.
    f.box(camoBase,5.6,y0+5.25,-2.2,6.9,3.35,14.8);
    // West long facade (facing surf beach): 6 recessed windows N -> S (1 small, 3 med, 2 small).
    milWin(9.05,y0+5.85,3.4,1.25,.62,'w',0);
    milWin(9.05,y0+5.3,1.25,1.65,1.35,'w',2);
    milWin(9.05,y0+5.3,-1.15,1.65,1.35,'w',2);
    milWin(9.05,y0+5.3,-3.65,1.65,1.35,'w',1);
    milWin(9.05,y0+5.85,-5.9,1.15,.6,'w',0);
    milWin(9.05,y0+5.85,-7.75,1.15,.6,'w',0);
    // East inner courtyard windows of the west wing.
    for(const wz of [2.2,-.6,-3.4])f.box(dark,2.12,y0+5.3,wz,.12,1.25,1.55);
    // White PVC downpipe at NW corner of the west wing.
    f.pole(0xdde0dc,9.12,y0+3.45,5.15,.14,6.9,.14);
    // Flat roof slab + perimeter parapet + tall south stairwell penthouse / lookout tower box.
    f.box(slab,5.6,y0+7.02,-2.2,7.25,.24,15.15);
    f.box(camoBase,5.6,y0+7.48,5.22,7.1,.72,.26);
    f.box(camoBase,5.6,y0+7.48,-9.62,7.1,.72,.26);
    for(const sx of [2.16,9.04])f.box(camoBase,sx,y0+7.48,-2.2,.26,.72,14.8);
    // Rooftop stairwell penthouse tower at south end (rises ~2.85 m above roof).
    f.box(camoBase,5.6,y0+8.48,-7.5,3.9,2.85,3.6);
    f.box(eave,5.6,y0+9.96,-7.5,4.35,.22,4.05);
    f.box(dark,5.6,y0+8.2,-5.66,1.15,2.15,.14);
    f.box(dark,7.58,y0+8.95,-7.5,.14,.75,1.55);

    // EAST / REAR 2-STORY BARRACKS BLOCK: x=-4.55, z=-11.2..-3.6 (w=13.3, l=7.6).
    // 1F enclosed concrete block with 4 north seaward windows.
    f.box(camoBase,-4.55,y0+1.75,-7.4,13.3,3.5,7.6);
    milWin(.45,y0+2.1,-3.6,1.15,1.05,'n',0);
    milWin(-2.45,y0+2.05,-3.6,1.65,1.35,'n',1);
    milWin(-5.75,y0+2.05,-3.6,1.65,1.35,'n',1);
    milWin(-8.95,y0+2.05,-3.6,1.65,1.35,'n',1);
    // 2F west enclosed half (x=-1.45, w=7.1) with 2 north windows.
    f.box(camoBase,-1.45,y0+5.2,-7.4,7.1,3.4,7.6);
    milWin(.55,y0+5.3,-3.6,1.2,1.1,'n',0);
    milWin(-2.35,y0+5.3,-3.6,1.7,1.38,'n',1);
    // 2F east open covered corner terrace / balcony (x=-8.1, w=6.2).
    f.box(camoBase,-8.1,y0+5.2,-9.9,6.2,3.4,2.6);
    f.box(dark,-7.4,y0+4.85,-8.56,1.2,2.2,.14);
    f.box(dark,-9.6,y0+5.35,-8.56,1.35,1.2,.14);
    f.box(camoBase,-11.0,y0+5.2,-3.85,.46,3.4,.46);
    f.box(camoBase,-8.1,y0+4.08,-3.72,6.2,1.15,.28);
    f.box(camoBase,-11.08,y0+4.08,-6.2,.28,1.15,5.1);
    // Full-width east barracks roof slab with shallow overhang & white calcification drip accents.
    f.box(slab,-4.65,y0+6.95,-7.4,13.6,.26,8.2);
    f.box(camoBase,-4.65,y0+7.36,-3.48,13.3,.62,.24);
    f.box(camoBase,-11.18,y0+7.36,-7.4,.24,.62,7.8);
    for(let x=-10.8;x<=1.2;x+=1.9)f.box(0xd7dcd8,x,y0+6.72,-3.42,.22,.36,.08);
    // Rooftop mechanical / lookout box on east barracks.
    f.box(camoBase,-6.4,y0+8.05,-8.6,3.4,1.95,2.9);
    f.box(eave,-6.4,y0+9.08,-8.6,3.8,.18,3.3);
    // Two galvanized steel vertical access ladders (2F terrace -> roof, roof -> mechanical box).
    function ladder(lx,yBot,yTop,lz){
      const lh=yTop-yBot;
      for(const s of [-.24,.24])f.pole(0xa8b0b2,lx+s,yBot+lh/2,lz,.06,lh,.06);
      for(let ry=yBot+.35;ry<yTop-.15;ry+=.38)f.box(0xa8b0b2,lx,ry,lz,.52,.05,.06);
    }
    ladder(-5.3,y0+3.55,y0+7.7,-3.75);
    ladder(-5.3,y0+7.1,y0+9.15,-7.05);

    // Mottled weathered military camouflage blotches (olive, charcoal-black, dusty grey-white, bare concrete)
    // placed flush across visible west, north, and east walls + stairwell tower.
    const camoTones=[camoDark,camoPale,camoLight,0x787a73];
    // West wing long beach-facing wall (+X) & north end wall (+Z)
    for(let i=0;i<64;i++){
      const z=-9.0+rand()*13.8, y=y0+3.7+rand()*3.0;
      if(abs(y-(y0+5.3))<.82 && z>-4.6 && z<2.3)continue;
      if(y>y0+5.4 && (z>2.5 || z<-5.1))continue;
      f.box(camoTones[i%4],9.08,y,z,.07,.42+rand()*.95,.65+rand()*1.45);
    }
    for(let i=0;i<24;i++)
      f.box(camoTones[i%4],2.4+rand()*6.3,y0+3.75+rand()*2.95,5.24,.65+rand()*1.45,.4+rand()*.9,.07);
    // East barracks north seaward wall (+Z) & east flank (-X)
    for(let i=0;i<46;i++){
      const x=-10.6+rand()*12.1, y=y0+.5+rand()*6.1;
      if(y>y0+4.6 && x<-5.0)continue;
      if(abs(y-(y0+2.05))<.85 || abs(y-(y0+5.3))<.85)continue;
      f.box(camoTones[i%4],x,y,-3.56,.65+rand()*1.5,.38+rand()*.88,.07);
    }
    for(let i=0;i<18;i++)
      f.box(camoTones[i%4],-11.24,y0+.5+rand()*3.6,-10.8+rand()*6.8,.07,.45+rand()*.9,.65+rand()*1.4);
    // Stairwell penthouse tower camo blotches
    for(let i=0;i<16;i++){
      const side=i%2;
      if(side)f.box(camoTones[i%4],7.58,y0+7.2+rand()*2.4,-9.0+rand()*3.0,.07,.45+rand()*.7,.55+rand()*.9);
      else f.box(camoTones[i%4],3.9+rand()*3.3,y0+7.2+rand()*2.4,-5.66,.55+rand()*.9,.45+rand()*.7,.07);
    }
  }

  // Curved asphalt coastal road connecting the dike road to the Aozijiao outpost apron.
  ribbon([[-184,edge(-184)-29],[-217,37],[-245,71],[-286,93],[-301,94]],5.4,0x666866);
  // Surfer vans parked near the beach entrance Y-junction and dike pullouts (a couple with surfboards).
  const vans=[[-129,0xd7d5c8,0],[-112,0x7e8786,1],[-34,0xe5e3d8,1],[-16,0x4c626d,1],[-5,0xd4d2c7,0],[11,0x8b918d,1],[62,0xdedcd1,0]];
  for(const [x,col,board] of vans){
    const z=edge(x)-25.5,y=height(x,25.5);
    box(col,x,y+.74,z,4.7,1.05,1.93);
    box(glass,x,y+1.47,z,3.86,.81,1.86);
    box(0xc7c9c6,x,y+1.94,z,3.96,.15,1.92);
    if(board)add('oval',x%2?0x26b2b8:0xf0973a,x,y+2.14,z,1.45,.08,.32);
    for(const dx of [-1.47,1.47])add('pole',0x242421,x+dx,y+.34,z,.69,2.04,.69,PI/2);
  }
}
