import {houlongArms,songbaiArms,feicuiArms,wushiArms} from './scattering.js?v=spots1';
// Detailed procedural coastal landmarks & buildings generalised from Google Maps
// satellite, 3D oblique, and Street View observations (2024-2026) for:
// Houlong Waipu, Songbai Harbor, Shimen Wedding Plaza, Green Bay (Feicuiwan),
// and Wushi Harbor (Toucheng).
const {sin,cos,atan2,hypot,PI,abs,min,max}=Math;

function makeTools({box,rock,add,edge,height,rand}){
  const basalt=[0x4d4f4c,0x5e605d,0x73726c,0x636059,0x6d6e68];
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
      oval:(c,x,y,z,w,h,l,rx=0,ry=0,rz=0)=>put('oval',c,x,y,z,w,h,l,rx,ry,rz,'YXZ'),
      rock:(c,x,y,z,w,h,l,rx=0,ry=0,rz=0)=>put('rock',c,x,y,z,w,h,l,rx,ry,rz,'YXZ')
    };
  }
  function ribbon(points,width,color,yOffset=-.12,fixedY=null){
    for(let i=1;i<points.length;i++){
      const [x,z]=points[i-1],[X,Z]=points[i],a=atan2(Z-z,X-x);
      const len=hypot(X-x,Z-z),n=max(1,Math.ceil(len/4));
      for(let j=0;j<n;j++){
        const u=(j+.5)/n,cx=x+(X-x)*u,cz=z+(Z-z)*u;
        const y=fixedY??height(cx,edge(cx)-cz);
        box(color,cx,y+yOffset,cz,len/n+.5,.48,width,0,-a);
      }
    }
  }
  // Armored breakwater with concrete deck, wave parapet, and tetrapod flanks.
  function breakwater(x,z,X,Z,halfW,crest,{deck=0xa49e93,armorSide=0,parapet=false,beacon=null}={}){
    const len=hypot(X-x,Z-z),a=atan2(Z-z,X-x),w=halfW*2;
    const pt=(t,b)=>[x+(X-x)*t-b*sin(a),z+(Z-z)*t+b*cos(a)];
    const step=max(4,min(8,len/18));
    for(let d=0;d<len;d+=step){
      const seg=min(step+.6,len-d+.6),t=(d+step*.5)/len,[cx,cz]=pt(min(1,t),0);
      box(0x76756f,cx,crest/2-2.2,cz,seg,crest+4.4,w*.76,0,-a);
      box(deck,cx,crest+.08,cz,seg,.22,w*.66,0,-a);
      if(parapet)box(0x9a9890,cx,crest+.95,cz+(w*.29)*cos(a),seg,1.6,.55,0,-a);
    }
    const sides=armorSide===0?[-1,1]:[armorSide];
    for(const side of sides){
      for(let d=0;d<len;d+=4.2){
        for(let j=0;j<2;j++){
          const [cx,cz]=pt((d+rand()*2)/len,side*(w*.42+j*2.4+rand()*1.1));
          const r=1.15+rand()*.75,cy=crest-.9-j*1.2+rand()*.4;
          for(let k=0;k<3;k++){
            const b=d+k*2.09+rand();
            add('arm',basalt[(Math.floor(d)+k)%5],cx-.6*cos(b),cy+.4,cz+.6*sin(b),r,r*1.75,r,0,b,k?1.8:0);
          }
        }
      }
    }
    // Rounded tetrapod bulb at breakwater tip.
    for(let i=0;i<18;i++){
      const ang=i*2.4,dist=rand()*(w*.45+4.5);
      rock(basalt[i%5],X+sin(ang)*dist,crest-.5-max(0,dist-w*.3)*.55,Z+cos(ang)*dist,1.8,1.35,1.7,rand(),ang);
    }
    if(beacon){
      add('round',0xdeded8,X,crest+1.1,Z,3.4,2.2,3.4);
      add('pole',beacon,X,crest+5.4,Z,1.25,7.4,1.25);
      add('round',0xf4f4ec,X,crest+9.4,Z,1.8,1.2,1.8);
    }
  }
  function boat(x,z,a,len=9,hull=0xedf0ee,stripe=0x2c638c,y=0){
    const f=frame(x,z,a);
    f.box(hull,0,y+.45,0,len*.28,1.0,len);
    f.box(stripe,0,y+.78,0,len*.29,.22,len*.95);
    f.box(0xf4f4f0,0,y+1.45,-len*.12,len*.22,1.15,len*.34);
    f.box(0x283842,0,y+1.58,len*.04,len*.2,.55,.12);
    f.pole(0x9ea4a6,0,y+2.65,-len*.12,.09,1.8,.09);
  }
  function temple(x,z,a,w=14,l=11,h=5.2,roofCol=0xc64e27,wallCol=0xdfd4bc,yOverride=null){
    const y=yOverride??height(x,edge(x)-z),f=frame(x,z,a);
    f.box(0xcbc4b5,0,y+.12,l*.55,w+6,.24,l*.9);
    f.box(wallCol,0,y+h/2,0,w,h,l);
    f.box(0xa62d22,0,y+h*.42,l/2+.08,w*.42,h*.72,.16);
    for(const s of [-1,1])f.pole(0xa82e24,s*(w/2-.4),y+h/2,l/2+.15,.34,h,.34);
    f.gable(roofCol,0,y+h+1.3,0,w+.8,2.6,l+.8);
    for(const s of [-1,1])f.box(roofCol,0,y+h+1.35,s*(l*.28+.3),w+2.6,.34,l*.64,s*.46);
    f.box(0xe2ad38,0,y+h+2.7,0,w+3.2,.42,.48);
    for(const s of [-1,1])f.box(0xe2ad38,s*(w/2+1.8),y+h+3.2,0,1.25,.42,.38,0,0,s*.45);
    f.round(0xb53928,w/2+2.4,y+1.4,l*.6,1.4,2.8,1.4);
  }
  function building(x,z,a,w,l,floors,wall=0xd9d4c7,roof=0x8d928f,yOverride=null){
    const y=yOverride??height(x,edge(x)-z),h=floors*3.3,f=frame(x,z,a);
    f.box(wall,0,y+h/2-.35,0,w,h+.7,l);
    f.box(roof,0,y+h+.12,0,w+.6,.28,l+.6);
    const cols=max(2,Math.round(w/3.2));
    for(let lv=0;lv<floors;lv++){
      const fy=y+lv*3.3+1.85;
      for(let c=0;c<cols;c++){
        const wx=(c/(cols-1)-.5)*(w-2.6);
        f.box(0x28363d,wx,fy,l/2+.06,1.65,1.35,.12);
      }
    }
    if(floors>=2)f.round(0xc4ccce,w*.28,y+h+1.1,-l*.22,1.2,1.6,1.2);
  }
  function palm(x,y,z,h=6.5,lean=.18){
    add('pole',0x765e46,x,y+h*.48,z,.38,h,.38,0,0,lean);
    const tx=x-sin(lean)*h*.46,ty=y+h*.95;
    for(let k=0;k<7;k++){
      const a=k*2*PI/7;
      add('oval',k%2?0x3f6e33:0x53823b,tx+1.45*sin(a),ty+.2,z+1.45*cos(a),.42,.18,2.1,.28,a,0,'YXZ');
    }
  }
  return {frame,ribbon,breakwater,boat,temple,building,palm};
}

