import * as THREE from './three.module.min.js';
import { WaveField } from './waves.js';
import { createOceanModule } from './ocean.js?v=zhunan2';
import { createAtmosphere, createSkyModule } from './sky.js';
import { createZhunanCoastModule, evalZhunanWorldHeight } from './zhunanCoast.js?v=yaw2';
import { createBreakingWaveModule } from './breakingWave.js?v=zhunan2';
import { createWindFlow } from './windFlow.js';
import { shoreProfile } from './shoaling.js';
import { conditions } from './config.js?v=zhunan2';

export function createView(panel, media = null) {
  const canvas = panel.querySelector('canvas');
  const renderer = new THREE.WebGLRenderer({canvas, antialias: true});
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(48, 1, 0.15, 24000);
  const atmos = createAtmosphere();
  const sky = createSkyModule(scene, atmos);
  sky.applyLocation({sunDir: [-0.36, 0.56, 0.75], skyZenith: 0x326c9e,
    skyHorizon: 0xd0e1e8, hazeColor: 0xc2d4dc});
  const quality = canvas.clientWidth < 600 ? 'low' : 'mid';
  const ocean = createOceanModule(scene, atmos, quality);
  ocean.setPalette(0x457f6c, 0x699472, 0x6cb086);

  const coast = createZhunanCoastModule(scene, atmos, quality);
  coast.setVisible(true);
  const breakers = createBreakingWaveModule(scene, atmos, quality);
  breakers.setPalette(0x457f6c);
  const wind = createWindFlow(scene, quality);
  const estimate = panel.querySelector('.sea-estimate');
  const play = panel.querySelector('[data-play]');
  const windButton = panel.querySelector('[data-wind]');
  const views = panel.querySelectorAll('[data-view]');
  // Stand on the open sand in front of the entrance blocks.
  const beachX = 2720, beachZ = -620;
  const presets = {
    camera: {yaw: 0.07, z: -645, height: 15.5, tilt: 0.335, fov: 54},
    beach: {yaw: 0.13, z: beachZ, height: evalZhunanWorldHeight(beachX, beachZ) + 1.65, tilt: 0.08, fov: 24},
    coast: {yaw: Math.PI, z: -380, height: 6, tilt: 0.145},
    high: {yaw: Math.PI - 0.48, z: -365, height: 38, tilt: 0.85},
    sea: {yaw: 0.82, z: -365, height: 1.8, tilt: 0.21}
  };
  let windOn = !media, preset = media ? presets.camera : presets.coast;
  windButton.setAttribute('aria-pressed',String(windOn));
  camera.fov = preset.fov ?? 48;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false, frame = 0, last = 0, time = 4;
  let field, weather, yaw = preset.yaw;

  function render(dt = 0) {
    if (!field || !visible || document.hidden) return;
    const shift = field.groundShiftAt(time);
    const local=weather.local;
    const height = preset===presets.camera ? preset.height-local.level : preset===presets.beach ? Math.max(1.55,preset.height-local.level) : preset === presets.sea ? Math.max(preset.height, field.hsTotal * 1.1) : preset.height;
    camera.position.set(beachX + shift, height, preset.z);
    const tilt=preset===presets.beach ? Math.min(0.115,0.055+0.38*height/Math.max(8,20+local.shift+(field.shoreProfile.distance||12))) : preset.tilt;
    camera.lookAt(camera.position.x - Math.sin(yaw), camera.position.y - tilt, preset.z + Math.cos(yaw));
    const speed = field.windAt(camera.position.x, preset.z, time, weather.wind);
    const direction = THREE.MathUtils.degToRad(weather.windDirDeg);
    coast.update(camera.position.x, shift, dt, speed, local.level, direction);
    breakers.update(camera.position, field, time, dt, speed * Math.cos(direction), speed * Math.sin(direction));
    wind.update(time, shift, weather, canvas.clientWidth, canvas.clientHeight, speed, windOn, preset.height);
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
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    if (media) paused=media.paused;
    else play.textContent = paused ? '▶ 播放' : 'Ⅱ 暫停';

    if (!visible || document.hidden || !field) return;
    if (media) followClip(); else render();
    if (!paused) frame = requestAnimationFrame(tick);
  }
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(devicePixelRatio, 1.6, Math.sqrt(760000 / (w*h)));
    renderer.setSize(Math.round(w*scale), Math.round(h*scale), false);
    camera.aspect = w/h;
    camera.updateProjectionMatrix();
    render();
  }
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas);
  document.addEventListener('visibilitychange', sync);
  if (media) {
    for(const event of ['play','pause','loadedmetadata','seeked']) media.addEventListener(event,sync);
  } else play.onclick = () => { paused = !paused; sync(); };
  windButton.onclick = () => {
    windOn = !windOn;
    windButton.setAttribute('aria-pressed', String(windOn));
    render();
  };
  for (const button of views) button.onclick = () => {
    preset = presets[button.dataset.view];
    camera.fov = preset.fov ?? 48;
    camera.updateProjectionMatrix();
    yaw = preset.yaw;
    for (const other of views) other.setAttribute('aria-pressed', String(other === button));
    render();
  };
  if (!media && new URLSearchParams(location.search).get('view') === 'beach')
    panel.querySelector('[data-view="beach"]').click();
  let start;
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId);
    start = [e.clientX, yaw];
  };
  function rotate(value) {
    yaw = value;
    render();
  }
  canvas.onpointermove = e => {
    if (canvas.hasPointerCapture(e.pointerId) && start)
      rotate(start[1] - (e.clientX - start[0]) * Math.PI / canvas.clientWidth);
  };
  canvas.onkeydown = e => {
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {
      e.preventDefault();
      rotate(yaw + (e.key === 'ArrowLeft' ? -0.12 : 0.12));
    }
  };
  resize();
  const summary=panel.querySelector('.sea-local');
  return (slot,date,events,sst) => {
    summary.textContent='';
    field = null;
    estimate.textContent = '';
    if (slot) {
      weather = conditions(slot,date,events,sst);
      const {level,state,off,rough,foam,breeze}=weather.local;
      const tide=state.includes('缺')?state:state+' '+(level>0?'+':'')+level.toFixed(2)+' m';
      const wind=slot.wspd_kt<2?'微風':Math.abs(off)<0.25*slot.wspd_kt?'側岸風':off>0?'偏離岸風':'偏向岸風';
      const texture=rough<0.26?'較平順':rough<0.57?'有短浪':'風浪較亂';
      const white=foam<0.22?'白沫稀疏':foam<0.59?'間歇白沫':'白沫較密';
      summary.textContent=[tide,wind,texture,white].join('　·　');
      if(breeze>0.1)
        summary.textContent+='　·　清晨弱風修正（預報氣溫 '+slot.tmp_c+'°C，參考海溫 '+sst+'°C）';
      field = new WaveField(weather.waves);
      const profile = shoreProfile(slot.wave_m, slot.wave_per_s, weather.waves.dirDeg);
      field.local = weather.local;
      field.shoreProfile = profile;
      const b = profile.breaking;
      estimate.textContent = b
        ? `近岸推估　波長 ${profile.L0.toFixed(0)} m（深水）→ ${b.length.toFixed(0)} m（碎浪處） · 碎浪高約 ${b.height.toFixed(1)} m · 水深約 ${b.depth.toFixed(1)} m · 距當時水線約 ${profile.distance.toFixed(0)} m`
        : '此時段主浪未朝岸傳播，無近岸碎浪估值。';
      field.setWindSea(weather);
      field.setSandbar({x0: 1940, x1: 2950, zPush: 120});
    }
    sync();
  };
}
