import {waitingSurfer} from '../outside/waiting.js?v=set1';
import {createRain,hourlyWeather} from './rain.js?v=rain2';
import {daylight,describe} from './daylight.js?v=rain2';
import {barriers} from './scattering.js?v=spots1';
import {sites,shoreline} from './sites.js?v=spots1';
import {zhunanBeachZ} from './zhunan.js?v=scatter6';
import {breakerShape} from './breakerShape.js?v=ww4';
import {createBayCoast} from './bayCoast.js?v=wuwei1';
import {createExtraCoast} from './extraCoasts.js?v=spots1';
import * as THREE from './three.module.min.js';
import { WaveField } from './waves.js?v=windcolor1';
import { createOceanModule } from './ocean.js?v=set1';
import { createAtmosphere, createSkyModule } from './sky.js?v=light3';
import { createZhunanCoastModule, evalZhunanWorldHeight } from './zhunanCoast.js?v=coast7';
import { createBreakingWaveModule } from './breakingWave.js?v=coast7';
import { createWindFlow, windColor } from './windFlow.js?v=windcolor1';
import { KNOTS_PER_MPS } from './config.js?v=ww4';
import { shoreProfile } from './shoaling.js';
import { conditions } from './config.js?v=ww4';

import {simpleSite,simpleCoast} from './simpleCoast.js';