// ---------------------------------------------------------------------------
// 1. 後龍外埔漁港 (Houlong Waipu Fishing Harbor, 24.6482 N 120.7701 E)
// ---------------------------------------------------------------------------
export function buildHoulong(ctx){
  const {box,rock,add,edge,height,rand}=ctx;
  const {frame,ribbon,breakwater,boat,temple,building}=makeTools(ctx);

  // Breakwaters sharing exact endpoints with scattering.js.
  // South Y-fork breakwater (terracotta promenade on main stem + outer NW arm + inner NNE stub).
  breakwater(...houlongArms[0],{deck:0xa9624c,armorSide:1});
  breakwater(...houlongArms[1],{deck:0x9b9890,armorSide:1});
  breakwater(...houlongArms[2],{deck:0x9b9890,armorSide:0,beacon:0x328a56});
  // Long 580 m dog-leg North Breakwater with red lighthouse beacon at tip.
  breakwater(...houlongArms[3],{deck:0x9c988f,armorSide:-1});
  breakwater(...houlongArms[4],{deck:0x9c988f,armorSide:-1,beacon:0xc4352a});
  // Central dividing pier jutting NW between outer silted basin and inner boat basin.
  breakwater(-340,-27,-363,98,9,3.5,{deck:0x9f9b92,armorSide:0});
  // Slatted promenade railing posts along the south breakwater scenic walkway.
  for(let t=.05;t<=.95;t+=.06){
    const px=-173+(-293+173)*t,pz=-78+(161+78)*t;
    box(0xd6cfc2,px+4.6,4.2,pz-2.3,.32,1.25,.32);
    box(0x6e4e37,px+4.6,4.35,pz-2.3,.18,.14,13.5,0,-.46);
  }
  // Red herringbone brick harbor quay apron along inner boat basin.
  box(0x9f5946,-285,3.7,-96,245,1.2,72,0,-.12);
  box(0x98958e,-475,3.6,-115,135,1.0,65,0,-.12);
  // Moored white/blue fishing boats inside inner harbor basin + vertical mooring poles.
  const boats=[[-260,-32],[-290,-22],[-318,-10],[-275,18],[-305,34],[-332,48],[-255,58],[-288,82],[-316,96],[-420,12],[-455,35]];
  boats.forEach(([bx,bz],i)=>{
    boat(bx,bz,.45+(i%3)*.12,10+i%3*1.5,0xedf0ee,i%2?0x2b628a:0x327a66);
    add('pole',0xe6e7e2,bx+4,2.8,bz-2,.14,5.6,.14);
  });

  // ICONIC: 外埔漁港觀光魚市 / 漁夫市集 (~60x14m 3F, sweeping curved wave cantilevered roof + solar steel canopy).
  {
    const f=frame(-212,-76,.35),y=4.2;
    f.box(0xc9b89c,0,y+5.2,0,58,10.2,13.5);
    // Warm ochre/tan mosaic & gray washed-stone geometric facade bands + open ground colonnade.
    for(let i=-24;i<=24;i+=8){
      f.box(i%16?0x9b9991:0xc7925b,i,y+5.4,6.85,6.4,5.6,.18);
      f.box(0x28363e,i,y+5.6,6.96,4.8,2.2,.12);
      f.box(0x6e4f38,i,y+4.1,7.3,6.8,1.0,.14);
      f.pole(0xbfb9ac,i,y+1.8,6.6,.55,3.6,.55);
    }
    // Sweeping wave-shaped curved cantilevered roof fascia + dark-gray solar steel canopy above.
    for(let i=0;i<15;i++){
      const u=i/14,wx=(u-.5)*62,wave=1.65*sin(u*PI*2.4);
      f.box(0xd9cdb9,wx,y+10.7+wave,1.2,4.5,.75,18.2,-.12);
      f.box(0x3a434a,wx,y+11.55+wave,.2,4.3,.22,14.5,-.16);
    }
    // Cylindrical stair bay & 3 tall painted accent columns at SW corner.
    f.round(0xcfc8ba,-30,y+5.8,3.2,5.6,11.6,5.6);
    for(const cx of [-29,-27,-25])f.pole(0xb86f4c,cx,y+6.2,8.4,.45,12.2,.45);
  }
  // Blue-tile Harbor Annex NE of fish market.
  building(-263,-91,.35,14,12,2,0x678399,0x7c807e,4.2);
  // 海巡署 外埔安檢所 (L/U-shaped 2F dusty terracotta/rose-brown tile + crisp off-white pilasters).
  {
    const f=frame(-189,-141,.35),y=4.3;
    f.box(0xa67364,0,y+3.8,0,26,7.6,11);
    f.box(0xa67364,-9,y+3.8,8.5,8,7.6,8.5);
    for(let wx=-12;wx<=12;wx+=4)f.box(0xeae6dc,wx,y+3.8,5.58,.48,7.6,.18);
    f.box(0xeae6dc,0,y+3.9,5.58,26.2,.45,.18);
    f.gable(0x52575a,0,y+8.4,0,26.5,1.8,11.5);
    for(const s of [-1,1])f.box(0x4b5054,0,y+8.45,s*3.1,27.2,.24,6.4,s*.32);
    f.box(0x9a978f,0,y+.75,14.5,30,1.5,.4);
  }
  // 南龍區漁會本部 (3F red-brick & off-white framed institutional building + stair tower).
  {
    const f=frame(-358,-15,.35),y=4.2;
    f.box(0xb25f4d,0,y+5.2,0,30,10.4,14);
    for(let i=-12;i<=12;i+=4)f.box(0xe5e0d4,i,y+5.2,7.1,.42,10.4,.16);
    for(const ly of [3.5,6.9,10.3])f.box(0xe5e0d4,0,y+ly,7.1,30.2,.45,.18);
    f.box(0x9c4d3e,-11,y+6.8,7.4,5.2,13.4,2.8);
    f.box(0x3f474e,0,y+10.9,0,31,.45,15,.08);
  }
  // Harbor Plaza props: 外埔漁港 granite stele + two leaping stone dolphins + Mazu statue + octagonal gazebo.
  {
    const f=frame(-320,-77,.35),y=4.2;
    f.box(0x888b8d,0,y+1.8,0,4.8,3.6,.75);
    for(const dx of [-1.2,1.2])f.oval(0x9aa0a2,dx,y+2.5,3.4,.55,.85,1.9,.45);
    f.box(0xe4e3dc,0,y+.45,3.4,4.2,.8,2.2);
    f.box(0xd4d2c9,12,y+1.4,1,2.2,2.8,2.2);
    f.oval(0xedece6,12,y+3.8,1,.9,1.8,.85);
    // Octagonal dark-red-roofed viewing gazebo.
    f.round(0x8b3329,-22,y+4.4,-6,6.8,1.3,6.8);
    for(let k=0;k<6;k++)f.pole(0x6e4a34,-22+2.6*sin(k*PI/3),y+2.0,-6+2.6*cos(k*PI/3),.22,4.0,.22);
  }
  // Three traditional coastal temples (尊聖宮 / 外埔合興宮 / 海埔明月宮).
  temple(-493,-95,.3,18,13,6.2,0xd45b28,0xe2d7be);
  temple(-594,-185,.35,22,15,7.0,0xd66425,0xe5dac2);
  temple(-238,-194,.3,16,12,5.6,0xc44825,0xded4bc);
  // 外埔 / 海埔 coastal seafood row & dense 2-4F townhouses behind harbor.
  const tones=[0xd9d2c3,0xc7beb0,0xb99a86,0xe0dbd0,0xc9c8c0];
  const roofs=[0x6d8e77,0x8c503e,0x5f7b8c,0x929694];
  for(let row=0;row<3;row++){
    for(let i=0;i<11;i++){
      const bx=-155-i*38+row*12,bz=-168-row*34-(i%2)*8;
      if(abs(bx+189)<22 && abs(bz+141)<22)continue;
      if(abs(bx+238)<18 && abs(bz+194)<18)continue;
      building(bx,bz,.34,14+i%3*4,11+row*2,2+(i+row)%3,tones[(i+row)%5],roofs[(i+row)%4]);
    }
  }
  // South seawall promenade & north beach wooden sand-trapping fences (定沙籬).
  ribbon([[-173,-78],[-120,-38],[0,-36],[160,-22],[320,8],[540,36]],4.5,0x9a978e);
  for(let gx=-920;gx<=-610;gx+=32){
    for(let gz=-48;gz<=-16;gz+=16){
      const y=height(gx,edge(gx)-gz);
      box(0x8a7558,gx,y+.55,gz,28,.95,.18);
      box(0x8a7558,gx,y+.55,gz,.18,.95,14);
    }
  }
}

