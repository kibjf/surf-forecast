import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Run,danger,forecasts} from './session.js';
const slots=forecasts(JSON.parse(readFileSync(new URL('../data.json',import.meta.url))));
assert(slots.length>0);
const f=slots[0],step=g=>g.step(1/60);
const curl={stage:.55,strength:.86,energy:1.35,plunge:.7};
assert(danger(curl).risk>danger({...curl,stage:2}).risk);
for(const side of ['left','right']){
  const g=new Run(f);g.act(side);
  assert.equal(Math.sign(g.yaw),side==='left'?1:-1);
  assert.equal(g.strokes,1);
}
function dive(count){
  const g=new Run({...f,profile:{...f.profile,breaking:null}});g.d=24;
  for(let i=0;i<55;i++){if(i%8===0&&i<count*8)g.act('dive');step(g)}
  assert.equal(g.taps,Math.min(count,4));return g.depth;
}
assert(dive(1)<dive(2)&&dive(2)<dive(3)&&dive(3)<dive(4));
assert.equal(dive(4),dive(5));
function play(f,duck){
  const g=new Run(f);
  for(let i=0;i<14500&&!g.result;i++){
    if(duck&&(!g.diving&&g.next?.eta<.93||g.diving&&g.t-g.lastTap>=.15))g.act('dive');
    if(i%20===0){
      if(!g.buddy)g.act(i%40?'left':'right');
      else if(g.remaining>4){
        const delta=Math.atan2(g.x,g.goalZ-g.z)-g.yaw-g.turn/5.4;
        const error=Math.atan2(Math.sin(delta),Math.cos(delta));
        g.act(Math.abs(error)>.1?(error>0?'left':'right'):g.side>0?'right':'left');
      }
    }
    step(g);
  }
  assert(Number.isFinite(g.d)&&g.air>=0&&g.stamina>=0);
  return {time:g.t,flips:g.flips,result:g.result,hold:g.hold};
}
assert.deepEqual(play(f,true),play(f,true));
for(const duck of [false,true]){
  const runs=slots.map(slot=>play(slot,duck));
  const wins=runs.filter(g=>g.hold>=5&&g.result==='成功出 Outside');
  console.log({duck,slots:runs.length,wins:wins.length,flips:runs.reduce((a,b)=>a+b.flips,0)});
  assert(wins.length>0);
}
const testrun=()=>new Run({...f,profile:{...f.profile,breaking:null},env:{...f.env,wind:0}});
for(const side of ['left','right']){
  const g=testrun();g.d=20;
  for(let i=0;i<300;i++){
    if(i%20===0&&i<120)g.act(side);
    step(g);
  }
  assert(Math.abs(g.yaw)>.5&&Math.sign(g.x)===(side==='left'?-1:1));
  const angle=g.yaw;
  for(let i=0;i<100;i++){
    if(i%20===0)g.act(side==='left'?'right':'left');
    step(g);
  }
  assert(Math.abs(g.yaw)<Math.abs(angle));
}
let tumble=false,pushed=false;
for(let n=0;n<100;n++){
  const g=testrun();g.d=20;g.v=2.5;
  g.encounter({...curl,n,stage:2});
  if(g.wash){
    const half=Math.round(g.wash*30);
    for(let i=0;i<half;i++)step(g);
    assert(g.roll>3&&g.depth>1&&g.d<20);tumble=true;
  }else{
    for(let i=0;i<45;i++)step(g);
    assert(g.d<19&&g.lost>1);pushed=true;
  }
}
assert(tumble&&pushed);
import {createRain} from '../sea/rain.js';
import {daylight,sunVector,describe} from '../sea/daylight.js';
import {surfer} from './scene.js';
import * as T from '../sea/three.module.min.js';
const site={lat:24.701478,lon:120.853375};
const date='2026-12-30';
const mood=(h,w)=>daylight(site,date,h,null,w);
assert(sunVector(site,date,5).y<0&&sunVector(site,date,12).y>.5);
assert(mood(11,{visibility:800}).fogDensity>mood(11,{visibility:18000}).fogDensity);
assert(mood(11,{shortwave_radiation:690}).exposure>mood(11,{shortwave_radiation:110}).exposure);
assert(mood(11,{cloud_cover:90}).sunColor.r<mood(11,{cloud_cover:5}).sunColor.r);
assert(describe(null).includes('缺少'));
{
  const scene=new T.Scene(),rain=createRain(scene),lines=scene.children[0];
  const set=(mm,prob)=>{
    rain.set(mood(11,{precipitation:mm,precipitation_probability:prob}).precipitation);
    return lines.geometry.drawRange.count/2;
  };
  assert.equal(set(0,95),0);
  assert.equal(set(4,0),0);
  assert.equal(set(null,75),0);
  const trace=set(.1,16),opacity=lines.material.opacity;
  assert(trace>0&&trace<6600*.05);
  assert(set(.1,90)>trace);
  assert(set(10,90)>set(.1,90));
  assert.equal(set(10,null),6600);
  assert(lines.material.opacity>opacity);
  rain.update(scene,5,4,0,.2);assert(!lines.visible);
  rain.update(scene,5,4,0,-1);assert(lines.visible);
}
const person=surfer(new T.Scene()),camera=new T.PerspectiveCamera();
for(const origin of [-50,-25,0,25,50]){
  const g=new Run({...f,origin,field:{height:()=>0},profile:{...f.profile,breaking:null}});
  assert.equal(g.x,origin);
  g.d=24;
  assert(person.pose(camera,0,g,5,true)<0);
  for(let i=0;i<4;i++)g.act('dive');
  for(let i=0;i<50;i++)step(g);
  assert(person.pose(camera,0,g,5,true)>.6);
  for(let i=0;i<100;i++)step(g);
  assert(person.pose(camera,0,g,5,true)<0);
  g.push=4;g.wash=g.washMax=3;
  for(let i=0;i<90;i++)step(g);
  person.pose(camera,0,g,5,true);
  assert(new T.Vector3(0,1,0).applyQuaternion(camera.quaternion).y<-.75);
}
console.log('Weather, headings, recoil, five starts, submersion and camera roll passed');
import {channel,flowAt,groupPower} from '../sea/surfFlow.js';
import {armMotion,diveMotion} from './motion.js';
const sample=slots.find(s=>s.profile.breaking);
const {phase,shift}=sample.env.local;
const center=-channel(0,phase,shift).dx;
const rip=flowAt(sample,center,sample.profile.distance,10);
const flank=flowAt(sample,center+18,sample.profile.distance,10);
assert(rip.out>0&&flank.out<0&&Math.abs(rip.along-flank.along)>.001);
const groups=Array.from({length:24},(_,i)=>groupPower(i,0,phase));
assert(Math.min(...groups)<.55&&Math.max(...groups)>1.1);
const gaze=new Run({...sample,field:{height:()=>0}});
gaze.glance=1.37;
for(let i=0;i<36;i++)step(gaze);
person.pose(camera,0,gaze,5,true);
assert(gaze.look>1.2&&person.target.angle===-90&&gaze.yaw===0&&gaze.strokes===0);
gaze.glance=0;
for(let i=0;i<40;i++)step(gaze);
assert(gaze.look<.01);
assert(armMotion(.26).wrist.y<0&&armMotion(.54).recovery>.9);
const pose=t=>diveMotion({t,lastDive:0,taps:3});
assert(pose(.27).press>pose(.27).foot&&pose(.63).foot>.9&&pose(.96).tuck>.9&&pose(1.67).rise>.9);
console.log('Current, lull, head tracking, off-screen guide, paddle and duck dive tests passed');

