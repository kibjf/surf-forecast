import * as THREE from './three.module.min.js';
import { WaveField } from './waves.js';
import { createOceanModule } from './ocean.js';
import { createAtmosphere, createSkyModule } from './sky.js';
import { createZhunanCoastModule } from './zhunanCoast.js';
import { createBreakingWaveModule } from './breakingWave.js';
import { createWindFlow } from './windFlow.js';
import { conditions } from './config.js';

export function createView(panel) {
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
  const ocean = createOceanModule(scene, atmos, 'mid');
  ocean.setPalette(0x457f6c, 0x699472, 0x6cb086);

  const quality = canvas.clientWidth < 600 ? 'low' : 'mid';
  const coast = createZhunanCoastModule(scene, atmos, quality);
  coast.setVisible(true);
  const breakers = createBreakingWaveModule(scene, atmos, quality);
  breakers.setPalette(0x457f6c);
  const wind = createWindFlow(scene, quality);
  const play = panel.querySelector('[data-play]');
  const windButton = panel.querySelector('[data-wind]');
  const views = panel.querySelectorAll('[data-view]');
  const presets = {
    coast: {yaw: Math.PI, z: -380, height: 6, tilt: 0.145},
    high: {yaw: Math.PI - 0.48, z: -365, height: 38, tilt: 0.85},
    sea: {yaw: 0.82, z: -365, height: 1.8, tilt: 0.21}
  };
  let windOn = true, preset = presets.coast;
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false, frame = 0, last = 0, time = 4;
  let field, weather, yaw = preset.yaw;

  function render(dt = 0) {
    if (!field || !visible || document.hidden) return;
    const shift = field.groundShiftAt(time);
    camera.position.set(2720 + shift, Math.max(preset.height, field.hsTotal * 1.1), preset.z);
    camera.lookAt(camera.position.x - Math.sin(yaw), camera.position.y - preset.tilt, preset.z + Math.cos(yaw));
    const speed = field.windAt(camera.position.x, preset.z, time, weather.wind);
    coast.update(camera.position.x, shift, dt, speed);
    const direction = THREE.MathUtils.degToRad(weather.windDirDeg);
    breakers.update(camera.position, field, time, dt, speed * Math.cos(direction), speed * Math.sin(direction));
    wind.update(time, shift, weather, canvas.clientWidth, canvas.clientHeight, speed, windOn, preset.height);
    sky.update(camera.position, time);
    ocean.update(camera.position, field, time, weather.wind, weather.windDirDeg);
    renderer.render(scene, camera);
  }
  function tick(now) {
    if (now - last >= 32) {
      const dt = last ? Math.min(0.15, (now - last) / 1000) : 0;
      time += dt;
      last = now;
      render(dt);
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    cancelAnimationFrame(frame);
    last = 0;
    play.textContent = paused ? '▶ 播放' : 'Ⅱ 暫停';

    if (!visible || document.hidden || !field) return;
    render();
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
  play.onclick = () => { paused = !paused; sync(); };
  windButton.onclick = () => {
    windOn = !windOn;
    windButton.setAttribute('aria-pressed', String(windOn));
    render();
  };
  for (const button of views) button.onclick = () => {
    preset = presets[button.dataset.view];
    yaw = preset.yaw;
    for (const other of views) other.setAttribute('aria-pressed', String(other === button));
    render();
  };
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
  return slot => {
    field = null;
    if (slot) {
      weather = conditions(slot);
      field = new WaveField(weather.waves);
      field.setWindSea(weather);
      field.setSandbar({x0: 1940, x1: 2950, zPush: 120});
    }
    sync();
  };
}