// ---------------------------------------------------------------------------
// 2. 松柏漁港 (Songbai Fishing Harbor, Dajia, 24.4318 N 120.6179 E)
// ---------------------------------------------------------------------------
export function buildSongbai(ctx){
  const {box,rock,add,edge,height,rand}=ctx;
  const {frame,ribbon,breakwater,boat,temple,building}=makeTools(ctx);

  // Dramatic 500 m dog-leg North Breakwater out to 松柏漁港燈塔 + South/Middle Pier + South Groin.
  breakwater(...songbaiArms[0],{deck:0xa19c93,armorSide:-1});
  breakwater(...songbaiArms[1],{deck:0xa19c93,armorSide:-1,beacon:0xc4352a});
  breakwater(...songbaiArms[2],{deck:0x9e9a91,armorSide:1,beacon:0x328a56});
  breakwater(...songbaiArms[3],{deck:0x969289,armorSide:0});
  // Circular concrete caisson pad sticking off the SW side of the South Pier supporting Wind Turbine P1!
  add('round',0x8d8d86,465,1.4,226,18,5.2,18);
  add('round',0xa3a29a,465,4.05,226,16.5,.25,16.5);
  box(0x95948c,448,3.6,218,34,1.2,7,0,-.45);

  // Reclaimed fish-market harbor quay apron, boat slipway & moored bamboo rafts (膠筏).
  box(0x9e9b92,282,3.7,48,145,1.2,185,0,-.32);
  box(0x8d8b83,441,1.6,-74,26,.6,28,.16,-.32,0,'YXZ');
  for(let i=0;i<14;i++){
    const bx=355+(i%4)*24,bz=-60+Math.floor(i/4)*36;
    boat(bx,bz,-.35,7.5,0xe8ecea,i%2?0x2e6d94:0xd18a32);
  }

  // ICONIC: 松柏漁港生鮮魚貨直銷中心 (松柏漁港生鱻市集 — sleek modern silver/slate single-slope prism).
  {
    const f=frame(326,21,-.65),y=4.2;
    // Curved paved parking plaza wrapping oval green lawn island on SE side.
    f.box(0x787b7d,0,y+.08,-38,86,.22,52);
    f.round(0x4c733d,0,y+.24,-38,44,.22,22);
    // Main double-height 2F sleek modern fish market hall (~60x22m, ~9.5m tall) + solid plinth.
    f.box(0x7c7d78,0,y-1.8,0,61,3.6,23);
    f.box(0x8f9290,0,y+2.2,0,60,4.4,22);
    // Tall aluminum-framed clear glass storefronts between rough gray washed-stone piers.
    for(let wx=-26;wx<=26;wx+=5.2){
      f.box(0x9d9c95,wx,y+2.2,11.1,.85,4.4,.35);
      f.box(0x2d434e,wx+2.6,y+2.1,11.05,4.2,3.5,.16);
    }
    // Upper floor dark tinted glazing + rhythmic white-framed horizontal awning/louver windows.
    f.box(0x3a4248,0,y+6.2,0,60,3.8,22);
    for(let wx=-27;wx<=27;wx+=4.5){
      f.box(0x525a60,wx,y+6.2,11.12,.28,3.8,.22);
      f.box(0xe6e8e6,wx+2.25,y+6.6,11.14,3.7,1.4,.12);
      f.box(0x293b44,wx+2.25,y+6.6,11.18,3.3,1.05,.08);
      f.box(0xe6e8e6,wx+2.25,y+6.6,-11.14,3.7,1.4,.12);
    }
    // Smooth light-silver/slate-gray standing-seam cantilevered single-slope shed roof + charcoal fascia.
    f.wedge(0x50565c,0,y+9.2,0,60.2,2.2,22);
    f.box(0xc7ccce,0,y+9.35,0,64.5,.34,26.8,.10);
    f.box(0x3d4348,0,y+8.2,13.1,64.6,.58,.32);
    f.box(0x3d4348,0,y+10.5,-13.1,64.6,.58,.32);
    // NW waterside annex (~35x18m) with solid concrete quay plinth.
    f.box(0x7c7d78,-16,y-1.8,36,35,3.6,18);
    f.box(0xa4a6a2,-16,y+3.2,36,34,6.4,17);
    f.box(0xbfc5c7,-16,y+6.7,36,36,.32,19,.08);
    f.box(0x2d434e,-16,y+4.4,44.6,28,2.2,.14);
  }
  // Coast Guard / Fishery Assoc & harbor gear sheds along Shunfan Rd.
  building(417,-75,-.32,20,13,2,0xdedbd2,0x646b70,4.2);
  building(395,-98,-.32,16,11,2,0xd2cfc6,0x7d8485,4.2);
  building(435,-112,-.32,18,9,1,0xc4c1b8,0x8c5947,4.2);
  // 船頭埔月海仙師祠 peeking over the north seawall + 61 surf + rural coastal farmhouses.
  temple(-163,-94,-.15,12,10,4.8,0xc95228,0xe6d6a8);
  building(54,-124,-.15,14,10,2,0xd9d4c6,0x5f8591);
  for(let i=0;i<9;i++)building(-320+i*110,-190-(i%3)*48,-.12,13+i%3*3,10,2+i%2,i%2?0xdcd6c8:0xc8c3b7,i%3?0x7b8c7e:0x8c5542);
  // North seawall road (船頭埔號海堤 / 順帆路) + distant Highway 61 viaduct far inland.
  ribbon([[-900,-42],[-580,-36],[-280,-32],[0,-30],[160,-28],[220,-52],[380,-115],[580,-95],[950,-65]],5.2,0x8a8984);
  for(let vx=-900;vx<=1100;vx+=55){
    const vz=-850,vy=height(vx,edge(vx)-vz);
    box(0x9a9992,vx,vy+8.5,vz,56,2.2,18);
    box(0x84847e,vx,vy+4.2,vz,3.2,8.6,6.5);
  }
  // Parked surfer vans behind north surf beach.
  for(const sx of [-95,-42,-12,28,74]){
    const sz=edge(sx)-32,sy=height(sx,32);
    box(sx%2?0xe2e0d6:0x6e7b80,sx,sy+.75,sz,4.6,1.05,1.9);
    box(0x30424c,sx,sy+1.45,sz,3.8,.78,1.82);
  }
}