export function createView(panel, media = null, gallery = false, requestRedraw = null) {
  const canvas = panel.querySelector('canvas');
  const portrait = panel.hasAttribute('data-wallpaper');
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.15, 24000);
  const atmos = createAtmosphere();
  const sky = createSkyModule(scene, atmos);
  sky.applyLocation({sunDir: [-0.36, 0.56, 0.75], skyZenith: 0x326c9e,
    skyHorizon: 0xd0e1e8, hazeColor: 0xc2d4dc});
  const rainLabel=panel.querySelector('[data-rain]');
  const rain=rainLabel?createRain(scene):null;
  let rainRequest=0;
  const quality = gallery || canvas.clientWidth < 600 ? 'low' : 'mid';
  const ocean = createOceanModule(scene, atmos, quality);
  ocean.setPalette(0x457f6c, 0x699472, 0x6cb086);

  const coasts = new Map();
  let coast, active, waiting;
  const haze=new THREE.FogExp2(0xb7cfd9,.00065);
  const breakers = createBreakingWaveModule(scene, atmos, quality, ocean.uniforms);
  breakers.setPalette(0x457f6c);
  const wind = createWindFlow(scene, quality);
  const estimate = panel.querySelector('.sea-estimate');
  const play = panel.querySelector('[data-play]');
  const windButton = panel.querySelector('[data-wind]');
  const scatterButton=panel.querySelector('[data-scattering]');
  let scatterOn=true;
  const views = panel.querySelectorAll('[data-view]');
  // Stand on the open sand in front of the entrance blocks.
  const beachX = 2720, beachZ = -620;
  const presets = {
    landmark: {}, lookout: {},
    curl: {x:14,z:-540,yaw:.97,height:3.8,tilt:.13,fov:32},
    base: {x:49,yaw:Math.PI+.23,z:-565,height:40,tilt:.47,fov:42},
    camera: {yaw: 0.07, z: -645, height: 15.5, tilt: 0.335, fov: 54},
    beach: {yaw: 0.13, z: beachZ, height: evalZhunanWorldHeight(beachX, beachZ) + 1.65, tilt: 0.08, fov: 24},
    coast: {yaw: Math.PI, z: -380, height: 6, tilt: 0.145},
    high: {yaw: Math.PI - 0.48, z: -365, height: 38, tilt: 0.85},
    sea: {yaw: 0.82, z: -365, height: 1.8, tilt: 0.21}
  };
  let windOn = !media, preset = media ? presets.camera : presets.beach;
  windButton.setAttribute('aria-pressed',String(windOn));
  camera.fov = preset.fov ?? 48;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = gallery, frame = 0, last = 0, time = 4;
  let currentSlot,field, weather, yaw = preset.yaw, game;
  const playing=()=>game && game.running();

  function render(dt = 0) {
    if (!field || !visible || document.hidden) return;
    if(game)time=game.advance(dt);
    const shift = field.groundShiftAt(time);
    const local=weather.local;
    const height = preset===presets.camera ? preset.height-local.level : preset===presets.beach ? Math.max(1.55,preset.height-local.level) : preset === presets.sea ? Math.max(preset.height, field.hsTotal * 1.1) : preset.height;
    camera.position.set(beachX + (preset.x??0) + shift, height, preset.z);
    const tilt=portrait ? .065 : gallery && preset===presets.beach ? .092 : preset===presets.beach ? Math.min(0.115,0.055+0.38*height/Math.max(8,20+local.waterShift+(field.shoreProfile.distance||12))) : preset.tilt;
    camera.lookAt(camera.position.x - Math.sin(yaw), camera.position.y - tilt, preset.z + Math.cos(yaw));
    if(active==='wuwei'&&!media){
      waiting??=waitingSurfer(scene);
      waiting.update(field,weather,time,shift,game?.boardX());
    }else if(waiting)waiting.rig.visible=false;
    const underwater=game?game.pose(camera,shift,waiting?.rig.position.y): -1;
    if(game)ocean.uniforms.uRail.value.copy(game.wake);
    ocean.uniforms.uBoardX.value=game?game.boardX():0;
    ocean.uniforms.uGameFlow.value=game?1:0;
    ocean.uniforms.uEyeDepth.value=underwater;
    const speed = field.windAt(camera.position.x, camera.position.z, time, weather.wind);
    const direction = THREE.MathUtils.degToRad(weather.windDirDeg);
    coast.update(camera.position.x, shift, dt, speed, local.level, direction);
    breakers.update(camera.position, field, time, dt, speed * Math.cos(direction), speed * Math.sin(direction));
    wind.update(time, shift, weather, canvas.clientWidth||canvas.width, canvas.clientHeight||canvas.height, speed, windOn && underwater<=0, game?camera.position.y:preset.height);
    if(game){
      const knots=(speed*KNOTS_PER_MPS).toFixed(1);
      game.wind(knots,windColor(Number(knots)),windOn);
    }
    rain?.update(camera,time,speed,direction,underwater);
    sky.update(camera.position, time);
    ocean.update(camera.position, field, time, weather.wind, weather.windDirDeg);
    renderer.render(scene, camera);
  }
  // The clip is the clock. Buffering, speed changes and scrubbing all use
  // its actual playback position, without advancing a second timer.
  function followClip() {
    const next=4+media.currentTime;
    const delta=next-time;
    time=next;
    render(delta>0 && delta<0.2 ? delta : 0);
  }
  function tick(now) {
    if (now - last >= 32) {
      const dt = last ? Math.min(0.15, (now - last) / 1000) : 0;
      last = now;
      if (media) followClip();
      else { time += dt; render(dt); }
    }
    if(!game||playing())frame = requestAnimationFrame(tick);
  }
  function sync() {
    if(gallery)return;
    cancelAnimationFrame(frame);
    last = 0;
    if (media) paused=media.paused;
    else play.textContent = paused ? '▶ 播放' : 'Ⅱ 暫停';

    if (!visible || document.hidden || !field) return;
    if (media) followClip(); else render();
    if (game?playing():!paused) frame = requestAnimationFrame(tick);
  }

  const redraw=requestRedraw||render;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = portrait ? 3 : Math.min(devicePixelRatio, 1.6, Math.sqrt(760000 / (w*h)));
    renderer.setSize(Math.round(w*scale), Math.round(h*scale), false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    redraw();
  }
  new ResizeObserver(resize).observe(canvas);
  if(!gallery){
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if(!visible)game?.pause();
      sync();
    }).observe(canvas);
    document.addEventListener('visibilitychange', sync);
  }
  if (media) {
    for(const event of ['play','pause','loadedmetadata','seeked']) media.addEventListener(event,sync);
  } else play.onclick = () => { paused = !paused; sync(); };
  windButton.onclick = () => {
    windOn = !windOn;
    windButton.setAttribute('aria-pressed', String(windOn));
    redraw();
  };
  if(scatterButton)scatterButton.onclick=()=>{
    scatterOn=!scatterOn;
    scatterButton.setAttribute('aria-pressed',String(scatterOn));
    if(field)field.walls=scatterOn?field.barriers:null;
    redraw();
  };
  function setAngle(key) {
    game?.exit();
    preset = presets[key];
    camera.fov = preset.fov ?? 48;
    camera.updateProjectionMatrix();
    yaw = preset.yaw;
    for (const other of views) other.setAttribute('aria-pressed', String(other.dataset.view === key));
    redraw();
  }
  for(const button of views)button.onclick=()=>setAngle(button.dataset.view);
  if(!media)panel.querySelector('[data-view][aria-pressed="true"]')?.onclick();
  // In the overview the frame button owns taps and the canvas is inert.
  const surface=gallery?canvas.closest('.frame'):canvas;
  let drag,skipClick=false;
  function rotate(value) {
    yaw=value;
    redraw();
  }
  surface.onpointerdown=e=>{
    if(game||!e.isPrimary||e.button!==0)return;
    skipClick=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,turning:false};
    surface.setPointerCapture(e.pointerId);
  };
  surface.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId||game)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.turning){
      if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
      skipClick=true;
      if(Math.abs(dy)>Math.abs(dx)){drag=null;return}
      drag.turning=true;
      surface.classList.add('turning');
    }
    rotate(drag.yaw-dx*Math.PI/Math.max(1,surface.clientWidth));
  };
  surface.onpointerup=surface.onpointercancel=surface.onlostpointercapture=e=>{
    if(drag?.id===e.pointerId){
      drag=null;
      surface.classList.remove('turning');
    }
  };
  if(gallery)surface.addEventListener('click',e=>{
    if(skipClick&&e.detail>0){
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    skipClick=false;
  },true);
  surface.onkeydown=e=>{
    if(!game&&['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();
      rotate(yaw+(e.key==='ArrowLeft'?-.12:.12));
    }
  };
  resize();
  const summary=panel.querySelector('.sea-local');
  function update(slot,date,events,sst,id="zhunan",initialYaw,spot,skyData) {
    game?.exit();
    const site=sites[id]??simpleSite(id);
    if(active!==id){
      coast?.setVisible(false);
      if(!coasts.has(id)){
        const isBay=id==='wuwei'||id==='zhongjiao';
        coasts.set(id,site?.simple?simpleCoast(scene,site):isBay?createBayCoast(scene,id):site?createExtraCoast(scene,id):createZhunanCoastModule(scene,atmos,quality));
      }
      coast=coasts.get(id);
      coast.setVisible(true);
      scene.fog=site?haze:null;
      active=id;
      const bay=id==='zhongjiao';
      const custom={
        houlong:{
          lookout:{yaw:.35,z:-632,height:30,tilt:.35,fov:42},
          landmark:{x:-110,yaw:Math.PI-.52,z:-380,height:36,tilt:.28,fov:45},
          base:{x:-290,yaw:Math.PI+.48,z:-535,height:28,tilt:.22,fov:44},
          beach:{yaw:.38,z:beachZ,height:3.2,fov:34},
          coast:{yaw:Math.PI-.28,z:-430,height:12,tilt:.08,fov:42},
          high:{x:-120,yaw:Math.PI-.42,z:-260,height:155,tilt:.68,fov:54},
          palette:[0x3f7868,0x679175]
        },
        songbai:{
          lookout:{yaw:-.28,z:-634,height:30,tilt:.35,fov:42},
          landmark:{x:90,yaw:Math.PI+.62,z:-240,height:46,tilt:.24,fov:46},
          base:{x:245,yaw:Math.PI+.68,z:-485,height:26,tilt:.22,fov:44},
          beach:{yaw:-.32,z:beachZ,height:3.2,fov:34},
          coast:{yaw:Math.PI+.28,z:-420,height:14,tilt:.08,fov:44},
          high:{x:140,yaw:Math.PI+.42,z:-210,height:165,tilt:.66,fov:54},
          palette:[0x427a6a,0x699376]
        },
        feicui:{
          lookout:{yaw:-.15,z:-635,height:32,tilt:.35,fov:44},
          landmark:{x:40,yaw:Math.PI+.64,z:-360,height:54,tilt:.20,fov:46},
          base:{x:-140,yaw:Math.PI-.42,z:-460,height:44,tilt:.24,fov:48},
          beach:{yaw:-.22,z:beachZ,height:3.3,fov:36},
          coast:{yaw:Math.PI+.18,z:-410,height:16,tilt:.06,fov:46},
          high:{x:0,yaw:Math.PI+.12,z:-210,height:175,tilt:.62,fov:56},
          palette:[0x165a6e,0x5f9a92]
        },
        shimen:{
          lookout:{yaw:.22,z:-628,height:28,tilt:.35,fov:42},
          landmark:{x:-56,yaw:Math.PI+.56,z:-535,height:16,tilt:.18,fov:40},
          base:{x:110,yaw:Math.PI-.52,z:-450,height:52,tilt:.28,fov:48},
          beach:{yaw:.18,z:-618,height:4.5,fov:36},
          coast:{yaw:Math.PI-.06,z:-480,height:11,tilt:.09,fov:42},
          high:{x:-30,yaw:Math.PI-.12,z:-360,height:135,tilt:.64,fov:52},
          palette:[0x145264,0x5d938c]
        },
        wushi:{
          lookout:{yaw:.14,z:-640,height:32,tilt:.35,fov:42},
          landmark:{x:-70,yaw:Math.PI-.68,z:-330,height:48,tilt:.22,fov:46},
          base:{x:-180,yaw:Math.PI-.56,z:-260,height:115,tilt:.36,fov:52},
          beach:{yaw:.04,z:beachZ,height:3.4,fov:34},
          coast:{yaw:Math.PI-.24,z:-390,height:18,tilt:.06,fov:46},
          high:{x:-60,yaw:Math.PI-.32,z:-180,height:185,tilt:.62,fov:56},
          palette:[0x1d5066,0x648c8a]
        }
      }[id];
      if(custom){
        for(const k of ['lookout','landmark','base','beach','coast','high']){
          presets[k].x=0;
          Object.assign(presets[k],custom[k]);
        }
      }else{
        // Elevated shore camera faces the incoming sets.
        Object.assign(presets.lookout,bay?
          {yaw:.23,z:-635,height:32,tilt:.37,fov:44}:
          site?.id==="wuwei"?{yaw:-.11,z:-641,height:22,tilt:.32,fov:40}:
          site?{yaw:-.11,z:-627,height:28,tilt:.36,fov:40}:
          {yaw:.12,z:-635,height:38,tilt:.34,fov:39});
        Object.assign(presets.landmark,bay ?
          {x:-360,yaw:Math.PI-.71,z:-372,height:78,tilt:.68,fov:46} :
          site ? {x:-350,yaw:Math.PI+.69,z:-457,height:24,tilt:.23,fov:39} :
          {x:-286,yaw:Math.PI-.83,z:-118,height:216,tilt:.54,fov:46});
        Object.assign(presets.base,bay ?
          {x:49,yaw:Math.PI+.23,z:-565,height:40,tilt:.47,fov:42} :
          site?{x:-69,yaw:Math.PI+.28,z:-513,height:148,tilt:.82,fov:55}:
          {x:-21,yaw:Math.PI+.39,z:-508,height:127,tilt:.94,fov:52});
        if(site)Object.assign(presets.camera,bay?
          {yaw:.11,z:-625,height:6.3,tilt:.18,fov:42}:
          {yaw:-.08,z:-641,height:10.6,tilt:.17,fov:43});
        Object.assign(presets.beach,site ? {yaw:bay ? .52 : -.085,height:20*site.slope+2.35, fov:34}
          : {yaw:.13,height:evalZhunanWorldHeight(beachX,beachZ)+1.65,fov:24});
        Object.assign(presets.coast,bay ? {yaw:Math.PI+.54,z:-460,height:11,tilt:.085,fov:36} : site ? {yaw:Math.PI+(bay ? .04 : -.24),z:-467,height:10,tilt:.06,fov:42}
          : {yaw:Math.PI+.05,z:-467,height:9,tilt:.094,fov:38});
        // Look back across the breakers with the beach and buildings in the upper frame.
        Object.assign(presets.high,bay ?
          {x:-54,yaw:Math.PI+.34,z:-418,height:126,tilt:.86,fov:52} :
          site ? {x:112,yaw:Math.PI-.32,z:-450,height:168,tilt:.88,fov:53} :
          {x:-52,yaw:Math.PI+.38,z:-391,height:145,tilt:.91,fov:51});
        if(site?.simple)Object.assign(presets.beach,{yaw:.14,z:-640,height:40*site.slope+2.4,fov:29});
        else presets.beach.z=beachZ;
      }
      // A fixed raised observer keeps the waterline visible in wide cards.
      if(gallery)Object.assign(presets.beach,{height:site?.simple?10:site?6.8:11,z:site?.simple?-642:beachZ,fov:site?30:23});
      if(portrait)Object.assign(presets.beach,{height:5.7,z:-620,fov:39,yaw:.135});
      if(gallery&&id==='wuwei')Object.assign(presets.beach,{height:5.45,fov:24});
      yaw=preset.yaw;
      camera.fov=preset.fov??48;
      camera.updateProjectionMatrix();
      ocean.setPalette(...(custom?custom.palette:bay?[0x155867,0x669c90]:site?[0x1f5265,0x688e8a]:[0x457f6c,0x699472]));
    }
    if(media && site){
      presets.camera.yaw=initialYaw??(id==='wuwei'?-.08:.11);
      if(preset===presets.camera)yaw=presets.camera.yaw;
    }
    summary.textContent='';
    field = null;
    estimate.textContent = '';
    currentSlot=slot;
    if(rain){
      const request=++rainRequest;
      function apply(w){
        const mood=daylight(spot,date,slot.hour,site,w);
        sky.setMood(mood);
        renderer.toneMappingExposure=mood.exposure;
        haze.color.copy(mood.haze);haze.density=mood.fogDensity;
        rain.set(mood.precipitation);
      }
      rainLabel.textContent=slot?'查詢逐時天氣…':'天氣資料不足';
      if(slot&&spot){
        apply(skyData??null);
        if(!gallery)hourlyWeather(spot,date,slot.hour).then(w=>{
          if(request!==rainRequest)return;
          rainLabel.textContent=describe(w);
          apply(w);render();
        });
      }
    }
    if (slot) {
      weather = conditions(slot,date,events,sst,site);
      const reading=panel.querySelector('[data-wind-speed]');
      if(reading){
        reading.style.color=windColor(slot.wspd_kt);
        reading.title='預報風速 '+slot.wspd_kt+' kt'+(Number.isFinite(slot.gust_kt)?' · 陣風 '+slot.gust_kt+' kt':'');
      }
      const {level,state,off,rough,foam,breeze}=weather.local;
      const tide=state.includes('缺')?state:state+' '+(level>=.005?'+':'')+(Math.abs(level)<.005?0:level).toFixed(2)+' m';
      const offset=weather.local.waterShift;
      const move=state.includes('缺')?'':Math.abs(offset)<.5?'水線接近平均位置':
        '水線估計比平均位置向'+(offset>0?'海':'岸')+'移 '+Math.round(Math.abs(offset))+' m';
      const wind=slot.wspd_kt<2?'微風':Math.abs(off)<0.25*slot.wspd_kt?'側岸風':off>0?'偏離岸風':'偏向岸風';
      const texture=rough<0.26?'較平順':rough<0.57?'有短浪':'風浪較亂';
      const white=foam<0.22?'白沫稀疏':foam<0.59?'間歇白沫':'白沫較密';
      summary.textContent=[tide,move,wind,texture,white].filter(Boolean).join('　·　');
      if(breeze>0.1)
        summary.textContent+='　·　清晨弱風修正（預報氣溫 '+slot.tmp_c+'°C，參考海溫 '+sst+'°C）';
      field = new WaveField(weather.waves);
      const profile = shoreProfile(weather.waves.hs, slot.wave_per_s, weather.waves.dirDeg,site?.slope);
      field.site=site;
      field.barriers=barriers(id,level,slot.wave_m);
      field.walls=scatterOn?field.barriers:null;
      field.local = weather.local;
      field.shoreProfile = profile;
      profile.curl=breakerShape(profile,site,weather.local);
      const h=Math.max(1.05,profile.breaking?.height??1);
      const side=profile.delay>0?-1:1;
      // Frame the peeling shoulder on the side facing the incoming swell.
      const x=side*3.6*h;
      const angle=id==='wuwei'?1.22:id==='zhunan'?.81:.97;
      const line=site?shoreline(site,x)-600:zhunanBeachZ(beachX+x);
      const priorYaw=presets.curl.yaw;
      Object.assign(presets.curl,{x,yaw:side*angle,
        z:line+weather.local.waterShift+(profile.distance??12)-3.9*h,height:1.16*h});
      if(preset===presets.curl)yaw+=presets.curl.yaw-priorYaw;
      const b = profile.breaking;
      estimate.textContent = b
        ? `近岸推估　波長 ${profile.L0.toFixed(0)} m（深水）→ ${b.length.toFixed(0)} m（碎浪處） · 碎浪高約 ${b.height.toFixed(1)} m · 水深約 ${b.depth.toFixed(1)} m · 距當時水線約 ${profile.distance.toFixed(0)} m`
        : '此時段主浪未朝岸傳播，無近岸碎浪估值。';
      if(weather.waves.hs2>0) estimate.textContent+='　·　風浪推估 '+weather.waves.hs2.toFixed(2)+' m／'+weather.waves.tp2.toFixed(1)+' s（已含於總浪高）';
      field.setWindSea(weather);
      if(!site)field.setSandbar({x0: 1940, x1: 2950, zPush: 120});
    }
    sync();
  }
  // The gallery schedules visible cards independently.
  if(gallery)update.setAngle=setAngle;
  if(gallery)update.frame=(t,dt)=>{time=t;render(dt)};
  update.join=make=>{
    if(game||!field||media)return;
    const oldFov=camera.fov;
    game=make(scene,{id:active,site:field.site,ground:coast.ground,env:weather,profile:field.shoreProfile,slot:currentSlot,field,startClock:time+5},sync,()=>{
      game=null;camera.near=.15;camera.fov=oldFov;camera.updateProjectionMatrix();sync();
    });
    sync();
  };
  return update;
}
