import {swellHeight} from './outerSwell.js?v=set1';
import {createBayLip} from './bayLip.js?v=set1';
import {capacity} from './scattering.js?v=scatter6';
import * as THREE from './three.module.min.js';
import { MAX_WAVE_COMPONENTS, WAVE_SURFACE_GLSL, mulberry32 } from './waves.js?v=scatter6';
import { SURFACE_GLSL, createShoreSpray } from './shoreBreak.js?v=set1';
import { SKY_COMMON_GLSL } from './sky.js';

/**
 * Generates a tileable 256x256 anisotropic gradient-noise & domain-warped fBM ocean map:
 *   R, G : Wind-aligned anisotropic Perlin gradient-noise micro-wave slopes (sx, sz)
 *   B    : Domain-warped multi-octave ragged sea-foam lace (zero geometric/honeycomb artifacts)
 *   A    : Irregular wind-sheared Langmuir streak & gust density
 */
function createNaturalOceanTexture(size = 256, seed = 88421) {
  const rng = mulberry32(seed);

  // Tileable 2D Perlin gradient noise layer with independent X/Y periods (for wind anisotropy!)
  const makeGradLayer = (px, py) => {
    const gx = new Float32Array(px * py);
    const gy = new Float32Array(px * py);
    for (let i = 0; i < px * py; i++) {
      const a = rng() * Math.PI * 2;
      gx[i] = Math.cos(a);
      gy[i] = Math.sin(a);
    }
    return { px, py, gx, gy };
  };

  const evalGrad = (L, u, v) => {
    const { px, py, gx, gy } = L;
    const x = (((u % 1) + 1) % 1) * px;
    const y = (((v % 1) + 1) % 1) * py;
    const x0 = Math.floor(x) % px;
    const y0 = Math.floor(y) % py;
    const x1 = (x0 + 1) % px;
    const y1 = (y0 + 1) % py;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    // Quintic C2 fade curve (completely eliminates grid-axis creases!)
    const sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);

    const i00 = y0 * px + x0;
    const i10 = y0 * px + x1;
    const i01 = y1 * px + x0;
    const i11 = y1 * px + x1;

    const n00 = gx[i00] * fx + gy[i00] * fy;
    const n10 = gx[i10] * (fx - 1) + gy[i10] * fy;
    const n01 = gx[i01] * fx + gy[i01] * (fy - 1);
    const n11 = gx[i11] * (fx - 1) + gy[i11] * (fy - 1);

    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return nx0 + (nx1 - nx0) * sy;
  };

  // Anisotropic wind-chop octaves: higher frequency along wind (u), wider crests across wind (v)
  const chopLayers = [
    { L: makeGradLayer(7, 4), w: 0.44 },
    { L: makeGradLayer(14, 8), w: 0.30 },
    { L: makeGradLayer(26, 15), w: 0.16 },
    { L: makeGradLayer(48, 30), w: 0.10 },
  ];

  // Domain-warped fBM layers for natural organic ragged sea-foam lace
  const warpX = makeGradLayer(6, 6);
  const warpY = makeGradLayer(6, 6);
  const foamOcts = [
    { L: makeGradLayer(8, 8), w: 0.46 },
    { L: makeGradLayer(17, 17), w: 0.30 },
    { L: makeGradLayer(34, 34), w: 0.16 },
    { L: makeGradLayer(64, 64), w: 0.08 },
  ];

  // Wind-sheared Langmuir streak layers (stretched 1:5 along wind axis)
  const streakA = makeGradLayer(3, 14);
  const streakB = makeGradLayer(5, 26);

  const hBuf = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      let h = 0;
      for (const c of chopLayers) h += c.w * evalGrad(c.L, u, v);
      // Natural sharp-crested, rounded-trough capillary wave profile
      hBuf[y * size + x] = h + 0.42 * (h * h - 0.12);
    }
  }

  // RMS-normalize central-difference slopes for crisp physical normal perturbation
  const sxBuf = new Float32Array(size * size);
  const szBuf = new Float32Array(size * size);
  let sumSq = 0;
  for (let y = 0; y < size; y++) {
    const yUp = ((y + 1) % size) * size;
    const yDn = ((y + size - 1) % size) * size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const xR = (x + 1) % size;
      const xL = (x + size - 1) % size;
      const idx = row + x;
      const dx = hBuf[row + xR] - hBuf[row + xL];
      const dz = hBuf[yUp + x] - hBuf[yDn + x];
      sxBuf[idx] = dx;
      szBuf[idx] = dz;
      sumSq += dx * dx + dz * dz;
    }
  }
  const rms = Math.sqrt(sumSq / (size * size)) || 1;
  const normGain = 0.22 / rms;

  const rgba = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const v = y / size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = row + x;

      const sx = Math.max(-0.5, Math.min(0.5, sxBuf[idx] * normGain));
      const sz = Math.max(-0.5, Math.min(0.5, szBuf[idx] * normGain));

      // Organic domain-warped sea-foam lace: fibrous filaments + irregular frothy patches
      const wu = u + evalGrad(warpX, u, v) * 0.085;
      const wv = v + evalGrad(warpY, u, v) * 0.085;
      let fbm = 0;
      let ridge = 0;
      for (const fo of foamOcts) {
        const val = evalGrad(fo.L, wu, wv);
        fbm += fo.w * val;
        // Ridged filaments around zero crossings -> delicate webbed foam lace
        ridge += fo.w * Math.pow(Math.max(0, 1.0 - Math.abs(val) * 3.4), 2.0);
      }
      const patch = Math.max(0, Math.min(1, 0.5 + fbm * 1.65));
      const foamLace = Math.max(0, Math.min(1, patch * 0.55 + ridge * 0.62));

      // Irregular wind-sheared Langmuir streaks (zero periodic sine banding)
      const st = 0.65 * evalGrad(streakA, u, v + evalGrad(warpY, u, v) * 0.03) + 0.35 * evalGrad(streakB, u, v);
      const streak = Math.max(0, Math.min(1, 0.5 + st * 1.4));

      const p = idx * 4;
      rgba[p] = Math.round((0.5 + sx) * 255);
      rgba[p + 1] = Math.round((0.5 + sz) * 255);
      rgba[p + 2] = Math.round(foamLace * 255);
      rgba[p + 3] = Math.round(streak * 255);
    }
  }

  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a single-draw-call multi-resolution square-grid ocean mesh centered on the rider.
 */