// ---------------------------------------------------------------------------
// 3. 石門婚紗廣場 (Shimen Wedding Plaza, 25.28783 N 121.53118 E, seawall at z=-24)
// ---------------------------------------------------------------------------
export function buildShimen(ctx){
  const {box,rock,add,edge,height,rand}=ctx;
  const {frame,ribbon,breakwater,temple,building,palm}=makeTools(ctx);
  const white=0xf4f5f2,blue=0x2368b0,skyBlue=0x5ca4d6,stone=0x6b6761,wood=0x8f6743;

  // Jagged dark volcanic andesite reef ledges & tidepools along the intertidal shelf.
  const reefTones=[0x2e3134,0x3c3f42,0x4a4c4e,0x25282b];
  for(let i=0;i<520;i++){
    const rx=(rand()-.5)*680,rd=-28+rand()*46;
    const rz=edge(rx)-rd,ry=height(rx,rd);
    const rw=1.4+rand()*4.5,rh=.25+rand()*.95,rl=1.2+rand()*3.8;
    rock(reefTones[i%4],rx,ry+.1,rz,rw,rh,rl,rand()*.15,rand()*PI);
  }
  // Elevated concrete seawall + tetrapod toe armor along the plaza & highway edge.
  const wallPts=[];
  for(let wx=-240;wx<=220;wx+=12)wallPts.push([wx,edge(wx)-20]);
  ribbon(wallPts,2.8,0x828480,2.2,2.5);
  for(let wx=-220;wx<=180;wx+=7.5){
    const wz=edge(wx)-15,wy=height(wx,15)+.6;
    for(let k=0;k<3;k++)
      add('arm',k%2?0x7b7d79:0x666865,wx+k*.8,wy+.5,wz+k*.4,1.1,1.9,1.1,0,wx+k*2.1,k?1.85:0);
  }

  // ICONIC: 石門婚紗廣場 Mediterranean Terrace (SW -> NE along ~75x25m crescent terrace at z ~ -24).
  {
    const a=.36,f=frame(-6,-23,a),y=4.85;
    // Paved flagstone plaza slab + continuous 1.0 m pure white stucco seaward parapet wall + hedges.
    f.box(0xbeb7a9,0,y-.1,0,78,.5,21);
    f.box(white,0,y+.55,9.8,76,1.1,.38);
    for(let hx=-36;hx<=36;hx+=3.2)f.rock(0x3a6232,hx,y+.65,8.7,1.2,.78,.9);

    // Helper: pure white Mediterranean semicircular arch with optional rustic volcanic stone piers.
    function medArch(ax,az,aw,ah,thick=.55,ry=0,stoneBase=true,blueTrim=false){
      const af=frame(-6+ax*cos(a)+az*sin(a),-23-ax*sin(a)+az*cos(a),a+ry);
      const pw=.46;
      for(const s of [-1,1]){
        if(stoneBase){
          af.box(stone,s*(aw/2-pw/2),y+.65,0,pw+.06,1.3,thick+.06);
          af.box(white,s*(aw/2-pw/2),y+1.3+(ah-1.3)/2,0,pw,ah-1.3,thick);
        }else af.box(white,s*(aw/2-pw/2),y+ah/2,0,pw,ah,thick);
      }
      // Arch spandrel top + stepped curve segments.
      af.box(white,0,y+ah-.24,0,aw,.48,thick);
      for(const s of [-1,1])af.box(white,s*(aw*.28),y+ah-.56,0,aw*.32,.46,thick,0,0,s*.48);
      if(blueTrim)af.box(blue,0,y+ah+.08,0,aw+.12,.16,thick+.08);
    }

    // 1. SW Entrance Gateway (+22..+26): white portal crowned with royal-blue scalloped wave pediment + plaque.
    medArch(23,2.5,3.6,3.5,.55,0,false,false);
    f.box(blue,23,y+3.82,2.5,3.8,.55,.26);
    for(const sx of [-1.2,0,1.2])f.put('round',blue,23+sx,y+4.15,2.5,1.1,.28,1.1,PI/2);
    f.box(white,27.5,y+.9,2.5,5.5,1.8,.42);
    f.oval(0x1b4275,27.5,y+1.15,2.78,1.1,.55,.12);

    // 2. Wooden Viewing Deck & 4 pairs of tall white curved tubular-steel Gothic-sail arches (+12..+21).
    f.box(wood,16.5,y+.16,4.5,12,.22,8.5);
    for(let k=0;k<4;k++){
      const gx=11.5+k*3.2;
      for(const s of [-1,1]){
        f.pole(white,gx,y+2.5,4.5+s*3.2,.16,5.0,.16,s*.22);
        f.pole(white,gx,y+5.15,4.5+s*1.25,.14,3.4,.14,s*.78);
      }
    }
    for(const pz of [2.4,6.6])f.box(white,16.5,y+4.6,pz,11,.12,.12);

    // 3. Roadside Parking Pullout & 6 Windswept Coastal Palm Trees + blue-trimmed Santorini niches (-2..+10).
    f.box(0x6e7173,3,y+.05,-5.5,18,.18,7.5);
    for(let p=0;p<6;p++)palm(-6+(p*3.1-5)*cos(a)+2*sin(a),y,-23-(p*3.1-5)*sin(a)+2*cos(a),6.4,.22);
    f.box(white,4,y+1.1,5.2,9,2.2,.45);
    for(const nx of [1.5,4,6.5])f.box(blue,nx,y+1.15,5.48,1.3,1.2,.14);

    // 4. Curved White Colonnade of 5 Freestanding Arches with rustic stone lower piers (-18..-3).
    for(let k=0;k<5;k++){
      const u=k/4,ax=-3.5-u*13.5,az=5.4+sin(u*PI)*2.4;
      medArch(ax,az,2.7,3.25,.52,.18*(u-.5),true,false);
    }

    // 5. ICONIC White Bell Wall (鐘樓, at x=-24): 3 small arches + Greek columns + tall arch + golden bell cutout!
    const bx=-24,bz=4.5;
    f.box(stone,bx-3.2,y+.65,bz,.65,1.3,.62);
    f.box(white,bx-3.2,y+2.25,bz,.6,1.9,.58);
    for(const cx of [-1.2,.8]){
      f.pole(white,bx+cx,y+1.45,bz,.34,2.9,.34);
      f.box(white,bx+cx,y+.25,bz,.58,.5,.58);
      f.box(white,bx+cx,y+2.75,bz,.54,.24,.54);
    }
    f.box(stone,bx+2.9,y+.65,bz,.65,1.3,.62);
    f.box(white,bx+2.9,y+2.25,bz,.6,1.9,.58);
    f.box(white,bx-.15,y+2.95,bz,6.8,.62,.58);
    // Tall full-height walk-through arch on the NE side of the bell wall.
    medArch(bx-4.9,bz,2.4,3.15,.56,0,true,false);
    // Stepped semicircular white bell gable + golden-ochre bell cutout inside spoked arch!
    f.box(white,bx-.2,y+3.85,bz,2.6,1.4,.52);
    f.put('round',white,bx-.2,y+4.45,bz,2.4,.52,2.4,PI/2);
    f.box(0x28363e,bx-.2,y+3.85,bz+.28,1.15,1.1,.1);
    f.put('round',0xd49a2a,bx-.2,y+3.82,bz+.34,.75,.18,.85,PI/2);
    f.box(0xd49a2a,bx-.2,y+4.4,bz+.34,.18,.38,.18);

    // 6. NE End Twin-Horn Photo Arch & White-and-Blue Santorini Bus Shelter (-36..-30).
    medArch(-31,5.2,2.8,2.9,.45,.25,false,true);
    f.box(white,-36.5,y+1.5,-4.5,5.2,3.0,2.6);
    f.box(blue,-36.5,y+3.12,-4.5,5.6,.34,3.0);
    f.box(0x2c4252,-36.5,y+1.5,-3.16,4.2,2.1,.12);
  }

  // 4-lane divided Provincial Highway 2 (台2線) with grass median & double-arm silver streetlights.
  const hwyPts=[];
  for(let hx=-260;hx<=260;hx+=20)hwyPts.push([hx,edge(hx)-42]);
  ribbon(hwyPts,18.5,0x585b5e,-.12,4.92);
  ribbon(hwyPts,1.4,0x496838,.18,4.92);
  for(let hx=-200;hx<=200;hx+=36){
    const hz=edge(hx)-42;
    add('pole',0xbfc5c7,hx,9.2,hz,.16,8.6,.16);
    box(0xc7cdcf,hx,13.4,hz,.14,.14,3.6);
  }

  // South-side highway buildings directly opposite the plaza (backed by steep green hills!).
  // 1. Small bright orange-yellow curved-roof 福德祠 temple.
  temple(-9,-55,.35,7.5,6.2,3.5,0xe08d22,0xe3d6b8,5.0);
  // 2. 劉家肉粽富基店 (2F commercial building + unmistakable ~9 m crimson-red vertical corner pylon sign!).
  {
    const f=frame(3,-58,.35),y=5.0;
    f.box(0xd2cfc7,0,y+4.1,0,22,8.2,13.5);
    f.box(0x293b45,0,y+5.4,6.85,19.5,2.4,.16);
    f.box(0x3a3f44,0,y+2.6,7.8,22.4,.28,2.4,.18);
    f.box(0xb53028,-11.8,y+4.6,7.4,1.35,9.2,.65);
    f.box(0xf4e3b2,-11.8,y+5.1,7.78,.72,6.8,.08);
  }
  // 3. pizzaOlmo (2F rustic bakery/cafe with dark wood slat fence & sloped sky-blue metal mansard awning).
  {
    const f=frame(42,-61,.35),y=5.0;
    f.box(0xd8cfc0,0,y+3.8,0,34,7.6,15);
    f.box(skyBlue,0,y+4.6,8.4,34.8,.32,3.2,.45);
    f.box(0x5c432e,0,y+.85,10.2,34,1.7,.28);
    for(let wx=-13;wx<=13;wx+=4.4)f.box(0x293942,wx,y+5.6,7.6,2.8,1.8,.14);
  }
  // 4. 雲仙小館 & 半島海悅渡假會館 (3-4F modern white/red-brick sea-facing resort).
  {
    const f=frame(85,-69,.32),y=5.0;
    f.box(0xededeb,0,y+6.6,0,28,13.2,15);
    f.box(0xa6503c,-10,y+6.6,7.58,6.5,13.2,.18);
    for(let lv=0;lv<4;lv++){
      f.box(0x2c404a,3,y+lv*3.2+1.8,7.58,18,2.1,.14);
      f.box(0xe2e4e2,3,y+lv*3.2+.65,8.2,19,.35,1.5);
    }
  }
  // 5. 崁仔腳路 hillside village cluster east of the intersection.
  for(let i=0;i<7;i++)
    building(-72-i*21,-58-(i%2)*14,.3,14,11,2+i%3,i%2?0xd6d0c4:0xc3beb2,i%3?0x7b8386:0x8c5642,5.0);

  // Regional Right-Horizon Landmarks: 富基漁港 (~500m NE) & 富貴角 Peninsula Radar Dome + Octagonal Lighthouse!
  breakwater(-430,190,-525,310,7,3.6,{deck:0x96938b,armorSide:0,beacon:0xc4352a});
  for(let i=0;i<6;i++)building(-465-i*16,175+i*12,.3,13,10,2,0xe2ddd2,[0xbd422d,0x3470a8,0xd49a2a][i%3]);
  // 富貴角 white golf-ball radar dome & iconic black-and-white striped octagonal lighthouse.
  {
    const ry=height(-920,edge(-920)-755);
    add('round',0xd8dad6,-915,ry+6,745,14,12,14);
    add('oval',0xf2f4f2,-915,ry+18,745,9.5,9.5,9.5);
    const ly=height(-965,edge(-965)-805);
    for(let b=0;b<6;b++)add('pole',b%2?0x222528:0xf2f3ee,-965,ly+1.2+b*2.4,805,3.4-b*.18,2.4,3.4-b*.18);
    add('round',0x222528,-965,ly+16.5,805,2.4,1.8,2.4);
  }
}