import {createBayCoast} from '../sea/bayCoast.js';
import {shoreline} from '../sea/sites.js';
import {groundAt,waterline,diveLimit} from './beach.js';
const report=JSON.parse(readFileSync(new URL('../data.json',import.meta.url)));
for(const id of ['wuwei','zhongjiao']){
  const coast=createBayCoast(new T.Scene(),id);
  const forecastsHere=forecasts(report,id);
  assert(forecastsHere.length>0);
  let passed=0,attempts=0,unbeaten=0;
  for(const slot of forecastsHere){
    let wins=0;
    assert.equal(slot.site.id,id);
    if(slot.profile.breaking)assert(Math.abs(slot.profile.distance*slot.site.slope-slot.profile.breaking.depth)<1e-6);
    for(const origin of [-50,-25,0,25,50]){
      const f={...slot,origin,ground:coast.ground,field:{height:()=>0}};
      const g=new Run(f);
      assert(Math.abs(g.z+600-shoreline(f.site,origin)-f.env.local.shift-g.start)<1e-6);
      assert(groundAt(f,origin,waterline(f,origin)-5)>0);
      assert(groundAt(f,origin,g.z)<0);
      assert.equal(diveLimit(f,8),f.site.slope*8+.14);
      for(const entry of [0,3.5,5]){
        const depth=person.pose(camera,0,g,entry,true);
        assert([depth,...camera.position.toArray(),person.target.x,person.target.y].every(Number.isFinite));
      }
      const result=play(f,true);
      assert(['成功出 Outside','挑戰時間到','氧氣耗盡'].includes(result.result));
      if(result.hold>=5)wins++;
      attempts++;
    }
    passed+=wins;
    // A large set can deny all five lanes. This is a valid outcome.
    if(!wins){unbeaten++;console.log("All five attempts unsuccessful",slot.key,slot.slot.wave_m)}
  }
  console.log({id,slots:forecastsHere.length,attempts,passed,unbeaten});
  assert(attempts===forecastsHere.length*5);
}