function buildAdaptiveOceanGeometry(quality = 'high') {
  const halfSteps = quality === 'low' ? 92 : quality === 'mid' ? 136 : 168;
  const maxExtent = 4200;
  const N = halfSteps * 2 + 1;

  const axis = new Float32Array(N);
  const cell = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const u = (i - halfSteps) / halfSteps;
    const s = Math.sign(u);
    const a = Math.abs(u);
    // Keep most samples in the visible breaker zone, then stretch to the horizon.
    const outer = Math.max(0, (a - .72) / .28);
    axis[i] = s * (26*a + 104*a*a*a + (maxExtent - 130)*outer**4);
  }
  for (let i = 0; i < N; i++) {
    const prev = i > 0 ? axis[i - 1] : axis[i];
    const next = i < N - 1 ? axis[i + 1] : axis[i];
    cell[i] = Math.max(0.4, (next - prev) * 0.5);
  }

  // Extra shore-normal rows resolve the overturning lip even from offshore.
  const shoreRows = [];
  const step = quality === 'low' ? 0.28 : 0.19;
  for (let z = -642; z <= -529; z += step) shoreRows.push(z);
  const rowCount = N + shoreRows.length;
  const positions = new Float32Array(rowCount * N * 3);
  const lodCells = new Float32Array(rowCount * N);
  const idxCount = (N - 1) * (rowCount - 1) * 6;
  const indices = new Uint32Array(idxCount);
  let ii = 0;
  for (let iz = 0; iz < rowCount - 1; iz++) {
    for (let ix = 0; ix < N - 1; ix++) {
      const a = iz * N + ix;
      const b = a + 1;
      const c = a + N;
      const d = c + 1;
      indices[ii++] = a;
      indices[ii++] = c;
      indices[ii++] = b;
      indices[ii++] = b;
      indices[ii++] = c;
      indices[ii++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aCellSize', new THREE.BufferAttribute(lodCells, 1));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  let lastZ,lastExtension;
  geo.userData.center = (oz,extension) => {
    if (oz === lastZ && lastExtension===extension) return;
    lastExtension=extension;
    lastZ = oz;
    const sorted = Array.from(axis);
    // Distribute the same rows over the whole break zone on the shallow bay shelf.
    for (const z of shoreRows) sorted.push(z-oz+extension*(z+642)/113);
    sorted.sort((a,b)=>a-b);
    for (let iz=0; iz<sorted.length; iz++) {
      const dz = Math.abs(sorted[iz+1] - sorted[iz]);
      for (let ix=0; ix<N; ix++) {
        const k=iz*N+ix;
        positions[k*3]=axis[ix];
        positions[k*3+2]=sorted[iz];
        lodCells[k]=Math.max(cell[ix],dz || step);
      }
    }
    geo.attributes.position.needsUpdate = geo.attributes.aCellSize.needsUpdate = true;
  };
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), maxExtent * 1.5);
  return geo;
}