// ---------------------------------------------------------------------------
// 4. 翡翠灣 (Green Bay / Feicuiwan, Wanli, 25.1865 N 121.6868 E)
// ---------------------------------------------------------------------------
export function buildFeicui(ctx){
  const {box,rock,add,edge,height,rand}=ctx;
  const {frame,ribbon,breakwater,boat,building,palm}=makeTools(ctx);

  // Coastal seawall & paved beachfront promenade (海景路 / 日光路 / 臨海路).
  const prom=[];
  for(let px=-620;px<=560;px+=25)prom.push([px,edge(px)-48]);
  ribbon(prom,5.5,0xa8a399);
  const hwy=[];
  for(let px=-740;px<=640;px+=35)hwy.push([px,edge(px)-150]);
  ribbon(hwy,14,0x616466);

  // 1. ICONIC DOMINANT LANDMARK: 福泰翡翠灣渡假飯店 (18F ~58 m S-curved salmon-terracotta twin-wing tower!).
  {
    const f=frame(327,-108,.18),y=height(327,edge(327)+108);
    const salmon=0xd19d7d,cream=0xede6dc,mansard=0x8c513e,glass=0x2a3b45;
    // Low 2-3F ocean-facing podium + deep foundation skirt & palm-lined plaza.
    f.box(0x9a978f,0,y-2.5,6,130,5.2,40);
    f.box(cream,0,y+4.2,10,126,8.4,36);
    for(let px=-55;px<=55;px+=11)palm(327+px*cos(.18)+28*sin(.18),y,-108-px*sin(.18)+28*cos(.18),7.2,.1);
    // Stepped S-curved twin-wing 18F high-rise silhouette (5 staggered angled segments).
    const segs=[[-46,2,28,46,-.18],[-22,-4,28,55,.08],[0,-2,28,60,0],[22,4,28,56,-.12],[46,-1,28,48,.16]];
    for(const [sx,sz,sw,sh,sa] of segs){
      f.box(salmon,sx,y+sh/2,sz,sw,sh,21,0,sa);
      // Crisp vertical cream-white pilaster ribs & dark recessed balcony glass ribbons.
      for(let rx=-sw/2+2;rx<=sw/2-2;rx+=4.8)
        f.box(cream,sx+rx*cos(sa),y+sh/2,sz-rx*sin(sa)+10.6,.65,sh,.45,0,sa);
      for(let lv=2;lv<Math.floor(sh/3.2);lv++)
        f.box(glass,sx,y+lv*3.2+1.4,sz+10.55,sw-2.4,1.65,.18,0,sa);
      // Terracotta-brown postmodern mansard roof cap & turret pavilion.
      f.box(mansard,sx,y+sh+1.4,sz,sw+1.2,2.8,22.2,0,sa);
      f.box(cream,sx,y+sh+3.6,sz,sw*.48,2.2,11,0,sa);
    }
  }

  // 2. 群策翡翠灣溫泉飯店 (12F ~39 m crisp pure-white V/L-shaped horizontal-ribbon high-rise).
  {
    const f=frame(559,36,.38),y=height(559,edge(559)-36);
    // Main wing (75x18m) + angled side wing (55x18m) + 2F warm-wood/glass lobby podium + plinth.
    f.box(0x9a978f,0,y-2.2,4,80,4.5,30);
    f.box(0x8c6d4d,0,y+3.2,8,52,6.4,24);
    for(const [wx,wz,ww,wa] of [[0,0,75,0],[-34,-26,54,-.62]]){
      f.box(0xf2f3f5,wx,y+19.5,wz,ww,39,18,0,wa);
      for(let lv=1;lv<12;lv++){
        const fy=y+lv*3.15+1.4;
        f.box(0x2b3640,wx,fy,wz+9.08,ww-1.8,1.5,.16,0,wa);
        f.box(0xf5f6f8,wx,fy-.9,wz+9.55,ww+.6,.42,1.2,0,wa);
      }
      f.box(0xdcded9,wx,y+39.4,wz,ww+.8,.8,18.8,0,wa);
    }
  }

  // 3. ICONIC: 翡翠灣太空玲瓏屋 (Green Bay UFO Houses — Futuro flying-saucer domes + Venturo pods!).
  {
    const futuroColors=[0xeae7dd,0xc8c07e,0x8ea9b5,0xdedbd0,0xb3ba8e];
    const futuros=[[24,-62],[48,-74],[72,-66],[36,-92],[62,-96],[86,-82]];
    futuros.forEach(([ux,uz],i)=>{
      const uy=height(ux,edge(ux)-uz);
      // Concrete stilt pedestal + oblate flying-saucer fiberglass dome + ring of oval porthole windows!
      add('round',0x8d8e88,ux,uy+1.3,uz,2.4,2.6,2.4);
      add('oval',futuroColors[i%5],ux,uy+3.9,uz,4.2,2.05,4.2);
      for(let k=0;k<10;k++){
        const a=k*2*PI/10;
        add('oval',0x25353d,ux+3.95*sin(a),uy+4.05,uz+3.95*cos(a),.55,.42,.2,0,a);
      }
    });
    // Venturo modular flat-roof square pods along 日光路 / 臨海路.
    const venturoCols=[0xe6e4dc,0xd8d5c9,0xcbd5d9,0xe0d6c3];
    for(let i=0;i<14;i++){
      const vx=-35+(i%7)*24,vz=-64-Math.floor(i/7)*22;
      const vy=height(vx,edge(vx)-vz);
      box(venturoCols[i%4],vx,vy+2.0,vz,7.2,3.8,7.2,0,.15);
      box(0xf0f1ec,vx,vy+4.05,vz,7.8,.32,7.8,0,.15);
      box(0x2b3b44,vx,vy+2.1,vz+3.65,4.8,1.5,.12,0,.15);
    }
  }

  // 4. ICONIC: 白宮行館沙灘溫泉渡假村 (250 m gleaming bright-white & sky-blue beachfront suite row!).
  {
    const n=18;
    for(let i=0;i<n;i++){
      const u=i/(n-1),wx=-335-u*275,wz=edge(wx)-32,wy=height(wx,32);
      const a=-atan2(edge(wx+15)-edge(wx-15),30);
      const f=frame(wx,wz,a);
      f.box(0xf5f7f8,0,wy+2.8,0,15.2,5.6,15.5);
      f.gable(0xf5f7f8,0,wy+6.5,0,15.2,1.9,15.5);
      for(const s of [-1,1])f.box(0xedf1f4,0,wy+6.55,s*4.2,15.8,.22,8.6,s*.24);
      // Pale sky-blue Greek/resort trim & balcony railings facing the golden sand.
      f.box(0x78b4d9,0,wy+5.55,8.0,15.4,.32,.32);
      f.box(0x78b4d9,0,wy+3.25,8.4,15.0,.85,.16);
      f.box(0x2b414d,0,wy+1.9,7.82,10.5,2.4,.14);
      f.box(0x2b414d,0,wy+4.4,7.82,10.5,1.8,.14);
    }
  }

  // 5. Hillside Terraced Resort Condos (翡翠灣海景社區 / 愛琴海) perched high on the green ridge above 台2線.
  for(let i=0;i<6;i++){
    const hx=180+i*85,hz=edge(hx)-270-(i%2)*45,hy=height(hx,edge(hx)-hz);
    building(hx,hz,.15,38,14,7+(i%3),0xdcd9d0,0x8d8f8c,hy);
    for(let v=0;v<3;v++)
      building(hx-24+v*24,hz+55,.15,12,10,2,0xe8e0d2,0x9e5944,height(hx-24+v*24,edge(hx-24+v*24)-(hz+55)));
  }

  // 6. 萬里漁港 breakwaters + fishing boats & 龜吼漁港 colorful village on the left coast.
  breakwater(...feicuiArms[0],{deck:0x9e9a92,armorSide:-1,beacon:0x328a56});
  breakwater(...feicuiArms[1],{deck:0x9b978f,armorSide:1});
  breakwater(...feicuiArms[2],{deck:0x9b978f,armorSide:0});
  for(let i=0;i<10;i++)boat(-830-(i%4)*26,-55+Math.floor(i/4)*42,.35,9,0xedf0ee,i%2?0x2b628a:0xc75436);
  for(let i=0;i<8;i++)building(-765-i*26,-205-(i%2)*28,.2,16,12,3+i%2,i%2?0xd8d2c6:0xc9c1b2,0x7d8486);
  for(let i=0;i<7;i++)building(765+i*24,575+i*26,.45,15,11,2+i%2,0xe0d9cc,[0xb5533c,0x59829c,0x85997d][i%3]);
}