// Compare rendering paths on the same forecast, including non-breaking seas.
import {breakerShape} from '../sea/breakerShape.js';
import {surfAt} from './session.js';
const forecastData=JSON.parse(readFileSync(new URL('../data.json',import.meta.url)));
for(const id of ['zhunan','wuwei','zhongjiao']){
  for(const f of forecasts(forecastData,id)){
    const {power,reach,spread}=f.profile.curl;
    assert(power>=0&&power<=1&&reach>0&&spread>0);
    if(!f.profile.breaking)assert.equal(power,0);
    const d=f.profile.distance??10;
    const baseline={...f,profile:{...f.profile,curl:null}};
    for(const t of [3,5,6,8,15]){
      assert(Number.isFinite(surfAt(f,0,d,t,true).y));
      const current=surfAt(f,0,d,t),base=surfAt(baseline,0,d,t);
      if(id==='wuwei'&&f.profile.curl.lines[2]>0){
        // Primary cycles remain unique when a breaking inside line is present.
        assert.equal(new Set(current.fronts.map(w=>w.n)).size,current.fronts.length);
        assert.equal(current.fronts.filter(w=>!w.inner).length,base.fronts.length);
        assert(current.fronts.every(w=>Number.isFinite(w.gap+w.energy)&&w.energy>=0));
      }else assert.deepEqual(current,base);
    }
  }
}
const testShape=(height,rough)=>breakerShape({breaking:{height},similarity:.5},null,{rough,foam:.8});
assert.equal(testShape(.3,0).power,0);
assert(testShape(3,0).reach>testShape(3,1).reach);
assert(testShape(3,0).spread<testShape(3,1).spread);

// The moderate surf adjustment fades out for calm water and large sets.
for(const height of [.2,1.65,3.6]){
  for(const id of ['zhunan','zhongjiao','wuwei']){
    const s=breakerShape({breaking:{height},similarity:.43},id==='zhunan'?null:{id,slope:id==='zhongjiao'?.055:.072},{rough:.25,foam:.55});
    assert.equal(s.bayWash,height===1.65&&id==='zhongjiao'?1:0);
    assert.equal(s.shoreWash,height===1.65&&id==='wuwei'?1:0);
    if(height>3)assert.equal(s.power,1);
  }
}

// The widened shoulder must meet the original water at the surfer, and
// moving the visual anchor must never change the four collision packets.
for(const f of ['zhunan','wuwei','zhongjiao'].flatMap(id=>forecasts(forecastData,id))){
  const d=f.profile.distance??10;
  for(const x of [-21,0,21]){
    for(const t of [2.5,5,8,12]){
      const anchor=surfAt(f,x,d,t,true,x);
      const original=surfAt({...f,profile:{...f.profile,curl:{...f.profile.curl,shoulder:null}}},x,d,t,true,x);
      if(f.id!=='wuwei'||!f.profile.curl.lines[2])assert.equal(anchor.y,original.y);
      else assert(Number.isFinite(anchor.y));
      assert.deepEqual(surfAt(f,x,d,t,false,x-18),surfAt(f,x,d,t));
      assert(Number.isFinite(surfAt(f,x,d,t,true,x+18).y));
    }
  }
}