export function createOceanModule(scene, atmos, quality = 'high') {
  const geo = buildAdaptiveOceanGeometry(quality);
  const oceanMap = createNaturalOceanTexture(256, 88421);

  const waveVecs = Array.from({ length: MAX_WAVE_COMPONENTS }, () => new THREE.Vector4());
  const harmVecs = Array.from({ length: MAX_WAVE_COMPONENTS }, () => new THREE.Vector2());
  const boatWakePosVecs = [new THREE.Vector4(0, 0, 0, 1), new THREE.Vector4(0, 0, 0, 1)];
  const boatWakeInfoVecs = [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)];
  const waveFlat = new Float32Array(MAX_WAVE_COMPONENTS * 4);
  const harmFlat = new Float32Array(MAX_WAVE_COMPONENTS * 2);

  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...atmos.uniforms,
      uFlat:{value:0}, uBeachRun:{value:0},
      uShoulder:{value:new THREE.Vector4()},
      uLines:{value:new THREE.Vector3()},
      uWashFit:{value:new THREE.Vector2()},
      uWaterShift:{value:0}, uRail:{value:new THREE.Vector4()}, uBoardX:{value:0}, uGameFlow:{value:0}, uOuterHeight:{value:0}, uBreakActivity:{value:1}, uLipTide:{value:1}, uBayBreak:{value:0}, uLipShape:{value:new THREE.Vector2(1,1)},
      uEyeDepth:{value:-1},
      uWave: { value: waveVecs },
      uWaveHarm: { value: harmVecs },
      uWaveCount: { value: 18 },
      uShoreParams: { value: new THREE.Vector4(-340, 260, 0.35, 0) },
      uShelterA: { value: new THREE.Vector4(0, 0, 0, 0) },
      uShelterB: { value: new THREE.Vector4(0, 90, 1.0, 0) },
      uSandbar: { value: new THREE.Vector4(0, 1, 0, 0) },
      uReefShoal: { value: new THREE.Vector4(0, 0, 320, 0) },
      uReefShoalB: { value: new THREE.Vector4(1, 0, 155, 0) },
      uSetGroup: { value: new THREE.Vector4(0, 0, 0, 0) },
      uBoatWakePos: { value: boatWakePosVecs },
      uBoatWakeInfo: { value: boatWakeInfoVecs },
      uForeWaveA: { value: new THREE.Vector4(0, 26, 66, 108) },
      uForeWaveB: { value: new THREE.Vector4(0, 0, 0, 0) },
      uForeWaveC: { value: new THREE.Vector4(8.2, 8.8, 9.4, 0) },
      uWalls:{value:Array.from({length:capacity},()=>new THREE.Vector4())},
      uArmor:{value:Array.from({length:capacity},()=>new THREE.Vector4())},
      uWallCount:{value:0},
      uLocal: { value: new THREE.Vector4() },
      uReach: { value: 0 },
      uSpan: { value: .5 },
      uCoastCurve: { value: new THREE.Vector2() },
      uSurf: { value: new THREE.Vector4() },
      uBreaker: { value: new THREE.Vector4() },
      uApproach: { value: new THREE.Vector4() },
      uCrestScale: { value: 1.0 },
      uOrigin: { value: new THREE.Vector2(0, 0) },
      uRiderPosDir: { value: new THREE.Vector4(0, 0, 1, 0) },
      uRiderSpeed: { value: 0 },
      uWakeStrength: { value: 0.14 },
      uOceanMap: { value: oceanMap },
      uGust: { value: new THREE.Vector4() },
      uWindTravel: { value: 0 },
      uPrimaryCount: { value: 0 },
      uWindVec: { value: new THREE.Vector3(1, 0, 1) },
      uBodyColor: { value: new THREE.Color(0x1c4e68) },
      uShallowColor: { value: new THREE.Color(0x256d7c) },
      uScatterColor: { value: new THREE.Color(0x248c8c) },
      uFoamColor: { value: new THREE.Color(0xf2f7fa) },
      uMilkySea: { value: new THREE.Vector4(0, 0, 320, 0) }, // x: earthX, y: worldZ, z: radius, w: strength
    },
    vertexShader: /* glsl */ `
      ${WAVE_SURFACE_GLSL}
      attribute float aCellSize;
      uniform vec4 uRail;
      uniform vec2 uOrigin;
      ${SURFACE_GLSL}

      varying vec3 vWorldPos;
      varying vec2 vSlope;
      varying float vCrest;
      varying float vDist;
      varying float vShoreDamp;
      varying vec2 vLightSlope;
      varying float vCompression;
      varying float vBreakStage;
      varying float vGustSpeed;

      void main() {
        vec2 localXZ = position.xz;
        // Redistribute existing vertices around the board. The monotonic
        // warp leaves the horizon unchanged and keeps shore rows ordered.
        if(uGameFlow>.5){
          vec2 relative=localXZ-(uRail.xy-uOrigin);
          localXZ-=.69*relative*(1.-smoothstep(vec2(1.1),vec2(13.,10.),abs(relative)));
        }
        vec2 curlXZ;
        float windEta;
        vec2 scattered;
        vec4 surf = evalOceanSurface(localXZ, aCellSize, curlXZ, vGustSpeed, windEta, scattered);
        float dist = length(localXZ);
        float horizonAtten = 1.0 - smoothstep(1400.0, 3900.0, dist);
        float eta = surf.x * horizonAtten;

        // Subtle organic 3D surface roughness on steep breaking lips
        float slopeMag = length(surf.yz);
        float breakMask = smoothstep(0.62, 1.15, surf.w + slopeMag * 1.35) * (1.0 - smoothstep(110.0, 380.0, dist));
        vec2 wp = uOrigin + localXZ;
        float lipRough = (sin(wp.x * 1.17 - uTime * 5.8 + wp.y * 0.73) * cos(wp.y * 1.43 + uTime * 4.4 - wp.x * 0.61)) * 0.095 * breakMask;

        vec3 displaced = vec3(localXZ.x + curlXZ.x * horizonAtten, eta + lipRough, localXZ.y + curlXZ.y * horizonAtten);
        vec4 worldPos = modelMatrix * vec4(displaced, 1.0);

        float earthX = localXZ.x + uShelterB.x;
        float shoalCurl = evalShoreShoalCurl(worldPos.z, earthX);
        // Avoid applying both the offshore curl and the beach lip to one crest.
        float nearBeach = surfBlend(wp.y-beachLine(earthX));
        worldPos.xz = mix(worldPos.xz,wp,nearBeach*(1.0-smoothstep(115.0,180.0,abs(earthX-2720.0))));
        vec3 base = worldPos.xyz;
        shoalingWave(worldPos.xyz,windEta,scattered,vShore,vTrail);
        // Steep hollow face shading boost where the 3D curling lip pitches forward
        vSlope = surf.yz * horizonAtten * (1.0 + 0.55 * shoalCurl * smoothstep(0.05, 0.85, surf.w));
        vLightSlope = vSlope;
        vCompression = 0.;
        // Evaluate the displaced tangents at vertices so highlights cross
        // triangle boundaries continuously, including the folded front.
        if (vShore.x > .001 && vShore.w > -10.) {
          const float h = .065;
          vec3 px = base + vec3(h,0.,0.);
          vec3 pz = base + vec3(0.,0.,h);
          vec4 unusedShore;
          float unusedTrail;
          shoalingWave(px,windEta,scattered,unusedShore,unusedTrail);
          shoalingWave(pz,windEta,scattered,unusedShore,unusedTrail);
          vec3 normalSurf = cross(pz-worldPos.xyz,px-worldPos.xyz)/(h*h);
          // Projected area of the two displaced tangents (horizontal
          // Jacobian). Reuse the normal samples instead of tracing particles.
          vCompression = (1.-smoothstep(.18,.89,normalSurf.y))*vShore.x;
          vec2 slopeSurf = -normalSurf.xz/max(.24,abs(normalSurf.y));
          vLightSlope = mix(vSlope,slopeSurf,vShore.x);
        }
        if(uGameFlow>.5 && uRail.w>.001){
          vec2 rel=worldPos.xz-uRail.xy;
          float c=cos(uRail.z),s=sin(uRail.z);
          vec2 board=mat2(c,-s,s,c)*rel;
          float aft=1.04-board.y;
          float band=abs(board.x)-(.111+.27*aft);
          float push=smoothstep(0.,.39,aft)*(1.-smoothstep(.48,2.6,aft))*uRail.w;
          float crest=exp(-62.*band*band);
          worldPos.y+=push*crest*(.074+.018*sin(18.*board.y+uTime*10.));
        }
        vWorldPos = worldPos.xyz;
        vCrest = surf.w * horizonAtten;
        vDist = dist;
        vShoreDamp = evalShoreDamp(worldPos.z, earthX);
        float vSetF = 1.0;
        if (uSetGroup.w > 0.0001) {
          float gPh = dot(uSetGroup.xy, localXZ) + uSetGroup.z;
          float w01 = 0.5 + 0.5 * cos(gPh);
          vSetF = (1.0 - uSetGroup.w) + (1.28 * uSetGroup.w) * pow(max(1e-5, w01), 0.9);
        }
        vBreakStage = evalBreakStage(worldPos.z, earthX, vShoreDamp, vSetF);

        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      ${SKY_COMMON_GLSL}
      uniform float uTime;
      uniform float uEyeDepth,uGameFlow,uBayBreak;
      varying vec4 vShore;
      varying float vTrail;
      uniform float uFlat;
      uniform float uBeachRun;
      uniform vec3 uLines;
      uniform vec2 uWashFit;
      uniform vec4 uBreaker;
      uniform vec4 uSurf;
      uniform vec4 uLocal;
      uniform sampler2D uOceanMap;
      uniform vec4 uRiderPosDir;
      uniform float uRiderSpeed;
      uniform float uWakeStrength;
      uniform vec3 uWindVec;
      uniform vec3 uBodyColor;
      uniform vec3 uShallowColor;
      uniform vec3 uScatterColor;
      uniform vec3 uFoamColor;
      uniform vec4 uMilkySea;
      uniform vec4 uShelterB;
      uniform vec4 uRail;
      uniform vec2 uOrigin;
      uniform vec4 uBoatWakePos[2];
      uniform vec4 uBoatWakeInfo[2];

      varying vec3 vWorldPos;
      varying vec2 vSlope;
      varying float vCrest;
      varying float vDist;
      varying float vShoreDamp;
      varying vec2 vLightSlope;
      varying float vCompression;
      varying float vBreakStage;
      varying float vGustSpeed;

      float ggxNDF(float ndh, float alpha) {
        float a2 = alpha * alpha;
        float d = ndh * ndh * (a2 - 1.0) + 1.0;
        return a2 / max(3.14159265 * d * d, 1e-5);
      }

      void main() {
        vec2 p = vWorldPos.xz;
        vec3 toCam = cameraPosition - vWorldPos;
        float dist = length(toCam);
        vec3 V = toCam / max(dist, 1e-4);

        // Screen-space pixel footprint (meters) for natural photographic mip roughness & zero aliasing
        vec2 dpx = dFdx(p);
        vec2 dpy = dFdy(p);
        float footprint = max(length(dpx), length(dpy));
        float farRoughBoost = clamp(log2(max(footprint, 0.08) / 0.08) * 0.022, 0.0, 0.16);

        // Fade subpixel capillaries into a broader specular lobe. Use the
        // projected pixel footprint so close, grazing views also stay stable.
        float shelf = vShore.x;
        float filtered = shelf*smoothstep(.015,.14,footprint);
        farRoughBoost += .037*filtered;
        float midFade = 1.0 - smoothstep(220.0, 2100.0, dist);
        float nearFade = 1.0 - smoothstep(70.0, 520.0, dist);

        // Wind-aligned coordinate basis so ripples & streaks naturally follow the real wind direction
        vec2 wDir = uWindVec.xy;
        vec2 wPerp = vec2(-wDir.y, wDir.x);
        vec2 pw = vec2(dot(p, wDir), dot(p, wPerp));
        float t = uTime;

        // 4 non-harmonic rotated octaves of wind-shredded chop & fine light-catching ripples
        vec2 uv0 = pw * 0.034 - vec2(t * 0.068, t * 0.012);
        vec2 r1 = vec2(pw.x * 0.92 - pw.y * 0.39, pw.x * 0.39 + pw.y * 0.92);
        vec2 uv1 = r1 * 0.115 - vec2(t * 0.15, -t * 0.04);
        vec2 r2 = vec2(pw.x * 0.78 + pw.y * 0.62, -pw.x * 0.62 + pw.y * 0.78);
        vec2 uv2 = r2 * 0.32 - vec2(t * 0.24, t * 0.072);
        vec2 r3 = vec2(pw.x * 0.45 - pw.y * 0.89, pw.x * 0.89 + pw.y * 0.45);
        vec2 uv3 = r3 * 0.82 - vec2(t * 0.36, -t * 0.13);

        vec4 m0 = texture2D(uOceanMap, uv0);
        vec4 m1 = texture2D(uOceanMap, uv1);
        vec4 m2 = texture2D(uOceanMap, uv2);
        vec4 m3 = texture2D(uOceanMap, uv3);

        // Natural gustiness & inshore sheltering (gusts visibly roughen & shred patches of water!)
        float gust = 0.72 + 0.62 * m0.a;
        float roughness = vGustSpeed > 0.0 ? clamp(vGustSpeed / 11.5, 0.35, 1.7) : uWindVec.z;
        float windAmp = roughness * (0.58+0.87*uLocal.y) * gust * (0.64 + 0.36 * smoothstep(0.15, 0.65, vShoreDamp));

        // Crisp multi-scale wind-chop & capillary ripple slopes for vivid surface light-and-shadow texture
        vec2 s0w = (m0.rg - 0.5) * 1.35;
        vec2 s1r = (m1.rg - 0.5) * 1.65;
        vec2 s1w = vec2(s1r.x * 0.92 + s1r.y * 0.39, -s1r.x * 0.39 + s1r.y * 0.92);
        vec2 s2r = (m2.rg - 0.5) * 1.55 * midFade;
        vec2 s2w = vec2(s2r.x * 0.78 - s2r.y * 0.62, s2r.x * 0.62 + s2r.y * 0.78);
        vec2 s3r = (m3.rg - 0.5) * 1.18 * nearFade;
        vec2 s3w = vec2(s3r.x * 0.45 + s3r.y * 0.89, -s3r.x * 0.89 + s3r.y * 0.45);

        vec2 microWindSlope = (s0w + s1w + s2w + s3w) * windAmp;
        // Convert wind-space slope back to world XZ
        vec2 microWorld = wDir * microWindSlope.x + wPerp * microWindSlope.y;

        // Extra turbulent fine chop on steep breaking wave lips (noise-driven, zero sine striping!)
        float macroSlope = length(vSlope);
        float breakEnergy = smoothstep(0.45, 1.02, vCrest + macroSlope * 1.35);
        vec2 breakJitter = (wDir * (m3.r - 0.5) + wPerp * (m3.g - 0.5)) * 0.95 * breakEnergy * nearFade;

        microWorld *= 1.-.26*filtered;
        breakJitter *= 1.-.72*filtered;
        float cleanSurf=dot(uLines,vec3(1.));
        microWorld*=1.-cleanSurf*(.14+.23*shelf);
        vec2 localSlope = vLightSlope;
        float railFoam=0.;
        if(uGameFlow>.5){
          vec2 rel=vWorldPos.xz-uRail.xy;
          float c=cos(uRail.z),s=sin(uRail.z);
          vec2 board=mat2(c,-s,s,c)*rel;
          float aft=1.04-board.y;
          float band=abs(board.x)-(.111+.27*aft);
          float push=smoothstep(0.,.39,aft)*(1.-smoothstep(.48,2.6,aft))*uRail.w;
          float ridge=exp(-62.*band*band)*push;
          localSlope-=9.*band*ridge*mat2(c,s,-s,c)*vec2(sign(board.x),.27);
          railFoam=push*(1.-smoothstep(.02,.19+.085*aft,abs(band+.09*(m2.a-.5))));
          // Preserve small wind ripples in the foreground, but soften glitter
          // where multiple wavelets fall inside the same screen pixel.
          microWorld*=.84-.31*smoothstep(.008,.059,footprint);
          breakJitter*=.52;
        }
        vec2 totalSlope = localSlope + microWorld + breakJitter;
        vec3 N = normalize(vec3(-totalSlope.x, 1.0, -totalSlope.y));

        // Wind-roughened Fresnel: strong wind shreds mirror reflections into matte broken-up sky sheen
        float ndv = max(dot(N, V), 0.02);
        float roughDamp = clamp(1.0 - 0.24 * windAmp, 0.55, 0.86);
        float fresnel = (0.02 + 0.98 * pow(1.0 - ndv, 5.0)) * roughDamp;

        // Macro wave-shape normal (separate from fine chop) for clear, unmistakable 3D wave shadows & troughs!
        vec3 macroN = normalize(vec3(-localSlope.x, 1.0, -localSlope.y));
        float macroSun = max(dot(macroN, uSunDir), 0.0);
        // Deep shadow on the shaded/back face & lower trough of each wave so swells read effortlessly
        float faceShadow = mix(0.46, 1.08, smoothstep(0.18, 0.86, macroSun));
        float troughOcc = mix(0.62, 1.06, smoothstep(-0.82, 0.55, vCrest));
        float macroAO = faceShadow * troughOcc;

        vec3 R = reflect(-V, N);
        R.y = max(R.y, 0.02);
        // Wave troughs & shaded backs self-occlude low-horizon sky glare, keeping shadows rich and deep
        vec3 skyAvg = mix(uSkyZenith, uSkyHorizon, 0.45);
        vec3 skyRefl = mix(evalSky(R), skyAvg, clamp(0.16 + 0.18 * windAmp + farRoughBoost, 0.16, 0.50))
                     * (0.48 + 0.30 * macroAO);

        // Vibrant, opaque daytime Taiwan Strait seawater with crisp ripple & macro wave shadow contrast
        float shallowMask = 1.0 - smoothstep(0.32, 0.92, vShoreDamp);
        float ndl = max(dot(N, uSunDir), 0.0);
        float rippleShade = 0.72 + 0.46 * ndl;
        vec3 waterCol = mix(uBodyColor, uShallowColor, shallowMask * 0.62) * macroAO * rippleShade * 1.18;

        // Authentic Turtle Island Milky Sea (牛奶海): marbled, streaky Tiffany-blue & creamy-white hydrothermal currents!
        if (uMilkySea.w > 0.01) {
          float earthXFrag = vWorldPos.x - uOrigin.x + uShelterB.x;
          vec2 mp = (vec2(earthXFrag, vWorldPos.z) - uMilkySea.xy) / max(1.0, uMilkySea.z);
          // Stretch plume along coastal current & swirl with multi-octave ocean texture
          mp.x *= 0.72;
          float mr = length(mp);
          if (mr < 1.35) {
            vec2 mUv1 = mp * 0.65 + vec2(t * 0.004, -t * 0.006);
            vec2 mUv2 = mp * 1.85 - vec2(t * 0.007, t * 0.005);
            float streak1 = texture2D(uOceanMap, mUv1 + (m0.rg - 0.5) * 0.18).b;
            float streak2 = texture2D(uOceanMap, mUv2 + (m1.rg - 0.5) * 0.22).a;
            float marble = clamp(streak1 * 0.62 + streak2 * 0.52, 0.0, 1.0);
            float outerMask = smoothstep(1.22, 0.18, mr + (marble - 0.5) * 0.42);
            float creamCore = smoothstep(0.78, 0.12, mr + (streak2 - 0.5) * 0.35) * smoothstep(0.28, 0.78, marble);
            vec3 tiffanyBlue = vec3(0.26, 0.78, 0.86) * (0.78 + 0.32 * ndl);
            vec3 creamyMilk = vec3(0.84, 0.96, 0.98) * (0.84 + 0.22 * ndl);
            vec3 milkyCol = mix(tiffanyBlue, creamyMilk, clamp(creamCore * 0.92 + marble * 0.32, 0.0, 1.0));
            waterCol = mix(waterCol, milkyCol * (0.78 + 0.28 * macroAO), clamp(outerMask * uMilkySea.w, 0.0, 0.94));
          }
        }

        // Subtle backlit turquoise tint on upper wave crests
        float sunForward = pow(max(dot(V, -uSunDir), 0.0), 4.0);
        float crestThin = smoothstep(0.45, 1.15, vCrest + macroSlope * 0.65);
        waterCol += uScatterColor * crestThin * (0.14 + 0.86 * sunForward) * 0.18;

        // Subtle aerated subsurface churn strictly beneath breaking whitecaps
        float subBubble = smoothstep(0.65, 1.12, vCrest + macroSlope * 1.1) * m1.b;
        waterCol = mix(waterCol, mix(uScatterColor, uFoamColor, 0.28), subBubble * 0.18 * midFade);

        // Combine deep seawater and crisp wind-rippled sky reflection
        vec3 col = mix(waterCol, skyRefl, clamp(fresnel * (0.42 + 0.22 * macroAO), 0.02, 0.56));

        // Darker wind patches travel with the same front felt by the rider.
        col *= 1.0 - 0.16 * smoothstep(9.0, 16.5, vGustSpeed) * midFade;

        // Lively wind-chopped sun ripple shimmer (stronger on sunlit crests, subdued in wave shadows)
        vec3 H = normalize(V + uSunDir);
        float ndh = max(dot(N, H), 0.0);
        float roughTight = clamp(0.038 + 0.026 * windAmp + farRoughBoost * 0.75, 0.035, 0.17);
        float roughBroad = clamp(0.16 + 0.08 * windAmp + farRoughBoost, 0.14, 0.38);
        float glitter = ggxNDF(ndh, roughTight) * 0.038 + ggxNDF(ndh, roughBroad) * 0.009;
        col += uSunColor * min(glitter * (0.30 + 0.70 * fresnel) * (0.35 + 0.65 * faceShadow), 1.15);

        // --- Photographic Sea Foam: Organic Ragged Lace + Wispy Windrows + Foil/Hull Wake ---
        float lace = clamp(m0.b * 0.45 + m1.b * 0.58 + m2.b * 0.38 * midFade + m3.b * 0.18 * nearFade, 0.0, 1.0);

        // 1. Surface whitewater ONLY for already-collapsed waves (vBreakStage >= 0.44) — crisp handoff from the curling pocket!
        float collapsed = smoothstep(0.42, 0.62, vBreakStage);
        float boreBand = smoothstep(0.05, 0.72, vCrest + macroSlope * 0.85 + (m0.a - 0.5) * 0.25);
        float boreCore = smoothstep(0.32, 0.88, vCrest + macroSlope * 0.65) * (0.65 + 0.35 * m2.b);
        float trailWash = smoothstep(0.58, 0.92, vBreakStage) * smoothstep(0.38, 0.82, lace) * 0.38;
        float whitecap = collapsed * clamp(boreBand * smoothstep(0.22, 0.72, lace) * 0.88 + boreCore * 0.72 + trailWash, 0.0, 0.92);

        // Spilling offshore crests. Existing texture channels break up the
        // leading edge without an extra texture fetch on mobile.
        float windBreak = smoothstep(6.0, 16.0, vGustSpeed);
        float lip = smoothstep(0.48, 1.18, vCrest + macroSlope * 1.6);
        float flecks = smoothstep(0.46, 0.82, lace * 0.7 + m0.a * 0.3 + windBreak * 0.13);
        whitecap = max(whitecap, windBreak * lip * flecks * 0.86 * midFade);

        // 2. Natural irregular Langmuir windrows (noise-only, zero regular stripes)
        float windStreakTex = texture2D(uOceanMap, vec2(pw.x * 0.008 - t * 0.015, pw.y * 0.028) + (m0.rg - 0.5) * 0.12).a;
        float windrows = smoothstep(0.66, 0.92, windStreakTex) * smoothstep(0.35, 0.78, lace)
                       * smoothstep(0.8, 1.4, roughness) * 0.24 * midFade;

        // 3. Rider wake: razor-thin hairline on foil (0.14), full frothy V-wake on water (0.92)
        vec2 relR = p - uRiderPosDir.xy;
        vec2 rFwd = uRiderPosDir.zw;
        vec2 rSide = vec2(-rFwd.y, rFwd.x);
        float behind = -dot(relR, rFwd);
        float lateral = abs(dot(relR, rSide));
        float wakeFoam = 0.0;
        if (behind > -0.8 && behind < 26.0 && lateral < 6.5) {
          float speedK = smoothstep(1.5, 7.5, uRiderSpeed);
          float fadeLen = exp(-max(0.0, behind) * (uWakeStrength < 0.4 ? 0.26 : 0.11));
          float halfW = uWakeStrength < 0.4 ? (0.14 + max(0.0, behind) * 0.022) : (0.40 + max(0.0, behind) * 0.13);
          float core = exp(-pow(lateral / max(0.08, halfW), 2.0));
          wakeFoam = core * fadeLen * speedK * uWakeStrength * (0.55 + 0.45 * m2.b);
        }

        // 1b. Frothy whitewater foam on cruising yacht wakes (prop-wash centerline + curling near-stern V-wake crests!)
        float boatWakeFoam = 0.0;
        for (int b = 0; b < 2; b++) {
          float bAmp = uBoatWakeInfo[b].y;
          if (bAmp <= 0.01) continue;
          vec2 relB = (vWorldPos.xz - uOrigin) - uBoatWakePos[b].xy;
          vec2 bDir = uBoatWakePos[b].zw;
          float along = -(relB.x * bDir.x + relB.y * bDir.y);
          if (along < -9.5 || along > 95.0) continue;
          float across = -relB.x * bDir.y + relB.y * bDir.x;
          float absAcc = abs(across);

          // A. Bright frothy bow & waterline splash hugging the yacht hull (-9..+6m)
          float hullZone = smoothstep(-9.5, -5.0, along) * (1.0 - smoothstep(1.5, 9.0, along));
          float hullSide = exp(-pow((absAcc - 2.9) / 1.15, 2.0));
          float bowFoam = hullZone * hullSide * (0.55 + 0.45 * lace);

          // B. Churning white prop-wash centerline right behind the stern (+1..+58m)
          float propEnv = smoothstep(0.5, 5.0, along) * (1.0 - smoothstep(22.0, 62.0, along));
          float propW = 2.1 + 0.065 * max(0.0, along);
          float propCore = exp(-pow(absAcc / propW, 2.0)) * propEnv * smoothstep(0.18, 0.72, lace + 0.25);

          // C. Curling whitewater foam riding the steep near-stern V-wake crests (+3..+48m, strongest near stern!)
          float crestLine = 2.4 + 0.39 * max(0.0, along);
          float distC = absAcc - crestLine;
          float vEnv = smoothstep(2.0, 9.0, along) * (1.0 - smoothstep(18.0, 48.0, along));
          float vCrestBand = exp(-pow(distC / (1.85 + 0.045 * max(0.0, along)), 2.0));
          float vFoam = vEnv * vCrestBand * smoothstep(0.22, 0.72, lace + 0.22) * 0.92;

          boatWakeFoam = max(boatWakeFoam, clamp(bowFoam * 0.85 + propCore * 0.88 + vFoam, 0.0, 0.95));
        }

        // The bore leaves an aerated trail. Keep clear green water between
        // fronts instead of whitening the whole shallows as depth tends to zero.
        vec2 washUV = vec2(p.x-uSurf.w,vShore.w+2.1*t);
        float bubbles = texture2D(uOceanMap,washUV*0.12 + 0.04*m1.rg).b;
        float fleckMask = 0.52*bubbles+0.28*m2.b+0.2*m0.a;
        // Project foam across the height of steep faces so the pattern
        // doesn't stretch into vertical stripes as the roller overtakes us.
        float churn=0.;
        if((uGameFlow>.5 || uBayBreak>.0) && vShore.x>.01){
          vec2 wallUV=vec2(.77*washUV.x+.63*vShore.w,vWorldPos.y+.94*t);
          float clumps=texture2D(uOceanMap,.24*wallUV+.055*m1.rg).b;
          float grain=texture2D(uOceanMap,.91*wallUV-.083*m2.gr).b;
          churn=smoothstep(.16,.76,vShore.y)*vShore.x;
          fleckMask=mix(fleckMask,.63*clumps+.37*grain,churn*.84);
        }
        // On a folded face, trapped air starts in compressed patches.
        // The separate overturning sheet has no horizontal displacement on
        // its root mesh, so also follow its steep, already aerated shoulder.
        float rollAir = max(vCompression,.62*smoothstep(.42,1.38,length(vLightSlope))
                              *smoothstep(.05,.49,vShore.z+vShore.y));
        float aeration = shelf*rollAir*smoothstep(.04,.4,uSurf.x);
        vec2 laceUV=vec2(washUV.x+.38*vShore.w, vShore.w+.68*vWorldPos.y+1.45*t);
        vec4 filaments=texture2D(uOceanMap,laceUV*vec2(.37,.89)+.12*m1.gr);
        float threads=smoothstep(.33,.71,.54*filaments.b+.31*fleckMask+.15*m2.a);
        float foamDetail=(1.-filtered)*shelf*smoothstep(.03,.37,vShore.y+vShore.z+vTrail);
        fleckMask=mix(fleckMask,threads,.38*foamDetail);
        float wash = smoothstep(0.22,0.79,vShore.y+(fleckMask-0.5)*(0.96+uLocal.y*0.8)+0.27*(uLocal.z-0.5));
        float edge = 1.0-smoothstep(0.0,0.18,abs(0.1*vShore.w+vWorldPos.y));
        float foam = max(vShore.z, max(wash, edge*(0.28+0.72*vShore.y)));
        foam = max(foam*mix(0.66,1.1,uLocal.z),windBreak*lip*flecks*0.7);
        foam=max(foam,aeration*(.18+.72*threads));
        float fit=uWashFit.x+uWashFit.y;
        whitecap*=1.-fit*(.86-.42*windBreak);
        foam*=1.-.27*uWashFit.y*(1.-uLines.z);
        whitecap = mix(whitecap, foam*(0.72+0.38*fleckMask)*smoothstep(0.0,0.2,uSurf.x),vShore.x);
        col *= 1.0-0.19*vShore.x*(1.0-wash);
        float totalFoam = clamp(whitecap + boatWakeFoam + windrows + wakeFoam, 0.0, 0.94);
        vec3 foamLit = uFoamColor * (0.50 + 0.38 * ndl);
        foamLit=mix(foamLit,uFoamColor*(.52+.23*ndl+.35*fleckMask),churn);
        if(uBayBreak>0. && vShore.x>.0){
          // Broken aerated streaks reveal pockets of darker water below.
          float patchiness=texture2D(uOceanMap,washUV*.27+.075*m2.rg).b;
          float pockets=smoothstep(.33,.77,.48*patchiness+.52*fleckMask);
          float weight=uBayBreak*vShore.x;
          totalFoam*=mix(1.,.48+.55*pockets,weight);
          foamLit*=mix(1.,.69+.4*pockets,weight);
        }
        if(uFlat>0. && vShore.x>.0){
          // Shoreward-moving streaks split into slower, patchy lace.
          vec2 uvFlat=vec2(washUV.x+.19*t,vShore.w+.71*t);
          float patchFoam=texture2D(uOceanMap,uvFlat*vec2(.037,.079)+.045*m1.rg).b;
          float lace=texture2D(uOceanMap,uvFlat*vec2(.23,.39)+.09*m0.rg).b;
          float gaps=smoothstep(.31,.69,.45*patchFoam+.33*lace+.22*fleckMask);
          float broken=smoothstep(.015,.48,vTrail+.22*vShore.y);
          float rim=1.-smoothstep(.0,2.6,abs(vShore.w+vWorldPos.y*uBeachRun));
          float flats=max(broken,.63*rim*vShore.x)*uFlat*(.14+.83*gaps);
          totalFoam=max(totalFoam,flats);
          foamLit*=1.+.24*flats;
        }
        if(fit>.0){
          // Foam filaments drift more slowly than the leading edge.
          vec2 drift=vec2(washUV.x+.27*t,vShore.w+.67*t);
          float web=texture2D(uOceanMap,.092*drift+.084*m1.rg).b;
          float filament=texture2D(uOceanMap,.33*drift+.14*m0.rg).b;
          float holes=smoothstep(.29,.69,web*.47+.23*m2.b+.30*filament);
          float fringe=(1.-smoothstep(.1,2.65,abs(vShore.w+vWorldPos.y*mix(13.89,18.18,uWashFit.x))))*vShore.x;
          float veil=max(fringe*.86,vTrail)*dot(uWashFit,vec2(1.,.42));
          totalFoam=max(totalFoam,veil*(.26+.74*holes));
          foamLit*=1.+.19*uWashFit.x*holes;
          float skyFill=dot(uWashFit,vec2(.35,.12));
          col=mix(col,uSkyHorizon*(.68+.27*ndl),skyFill*(.48+.52*fresnel));
        }
        if(cleanSurf>.001){
          // Reveal the incoming face using the actual swell slope.
          float outer=smoothstep(.72,1.35,vShore.w/max(1.,uBreaker.x));
          float face=smoothstep(.012,.105,abs(vLightSlope.y));
          col*=1.-outer*face*(.21*uLines.y+.105*uLines.z);
          // Preserve the face between fronts. A draining sheet leaves a
          // porous network of thin white rims rather than a grey blanket.
          vec2 returnUV=vec2(washUV.x+.12*t,vShore.w+.51*t);
          vec2 uv=returnUV*vec2(.068,.115);
          float washPatch=textureGrad(uOceanMap,uv+.016*m1.rg,dFdx(uv),dFdy(uv)).b;
          float pores=smoothstep(.36,.65,.62*washPatch+.38*filaments.b);
          float edgeNet=1.-smoothstep(.008,.079-.022*uLines.y,abs(washPatch-.56));
          float front=smoothstep(.46,.89,vShore.y+vShore.z);
          float lace=.035+.33*pores+.59*edgeNet;
          float behind=smoothstep(.04,.66,vTrail);
          // Thin wash between Wuwei sets persists nearer the beach.
          behind=max(behind,uLines.z*.52*smoothstep(.01,.19,vTrail));
          float inner=1.-smoothstep(.65,1.12,vShore.w/max(1.,uBreaker.x));
          float backwash=inner*behind*lace;
          totalFoam*=1.-cleanSurf*(1.-front)*(.94-.81*lace);
          totalFoam=max(totalFoam,backwash*dot(uLines,vec3(.28,.41,1.06)));
          totalFoam=max(totalFoam,front*dot(uLines,vec3(.74,.82,.87))*(.55+.45*threads));
          // Open water between broken sections, retaining the leading edge.
          float gaps=1.-smoothstep(.32,.74,washPatch);
          totalFoam*=1.-(1.-front)*(.22*uLines.y+.29*uLines.z)*(.45+.55*gaps);
          float rolling=smoothstep(.17,.79,vShore.y+.62*vShore.z)*vShore.x*uLines.z;
          totalFoam=max(totalFoam,rolling*(.61+.39*threads));
          foamLit*=1.+.19*cleanSurf*edgeNet+.28*rolling;
        }
        // Leave translucent gaps in the receding sheet, with a bright
        // leading rim. Fine holes merge back into area coverage at distance.
        totalFoam*=1.-.31*foamDetail*(1.-threads)*(1.-aeration);
        foamLit*=1.+.12*aeration+.12*foamDetail*(threads-.5);
        // As a patch dissipates, progressively expose holes rather than
        // fading the entire patch uniformly. Filter out subpixel bubbles.
        vec2 cells=vec2(washUV.x+.19*t,vShore.w+.71*t+.34*vWorldPos.y);
        cells=mat2(1.37,.83,-.83,1.37)*cells;
        vec2 cellDx=dFdx(cells),cellDy=dFdy(cells);
        float resolved=shelf*(1.-smoothstep(.009,.055,max(length(cellDx),length(cellDy))));
        if(resolved>.001 && totalFoam>.025){
          float pores=textureGrad(uOceanMap,cells+.17*filaments.rg,cellDx,cellDy).b;
          float coverage=smoothstep(.37,.72,pores+.39*(totalFoam-.45)+.11*(threads-.5));
          float breakup=resolved*smoothstep(.025,.22,totalFoam);
          totalFoam=mix(totalFoam,mix(.31*totalFoam,min(.98,1.58*totalFoam),coverage),.75*breakup);
        }
        if(uGameFlow>.5){
          // Use vertical distance as well as depth so that froth stays
          // granular on near-vertical faces instead of stretching into lines.
          vec2 film=vec2(washUV.x+.24*vShore.w,vShore.w+.82*vWorldPos.y+1.32*t);
          vec4 spray=texture2D(uOceanMap,film*.61+.045*m2.rg);
          float grain=texture2D(uOceanMap,film*2.63+.052*spray.gr).b;
          float textureMix=smoothstep(.32,.69,.47*spray.b+.35*grain+.18*m2.a);
          float lip=smoothstep(.12,.72,vShore.y+.61*vShore.z);
          float white=max(lip,.99*railFoam);
          totalFoam=max(totalFoam,white*(.48+.48*textureMix));
          float closeAir=(1.-smoothstep(4.,27.,dist))*smoothstep(.06,.55,totalFoam);
          foamLit=mix(foamLit,uFoamColor*(.55+.27*ndl+.38*textureMix+.21*grain),closeAir);
          col*=1.-.17*lip*(1.-textureMix);
          totalFoam=clamp(totalFoam,0.,.99);
        }
        col = mix(col, foamLit, totalFoam);

        col = applyPacificHaze(col, dist);
        if(uEyeDepth>0.){
          float windowLight=smoothstep(.45,.92,-V.y+.13*N.y);
          vec3 below=mix(vec3(.012,.075,.083),uSkyHorizon*.85,windowLight);
          below+=vec3(.36,.54,.50)*totalFoam;
          col=mix(col,below,smoothstep(0.,.11,uEyeDepth));
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  createShoreSpray(scene, mat.uniforms);
  const sheet=createBayLip(scene,mat.uniforms,quality);

  return {
    uniforms:mat.uniforms,
    setPalette(bodyHex, shallowHex, scatterHex) {
      mat.uniforms.uBodyColor.value.setHex(bodyHex);
      mat.uniforms.uShallowColor.value.setHex(shallowHex);
      mat.uniforms.uScatterColor.value.setHex(scatterHex);
    },
    setMilkySea(earthX, worldZ, radius, strength) {
      mat.uniforms.uMilkySea.value.set(earthX, worldZ, radius, strength);
    },
    update(riderPos, waves, t, windSpeed, windDirDeg) {
      // Keep the fine shoreline grid fixed on the sand as the current moves.
      const ox = riderPos.x;
      const oz = Math.round(riderPos.z / 2) * 2;
      mesh.position.set(ox, 0, oz);
      const curl=waves.shoreProfile.curl;
      mat.uniforms.uShoulder.value.fromArray(curl.shoulder);
      const lines=mat.uniforms.uLines.value;
      if(mat.uniforms.uGameFlow.value)lines.set(0,0,curl.lines[2]);
      else lines.fromArray(curl.lines);
      // Estimated shallow sand coverage, scaled by the intertidal slope.
      const bay=waves.site?.id==='zhongjiao';
      const flat=bay ? .58 : waves.site ? .30 : 1;
      mat.uniforms.uFlat.value=flat*
        THREE.MathUtils.smoothstep(-waves.local.level,0,bay ? .76 : waves.site ? .5 : 1.65)*
        THREE.MathUtils.smoothstep(waves.shoreProfile.breaking?.height??0,.08,.62);
      mat.uniforms.uWashFit.value.set(curl.bayWash,curl.shoreWash);
      mat.uniforms.uOuterHeight.value=swellHeight({site:waves.site,profile:waves.shoreProfile,env:{waves:waves.params,local:waves.local}});
      mat.uniforms.uBreakActivity.value=waves.local.breakActivity??1;
      mat.uniforms.uLipTide.value=curl.lipTide??1;
      mat.uniforms.uBayBreak.value=curl.power*mat.uniforms.uBreakActivity.value;
      mat.uniforms.uLipShape.value.set(curl.reach,curl.spread);
      sheet.visible=curl.power>0&&mat.uniforms.uBreakActivity.value>0;
      const waterShift=waves.local.waterShift??waves.local.shift;
      mat.uniforms.uWaterShift.value=waterShift;
      mat.uniforms.uBeachRun.value=waves.site?1/waves.site.slope:1/(waterShift>0 ? .033+.0028*Math.max(0,waterShift-34):.083);
      geo.userData.center(oz,Math.max(0,(waves.shoreProfile.distance||0)+waterShift-26));
      const {breaking:b, approach, distance, acceleration, delay, similarity} = waves.shoreProfile;
      const {shift,rough,foam,phase,reach}=waves.local;
      const walls=waves.walls;
      mat.uniforms.uWallCount.value=walls?.length??0;
      if(walls)walls.forEach(({line,props},i)=>{
        mat.uniforms.uWalls.value[i].fromArray(line);
        mat.uniforms.uArmor.value[i].fromArray(props);
      });
      mat.uniforms.uLocal.value.set(shift,rough,foam,phase);
      mat.uniforms.uReach.value=reach;
      mat.uniforms.uSpan.value=waves.local.span ?? .5;
      mat.uniforms.uCoastCurve.value.set(waves.site?.curvature ?? 0,waves.site?.skew ?? 0);
      mat.uniforms.uSurf.value.set(b?.height ?? 0, waves.params.tp, delay ?? 0, waves.groundShiftAt(t));
      if (b) {
        mat.uniforms.uBreaker.value.set(distance, b.length, b.normalSpeed, similarity);
        mat.uniforms.uApproach.value.set(approach.height / b.height, approach.length, approach.normalSpeed, acceleration);
      }

      waves.fillUniforms(ox, oz, t, waveFlat, harmFlat);
      for (let i = 0; i < MAX_WAVE_COMPONENTS; i++) {
        const j = i * 4;
        const h = i * 2;
        waveVecs[i].set(waveFlat[j], waveFlat[j + 1], waveFlat[j + 2], waveFlat[j + 3]);
        harmVecs[i].set(harmFlat[h], harmFlat[h + 1]);
      }

      const dirRad = (((windDirDeg ?? waves.params.dirDeg ?? -8) * Math.PI) / 180);
      const windRough = Math.max(0.45, Math.min(1.65, windSpeed / 11.5));

      mat.uniforms.uOrigin.value.set(ox, oz);
      mat.uniforms.uRiderPosDir.value.set(
        riderPos.x,
        riderPos.z,
        Math.cos(riderPos.heading || 0),
        Math.sin(riderPos.heading || 0)
      );
      mat.uniforms.uRiderSpeed.value = riderPos.speed || 0;
      const hullInWater = riderPos.mode !== 'foil' || !!riderPos.touching;
      mat.uniforms.uWakeStrength.value = hullInWater ? 0.92 : 0.14;
      mat.uniforms.uWaveCount.value = waves.n;
      mat.uniforms.uShoreParams.value.set(
        waves.params.shoreFadeStart ?? -340,
        waves.params.shoreFadeWidth ?? 260,
        waves.params.shoreScale ?? 0.35,
        oz
      );
      const sh = waves.shelter;
      const shoalBoost = waves.smallShoalBoost ?? 0;
      const originEarthX = ox - waves.groundShiftAt(t);
      if (sh) {
        mat.uniforms.uShelterA.value.set(sh.xStart, sh.xEnd, sh.zTip, sh.xFadeOutStart);
        mat.uniforms.uShelterB.value.set(originEarthX, sh.zFade, sh.minScale, shoalBoost);
      } else {
        mat.uniforms.uShelterB.value.set(originEarthX, 90, 1.0, shoalBoost);
      }
      const sb = waves.sandbar;
      const omniFlag = sh?.omnidirectional ? 1.0 : 0.0;
      if (sb && sb.zPush) {
        mat.uniforms.uSandbar.value.set(sb.x0, sb.x1, sb.zPush, omniFlag);
      } else {
        mat.uniforms.uSandbar.value.set(0, 1, 0, omniFlag);
      }
      const rf = waves.reefShoal;
      if (rf && rf.gain > 0.001) {
        mat.uniforms.uReefShoal.value.set(rf.x, rf.z, rf.radius, rf.gain);
        if (rf.rotY !== undefined) {
          mat.uniforms.uReefShoalB.value.set(Math.cos(rf.rotY), Math.sin(rf.rotY), rf.coreRadius ?? 155, 1.0);
        } else {
          mat.uniforms.uReefShoalB.value.set(1, 0, 155, 0);
        }
      } else {
        mat.uniforms.uReefShoal.value.set(0, 0, 320, 0);
        mat.uniforms.uReefShoalB.value.set(1, 0, 155, 0);
      }
      waves.fillSetUniform(ox, oz, t, mat.uniforms.uSetGroup.value);
      const sea = waves.windSea;
      mat.uniforms.uGust.value.set(sea?.dx ?? 0, sea?.dz ?? 0, sea?.mean ?? 0, sea?.range ?? 0);
      mat.uniforms.uWindTravel.value = sea ? sea.mean * t : 0;
      mat.uniforms.uPrimaryCount.value = waves.n1;
      waves.fillBoatWakeUniforms(ox, oz, boatWakePosVecs, boatWakeInfoVecs);
      waves.fillForerunnerUniforms(
        ox,
        mat.uniforms.uForeWaveA.value,
        mat.uniforms.uForeWaveB.value,
        mat.uniforms.uForeWaveC.value
      );
      mat.uniforms.uCrestScale.value = Math.max(0.15, 0.5 * waves.hsTotal);
      mat.uniforms.uWindVec.value.set(Math.cos(dirRad), Math.sin(dirRad), windRough);
    },
  };
}
