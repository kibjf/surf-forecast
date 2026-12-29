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
    if(i%20===0)g.act(i%40?'left':'right');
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
