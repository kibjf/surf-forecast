import {SCATTER_GLSL,capacity} from './scattering.js?v=scatter6';
import { GRAVITY, DEFAULT_WAVES } from './config.js?v=scatter6';

export const MAX_WAVE_COMPONENTS = 20;
const COASTAL_SHELF_DEPTH = 12.0; // Coastal shelf depth (m): keeps wide spacing on 8-10s swells while still shoaling!

/**
 * Exact finite-depth linear dispersion solver: omega^2 = g * k * tanh(k * depth).
 * Short wind-chop (Tp <= 5s) stays deep-water; long-period groundswells (Tp >= 7-12s)
 * naturally slow to catchable coastal speeds (~8.5-9.0 m/s) while keeping wide spacing (70-110m)!
 */
function solveFiniteDepthK(omega, depth = COASTAL_SHELF_DEPTH) {
  const k0 = (omega * omega) / GRAVITY;
  if (depth <= 0 || k0 * depth > 6.0) return k0;
  let k = Math.max(k0, omega / Math.sqrt(GRAVITY * depth));
  for (let iter = 0; iter < 5; iter++) {
    const kh = k * depth;
    const th = Math.tanh(kh);
    const sech2 = 1 - th * th;
    const f = GRAVITY * k * th - omega * omega;
    const df = GRAVITY * (th + kh * sech2);
    k = Math.max(k0, k - f / Math.max(1e-6, df));
  }
  return k;
}

/**
 * Deterministic Xorshift32 pseudo-random generator returning [0, 1).
 * Exported as `mulberry32` for backward compatibility with coastal scenery modules.
 */