// ---------------------------------------------------------------------------
// 5. 烏石漁港 (Wushi Harbor & North Embankment Surf Beach, 24.8738 N 121.8405 E)
// ---------------------------------------------------------------------------
export function buildWushi(ctx){
  const {box,rock,add,edge,height,rand}=ctx;
  const {frame,ribbon,breakwater,boat,building,palm}=makeTools(ctx);

  // Exact 3-segment North Reclaimed Peninsula & 350 m ESE Outer North Breakwater (藍色走廊) + South Breakwaters!
  breakwater(...wushiArms[0],{deck:0xa6a29a,armorSide:1});
  breakwater(...wushiArms[1],{deck:0xa09d95,armorSide:1});
  breakwater(...wushiArms[2],{deck:0x9d9991,armorSide:0,parapet:true,beacon:0xc4352a});
  breakwater(...wushiArms[3],{deck:0x98958d,armorSide:0,beacon:0x328a56});
  breakwater(...wushiArms[4],{deck:0x99958d,armorSide:0});
  breakwater(...wushiArms[5],{deck:0x98948c,armorSide:0,beacon:0x328a56});
  // Yacht marina grass waterfront park & floating pontoons with white pleasure yachts + fishing trawlers.
  box(0x466b3a,-410,3.8,65,240,1.2,95,0,-.06);
  for(let i=0;i<8;i++)boat(-535-i*14,-20+(i%2)*24,.2,11,0xf4f5f2,0x274f73);
  for(let i=0;i<14;i++)boat(-660-(i%5)*44,-240+Math.floor(i/5)*58,.15,12,0xedf0ee,i%2?0x2b628a:0xba4832);

  // 1. ICONIC TALLEST SKYLINE LANDMARK: 凱渡廣場酒店 (The Archipelago — 12F ~44m sleek white cruise-ship hotel!).
  {
    const f=frame(-341,11,.25),y=4.0;
    // Turquoise resort lagoon / lazy-river pool deck surrounding the SE podium.
    f.box(0xcbc6ba,-24,y+.25,22,72,.5,54);
    f.box(0x36a6c7,-24,y+.55,22,52,.25,36);
    f.box(0xeef1f3,0,y+4.2,-8,118,8.4,48);
    // Curved white cruise-ship hull (~95x42m, 12F ~44m) with pointed ship bow facing Guishan Island (+Z)!
    const tiers=[
      [0,0,42,92,16],[0,-2,38,84,26],[0,-5,34,74,35],[0,-8,26,56,43]
    ];
    for(const [tx,tz,tw,tl,th] of tiers){
      f.box(0x2f3640,tx,y+th/2,tz,tw,th,tl);
      // Curved ship bow cone/cylinder at seaward front (+Z).
      f.round(0x2f3640,tx,y+th/2,tz+tl/2,tw,th,tw*.75);
      // Bright gleaming white horizontal wave-like cantilevered balcony decks wrapping hull & bow!
      for(let lv=1;lv<=Math.floor(th/3.4);lv++){
        const fy=y+lv*3.4;
        f.box(0xf4f6f8,tx,fy,tz,tw+2.6,.52,tl+2.2);
        f.round(0xf4f6f8,tx,fy,tz+tl/2,tw+2.6,.52,tw*.75+2.2);
      }
    }
    // Dark charcoal ship-bridge crown on top.
    f.box(0x293038,0,y+45.2,-10,20,4.2,36);
    f.box(0xf4f6f8,0,y+47.4,-10,22,.45,38);
  }

  // 2. ICONIC NORTH-DIKE LANDMARK: 烏石港 OA HOTEL (7F ~25m stacked offset black-and-white rock-slab tower!).
  {
    const f=frame(-268,-15,.08),y=4.0;
    for(let lv=0;lv<7;lv++){
      const fy=y+lv*3.45,ox=((lv%3)-1)*2.4,oz=((lv%2)-.5)*1.8,yaw=((lv%3)-1)*.06;
      f.box(0x23262a,ox,fy+1.7,oz,52-lv*1.2,3.1,26-lv*.6,0,yaw);
      f.box(0xe9ebed,ox,fy+3.35,oz,54.5-lv*1.2,.48,28.5-lv*.6,0,yaw);
    }
    // Giant bright yellow surfboard sculpture standing right in front overlooking the surf beach!
    f.oval(0xf0c224,26,y+3.8,14,1.2,6.8,.45,0,.35,-.12);
  }

  // 3. 烏石港衝浪街 (450 m colorful strip of 1-3F surf shops, bright awnings, timber decks & surfboard racks!).
  {
    const shopWalls=[0xd8d3c6,0xc9c4b8,0xe6e2d6,0x8da8b5,0xd9c2a3];
    const awnings=[0xd64833,0x2e82b5,0x2ca39e,0xe59632,0xe6c338,0x4c8c5a];
    const boards=[0xff6b35,0x19b5bd,0xffd147,0xf24b6a,0x4ea8de];
    ribbon([[-210,-128],[60,-122],[200,-112],[340,-96]],7.5,0x6e7173);
    for(let i=0;i<18;i++){
      const sx=-145+i*27,sz=-136+i*1.9,sy=height(sx,edge(sx)-sz);
      const fl=1+(i%3===0?2:i%2);
      const f=frame(sx,sz,.08);
      f.box(shopWalls[i%5],0,sy+fl*1.65,0,18,fl*3.3,11);
      f.box(awnings[i%6],0,sy+fl*3.3+.18,0,18.8,.32,11.8,.08);
      // Bright front canopy, timber surf deck & colorful vertical surfboard rack!
      f.box(awnings[(i+2)%6],0,sy+2.7,7.2,17,.18,3.6,.18);
      f.box(0x94704c,0,sy+.18,7.4,18,.32,4.2);
      for(let b=0;b<5;b++)f.oval(boards[(i+b)%5],-4+b*1.6,sy+1.3,8.6,.22,1.35,.08,.12);
    }
    // Neat rows of colorful surf-school canopies & beach umbrellas across the wide dark black sand!
    const umbCols=[0x2c7ec4,0xe84838,0xf2f4f5,0xf0ba2e,0x22a699];
    for(let r=0;r<3;r++){
      for(let i=0;i<16;i++){
        const ux=-175+i*29+r*7,ud=44+r*20,uz=edge(ux)-ud,uy=height(ux,ud);
        add('pole',0xdcded9,ux,uy+1.3,uz,.1,2.6,.1);
        add('oval',umbCols[(i+r*2)%5],ux,uy+2.55,uz,2.2,.55,2.2);
      }
    }
  }

  // 4. ICONIC: 蘭陽博物館 (Lanyang Museum — 20 deg tilted dark stone-and-glass cuesta 單面山 pyramid!).
  {
    const f=frame(-775,-583,.32),y=4.1;
    // Calm reflective 烏石礁 wetland lagoon extending SE in front of the museum.
    f.box(0x215254,48,y+.06,55,145,.2,125);
    // Asymmetrical tilted cuesta wedge: slopes gently at ~20 deg from SE wetland (+Z) up to 22m apex at NW (-Z)!
    f.wedge(0x454a4f,0,y+11,0,50,22,82);
    // Mottled dark charcoal / ochre / slate stone mosaic stripes + diagonal blue-gray glass curtain wall.
    const mosaic=[0x3c4045,0x6e675d,0x8f7356,0x4c555e,0x6c8aa3];
    for(let k=0;k<8;k++){
      const mx=-21+k*6;
      f.box(mosaic[k%5],mx,y+11.2,0,5.2,.35,85,.26);
    }
    f.box(0x6c8ca3,0,y+11,-41.2,46,20,.35);
    f.box(0x2a3d49,25.2,y+6.5,-10,.25,12,48);
  }

  // 5. 蘭博烏石港驛站 (Visitor Center), 魚貨直銷中心 (Fish Market) & 海巡安檢所 (with solid quay plinths).
  {
    const vf=frame(-637,-401,.32),vy=4.1;
    vf.box(0x888983,0,vy-3.2,0,78,6.5,28);
    vf.box(0xe6e8e8,0,vy+4.5,0,72,9,21);
    vf.box(0x304856,0,vy+4.8,10.6,66,5.2,.18);
    vf.box(0xc7cdcf,0,vy+9.3,0,78,.5,25,.05);
    box(0x888983,-557,1.0,-75,60,6.2,28,0,.2);
    building(-557,-75,.2,54,22,2,0xdadcd8,0x4c545a,4.0);
    box(0x888983,-605,1.0,-145,50,6.2,26,0,.2);
    building(-605,-145,.2,44,21,2,0xd4d7d4,0x535b61,4.0);
    box(0x888983,-908,1.0,-81,34,6.2,22,0,.2);
    building(-908,-81,.2,26,14,2,0xf0f1ec,0x2e6ba3,4.0);
  }

  // 6. ICONIC NORTH LANDMARK: 外澳服務區 (Bold mustard-yellow asymmetrical slanted wedge + cobalt-blue footbridge!).
  {
    const f=frame(480,-41,.18),y=4.0;
    // White stilts supporting the cantilevered mustard-yellow wedge prism facing Guishan Island.
    for(let sx=-22;sx<=22;sx+=8.8)for(const sz of [-7,7])f.pole(0xefefe9,sx,y+1.8,sz,.45,3.6,.45);
    f.box(0xd2a227,0,y+6.2,0,54,5.4,21,0,0,.08);
    f.wedge(0xc99a24,0,y+9.8,0,54,2.8,21);
    f.box(0x283842,0,y+6.2,10.6,48,3.6,.18,0,0,.08);
    for(let px=-24;px<=24;px+=12)palm(480+px,y,-24,7.4,.12);
    // Bright cobalt-blue arched steel pedestrian footbridge crossing 港澳溪 just south of Waiao!
    const bf=frame(406,-28,.12);
    bf.box(0x8c8e8a,0,y+1.2,0,38,.45,4.2);
    for(const s of [-1,1]){
      bf.box(0x1f66c2,0,y+3.8,s*2.1,26,.45,.38);
      bf.box(0x1f66c2,-15,y+2.5,s*2.1,9,.45,.38,0,0,.55);
      bf.box(0x1f66c2,15,y+2.5,s*2.1,9,.45,.38,0,0,-.55);
    }
  }
}