// Tide transects use measured levels with a visual shore profile. The
// channel offset remains independent so tide rendering cannot move a jet.
import {tidalOffset,sandHeight} from '../sea/tidalProfile.js';
for(let k=-24;k<=20;k++){
  const level=k/10,offset=tidalOffset(level,null);
  assert(Math.abs(sandHeight(-offset)-level)<1e-5);
  assert(offset>tidalOffset(level+.01,null));
  for(const slope of [.055,.072])
    assert(Math.abs(tidalOffset(level,{slope})*slope+level)<1e-6);
}

// Verify all 5 upgraded coastal spots instantiate cleanly with terrain, landmarks & barriers.
import {createExtraCoast} from '../sea/extraCoasts.js';
import {barriers} from '../sea/scattering.js';
for(const id of ['houlong','songbai','feicui','shimen','wushi']){
  const s=new T.Scene(), c=createExtraCoast(s,id);
  c.update(2720,0,.05,6,.2);
  assert(Number.isFinite(c.ground(0,-20)));
  assert(barriers(id,.2,1.2).length>0);
  const fList=forecasts(report,id);
  assert(fList.length>0 && fList[0].site.id===id);
}
console.log('All 5 upgraded coastal spots (houlong, songbai, feicui, shimen, wushi) passed');
assert(tidalOffset(-1.5,null)-tidalOffset(1.5,null)>55);

// A stationary surfer replaces the finish line only at Wuwei.
import {waitingSurfer} from './waiting.js';
const buddy=waitingSurfer(new T.Scene());
for(const f of forecasts(report,'wuwei')){
  const run=new Run(f);
  const field={site:f.site,shoreProfile:f.profile,height:()=>0};
  for(const boardX of [undefined,0,25]){
    buddy.update(field,f.env,5,31,boardX);
    assert.equal(buddy.rig.position.z,run.goalZ);
    assert.equal(buddy.rig.position.x,2751);
    assert(Number.isFinite(buddy.rig.position.y));
  }
  run.d=run.target;run.x=14;
  step(run);assert.equal(run.hold,0);
}
const ww=forecasts(report,'wuwei')[0];
const quiet=new Run({...ww,profile:{...ww.profile,breaking:null}});
quiet.d=quiet.target;
for(let i=0;i<305;i++)step(quiet);
assert.equal(quiet.result,'成功出 Outside');
const inside={inner:true,n:'inside1',energy:.5,stage:2,foam:.85,strength:.9};
const shallow=new Run(ww),deep=new Run(ww);
deep.lastDive=0;deep.depth=1.2;
deep.encounter(inside);shallow.encounter(inside);
assert(deep.perfect===1&&deep.recoil===0&&deep.wash===0);
assert(shallow.recoil>1.45||shallow.wash>0);
console.log('Wuwei inside foam, duck dive and seated target passed');
const south=forecasts(report,'houlong').find(f=>f.profile.breaking);
if(south){
  const slack={...south,env:{...south.env,local:{...south.env.local,breakActivity:0}}};
  assert.deepEqual(surfAt(slack,0,10,7),{y:0,fronts:[]});
  assert.equal(surfAt(slack,0,10,7,true).y,0);
}

// The outside transition is local to Wuwei. Offshore swell must not change
// whitewater contacts or the nominal finish distance.
import {outerSurface} from '../sea/outerSwell.js';
for(const id of ['zhunan','zhongjiao','wuwei']){
  for(const f of forecasts(report,id)){
    const d=new Run(f).target;
    const samples=Array.from({length:60},(_,i)=>outerSurface(f,0,d,i/3,.2));
    assert(samples.every(Number.isFinite));
    if(id!=='wuwei'||!f.profile.breaking)assert(samples.every(y=>y===.2));
    else{
      assert.equal(outerSurface(f,0,f.profile.distance,3,.2),.2);
      assert.equal(outerSurface(f,0,f.profile.distance+111,3,.2),.2);
    }
  }
}