export function mulberry32(seed = 1) {
  let state = (seed | 0) || 0x9e3779b9;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

/**
 * Sample a directional angle offset that honors both wave period AND wave-field energy:
 * - Small, short-period chop (coherence ~ 0): wide fan -> short lateral bumps.
 * - Big monsoon swells (even with tight 5.5-5.8s spacing!) OR long groundswells (coherence -> 1):
 *   peak frequencies align tightly -> long, continuous, closely-spaced wave walls (浪壁長、浪距密),
 *   while higher-frequency tail components fan out wider for lively surface texture!
 */
function sampleDirectionalAngle(rng, spreadRad, index, fRel, coherence) {
  const sign = index % 2 === 0 ? 1 : -1;
  const exp = 0.8 + 0.35 * coherence;
  const u = Math.pow(rng(), exp);
  // Keep healthy lateral spread even on long-period swells so crests form natural 50-100m peaks & shoulders (never infinite straight walls!)
  const peakTight = 0.96 - 0.22 * coherence;
  const freqFactor =
    fRel <= 1.15
      ? peakTight + 0.25 * Math.abs(fRel - 1.0)
      : peakTight + 0.28 + 0.95 * (fRel - 1.0);
  return sign * u * spreadRad * freqFactor * 1.25;
}

export function createWaveSample() {
  return {
    eta: 0,
    dEdx: 0,
    dEdz: 0,
    etaDot: 0,
    depth: 0,
    ux: 0,
    uy: 0,
    uz: 0,
    crest: 0,
  };
}

/**
 * Clean-room Bimodal Asymmetric Stokes Wave Engine.
 *
 * Synthesizes up to two independent directional wave trains (primary wind-sea
 * and optional oblique cross-swell) using Pierson-Moskowitz peak-enhanced
 * spectral bands. Each component applies exact 2nd-order Stokes harmonic crest
 * sharpening and forward-face skew directly via double-angle identities, giving
 * 1:1 analytical parity between CPU physics and GPU vertex displacement.
 */
export class WaveField {
  constructor(params = DEFAULT_WAVES) {
    this.params = { ...params };
    this.n = 0;
    this.n1 = 0;
    this.amp = new Float64Array(MAX_WAVE_COMPONENTS);
    this.k = new Float64Array(MAX_WAVE_COMPONENTS);
    this.omega = new Float64Array(MAX_WAVE_COMPONENTS);
    this.dirX = new Float64Array(MAX_WAVE_COMPONENTS);
    this.dirZ = new Float64Array(MAX_WAVE_COMPONENTS);
    this.phase = new Float64Array(MAX_WAVE_COMPONENTS);
    this.relAngle = new Float64Array(MAX_WAVE_COMPONENTS);
    this.sharpCoef = new Float64Array(MAX_WAVE_COMPONENTS);
    this.skewCoef = new Float64Array(MAX_WAVE_COMPONENTS);
    this.orbHorizGain = new Float64Array(MAX_WAVE_COMPONENTS);
    this._dEtaDth = new Float64Array(MAX_WAVE_COMPONENTS);
    this._compAmp = new Float64Array(MAX_WAVE_COMPONENTS);
    this._compSc = new Float64Array(MAX_WAVE_COMPONENTS);
    this._compSk = new Float64Array(MAX_WAVE_COMPONENTS);

    this.kp = 0.08;
    this.cp = 8.0;
    this.hsTotal = 1.5;
    this.currentDir2Deg = params.dir2Deg ?? 35;
    this.sharpScale = 0.55;
    this.skewScale = 0.62;
    this.current = 0.45;
    this.windSea = null;
    this.driftOffset = 0;
    this.shelter = null;
    this.sandbar = null;
    this.reefShoal = null;
    this.stageGain = 1.0;
    this.boatWakes = [];
    this.forerunnerWaves = null;
    this.setMod = 0;
    this.setKx = 0;
    this.setKz = 0;
    this.setOmega = 0;
    this.version = 0;

    this.rebuild();
  }

  setWindSea({ wind, windDirDeg, gustPeak }) {
    const rad = windDirDeg * Math.PI / 180;
    this.windSea = wind > 0
      ? { dx: Math.cos(rad), dz: Math.sin(rad), mean: wind, range: Math.max(0,(gustPeak ?? wind) - wind) }
      : null;
  }

  // Advect uneven crosswind patches in Earth coordinates. Match evalGust in GLSL.
  // Center the squared term on E[q²] so the forecast mean stays the long-term mean.
  gustSignal(earthX, z, t) {
    const { dx, dz, mean } = this.windSea;
    const u = earthX * dx + z * dz - mean * t;
    const v = z * dx - earthX * dz;
    const q = 0.65 * Math.sin(0.033 * u + 1.2 * Math.sin(0.043 * v))
            + 0.35 * Math.sin(0.057 * u + 0.069 * v);
    return (q + q * q - 0.2725) / 1.7275;
  }

  windAt(x, z, t, fallback) {
    const w = this.windSea;
    return w ? w.mean + w.range * this.gustSignal(x - this.groundShiftAt(t), z, t) : fallback;
  }

  // Wind waves persist between swell sets. The roughest water trails the
  // leading wind patch by 1.6 s and retains some energy near shore.
  windChopFactor(earthX, z, t, chopZone) {
    const w = this.windSea;
    if (!w) return 0;
    return (1 + 0.65 * w.range / w.mean * this.gustSignal(earthX, z, t - 1.6)) * (1 - 0.34 * chopZone);
  }

  setShelter(cfg) {
    this.shelter = cfg ? { ...cfg } : null;
  }

  setSandbar(cfg) {
    this.sandbar = cfg ? { ...cfg } : null;
  }

  setReefShoal(cfg) {
    this.reefShoal = cfg ? { ...cfg } : null;
  }

  setStageGain(gain = 1.0) {
    this.stageGain = Number.isFinite(gain) ? Math.max(0.05, Math.min(2.0, gain)) : 1.0;
  }

  reefShoalMask(earthX, worldZ) {
    const rf = this.reefShoal;
    if (!rf || !(rf.gain > 0.001) || !(rf.radius > 1)) return 0;
    const dx = earthX - rf.x;
    const dz = worldZ - rf.z;
    if (rf.rotY !== undefined) {
      // Rotated island-perimeter reef shelf: waves jack up & curl strongest right along the island's edge
      // and fade smoothly back to normal deep-water swell further offshore!
      const c = Math.cos(rf.rotY);
      const s = Math.sin(rf.rotY);
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      // Distance outside the island's core spine capsule (lx in [-390..+520], lz centered at -15)
      const cx = Math.max(-390, Math.min(520, lx));
      const d = Math.hypot(lx - cx, (lz + 15) * 1.08);
      const coreR = rf.coreRadius ?? 155;
      const dEdge = Math.max(0, d - coreR);
      if (dEdge >= rf.radius) return 0;
      return 1.0 - this._smoothstep(rf.radius * 0.22, rf.radius, dEdge);
    }
    const r = Math.hypot(dx, dz);
    if (r >= rf.radius) return 0;
    return 1.0 - this._smoothstep(rf.radius * 0.48, rf.radius, r);
  }

  setBoatWakes(list) {
    this.boatWakes = Array.isArray(list) ? list : [];
  }

  /**
   * Configures a 3-wave traveling forerunner swell train rolling directly ahead of the Giant Wave Wall
   * along +X (1:1 parity between CPU foil physics and GPU ocean shader!).
   */
  setForerunnerWaves(cfg) {
    this.forerunnerWaves = cfg ? { ...cfg } : null;
  }

  _evalForerunnerWaves(x, z, includeDerivs) {
    const fw = this.forerunnerWaves;
    if (!fw || !fw.active) return null;
    const ox = fw.originX;
    const spd = fw.speed || 12.0;
    const offsets = fw.offsets || [26, 66, 108];
    const amps = fw.amps || [1.85, 1.55, 1.30];
    const sigmas = fw.sigmas || [8.2, 8.8, 9.4];

    let eta = 0;
    let dEdx = 0;
    let dEdz = 0;
    let etaDot = 0;
    let ux = 0;
    let uy = 0;

    for (let j = 0; j < 3; j++) {
      const amp = amps[j];
      if (amp <= 0.01) continue;
      const sigma = sigmas[j];
      const phZ = z * 0.02 + j * 1.9;
      const curveZ = Math.sin(phZ) * 3.2;
      const xc = ox + offsets[j] + curveZ;
      const u = (x - xc) / sigma;
      if (Math.abs(u) > 3.6) continue;

      const g = Math.exp(-0.5 * u * u);
      const poly = 1.0 - 0.28 * u - 0.16 * u * u;
      const wEta = amp * g * poly;
      eta += wEta;

      if (includeDerivs) {
        const dEtaDu = amp * g * (-u * poly - 0.28 - 0.32 * u);
        const gx = dEtaDu / sigma;
        const dCurveDz = Math.cos(phZ) * 0.064;
        const gz = -gx * dCurveDz;
        const edot = -gx * spd;
        dEdx += gx;
        dEdz += gz;
        etaDot += edot;
        if (wEta > 0) ux += wEta * 1.75;
        uy += edot * 0.72;
      }
    }
    return { eta, dEdx, dEdz, etaDot, ux, uy };
  }

  fillForerunnerUniforms(ox, outA, outB, outC) {
    const fw = this.forerunnerWaves;
    if (fw && fw.active) {
      const offsets = fw.offsets || [26, 66, 108];
      const amps = fw.amps || [1.85, 1.55, 1.30];
      const sigmas = fw.sigmas || [8.2, 8.8, 9.4];
      outA.set(fw.originX - ox, offsets[0], offsets[1], offsets[2]);
      outB.set(amps[0], amps[1], amps[2], 1.0);
      outC.set(sigmas[0], sigmas[1], sigmas[2], 0);
    } else {
      outA.set(0, 26, 66, 108);
      outB.set(0, 0, 0, 0);
      outC.set(8.2, 8.8, 9.4, 0);
    }
  }

  _evalBoatWakes(x, z, includeDerivs) {
    const list = this.boatWakes;
    if (!list || list.length === 0) return null;
    let eta = 0;
    let dEdx = 0;
    let dEdz = 0;
    let etaDot = 0;
    let ux = 0;
    let uz = 0;
    for (let i = 0; i < list.length; i++) {
      const b = list[i];
      if (!b || b.amp <= 0.01) continue;
      const rx = x - b.x;
      const rz = z - b.z;
      const along = -(rx * b.dx + rz * b.dz);
      if (along <= 7.5 || along >= 125.0) continue;
      const across = -rx * b.dz + rz * b.dx;
      const absAcc = Math.abs(across);
      const sgnAcc = across >= 0 ? 1 : -1;
      const crestLine = 1.6 + 0.36 * along;
      const dist = absAcc - crestLine;
      const wWidth = 4.8 + 0.09 * along;
      if (Math.abs(dist) > wWidth * 3.2) continue;

      const uIn = Math.max(0, Math.min(1, (along - 7.5) / 14.5));
      const eIn = uIn * uIn * (3 - 2 * uIn);
      const uOut = Math.max(0, Math.min(1, (along - 50.0) / 75.0));
      const eOut = 1 - uOut * uOut * (3 - 2 * uOut);
      const envLong = eIn * eOut;

      // Smooth, natural near-stern wakesurf pocket (12..34m behind stern, mellowing smoothly further back!)
      const uStern = Math.max(0, Math.min(1, (along - 18.0) / 34.0));
      const sternCurl = eIn * (1 - uStern * uStern * (3 - 2 * uStern));
      const localAmp = b.amp * (0.80 + 0.25 * sternCurl);

      const gArg = dist / wWidth;
      const envLat = Math.exp(-0.5 * gArg * gArg);
      const kw = 0.48;
      const ph = kw * dist;
      const c1 = Math.cos(ph);
      const s1 = Math.sin(ph);
      const c2 = 2 * c1 * c1 - 1;
      const s2 = 2 * s1 * c1;
      const sharpW = 0.04 + 0.10 * sternCurl;
      const skewW = 0.12 + 0.14 * sternCurl;
      const shape = c1 + sharpW * c2 - skewW * s2;
      const wEta = localAmp * envLong * envLat * shape;
      eta += wEta;

      if (includeDerivs) {
        const dShapeDdist = kw * (-s1 - 2 * sharpW * s2 - 2 * skewW * c2);
        const dEnvLatDdist = envLat * (-gArg / wWidth);
        const dEtaDdist = localAmp * envLong * (dEnvLatDdist * shape + envLat * dShapeDdist);
        const dEtaDAcross = dEtaDdist * sgnAcc;
        const dEtaDAlong = dEtaDdist * -0.36;
        const gx = -dEtaDAlong * b.dx - dEtaDAcross * b.dz;
        const gz = -dEtaDAlong * b.dz + dEtaDAcross * b.dx;
        dEdx += gx;
        dEdz += gz;
        const vbx = b.dx * b.speed;
        const vbz = b.dz * b.speed;
        etaDot += -(gx * vbx + gz * vbz);
        const surge = Math.max(0, wEta) * (1.75 + 0.75 * sternCurl);
        ux += b.dx * surge;
        uz += b.dz * surge;
      }
    }
    return { eta, dEdx, dEdz, etaDot, ux, uz };
  }

  fillBoatWakeUniforms(ox, oz, posVecs, infoVecs) {
    const list = this.boatWakes || [];
    for (let i = 0; i < 2; i++) {
      const b = list[i];
      if (b && b.amp > 0.01) {
        posVecs[i].set(b.x - ox, b.z - oz, b.dx, b.dz);
        infoVecs[i].set(b.speed, b.amp, 0, 0);
      } else {
        posVecs[i].set(0, 0, 0, 1);
        infoVecs[i].set(0, 0, 0, 0);
      }
    }
  }

  /**
   * Smooth diagonal coastal sandbar accretion shift (e.g. littoral sand piled beside a harbor breakwater,
   * sloping diagonally back toward the beach so swells refract and peel cleanly along the bar!).
   */
  sandbarShiftAndDeriv(earthX) {
    const sb = this.sandbar;
    if (!sb || !sb.zPush) return { shift: 0, dShiftDx: 0 };
    const x0 = sb.x0;
    const x1 = sb.x1;
    const zPush = sb.zPush;
    const inA = x0 - 70;
    const inB = x0 + 35;
    if (earthX <= inA || earthX >= x1) return { shift: 0, dShiftDx: 0 };

    const uIn = Math.max(0, Math.min(1, (earthX - inA) / (inB - inA)));
    const tIn = uIn * uIn * (3 - 2 * uIn);
    const dtIn = uIn > 0 && uIn < 1 ? (6 * uIn * (1 - uIn)) / (inB - inA) : 0;

    const spanOut = Math.max(1, x1 - inB);
    const uOut = Math.max(0, Math.min(1, (earthX - inB) / spanOut));
    const tOut = 1 - uOut * uOut * (3 - 2 * uOut);
    const dtOut = uOut > 0 && uOut < 1 ? (-6 * uOut * (1 - uOut)) / spanOut : 0;

    return {
      shift: zPush * tIn * tOut,
      dShiftDx: zPush * (dtIn * tOut + tIn * dtOut),
    };
  }

  _smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  breakwaterShelterMask(earthX, worldZ) {
    const sh = this.shelter;
    if (!sh || sh.minScale >= 0.999) return 0;
    const xIn = this._smoothstep(sh.xStart, sh.xStart + 50, earthX);
    if (xIn <= 0) return 0;
    const xOut = 1.0 - this._smoothstep(sh.xFadeOutStart, sh.xEnd, earthX);
    if (xOut <= 0) return 0;
    const zMask = 1.0 - this._smoothstep(sh.zTip - sh.zFade * 0.65, sh.zTip + sh.zFade * 0.35, worldZ);
    return xIn * xOut * zMask;
  }

  groundShiftAt(t) {
    return this.current * t + this.driftOffset;
  }

  resetDrift() {
    this.driftOffset = 0;
  }

  setCurrent(newCurrent, t) {
    if (!Number.isFinite(newCurrent) || newCurrent === this.current) return;
    this.driftOffset += (this.current - newCurrent) * t;
    this.current = newCurrent;
  }

  set(patch, anchor) {
    const prevPhases = new Float64Array(this.n);
    if (anchor) {
      for (let i = 0; i < this.n; i++) {
        prevPhases[i] =
          this.k[i] * (this.dirX[i] * anchor.x + this.dirZ[i] * anchor.z) -
          this.omega[i] * anchor.t +
          this.phase[i];
      }
    }
    Object.assign(this.params, patch);
    this.rebuild();
    if (anchor) {
      const m = Math.min(this.n, prevPhases.length);
      for (let i = 0; i < m; i++) {
        this.phase[i] =
          prevPhases[i] -
          (this.k[i] * (this.dirX[i] * anchor.x + this.dirZ[i] * anchor.z) -
            this.omega[i] * anchor.t);
      }
    }
  }

  _buildWaveTrain(offset, count, seed, hs, tp, gammaVal, dirDeg, spreadDeg, sharpGain, skewGain, isSecondary = false) {
    const rng = mulberry32(seed);
    const tpClamped = Math.max(1.2, tp);
    const fp = 1 / tpClamped;
    // Coherence controls lateral wave-wall length independently of tight wave spacing:
    // - Big monsoon swells (Hs >= 2.2m) OR long-period groundswells (Tp >= 7.0s) organize into long continuous walls!
    // - Only small, short-period chop (Tp < 4.6s & Hs < 1.8m) breaks up into short isolated bumps.
    const periodCoherence = Math.max(0, Math.min(1, (tpClamped - 5.2) / 3.8));
    const sizeCoherence = Math.max(0, Math.min(1, (hs - 1.7) / 1.4)) * 0.72;
    const coherence = Math.max(periodCoherence, sizeCoherence);
    const smallChopBoost =
      Math.max(0, Math.min(1, (4.7 - tpClamped) / 1.5)) * Math.max(0, Math.min(1, (2.1 - hs) / 1.0));

    const baseMinRel = this.params.fMinRel ?? 0.65;
    const baseMaxRel = this.params.fMaxRel ?? 2.05;
    // Long-period swells (Tp >= 7-8s) are dispersion-filtered & narrow-banded around fp,
    // eliminating short high-frequency chop so wave crests have true wide spacing (L ~ 1.56 * Tp^2)!
    const fMinRel = baseMinRel + (0.86 - baseMinRel) * periodCoherence;
    const fMaxRel = baseMaxRel + (1.22 - baseMaxRel) * periodCoherence;
    const fMin = fp * fMinRel;
    const fMax = fp * fMaxRel;

    const gamma = Math.max(1.0, (gammaVal ?? 2.6) + periodCoherence * 4.2 + sizeCoherence * 0.8 - smallChopBoost * 0.6);
    const effSpreadDeg = (spreadDeg ?? 18) * (1.0 + 0.45 * smallChopBoost - 0.12 * periodCoherence);
    const baseDir = ((dirDeg ?? 0) * Math.PI) / 180;
    const spreadRad = (effSpreadDeg * Math.PI) / 180;

    let energySum = 0;
    for (let j = 0; j < count; j++) {
      const idx = offset + j;
      // Logarithmic frequency spacing gives denser resolution near the energetic peak
      const t0 = j / count;
      const t1 = (j + 1) / count;
      const f0 = fMin * Math.pow(fMax / fMin, t0);
      const f1 = fMin * Math.pow(fMax / fMin, t1);
      const f = count === 1 ? fp : f0 + (f1 - f0) * (0.2 + 0.6 * rng());
      const df = Math.max(1e-4, f1 - f0);

      // Pierson-Moskowitz base spectrum with narrow-band peak enhancement
      const ratio = fp / f;
      const pm = Math.pow(f, -5) * Math.exp(-1.25 * Math.pow(ratio, 4));
      const bw = (f <= fp ? 0.07 : 0.095) * (1.0 - 0.30 * periodCoherence);
      const peak = Math.pow(gamma, Math.exp(-0.5 * Math.pow((f - fp) / (bw * fp), 2)));
      const aRaw = Math.sqrt(2 * pm * peak * df);

      const w = 2 * Math.PI * f;
      const k = solveFiniteDepthK(w, COASTAL_SHELF_DEPTH);
      const kh = k * COASTAL_SHELF_DEPTH;
      const fRel = f / fp;
      const offsetAng = count === 1 ? 0 : sampleDirectionalAngle(rng, spreadRad, j, fRel, coherence);
      const ang = baseDir + offsetAng;

      this.amp[idx] = aRaw;
      this.k[idx] = k;
      this.omega[idx] = w;
      this.orbHorizGain[idx] = Math.min(2.4, 1 / Math.max(0.35, Math.tanh(kh)));
      this.relAngle[idx] = offsetAng;
      this.dirX[idx] = Math.cos(ang);
      this.dirZ[idx] = Math.sin(ang);
      this.phase[idx] = rng() * Math.PI * 2;
      energySum += 0.5 * aRaw * aRaw;
    }

    const norm = energySum > 0 ? hs / (4 * Math.sqrt(energySum)) : 0;
    const wpTrain = (2 * Math.PI) / tpClamped;
    const kpTrain = solveFiniteDepthK(wpTrain, COASTAL_SHELF_DEPTH);
    const depthGain = Math.min(2.2, 1 / Math.max(0.35, Math.tanh(kpTrain * COASTAL_SHELF_DEPTH)));
    // Finite-depth Ursell steepening lets long-period coastal groundswells stand up into pushy, surfable faces
    const trainSteep = kpTrain * hs * 0.21 * (0.68 + 0.42 * depthGain);
    for (let j = 0; j < count; j++) {
      const idx = offset + j;
      const a = this.amp[idx] * norm;
      this.amp[idx] = a;
      // Per-component 2nd-order Stokes harmonic coefficients scaled by wave-train steepness
      const steep = Math.min(0.42, trainSteep * (0.68 + 0.32 * (this.k[idx] / Math.max(0.02, kpTrain))));
      this.sharpCoef[idx] = Math.min(0.34, sharpGain * steep);
      this.skewCoef[idx] = Math.min(0.38, skewGain * steep);
    }
  }

  rebuild() {
    const p = this.params;
    const totalCount = Math.max(1, Math.min(MAX_WAVE_COMPONENTS, Math.round(p.count) || 18));

    const tp1 = Math.max(1.2, p.tp || 4.5);
    const hs1 = Math.max(0, Math.min(p.hs || 0, 0.16 * tp1 * tp1));
    const tp2 = Math.max(1.5, p.tp2 || 8.2);
    const hs2 = Math.max(0, Math.min(p.hs2 || 0, 0.16 * tp2 * tp2));
    const useCross = hs2 > 0.02 && totalCount >= 6;

    const n1 = useCross ? Math.max(4, Math.min(totalCount - 4, Math.round(totalCount * 0.6))) : totalCount;
    const n2 = useCross ? totalCount - n1 : 0;

    // Harmonic shaping factors scaled to realistic visual steepness
    this.sharpScale = 0.72 * (p.sharpen ?? 1.2);
    this.skewScale = 0.85 * (p.skew ?? 1.3);

    this._buildWaveTrain(0, n1, p.seed ?? 42, hs1, tp1, p.gamma, p.dirDeg, p.spreadDeg, this.sharpScale, this.skewScale, false);
    if (n2 > 0) {
      this._buildWaveTrain(
        n1,
        n2,
        (p.seed ?? 42) + 9187,
        hs2,
        tp2,
        p.gamma2 ?? 2.8,
        p.dir2Deg ?? 38,
        p.spread2Deg ?? 13,
        this.sharpScale * 0.78,
        this.skewScale * 0.72,
        true
      );
    }
    for (let i = n1 + n2; i < MAX_WAVE_COMPONENTS; i++) {
      this.amp[i] = 0;
      this.sharpCoef[i] = 0;
      this.skewCoef[i] = 0;
    }

    this.n1 = n1;
    this.n = n1 + n2;
    let domIdx = 0;
    let domAmp = -1;
    for (let i = 0; i < n1; i++) {
      if (this.amp[i] > domAmp) {
        domAmp = this.amp[i];
        domIdx = i;
      }
    }
    this.domIdx = domIdx;
    this.currentDir2Deg = p.dir2Deg ?? 35;
    this.hsTotal = Math.max(0.1, Math.hypot(hs1, n2 > 0 ? hs2 : 0));
    // Adaptive small-wave sandbar shoaling boost [0..1]:
    // Small/medium swells (Hs ~ 1.0..1.8m) jack up strongly & steepen on shallow sandbars for punchy drop-ins,
    // while big monsoon swells (Hs >= 3.1m) stay controlled without over-amplifying!
    const smallEnv = Math.max(0, Math.min(1, (3.15 - this.hsTotal) / 1.55));
    const minWaveGate = Math.max(0, Math.min(1, (this.hsTotal - 0.45) / 0.55));
    const shoalGain = Math.max(0, Math.min(1.6, p.shoalGain ?? 1.0));
    this.smallShoalBoost = Math.min(1.5, smallEnv * minWaveGate * shoalGain + Math.max(0, shoalGain - 1.0) * 0.45);

    const wp = (2 * Math.PI) / tp1;
    this.kp = solveFiniteDepthK(wp, COASTAL_SHELF_DEPTH);
    this.cp = wp / Math.max(1e-4, this.kp);

    // Slow-moving surf Set & Lull wave-group envelope traveling at group velocity cg (~0.58 * cp)
    const setMod = Math.max(0, Math.min(0.85, p.setMod ?? 0));
    const setWaves = Math.max(2.0, Math.min(8.0, p.setWaves ?? 3.5));
    const setCgRatio = Math.max(0.35, Math.min(0.95, p.setCgRatio ?? 0.58));
    const primaryRad = ((p.dirDeg ?? 0) * Math.PI) / 180;
    const kg = this.kp / (setWaves * 2.0);
    this.setMod = setMod;
    this.setKx = kg * Math.cos(primaryRad);
    this.setKz = kg * Math.sin(primaryRad);
    this.setOmega = kg * this.cp * setCgRatio;
    this.version++;
  }

  setGroupFactor(x, z, t) {
    const m = this.setMod;
    if (m <= 1e-4) return 1.0;
    const ph = this.setKx * x + this.setKz * z - this.setOmega * t;
    const w01 = 0.5 + 0.5 * Math.cos(ph);
    return (1.0 - m) + (1.28 * m) * Math.pow(w01, 0.9);
  }

  fillSetUniform(ox, oz, t, outVec4) {
    const m = this.setMod;
    if (m <= 1e-4) {
      outVec4.set(0, 0, 0, 0);
      return;
    }
    const twoPi = Math.PI * 2;
    let ph0 = this.setKx * ox + this.setKz * oz - this.setOmega * t;
    ph0 -= twoPi * Math.round(ph0 / twoPi);
    outVec4.set(this.setKx, this.setKz, ph0, m);
  }

  /**
   * Smoothly refract the secondary swell angle in real time while locking each component's
   * phase at the rider's current position (anchorX, anchorZ, t) for zero visual jitter!
   */
  setSecondaryAngle(targetDir2Deg, anchorX, anchorZ, t) {
    const n1 = this.n1;
    const n = this.n;
    if (n <= n1) return;
    if (Math.abs(targetDir2Deg - this.currentDir2Deg) < 0.04) return;

    this.currentDir2Deg = targetDir2Deg;
    this.params.dir2Deg = targetDir2Deg;
    const baseRad = (targetDir2Deg * Math.PI) / 180;
    const twoPi = Math.PI * 2;

    for (let i = n1; i < n; i++) {
      const ki = this.k[i];
      const oldPhase = ki * (this.dirX[i] * anchorX + this.dirZ[i] * anchorZ) - this.omega[i] * t + this.phase[i];
      const newAng = baseRad + this.relAngle[i];
      const nx = Math.cos(newAng);
      const nz = Math.sin(newAng);
      this.dirX[i] = nx;
      this.dirZ[i] = nz;
      let nextPh = oldPhase - (ki * (nx * anchorX + nz * anchorZ) - this.omega[i] * t);
      nextPh -= twoPi * Math.round(nextPh / twoPi);
      this.phase[i] = nextPh;
    }
  }

  /**
   * Smooth coastal shoaling & breaking amplitude envelope near negative-Z shoreline:
   * Waves jack up significantly on shallow sandbars (stronger relative jack-up for small/medium waves
   * so surfers get punchy, steep drop-in faces!) before breaking into beach swash.
   */
  shoreDamping(z, sandbarShift = 0) {
    const start = (this.params.shoreFadeStart ?? -340) + sandbarShift;
    if (z >= start) return 1.0;
    const width = Math.max(1, this.params.shoreFadeWidth ?? 260);
    const u = Math.min(1, (start - z) / width);
    const boost = this.smallShoalBoost ?? 0;
    const peakSpan = 0.78 + 0.14 * boost;
    const uNorm = Math.min(1, u / peakSpan);
    const shoalBump = Math.sin(Math.pow(uNorm, 0.85) * Math.PI) * (0.26 + 0.48 * boost);
    const breakStart = 0.52 + 0.14 * boost;
    const breakU = Math.max(0, Math.min(1, (u - breakStart) / (1.0 - breakStart)));
    const breakFade = breakU * breakU * (3 - 2 * breakU);
    const minScale = this.params.shoreScale ?? 0.35;
    return (1.0 + shoalBump) * (1.0 + (minScale - 1.0) * breakFade);
  }

  /**
   * Nearshore shallow-water curling factor [0..1]:
   * Ramps strongly through the shoaling/breaking zone where shallow depth pitches wave lips forward into hollow curls.
   */
  shoreShoalCurl(z, sandbarShift = 0) {
    const start = (this.params.shoreFadeStart ?? -340) + sandbarShift;
    if (z >= start) return 0.0;
    const width = Math.max(1, this.params.shoreFadeWidth ?? 260);
    const u = Math.min(1, (start - z) / width);
    const rise = this._smoothstep(0.02, 0.44, u);
    const wash = 1.0 - this._smoothstep(0.86, 1.0, u) * 0.42;
    return rise * wash;
  }

  /**
   * Shallow-water phase compression & Snell's-law wave slowing (C1 smooth at shoreFadeStart):
   * Returns { dz: phase offset in z, dzScale: local d(zEff)/dz = 1 + alpha * u, dzDx: lateral refraction slope }.
   * Waves physically slow down and stack into steep peeling faces along diagonal sandbars!
   */
  shoreShoalPhase(z, sandbarShift = 0, dShiftDx = 0) {
    const start = (this.params.shoreFadeStart ?? -340) + sandbarShift;
    if (z >= start) return { dz: 0, dzScale: 1.0, dzDx: 0 };
    const width = Math.max(1, this.params.shoreFadeWidth ?? 260);
    const u = Math.min(1, (start - z) / width);
    const alpha = 0.75 + 0.65 * (this.smallShoalBoost ?? 0);
    return {
      dz: -0.5 * alpha * width * u * u,
      dzScale: 1.0 + alpha * u,
      dzDx: u < 1 ? -alpha * u * dShiftDx : 0,
    };
  }

  /**
   * Bathymetric water depth h(earthX, z) in meters:
   * Offshore shelf = 12.0m; slopes smoothly up across the diagonal sandbar & shoaling zone to 0.45m at the beach.
   */
  waterDepth(earthX, z) {
    const { shift: sbShift } = this.sandbarShiftAndDeriv(earthX);
    const start = (this.params.shoreFadeStart ?? -340) + sbShift;
    if (z >= start) return COASTAL_SHELF_DEPTH;
    const width = Math.max(1, this.params.shoreFadeWidth ?? 260);
    const u = Math.min(1, (start - z) / width);
    return 0.45 + (COASTAL_SHELF_DEPTH - 0.45) * Math.pow(1 - u, 1.85);
  }

  /**
   * Shallow-water physical breaking state at (x, z, t) using McCowan's criterion (H / h >= 0.78):
   *  - ratio < 0.62  : unbroken clean green swell (breakStage = 0)
   *  - 0.62 .. 0.95  : pitching / curling lip pocket (breakStage = 0 .. 0.5)
   *  - >= 0.95       : collapsed rolling whitewater barrel pushing shoreward (breakStage = 0.5 .. 1.0)
   */
  breakingInfo(x, z, t) {
    const earthX = x - this.groundShiftAt(t);
    const { shift: sbShift } = this.sandbarShiftAndDeriv(earthX);
    const start = (this.params.shoreFadeStart ?? -340) + sbShift;
    const width = Math.max(1, this.params.shoreFadeWidth ?? 260);
    const u = z >= start ? 0 : Math.min(1, (start - z) / width);
    const depth = 0.45 + (COASTAL_SHELF_DEPTH - 0.45) * Math.pow(1 - u, 1.85);
    const damp = this.shoreDamping(z, sbShift);
    const { dz: shoalDz } = this.shoreShoalPhase(z, sbShift, 0);
    const zEff = z + shoalDz;
    const setFactor = this.setGroupFactor(x, zEff, t);
    const shelterMask = this.shelter ? this.breakwaterShelterMask(earthX, z) : 0;
    const shelterFactor = shelterMask > 0 ? 1.0 - shelterMask * (1.0 - this.shelter.minScale) : 1.0;
    const baseH = (this.params.hs || 0) * (this.n === 1 ? 0.72 : 0.95);
    const localHeight = Math.max(0, baseH * damp * setFactor * shelterFactor);
    const ratio = localHeight / Math.max(0.45, depth);
    let stage = 0;
    // Sharp physical McCowan breaking transition (H/h >= 0.72 -> crisp curling pocket -> collapsed whitewater)
    if (ratio > 0.72) {
      stage = ratio < 0.88
        ? ((ratio - 0.72) / 0.16) * 0.5
        : 0.5 + Math.min(0.5, ((ratio - 0.88) / 0.24) * 0.5);
    }
    return { depth, u, ratio, stage, localHeight, setFactor, damp };
  }

  /**
   * Solve the exact world Z of the dominant wave crest `crestIndex` at world X and time t,
   * accounting for shallow-water slowdown & diagonal sandbar refraction (shoreShoalPhase).
   * Returns null if the primary wave does not propagate shoreward (dirZ >= -0.15).
   */
  solvePrimaryCrestZ(x, t, crestIndex) {
    const idx = this.domIdx ?? 0;
    if (idx >= this.n) return null;
    const ki = this.k[idx];
    const wi = this.omega[idx];
    const dx = this.dirX[idx];
    const dz = this.dirZ[idx];
    if (ki <= 1e-5 || dz > -0.15) return null;

    // Shift +0.34 rad forward from linear cos(th)=1 to match the skewed Stokes crest & GPU curlXZ lip!
    const targetTh = crestIndex * Math.PI * 2 + 0.34;
    const zEffTarget = ((targetTh + wi * t - this.phase[idx]) / ki - dx * x) / dz;

    const earthX = x - this.groundShiftAt(t);
    const { shift: sbShift } = this.sandbarShiftAndDeriv(earthX);
    const start = (this.params.shoreFadeStart ?? -340) + sbShift;
    if (zEffTarget >= start) return zEffTarget;

    const width = Math.max(1, this.params.shoreFadeWidth ?? 260);
    const alpha = 0.75 + 0.65 * (this.smallShoalBoost ?? 0);
    // Newton solve: z - 0.5 * alpha * width * u(z)^2 = zEffTarget
    let z = Math.min(start, zEffTarget);
    for (let iter = 0; iter < 5; iter++) {
      const u = Math.max(0, Math.min(1, (start - z) / width));
      const f = z - 0.5 * alpha * width * u * u - zEffTarget;
      const df = 1.0 + alpha * u;
      z -= f / df;
    }
    return z;
  }

  sample(x, z, t, yQuery, out) {
    const n = this.n;
    const earthX = x - this.groundShiftAt(t);
    const { shift: sbShift, dShiftDx: sbDShiftDx } = this.sandbarShiftAndDeriv(earthX);
    const reefM = this.reefShoalMask(earthX, z);
    const damp = this.shoreDamping(z, sbShift) * (1.0 + (this.reefShoal?.gain ?? 0) * reefM);
    const shoalCurl = Math.max(this.shoreShoalCurl(z, sbShift), reefM * 1.35);
    const { dz: shoalDz, dzScale, dzDx } = this.shoreShoalPhase(z, sbShift, sbDShiftDx);
    const zEff = z + shoalDz;
    const setFactor = this.setGroupFactor(x, zEff, t);
    const shelterMask = this.shelter ? this.breakwaterShelterMask(earthX, z) : 0;
    const shelterDrop = shelterMask > 0 ? shelterMask * (1.0 - this.shelter.minScale) : 0;

    const shoalU = z >= (this.params.shoreFadeStart ?? -340) + sbShift
      ? 0
      : Math.min(1, ((this.params.shoreFadeStart ?? -340) + sbShift - z) / Math.max(1, this.params.shoreFadeWidth ?? 260));
    const chopZone = this._smoothstep(0.04, 0.52, shoalU);
    const windChop = this.windChopFactor(earthX, z, t, chopZone);

    let eta = 0;
    let dEdx = 0;
    let dEdz = 0;
    let etaDot = 0;
    let linearSum = 0;

    for (let i = 0; i < n; i++) {
      const dx = this.dirX[i];
      const ki = this.k[i];
      // Short-period choppy wind-waves (k > 0.095, Tp < ~6.5s) break & dissipate quickly near shore
      // instead of stacking into weird spiky mounds, while long swells (Tp >= 7.5s) stay untouched!
      const chopFactor = this._smoothstep(0.095, 0.21, ki);
      const chopDamp = 1.0 - chopFactor * chopZone * 0.78;
      let shelterFactor = 1.0;
      if (shelterDrop > 0) {
        const align = this.shelter.omnidirectional ? 1.0 : this._smoothstep(0.86, 0.95, dx);
        shelterFactor = 1.0 - shelterDrop * align;
      }
      const compDamp = damp * shelterFactor * (windChop && i >= this.n1 ? windChop : setFactor * chopDamp) * this.stageGain;
      const a = this.amp[i] * compDamp;
      this._compAmp[i] = a;
      if (a <= 1e-6) {
        this._dEtaDth[i] = 0;
        continue;
      }
      const wi = this.omega[i];
      const dz = this.dirZ[i];
      const zEffComp = z + shoalDz * (1.0 - 0.65 * chopFactor);
      const dzScaleComp = 1.0 + (dzScale - 1.0) * (1.0 - 0.65 * chopFactor);
      const dzDxComp = dzDx * (1.0 - 0.65 * chopFactor);
      const th = ki * (dx * x + dz * zEffComp) - wi * t + this.phase[i];

      const c1 = Math.cos(th);
      const s1 = Math.sin(th);
      const c2 = 2 * c1 * c1 - 1;
      const s2 = 2 * s1 * c1;
      const c3 = c2 * c1 - s2 * s1;
      const s3 = s2 * c1 + c2 * s1;

      const harmDamp = Math.min(1.25, compDamp);
      const harmBoost = shoalCurl * shelterFactor * Math.min(1.2, damp) * (1.0 - 0.75 * chopFactor);
      const sc = Math.min(0.18, this.sharpCoef[i] * harmDamp * 0.55 + 0.06 * harmBoost);
      const sk = Math.min(0.18, this.skewCoef[i] * harmDamp * 0.55 + 0.07 * harmBoost);
      const c3c = 0.0;
      const s3c = 0.0;
      this._compSc[i] = sc;
      this._compSk[i] = sk;

      linearSum += a * c1;
      eta += a * (c1 + sc * c2 + sk * s2 + c3c * c3 + s3c * s3);

      // Exact derivative d(eta_i)/d(theta_i) including lateral sandbar refraction slope dzDx!
      const dEtaDth = a * (-s1 - 2 * sc * s2 + 2 * sk * c2 - 3 * c3c * s3 + 3 * s3c * c3);
      this._dEtaDth[i] = dEtaDth;
      dEdx += dEtaDth * ki * (dx + dz * dzDxComp);
      dEdz += dEtaDth * ki * dz * dzScaleComp;
      etaDot -= dEtaDth * wi;
    }

    const depth = yQuery === undefined || !(yQuery < eta) ? 0 : eta - yQuery;

    // Kinematically consistent nonlinear orbital velocity field:
    // Steeper & shoaling wave faces generate stronger upward lift-tilting flow (uy = -dEtaDth * w)
    // and forward crest surge (ux, uz), giving authentic wave push instead of letting steep waves pass!
    let ux = 0;
    let uy = 0;
    let uz = 0;
    for (let i = 0; i < n; i++) {
      const a = this._compAmp[i];
      if (a <= 1e-6) continue;
      const ki = this.k[i];
      const wi = this.omega[i];
      const dx = this.dirX[i];
      const dz = this.dirZ[i];
      const chopFactor = this._smoothstep(0.095, 0.21, ki);
      const zEffComp = z + shoalDz * (1.0 - 0.65 * chopFactor);
      const th = ki * (dx * x + dz * zEffComp) - wi * t + this.phase[i];
      const att = depth > 0 ? Math.exp(-ki * depth) : 1.0;
      const c1 = Math.cos(th);
      const s1 = Math.sin(th);
      const c2 = 2 * c1 * c1 - 1;
      const s2 = 2 * s1 * c1;
      const sc = this._compSc[i];
      const sk = this._compSk[i];

      // Nonlinear finite-depth forward surge under crests & upper front faces (1/tanh(kh) boosts long-period swell push!)
      const hGain = this.orbHorizGain[i] || 1.0;
      const horizOrb = a * wi * att * hGain * (c1 + 1.15 * sc * c2 + 0.95 * sk * s2);
      ux += horizOrb * dx;
      uz += horizOrb * dz;
      // Exact kinematic vertical velocity matching the steepened/skewed wave face!
      uy += -this._dEtaDth[i] * wi * att;
    }

    const bw = this._evalBoatWakes(x, z, true);
    if (bw) {
      eta += bw.eta;
      dEdx += bw.dEdx;
      dEdz += bw.dEdz;
      etaDot += bw.etaDot;
      ux += bw.ux;
      uz += bw.uz;
      uy += bw.etaDot * 0.75;
    }

    const fw = this._evalForerunnerWaves(x, z, true);
    if (fw) {
      eta += fw.eta;
      dEdx += fw.dEdx;
      dEdz += fw.dEdz;
      etaDot += fw.etaDot;
      ux += fw.ux;
      uy += fw.uy;
    }

    out.eta = eta;
    out.dEdx = dEdx;
    out.dEdz = dEdz;
    out.etaDot = etaDot;
    out.depth = depth;
    out.ux = ux;
    out.uy = uy;
    out.uz = uz;
    out.crest = linearSum / Math.max(0.05, 0.5 * this.hsTotal);
    return out;
  }

  height(x, z, t) {
    const n = this.n;
    const earthX = x - this.groundShiftAt(t);
    const { shift: sbShift } = this.sandbarShiftAndDeriv(earthX);
    const reefM = this.reefShoalMask(earthX, z);
    const damp = this.shoreDamping(z, sbShift) * (1.0 + (this.reefShoal?.gain ?? 0) * reefM);
    const shoalCurl = Math.max(this.shoreShoalCurl(z, sbShift), reefM * 1.35);
    const { dz: shoalDz } = this.shoreShoalPhase(z, sbShift, 0);
    const zEff = z + shoalDz;
    const setFactor = this.setGroupFactor(x, zEff, t);
    const shelterMask = this.shelter ? this.breakwaterShelterMask(earthX, z) : 0;
    const shelterDrop = shelterMask > 0 ? shelterMask * (1.0 - this.shelter.minScale) : 0;
    const shoalU = z >= (this.params.shoreFadeStart ?? -340) + sbShift
      ? 0
      : Math.min(1, ((this.params.shoreFadeStart ?? -340) + sbShift - z) / Math.max(1, this.params.shoreFadeWidth ?? 260));
    const chopZone = this._smoothstep(0.04, 0.52, shoalU);
    const windChop = this.windChopFactor(earthX, z, t, chopZone);
    let eta = 0;
    for (let i = 0; i < n; i++) {
      const dx = this.dirX[i];
      const ki = this.k[i];
      const chopFactor = this._smoothstep(0.095, 0.21, ki);
      const chopDamp = 1.0 - chopFactor * chopZone * 0.78;
      let shelterFactor = 1.0;
      if (shelterDrop > 0) {
        const align = this.shelter.omnidirectional ? 1.0 : this._smoothstep(0.86, 0.95, dx);
        shelterFactor = 1.0 - shelterDrop * align;
      }
      const compDamp = damp * shelterFactor * (windChop && i >= this.n1 ? windChop : setFactor * chopDamp) * this.stageGain;
      const a = this.amp[i] * compDamp;
      if (a <= 1e-6) continue;
      const zEffComp = z + shoalDz * (1.0 - 0.65 * chopFactor);
      const th = ki * (dx * x + this.dirZ[i] * zEffComp) - this.omega[i] * t + this.phase[i];
      const c1 = Math.cos(th);
      const s1 = Math.sin(th);
      const c2 = 2 * c1 * c1 - 1;
      const s2 = 2 * s1 * c1;
      const c3 = c2 * c1 - s2 * s1;
      const s3 = s2 * c1 + c2 * s1;
      const harmDamp = Math.min(1.25, compDamp);
      const harmBoost = shoalCurl * shelterFactor * Math.min(1.2, damp) * (1.0 - 0.75 * chopFactor);
      const sc = Math.min(0.18, this.sharpCoef[i] * harmDamp * 0.55 + 0.06 * harmBoost);
      const sk = Math.min(0.18, this.skewCoef[i] * harmDamp * 0.55 + 0.07 * harmBoost);
      const c3c = 0.0;
      const s3c = 0.0;
      eta += a * (c1 + sc * c2 + sk * s2 + c3c * c3 + s3c * s3);
    }
    const bw = this._evalBoatWakes(x, z, false);
    if (bw) eta += bw.eta;
    const fw = this._evalForerunnerWaves(x, z, false);
    if (fw) eta += fw.eta;
    return eta;
  }

  /**
   * Evaluates the exact GPU-rendered ocean surface Y at world (x, z, t),
   * inverting the horizontal plunging-lip curlXZ displacement used in WAVE_SURFACE_GLSL
   * so 3D crafts, masts, and water spray stay 100% locked to the visible wave face!
   */
  _evalEtaAndCurl(x, z, t) {
    const n = this.n;
    const earthX = x - this.groundShiftAt(t);
    const { shift: sbShift } = this.sandbarShiftAndDeriv(earthX);
    const reefM = this.reefShoalMask(earthX, z);
    const damp = this.shoreDamping(z, sbShift) * (1.0 + (this.reefShoal?.gain ?? 0) * reefM);
    const shoalCurl = Math.max(this.shoreShoalCurl(z, sbShift), reefM * 1.35);
    const { dz: shoalDz } = this.shoreShoalPhase(z, sbShift, 0);
    const zEff = z + shoalDz;
    const setFactor = this.setGroupFactor(x, zEff, t);
    const shelterMask = this.shelter ? this.breakwaterShelterMask(earthX, z) : 0;
    const shelterDrop = shelterMask > 0 ? shelterMask * (1.0 - this.shelter.minScale) : 0;
    const shoalU = z >= (this.params.shoreFadeStart ?? -340) + sbShift
      ? 0
      : Math.min(1, ((this.params.shoreFadeStart ?? -340) + sbShift - z) / Math.max(1, this.params.shoreFadeWidth ?? 260));
    const chopZone = this._smoothstep(0.04, 0.52, shoalU);
    const windChop = this.windChopFactor(earthX, z, t, chopZone);
    const boost = this.smallShoalBoost ?? 0;
    let eta = 0;
    let curlX = 0;
    let curlZ = 0;
    for (let i = 0; i < n; i++) {
      const dx = this.dirX[i];
      const dz = this.dirZ[i];
      const ki = this.k[i];
      const chopFactor = this._smoothstep(0.095, 0.21, ki);
      const chopDamp = 1.0 - chopFactor * chopZone * 0.78;
      let shelterFactor = 1.0;
      if (shelterDrop > 0) {
        const align = this.shelter.omnidirectional ? 1.0 : this._smoothstep(0.86, 0.95, dx);
        shelterFactor = 1.0 - shelterDrop * align;
      }
      const compDamp = damp * shelterFactor * (windChop && i >= this.n1 ? windChop : setFactor * chopDamp) * this.stageGain;
      const a = this.amp[i] * compDamp;
      if (a <= 1e-6) continue;
      const zEffComp = z + shoalDz * (1.0 - 0.65 * chopFactor);
      const th = ki * (dx * x + dz * zEffComp) - this.omega[i] * t + this.phase[i];
      const c1 = Math.cos(th);
      const s1 = Math.sin(th);
      const c2 = 2 * c1 * c1 - 1;
      const s2 = 2 * s1 * c1;
      const harmDamp = Math.min(1.25, compDamp);
      const harmBoost = shoalCurl * shelterFactor * Math.min(1.2, damp) * (1.0 - 0.75 * chopFactor);
      const sc = Math.min(0.18, this.sharpCoef[i] * harmDamp * 0.55 + 0.06 * harmBoost);
      const sk = Math.min(0.18, this.skewCoef[i] * harmDamp * 0.55 + 0.07 * harmBoost);
      eta += a * (c1 + sc * c2 + sk * s2);

      if (shoalCurl > 0.01 && chopFactor < 0.95) {
        const lipZone = this._smoothstep(-0.15, 0.95, c1);
        const pitchFwd = (lipZone * lipZone * (1.85 + 0.55 * boost) - 0.32) - 0.55 * s1;
        const mag = pitchFwd * a * shoalCurl * shelterFactor * (1.0 - 0.80 * chopFactor);
        curlX += dx * mag;
        curlZ += dz * mag;
      }
    }
    const bw = this._evalBoatWakes(x, z, false);
    if (bw) eta += bw.eta;
    const fw = this._evalForerunnerWaves(x, z, false);
    if (fw) {
      eta += fw.eta;
      if (fw.eta > 0) curlX += fw.eta * 0.58;
    }
    return { eta, curlX, curlZ };
  }

  visualHeight(x, z, t) {
    let r = this._evalEtaAndCurl(x, z, t);
    if (Math.abs(r.curlX) < 0.015 && Math.abs(r.curlZ) < 0.015) return r.eta;
    // 2-pass fixed-point inversion of horizontal GPU curlXZ displacement
    let ux = x - r.curlX;
    let uz = z - r.curlZ;
    r = this._evalEtaAndCurl(ux, uz, t);
    ux = x - r.curlX;
    uz = z - r.curlZ;
    return this._evalEtaAndCurl(ux, uz, t).eta;
  }

  /**
   * Pack local-origin phase-wrapped wave uniforms for GPU Float32 precision:
   *   waveBuf[i]     = vec4(amp, kx, kz, localPhase)
   *   harmonicBuf[i] = vec2(sharpCoef, skewCoef)
   */
  fillUniforms(ox, oz, t, waveBuf, harmonicBuf) {
    const twoPi = Math.PI * 2;
    for (let i = 0; i < MAX_WAVE_COMPONENTS; i++) {
      const wIdx = i * 4;
      const hIdx = i * 2;
      if (i >= this.n || this.amp[i] <= 1e-6) {
        waveBuf[wIdx] = 0;
        waveBuf[wIdx + 1] = 0;
        waveBuf[wIdx + 2] = 0;
        waveBuf[wIdx + 3] = 0;
        if (harmonicBuf) {
          harmonicBuf[hIdx] = 0;
          harmonicBuf[hIdx + 1] = 0;
        }
        continue;
      }
      let ph = this.k[i] * (this.dirX[i] * ox + this.dirZ[i] * oz) - this.omega[i] * t + this.phase[i];
      ph -= twoPi * Math.round(ph / twoPi);
      waveBuf[wIdx] = this.amp[i] * this.stageGain;
      waveBuf[wIdx + 1] = this.k[i] * this.dirX[i];
      waveBuf[wIdx + 2] = this.k[i] * this.dirZ[i];
      waveBuf[wIdx + 3] = ph;
      if (harmonicBuf) {
        harmonicBuf[hIdx] = this.sharpCoef[i];
        harmonicBuf[hIdx + 1] = this.skewCoef[i];
      }
    }
  }
}

export const GUST_GLSL = /* glsl */ `
float evalGust(float u, float v) {
  float q = 0.65 * sin(0.033 * u + 1.2 * sin(0.043 * v)) + 0.35 * sin(0.057 * u + 0.069 * v);
  return (q + q*q - 0.2725) / 1.7275;
}
`;

export const WAVE_SURFACE_GLSL = /* glsl */ `
${SCATTER_GLSL}
#define MAX_WAVE_COMPONENTS ${MAX_WAVE_COMPONENTS}
uniform vec4 uWave[MAX_WAVE_COMPONENTS];      // amp, kx, kz, localPhase
uniform vec2 uWaveHarm[MAX_WAVE_COMPONENTS];  // sharpCoef, skewCoef
uniform int uWaveCount;
uniform vec4 uShoreParams;                    // x: fadeStart, y: fadeWidth, z: minScale, w: originZ
uniform vec4 uShelterA;                       // x: xStart, y: xEnd, z: zTip, w: xFadeOutStart
uniform vec4 uShelterB;                       // x: originEarthX, y: zFade, z: minScale, w: smallShoalBoost
uniform vec4 uSandbar;                        // x: x0, y: x1, z: zPush, w: shelterOmni (1 = omnidirectional)
uniform vec4 uReefShoal;                      // x: earthX, y: worldZ, z: edgeWidth, w: gain (island-edge reef shoaling)
uniform vec4 uReefShoalB;                     // x: cos(rotY), y: sin(rotY), z: coreRadius, w: mode (1 = rotated island edge)
uniform vec4 uSetGroup;                       // x: setKx, y: setKz, z: phaseAtOrigin, w: setMod
uniform vec4 uBoatWakePos[2];                 // xy: local boat pos, zw: unit heading dir
uniform vec4 uBoatWakeInfo[2];                // x: speed, y: wakeAmp
uniform vec4 uForeWaveA;                      // x: localOriginX, yzw: 3 crest offsets ahead of giant wave
uniform vec4 uForeWaveB;                      // xyz: 3 crest amps, w: active flag (>0.5)
uniform vec4 uForeWaveC;                      // xyz: 3 crest sigmas, w: unused
uniform float uCrestScale;

float evalSandbarShift(float earthX, out float dShiftDx) {
  dShiftDx = 0.0;
  if (abs(uSandbar.z) < 0.1) return 0.0;
  float inA = uSandbar.x - 70.0;
  float inB = uSandbar.x + 35.0;
  float x1 = uSandbar.y;
  if (earthX <= inA || earthX >= x1) return 0.0;
  float uIn = clamp((earthX - inA) / (inB - inA), 0.0, 1.0);
  float tIn = uIn * uIn * (3.0 - 2.0 * uIn);
  float dtIn = (uIn > 0.0 && uIn < 1.0) ? (6.0 * uIn * (1.0 - uIn)) / (inB - inA) : 0.0;
  float spanOut = max(1.0, x1 - inB);
  float uOut = clamp((earthX - inB) / spanOut, 0.0, 1.0);
  float tOut = 1.0 - uOut * uOut * (3.0 - 2.0 * uOut);
  float dtOut = (uOut > 0.0 && uOut < 1.0) ? (-6.0 * uOut * (1.0 - uOut)) / spanOut : 0.0;
  dShiftDx = uSandbar.z * (dtIn * tOut + tIn * dtOut);
  return uSandbar.z * tIn * tOut;
}

float evalShoreDamp(float worldZ, float earthX) {
  float dDummy;
  float start = uShoreParams.x + evalSandbarShift(earthX, dDummy);
  if (worldZ >= start) return 1.0;
  float u = clamp((start - worldZ) / max(1.0, uShoreParams.y), 0.0, 1.0);
  float boost = uShelterB.w;
  float peakSpan = 0.78 + 0.14 * boost;
  float uNorm = min(1.0, u / peakSpan);
  float shoalBump = uNorm > 0.0 ? sin(pow(max(1e-5, uNorm), 0.85) * 3.14159265) * (0.26 + 0.48 * boost) : 0.0;
  float breakStart = 0.52 + 0.14 * boost;
  float breakU = clamp((u - breakStart) / (1.0 - breakStart), 0.0, 1.0);
  float breakFade = breakU * breakU * (3.0 - 2.0 * breakU);
  return (1.0 + shoalBump) * (1.0 + (uShoreParams.z - 1.0) * breakFade);
}

float evalReefShoalMask(float earthX, float worldZ) {
  if (uReefShoal.w <= 0.001 || uReefShoal.z <= 1.0) return 0.0;
  float dx = earthX - uReefShoal.x;
  float dz = worldZ - uReefShoal.y;
  if (uReefShoalB.w > 0.5) {
    float lx = dx * uReefShoalB.x - dz * uReefShoalB.y;
    float lz = dx * uReefShoalB.y + dz * uReefShoalB.x;
    float cx = clamp(lx, -390.0, 520.0);
    float d = length(vec2(lx - cx, (lz + 15.0) * 1.08));
    float dEdge = max(0.0, d - uReefShoalB.z);
    if (dEdge >= uReefShoal.z) return 0.0;
    return 1.0 - smoothstep(uReefShoal.z * 0.22, uReefShoal.z, dEdge);
  }
  float r = length(vec2(dx, dz));
  if (r >= uReefShoal.z) return 0.0;
  return 1.0 - smoothstep(uReefShoal.z * 0.48, uReefShoal.z, r);
}

float evalShoreShoalCurl(float worldZ, float earthX) {
  float dDummy;
  float start = uShoreParams.x + evalSandbarShift(earthX, dDummy);
  float baseCurl = 0.0;
  if (worldZ < start) {
    float u = clamp((start - worldZ) / max(1.0, uShoreParams.y), 0.0, 1.0);
    float rise = smoothstep(0.02, 0.44, u);
    float wash = 1.0 - smoothstep(0.86, 1.0, u) * 0.42;
    baseCurl = rise * wash;
  }
  float reefM = evalReefShoalMask(earthX, worldZ);
  return max(baseCurl, reefM * 1.35);
}

float evalBreakwaterShelter(float earthX, float worldZ) {
  if (uShelterB.z >= 0.999) return 0.0;
  float xIn = smoothstep(uShelterA.x, uShelterA.x + 50.0, earthX);
  float xOut = 1.0 - smoothstep(uShelterA.w, uShelterA.y, earthX);
  float zMask = 1.0 - smoothstep(uShelterA.z - uShelterB.y * 0.65, uShelterA.z + uShelterB.y * 0.35, worldZ);
  return xIn * xOut * zMask;
}

float evalBreakStage(float worldZ, float earthX, float damp, float setFactor) {
  float dDummy;
  float start = uShoreParams.x + evalSandbarShift(earthX, dDummy);
  if (worldZ >= start) return 0.0;
  float u = clamp((start - worldZ) / max(1.0, uShoreParams.y), 0.0, 1.0);
  float depth = 0.45 + 11.55 * pow(1.0 - u, 1.85);
  float baseH = uCrestScale * (uWaveCount == 1 ? 1.44 : 1.90);
  float shFactor = 1.0;
  if (uSandbar.w > 0.5) {
    float shMask = evalBreakwaterShelter(earthX, worldZ);
    shFactor = 1.0 - shMask * (1.0 - uShelterB.z);
  }
  float localH = max(0.0, baseH * damp * setFactor * shFactor);
  float ratio = localH / max(0.45, depth);
  if (ratio <= 0.72) return 0.0;
  if (ratio < 0.88) return ((ratio - 0.72) / 0.16) * 0.5;
  return 0.5 + min(0.5, ((ratio - 0.88) / 0.24) * 0.5);
}

// Evaluates exact asymmetric 2nd/3rd-order cnoidal-Stokes wave surface + 3D horizontal plunging-lip curl displacement
uniform vec4 uGust; // xy: travel direction, z: mean speed, w: gust range
uniform float uWindTravel;
uniform int uPrimaryCount;
${GUST_GLSL}
vec4 evalOceanSurface(vec2 localXZ, float cellMeters, out vec2 curlXZ, out float gustSpeed, out float windEta, out vec2 scattered) {
  vec2 pWall=vec2(localXZ.x+uShelterB.x-2720.,localXZ.y+uShoreParams.w+600.);
  int nearby[${capacity}];
  int count=0;
  scattered=vec2(0.);
  for(int j=0;j<${capacity};j++){
    if(j>=uWallCount)break;
    if(wallRange(pWall,uWalls[j])<171.){
      nearby[count]=j;
      count++;
    }
  }
  float incident=0.;
  windEta=0.0;
  float worldZ = localXZ.y + uShoreParams.w;
  float earthX = localXZ.x + uShelterB.x;
  float boost = uShelterB.w;
  float dShiftDx;
  float sbShift = evalSandbarShift(earthX, dShiftDx);
  float effStart = uShoreParams.x + sbShift;
  float reefM = evalReefShoalMask(earthX, worldZ);
  float damp = evalShoreDamp(worldZ, earthX) * (1.0 + uReefShoal.w * reefM);
  float shoalCurl = evalShoreShoalCurl(worldZ, earthX);
  float shoalU = worldZ < effStart ? clamp((effStart - worldZ) / max(1.0, uShoreParams.y), 0.0, 1.0) : 0.0;
  float shoalAlpha = 0.75 + 0.65 * boost;
  float shoalDz = -0.5 * shoalAlpha * max(1.0, uShoreParams.y) * shoalU * shoalU;
  float dzScale = 1.0 + shoalAlpha * shoalU;
  float dzDx = shoalU < 1.0 ? -shoalAlpha * shoalU * dShiftDx : 0.0;
  float setFactor = 1.0;
  if (uSetGroup.w > 0.0001) {
    float gPh = dot(uSetGroup.xy, localXZ) + uSetGroup.y * shoalDz + uSetGroup.z;
    float w01 = 0.5 + 0.5 * cos(gPh);
    setFactor = (1.0 - uSetGroup.w) + (1.28 * uSetGroup.w) * pow(max(1e-5, w01), 0.9);
  }
  float shelterMask = evalBreakwaterShelter(earthX, worldZ);
  float shelterDrop = shelterMask * (1.0 - uShelterB.z);
  float eta = 0.0;
  vec2 grad = vec2(0.0);
  float linSum = 0.0;
  curlXZ = vec2(0.0);

  float chopZone = smoothstep(0.04, 0.52, shoalU);
  gustSpeed = 0.0;
  float windChop = 1.0;
  if (uGust.z > 0.0) {
    vec2 pos = vec2(earthX, worldZ);
    float u = dot(pos, uGust.xy) - uWindTravel;
    float v = dot(pos, vec2(-uGust.y, uGust.x));
    gustSpeed = uGust.z + uGust.w * evalGust(u, v);
    windChop = 1.0 + 0.65 * uGust.w / uGust.z * evalGust(u + 1.6 * uGust.z, v);
  }
  for (int i = 0; i < MAX_WAVE_COMPONENTS; i++) {
    if (i >= uWaveCount) break;
    vec4 w = uWave[i];
    float kMag = length(w.yz);
    // Nyquist anti-aliasing fade for distant LOD rings
    float lodFade = 1.0 - smoothstep(0.85, 2.0, kMag * cellMeters);
    vec2 wDir = w.yz / max(1e-5, kMag);
    // Short-period choppy wind-waves break & flatten quickly near shore instead of stacking into weird pyramids
    float chopFactor = smoothstep(0.095, 0.21, kMag);
    float chopDamp = 1.0 - chopFactor * chopZone * 0.78;
    float shelterFactor = 1.0;
    if (shelterDrop > 0.0) {
      float align = uSandbar.w > 0.5 ? 1.0 : smoothstep(0.86, 0.95, wDir.x);
      shelterFactor = 1.0 - shelterDrop * align;
    }
    float compDamp = damp * shelterFactor * ((uGust.z > 0.0 && i >= uPrimaryCount)
      ? windChop * (1.0 - 0.34 * chopZone) : setFactor * chopDamp);
    float a = w.x * compDamp * lodFade;
    if (a <= 1e-5) continue;

    float shoalDzComp = shoalDz * (1.0 - 0.65 * chopFactor);
    float dzScaleComp = 1.0 + (dzScale - 1.0) * (1.0 - 0.65 * chopFactor);
    float dzDxComp = dzDx * (1.0 - 0.65 * chopFactor);
    float th = dot(w.yz, localXZ) + w.z * shoalDzComp + w.w;
    vec4 response=vec4(0.,0.,0.,1.);
    if(count>0){
      vec2 K=vec2(w.y+w.z*dzDxComp,w.z*dzScaleComp);
      for(int m=0;m<${capacity};m++){
        if(m>=count)break;
        int j=nearby[m];
        scatterWave(pWall,K,th,uWalls[j],uArmor[j],response);
      }
      // Bound overlapping corner contributions without amplifying shadowed rays.
      response.xyz*=mix(.5,1.,response.w);
      eta+=a*response.x;
      linSum+=a*response.x;
      grad+=a*response.yz;
      scattered.x+=a*response.x;
      scattered.y+=a*(1.-response.w);
      incident+=a;
      a*=response.w;
    }
    float c1 = cos(th);
    float s1 = sin(th);
    float c2 = 2.0 * c1 * c1 - 1.0;
    float s2 = 2.0 * s1 * c1;
    float c3 = c2 * c1 - s2 * s1;
    float s3 = s2 * c1 + c2 * s1;

    float harmDamp = min(1.25, compDamp);
    float harmBoost = shoalCurl * shelterFactor * min(1.2, damp) * (1.0 - 0.75 * chopFactor);
    vec2 hm = min(vec2(0.18, 0.18), uWaveHarm[i] * harmDamp * 0.55 + vec2(0.06, 0.07) * harmBoost);
    float c3c = 0.0;
    float s3c = 0.0;

    // Preserve only the directional second train under the nearshore bore.
    if (i>=uPrimaryCount) windEta += w.x * lodFade * windChop * shelterFactor * response.w * c1;
    linSum += a * c1;
    eta += a * (c1 + hm.x * c2 + hm.y * s2 + c3c * c3 + s3c * s3);

    float dEtaDth = a * (-s1 - 2.0 * hm.x * s2 + 2.0 * hm.y * c2 - 3.0 * c3c * s3 + 3.0 * s3c * c3);
    grad += vec2(dEtaDth * (w.y + w.z * dzDxComp), dEtaDth * w.z * dzScaleComp);

    // 3D horizontal plunging-lip pitch in shallow water (suppressed on messy short chop)
    if (shoalCurl > 0.01 && chopFactor < 0.95) {
      float lipZone = smoothstep(-0.15, 0.95, c1);
      float pitchFwd = (lipZone * lipZone * (1.85 + 0.55 * boost) - 0.32) - 0.55 * s1;
      curlXZ += wDir * (pitchFwd * a * shoalCurl * shelterFactor * (1.0 - 0.80 * chopFactor));
    }
  }

  scattered.y/=max(.0001,incident);
  // Kelvin V-wakes generated by cruising tour boats (1:1 parity with CPU foil physics!)
  for (int b = 0; b < 2; b++) {
    float bAmp = uBoatWakeInfo[b].y;
    if (bAmp <= 0.01) continue;
    vec2 rel = localXZ - uBoatWakePos[b].xy;
    vec2 bDir = uBoatWakePos[b].zw;
    float along = -(rel.x * bDir.x + rel.y * bDir.y);
    if (along <= 7.5 || along >= 125.0) continue;
    float across = -rel.x * bDir.y + rel.y * bDir.x;
    float absAcc = abs(across);
    float sgnAcc = across >= 0.0 ? 1.0 : -1.0;
    float crestLine = 1.6 + 0.36 * along;
    float dist = absAcc - crestLine;
    float wWidth = 4.8 + 0.09 * along;
    if (abs(dist) > wWidth * 3.2) continue;

    float eIn = smoothstep(7.5, 22.0, along);
    float envLong = eIn * (1.0 - smoothstep(50.0, 125.0, along));
    // Smooth, natural near-stern wakesurf pocket (12..34m behind stern, mellowing smoothly further back!)
    float sternCurl = eIn * (1.0 - smoothstep(18.0, 52.0, along));
    float localAmp = bAmp * (0.80 + 0.25 * sternCurl);

    float gArg = dist / wWidth;
    float envLat = exp(-0.5 * gArg * gArg);
    float kw = 0.48;
    float ph = kw * dist;
    float c1 = cos(ph);
    float s1 = sin(ph);
    float c2 = 2.0 * c1 * c1 - 1.0;
    float s2 = 2.0 * s1 * c1;
    float sharpW = 0.04 + 0.10 * sternCurl;
    float skewW = 0.12 + 0.14 * sternCurl;
    float shape = c1 + sharpW * c2 - skewW * s2;
    float wEta = localAmp * envLong * envLat * shape;
    eta += wEta;
    linSum += wEta * (1.05 + 0.25 * sternCurl);

    float dShapeDdist = kw * (-s1 - 2.0 * sharpW * s2 - 2.0 * skewW * c2);
    float dEnvLatDdist = envLat * (-gArg / wWidth);
    float dEtaDdist = localAmp * envLong * (dEnvLatDdist * shape + envLat * dShapeDdist);
    float dEtaDAcross = dEtaDdist * sgnAcc;
    float dEtaDAlong = dEtaDdist * -0.36;
    grad += vec2(-dEtaDAlong * bDir.x - dEtaDAcross * bDir.y, -dEtaDAlong * bDir.y + dEtaDAcross * bDir.x);

    // Subtle 3D curling wake lip pitch strictly in the near-stern pocket!
    if (sternCurl > 0.02) {
      vec2 latDir = vec2(-bDir.y, bDir.x) * sgnAcc;
      float wakeLip = smoothstep(0.25, 0.96, c1) * envLat * sternCurl;
      curlXZ += (bDir * 0.35 + latDir * 0.65) * (wakeLip * localAmp * 0.52);
    }
  }

  // 3 big rolling forerunner waves pushed directly ahead of the Giant Wave Wall (1:1 CPU/GPU parity!)
  if (uForeWaveB.w > 0.5) {
    float fOffsets[3];
    fOffsets[0] = uForeWaveA.y; fOffsets[1] = uForeWaveA.z; fOffsets[2] = uForeWaveA.w;
    float fAmps[3];
    fAmps[0] = uForeWaveB.x; fAmps[1] = uForeWaveB.y; fAmps[2] = uForeWaveB.z;
    float fSigmas[3];
    fSigmas[0] = uForeWaveC.x; fSigmas[1] = uForeWaveC.y; fSigmas[2] = uForeWaveC.z;

    for (int j = 0; j < 3; j++) {
      float fAmp = fAmps[j];
      if (fAmp <= 0.01) continue;
      float fSig = fSigmas[j];
      float phZ = worldZ * 0.02 + float(j) * 1.9;
      float curveZ = sin(phZ) * 3.2;
      float xc = uForeWaveA.x + fOffsets[j] + curveZ;
      float u = (localXZ.x - xc) / fSig;
      if (abs(u) > 3.6) continue;

      float g = exp(-0.5 * u * u);
      float poly = 1.0 - 0.28 * u - 0.16 * u * u;
      float wEta = fAmp * g * poly;
      eta += wEta;
      linSum += max(0.0, wEta) * 1.35;

      float dEtaDu = fAmp * g * (-u * poly - 0.28 - 0.32 * u);
      float gx = dEtaDu / fSig;
      float gz = -gx * (cos(phZ) * 0.064);
      grad += vec2(gx, gz);
      if (wEta > 0.0) {
        curlXZ.x += wEta * 0.58;
      }
    }
  }

  float curlLen = length(curlXZ);
  if (curlLen > 3.2) {
    curlXZ *= 3.2 / curlLen;
  }

  return vec4(eta, grad, linSum / max(0.05, uCrestScale));
}
`;
