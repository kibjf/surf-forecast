import { shoreline } from './sites.js';
import { zhunanBeachZ } from './zhunan.js?v=scatter6';
import * as THREE from './three.module.min.js';
import { SKY_COMMON_GLSL } from './sky.js';
import { WAVE_SURFACE_GLSL, createWaveSample, mulberry32 } from './waves.js?v=scatter6';

const MAX_CRESTS = 4;
const CREST_SAMPLES = 36;

function smoothstep(a, b, x) {
  const t = Math.max(0, Math.min(1, (x - a) / Math.max(1e-5, b - a)));
  return t * t * (3 - 2 * t);
}

/**
 * Generates a crisp, bubbly, frothy seafoam cluster texture with zero square-edge clipping.
 */
function createFoamPuffTexture(size = 128) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const rng = mulberry32(44921);

  ctx.clearRect(0, 0, size, size);
  const cx = size * 0.5;
  const cy = size * 0.5;
  const maxR = size * 0.44;

  // 1. Overlapping aerated foam body (irregular organic cluster, strictly inside maxR)
  for (let i = 0; i < 36; i++) {
    const a = rng() * Math.PI * 2;
    const dist = Math.pow(rng(), 0.78) * size * 0.21;
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist;
    const r = Math.min(size * (0.08 + rng() * 0.12), maxR - dist);
    if (r <= 2) continue;
    const alpha = 0.16 + rng() * 0.22;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${alpha.toFixed(3)})`);
    g.addColorStop(0.55, `rgba(244,250,255,${(alpha * 0.6).toFixed(3)})`);
    g.addColorStop(1, 'rgba(225,240,248,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Dense crisp frothy surf bubbles & spray flecks (gives real seafoam grain, NOT blurry cotton!)
  for (let i = 0; i < 165; i++) {
    const a = rng() * Math.PI * 2;
    const dist = Math.pow(rng(), 0.62) * size * 0.36;
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist;
    const r = size * (0.010 + rng() * 0.032);
    const falloff = Math.max(0, 1.0 - dist / (size * 0.42));
    const alpha = falloff * (0.35 + rng() * 0.55);
    if (alpha <= 0.02) continue;
    ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Soft circular destination-in vignette mask so NO square quad border ever appears
  ctx.globalCompositeOperation = 'destination-in';
  const mask = ctx.createRadialGradient(cx, cy, size * 0.18, cx, cy, size * 0.48);
  mask.addColorStop(0, 'rgba(255,255,255,1)');
  mask.addColorStop(0.72, 'rgba(255,255,255,0.85)');
  mask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, size, size);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Dense Volumetric 3D Breaking Wave Whitewater & Curling Lip Spray Module.
 *
 * Packs overlapping frothy seafoam clouds, curling lip spray arcs, and tumbling bore wash
 * along active shallow-water breaking crests (McCowan H/h >= 0.78) so individual sprites
 * merge into a continuous, churning, billowing 3D wall of breaking surf!
 */
export function createBreakingWaveModule(scene, atmos, quality = 'high', oceanUniforms) {
  // Focused strictly on the actively breaking pocket (collapsed zone is rendered cheaply on the ocean shader!)
  const puffsPerCrest = quality === 'low' ? 280 : quality === 'mid' ? 560 : 920;
  const crestCount = MAX_CRESTS * puffsPerCrest;
  const sprayCount = quality === 'low' ? 128 : 288;
  const totalPuffs = crestCount + sprayCount;

  const positions = new Float32Array(totalPuffs * 3);
  const sizes = new Float32Array(totalPuffs);
  const alphas = new Float32Array(totalPuffs);
  const rots = new Float32Array(totalPuffs);
  const shades = new Float32Array(totalPuffs);

  const rng = mulberry32(99173);
  const seeds = new Float32Array(totalPuffs * 5); // fracSpan, phaseOff, speed, sizeRand, jitter
  for (let i = 0; i < totalPuffs; i++) {
    seeds[i * 5] = rng();
    seeds[i * 5 + 1] = rng();
    seeds[i * 5 + 2] = 0.70 + rng() * 0.75;
    seeds[i * 5 + 3] = 0.65 + rng() * 0.90;
    seeds[i * 5 + 4] = (rng() - 0.5) * 2.0;
  }

  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  const sizeAttr = new THREE.BufferAttribute(sizes, 1);
  const alphaAttr = new THREE.BufferAttribute(alphas, 1);
  const rotAttr = new THREE.BufferAttribute(rots, 1);
  const shadeAttr = new THREE.BufferAttribute(shades, 1);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  sizeAttr.setUsage(THREE.DynamicDrawUsage);
  alphaAttr.setUsage(THREE.DynamicDrawUsage);
  rotAttr.setUsage(THREE.DynamicDrawUsage);
  shadeAttr.setUsage(THREE.DynamicDrawUsage);

  geo.setAttribute('position', posAttr);
  geo.setAttribute('aSize', sizeAttr);
  geo.setAttribute('aAlpha', alphaAttr);
  geo.setAttribute('aRot', rotAttr);
  geo.setAttribute('aShade', shadeAttr);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 8000);

  const puffTex = createFoamPuffTexture(128);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      ...atmos.uniforms,
      ...oceanUniforms,
      uMap: { value: puffTex },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      uBodyColor: { value: new THREE.Color(0x1a6178) },
      uFoamColor: { value: new THREE.Color(0xf6faff) },
    },
    vertexShader: /* glsl */ `
      ${WAVE_SURFACE_GLSL}
      uniform vec2 uOrigin;
      attribute float aSize;
      attribute float aAlpha;
      attribute float aRot;
      attribute float aShade;

      uniform float uPixelRatio;

      varying float vAlpha;
      varying float vRot;
      varying float vShade;
      varying float vDist;

      void main() {
        vAlpha = aAlpha;
        vRot = aRot;
        vShade = aShade;
        if (aAlpha <= 0.005) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 0.0;
          vDist = 1000.0;
          return;
        }
        vec3 particle=position;
        if(uWallCount>0){
          // CPU trajectories follow the incident train. Share the ocean's
          // spectral correction for the spray and fade foam in the lee.
          vec2 curl,scattered;
          float gust,wind;
          evalOceanSurface(position.xz-uOrigin,0.,curl,gust,wind,scattered);
          particle.y+=scattered.x-max(0.,particle.y)*scattered.y;
          vAlpha*=pow(1.-scattered.y,2.);
        }
        vec4 mvPos = modelViewMatrix * vec4(particle, 1.0);
        float dist = max(1.0, -mvPos.z);
        vDist = dist;
        gl_PointSize = clamp((aSize * 560.0 * uPixelRatio) / dist, 1.0, 240.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_COMMON_GLSL}
      uniform sampler2D uMap;
      uniform vec3 uBodyColor;
      uniform vec3 uFoamColor;

      varying float vAlpha;
      varying float vRot;
      varying float vShade;
      varying float vDist;

      void main() {
        if (vAlpha <= 0.005) discard;
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRot);
        float s = sin(vRot);
        vec2 ruv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c) + 0.5;
        vec4 tex = texture2D(uMap, ruv);
        float a = tex.a * vAlpha;
        if (a <= 0.015) discard;

        // Volumetric foam shading: bright sunlit white on top, cool deep ocean-tinted shadow underneath
        float puffTop = clamp(0.5 - uv.y * 1.25, 0.0, 1.0);
        float lightMix = clamp(vShade * 0.62 + puffTop * 0.45, 0.0, 1.0);
        vec3 shadowCol = mix(uBodyColor * 0.70 + vec3(0.22, 0.28, 0.34), vec3(0.62, 0.72, 0.80), 0.52);
        vec3 col = mix(shadowCol, uFoamColor, lightMix);

        col = applyPacificHaze(col, vDist);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
    transparent: true,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 2;
  scene.add(points);

  const pockets = [];
  // Adapt foilgame's fx.js lip spray to reuse the foam texture and draw call.
  // Emit dense chunks, ballistic droplets and wind-carried mist at active crests.
  const spray = Array.from({length: sprayCount}, () => ({life: 0}));
  let cursor = 0, pending = 0, previousField;
  function updateSpray(dt, windX, windZ) {
    if (pockets.length) pending += dt * (quality === 'low' ? 18 : 38);
    while (pending >= 1) {
      pending--;
      const pk = pockets[Math.floor(rng() * pockets.length)];
      const along = (rng() - 0.5) * 4.2;
      for (let j = 0; j < 6; j++) {
        const mist = j === 5, drop = j >= 2 && !mist;
        if (mist && rng() > 0.65) continue;
        const p = spray[cursor], i = crestCount + cursor;
        cursor = (cursor + 1) % sprayCount;
        const speed = mist ? 2.2 : (drop ? 5.2 + rng()*5.2 : 3.4 + rng()*4.4) * pk.power;
        positions[i*3] = pk.x - pk.fz * along + rng() - 0.5;
        positions[i*3+1] = pk.y + rng()*0.28;
        positions[i*3+2] = pk.z + pk.fx * along + rng() - 0.5;
        p.vx = pk.fx * speed + (mist ? windX*0.35 : rng()*2-1);
        p.vz = pk.fz * speed + (mist ? windZ*0.35 : rng()*2-1);
        p.vy = mist ? 1.1 + rng()*1.6 : (drop ? 2.8 + rng()*3.2 : 1.9 + rng()*2.6) * pk.power;
        p.gravity = mist ? 1.6 : drop ? 9.81 : 8.6;
        p.drag = mist ? 1.4 : drop ? 0.24 : 0.85;
        p.life = mist ? 0.85 + rng()*0.65 : 0.55 + rng()*0.45;
        p.age = 0;
        p.opacity = mist ? 0.52 : drop ? 0.68 : 0.88;
        sizes[i] = (mist ? 1.4 : drop ? 0.4 : 0.8) * (1 + rng());
        shades[i] = 1;
        rots[i] = rng()*6.28;
      }
    }
    for (let j = 0; j < sprayCount; j++) {
      const p = spray[j], i = crestCount + j;
      if (!p.life) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.life = alphas[i] = 0;
        continue;
      }
      p.vx += (windX*0.46 - p.vx) * dt * p.drag;
      p.vz += (windZ*0.46 - p.vz) * dt * p.drag;
      p.vy -= p.gravity * dt;
      positions[i*3] += p.vx*dt;
      positions[i*3+1] += p.vy*dt;
      positions[i*3+2] += p.vz*dt;
      alphas[i] = p.opacity * Math.sin(Math.PI * p.age / p.life);
    }
  }
  const tmpSample = createWaveSample();
  // Pre-allocated per-crest snapped-ridge lookup arrays (for accurate 18-component crest tracking!)
  const ridgeZ = new Float64Array(CREST_SAMPLES + 1);
  const ridgeEta = new Float64Array(CREST_SAMPLES + 1);
  const ridgeStrength = new Float64Array(CREST_SAMPLES + 1);

  return {
    pockets,

    setPalette(bodyHex) {
      mat.uniforms.uBodyColor.value.setHex(bodyHex);
    },

    update(riderState, waves, t, dt, windX, windZ) {
      if (previousField !== waves) {
        for (const p of spray) p.life = 0;
        alphas.fill(0, crestCount);
        pending = 0;
        previousField = waves;
      }
      pockets.length = 0;

      const idx = waves.domIdx ?? 0;
      if (idx >= waves.n || waves.amp[idx] <= 1e-4 || waves.dirZ[idx] > -0.15) {
        points.visible = false;
        return;
      }
      points.visible = true;

      const ki = waves.k[idx];
      const wi = waves.omega[idx];
      const dx = waves.dirX[idx];
      const dz = waves.dirZ[idx];
      const ph0 = waves.phase[idx];
      const groundShift = waves.groundShiftAt(t);

      const centerX = riderState.x;
      const earthCenterX = centerX - groundShift;
      const { shift: sbCenter } = waves.sandbarShiftAndDeriv(earthCenterX);
      const startCenter = (waves.params.shoreFadeStart ?? -340) + sbCenter;
      const width = Math.max(1, waves.params.shoreFadeWidth ?? 260);
      const zMid = Math.min(riderState.z, startCenter - width * 0.42);
      const { dz: shoalDzMid } = waves.shoreShoalPhase(zMid, sbCenter, 0);
      const thMid = ki * (dx * centerX + dz * (zMid + shoalDzMid)) - wi * t + ph0;
      const baseCrestIdx = Math.round(thMid / (Math.PI * 2));

      const halfSpan = 155;
      const worldSpan = halfSpan * 2.0;

      for (let c = 0; c < MAX_CRESTS; c++) {
        const crestIdx = baseCrestIdx + (c - 1);
        const pBase = c * puffsPerCrest;

        // For multi-component seas (count > 1, e.g. Wushi/Zhuwei/Zhunan/Wanli), snap a 36-point
        // ridge lookup table onto the ACTUAL combined wave crests so 3D foam never floats in troughs!
        const useSnappedRidge = waves.n > 1;
        if (useSnappedRidge) {
          const stepLen = Math.max(4.0, Math.min(14.0, (Math.PI * 0.45) / Math.max(0.02, ki)));
          for (let s = 0; s <= CREST_SAMPLES; s++) {
            const sx = centerX - halfSpan + (s / CREST_SAMPLES) * worldSpan;
            let sz = waves.solvePrimaryCrestZ(sx, t, crestIdx);
            if (sz === null || !Number.isFinite(sz)) {
              ridgeZ[s] = NaN;
              ridgeEta[s] = 0;
              ridgeStrength[s] = 0;
              continue;
            }
            // Local gradient ascent along Z to lock onto the true combined multi-component crest peak
            let bestZ = sz;
            let bestEta = -1e9;
            for (let k = -2; k <= 2; k++) {
              const tz = sz + k * stepLen * 0.55;
              const te = waves.height(sx, tz, t);
              if (te > bestEta) {
                bestEta = te;
                bestZ = tz;
              }
            }
            sz = bestZ;
            for (let iter = 0; iter < 3; iter++) {
              waves.sample(sx, sz, t, Infinity, tmpSample);
              const shift = Math.max(-4.5, Math.min(4.5, tmpSample.dEdz * 14.0));
              sz += shift;
              if (Math.abs(shift) < 0.15) break;
            }
            const finalEta = waves.height(sx, sz, t);
            const infoS = waves.breakingInfo(sx, sz, t);
            const crestNorm = finalEta / Math.max(0.25, infoS.localHeight * 0.48);
            ridgeZ[s] = sz;
            ridgeEta[s] = finalEta;
            ridgeStrength[s] = smoothstep(0.32, 0.82, crestNorm);
          }
        }

        for (let ip = 0; ip < puffsPerCrest; ip++) {
          const pi = pBase + ip;
          const sIdx = pi * 5;
          const frac = seeds[sIdx];
          const phaseOff = seeds[sIdx + 1];
          const spd = seeds[sIdx + 2];
          const sizeRand = seeds[sIdx + 3];
          const jitter = seeds[sIdx + 4];

          // World-locked X so foam clouds stay naturally attached to the ocean as the rider carves
          const rawX = frac * worldSpan;
          const relX = ((((rawX - (centerX - groundShift)) % worldSpan) + worldSpan) % worldSpan) - halfSpan;
          const wx = centerX + relX;

          let wz;
          let eta;
          let crestStr = 1.0;

          if (useSnappedRidge) {
            const uSpan = Math.max(0, Math.min(1, (relX + halfSpan) / worldSpan)) * CREST_SAMPLES;
            const i0 = Math.min(CREST_SAMPLES - 1, Math.floor(uSpan));
            const f0 = uSpan - i0;
            const z0 = ridgeZ[i0];
            const z1 = ridgeZ[i0 + 1];
            if (!Number.isFinite(z0) || !Number.isFinite(z1)) {
              alphas[pi] = 0;
              continue;
            }
            wz = z0 + (z1 - z0) * f0;
            eta = ridgeEta[i0] + (ridgeEta[i0 + 1] - ridgeEta[i0]) * f0;
            crestStr = ridgeStrength[i0] + (ridgeStrength[i0 + 1] - ridgeStrength[i0]) * f0;
            if (crestStr <= 0.02) {
              alphas[pi] = 0;
              continue;
            }
          } else {
            wz = waves.solvePrimaryCrestZ(wx, t, crestIdx);
            if (wz === null || !Number.isFinite(wz)) {
              alphas[pi] = 0;
              continue;
            }
            eta = waves.height(wx, wz, t);
          }

          // Near the beach the plunging mesh owns both foam and spray.
          const shoreDistance = wz - (waves.site ? shoreline(waves.site,wx-groundShift-2720)-600 : zhunanBeachZ(wx-groundShift)) - (waves.local?.waterShift ?? waves.local?.shift ?? 0);
          const start=Math.max(46,1.22*(waves.shoreProfile?.distance??0));
          const offshore = Math.max(smoothstep(start,start+29,shoreDistance),smoothstep(115,180,Math.abs(wx-groundShift-2720)));
          if (!offshore) { alphas[pi]=0; continue; }
          const info = waves.breakingInfo(wx, wz, t);
          // Tight, crisp actively-breaking curling pocket (0.06 < stage < 0.62)!
          // Everything ahead (stage <= 0.06) is pure green wall; everything behind (stage >= 0.62) is surface whitewater!
          if (info.stage <= 0.06 || info.stage >= 0.62 || info.u >= 0.96) {
            alphas[pi] = 0;
            continue;
          }

          const stage = info.stage;
          const stageIn = smoothstep(0.06, 0.20, stage);
          const stageOut = 1.0 - smoothstep(0.42, 0.62, stage);
          const shoreOut = 1.0 - smoothstep(0.84, 0.96, info.u);
          const edgeFade = 1.0 - smoothstep(halfSpan * 0.82, halfSpan, Math.abs(relX));
          const vis = offshore * stageIn * stageOut * shoreOut * edgeFade * crestStr;
          if (vis <= 0.01) {
            alphas[pi] = 0;
            continue;
          }

          const hScale = Math.max(0.55, Math.min(2.1, info.localHeight * 0.56));

          // Local shoreward wave propagation unit vector
          const earthX = wx - groundShift;
          const sb = waves.sandbarShiftAndDeriv(earthX);
          const { dzScale, dzDx } = waves.shoreShoalPhase(wz, sb.shift, sb.dShiftDx);
          let fx = dx + dz * dzDx;
          let fz = dz * dzScale;
          const fLen = Math.hypot(fx, fz) || 1;
          fx /= fLen;
          fz /= fLen;

          const shoalCurl = waves.shoreShoalCurl(wz, sb.shift);
          const anchorX = wx + fx * (1.35 * shoalCurl * hScale);
          const anchorZ = wz + fz * (1.35 * shoalCurl * hScale);

          // Feed directional lip spray emitters to fx.js
          if (ip % 55 === 0 && stage > 0.20 && stage < 0.84 && Math.abs(relX) < 140 && Math.abs(wz - riderState.z) < 140) {
            pockets.push({
              x: anchorX + fx * (0.85 * hScale),
              y: eta + 0.22 * hScale,
              z: anchorZ + fz * (0.85 * hScale),
              fx,
              fz,
              stage,
              power: Math.min(1.6, hScale * (0.9 + 0.45 * vis)),
            });
          }

          const life = (phaseOff + t * (0.72 + 0.35 * stage) * spd) % 1.0;
          const bore = smoothstep(0.34, 0.80, stage);
          const role = ip % 10;

          let fwdArc, upArc, puffSize, puffAlpha, puffShade;

          if (role < 6) {
            // Layer A (60%): Dense churning whitewater wall tumbling forward & down the front face!
            fwdArc = (0.0 + life * (2.5 + 3.0 * bore) + jitter * 0.28) * hScale;
            upArc =
              (0.36 * Math.sin(Math.min(1, life * 1.45) * Math.PI) -
                Math.pow(life, 1.45) * (1.10 + 0.50 * bore) +
                jitter * 0.14) *
              hScale;
            const env = Math.sin(life * Math.PI);
            puffSize = (1.65 + life * (1.75 + 1.10 * bore)) * sizeRand * hScale;
            puffAlpha = vis * Math.pow(env, 0.42) * (0.58 + 0.28 * bore);
            puffShade = Math.max(0.18, Math.min(1.0, 0.98 - life * 0.50 + jitter * 0.14));
          } else if (role < 8) {
            // Layer B (20%): High-arcing curling lip spray pitching up & forward out of the crest!
            fwdArc = (0.15 + life * (3.1 + 1.9 * bore) + jitter * 0.22) * hScale;
            upArc =
              (0.72 * Math.sin(life * Math.PI) -
                Math.pow(life, 1.85) * 0.92 +
                jitter * 0.12) *
              hScale;
            const env = Math.sin(life * Math.PI);
            puffSize = (0.95 + life * 1.15) * sizeRand * hScale;
            puffAlpha = vis * Math.pow(env, 0.52) * 0.68;
            puffShade = 0.94;
          } else {
            // Layer C (20%): Trailing foamy wash lingering on the water surface right behind the tumbling bore
            fwdArc = (-0.4 - life * (2.2 + 2.2 * bore) + jitter * 0.32) * hScale;
            upArc = -0.15 * hScale;
            const env = Math.sin(life * Math.PI);
            puffSize = (1.90 + life * 1.95) * sizeRand * hScale;
            puffAlpha = vis * Math.pow(env, 0.58) * (0.32 + 0.24 * bore);
            puffShade = 0.70;
          }

          const px = anchorX + fx * fwdArc;
          const pz = anchorZ + fz * fwdArc;
          const localWaterY = waves.height(px, pz, t);
          const py = role >= 8 ? localWaterY + 0.06 : Math.max(localWaterY + 0.06, eta + upArc);

          positions[pi * 3] = px;
          positions[pi * 3 + 1] = py;
          positions[pi * 3 + 2] = pz;

          sizes[pi] = puffSize;
          const fit=waves.shoreProfile?.curl;
          alphas[pi] = puffAlpha*(1-.76*(fit?.shoreWash??0)-.44*(fit?.bayWash??0));
          rots[pi] = phaseOff * Math.PI * 2 + t * (2.4 + 2.0 * spd) * (jitter >= 0 ? 1 : -1);
          shades[pi] = puffShade;
        }
      }

      updateSpray(dt, windX, windZ);
      posAttr.needsUpdate = true;
      sizeAttr.needsUpdate = true;
      alphaAttr.needsUpdate = true;
      rotAttr.needsUpdate = true;
      shadeAttr.needsUpdate = true;
    },
  };
}
