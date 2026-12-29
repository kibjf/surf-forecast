import { localConditions } from './localConditions.js?v=scatter6';
export const GRAVITY = 9.81;
export const KNOTS_PER_MPS = 1.943844;
export const DEFAULT_WAVES = {
  seed: 42,
  hs: 3.0,           // Primary wave height (m) - Taoyuan Zhuwei -> Guanyin onshore swell
  tp: 4.6,           // Primary peak period (s)
  gamma: 2.7,        // Primary spectral peak enhancement
  count: 18,         // Number of directional wave components (max 20)
  fMinRel: 0.65,
  fMaxRel: 2.05,
  spreadDeg: 18,     // Directional spread (deg)
  dirDeg: -55,       // Strong onshore angle (-Z is Taiwan coast on left looking south)
  sharpen: 1.35,     // 2nd-order crest sharpening
  skew: 0.95,        // Forward face steepening
  hs2: 0.55,         // Secondary alongshore wave height (m)
  tp2: 4.7,          // Secondary peak period (s)
  dir2Deg: 0,        // Secondary swell aligned straight downwind (+X)
  spread2Deg: 14,    // Secondary directional spread (deg)
  gamma2: 2.7,       // Secondary spectral peak focus
  setMod: 0.0,       // Wave-group Set & Lull modulation depth [0..0.85]
  setWaves: 3.5,     // Waves per set before a calm lull [2..8]
  setCgRatio: 0.58,  // Set envelope group-velocity ratio cg/cp
  shoalGain: 1.0,    // Nearshore sandbar shoaling jack-up multiplier [0..1.6]
  coastZ: -510,      // Coastline sits on negative Z (left looking downwind south)
  shoreFadeStart: -280,
  shoreFadeWidth: 220,
  shoreScale: 0.35,
};
// © OpenStreetMap contributors (ODbL), https://www.openstreetmap.org/copyright
// Local shoreline chord north -> south across the forecast point (~365 m).
// The game coast at the Holiday Forest spawn is parallel to +X within 0.05°.
// +Z points out to sea, clockwise from +X in geographic bearings.
const north = [24.6966202, 120.8544379];
const south = [24.6942809, 120.8519108];
const east = (south[1] - north[1]) * Math.cos(24.6953 * Math.PI / 180);
export const alongshore = 180 + Math.atan2(-east, north[0] - south[0]) * 180 / Math.PI;

export function fromBearingToGame(from,site) {
  // Meteorological source -> travel bearing -> signed angle relative to +X.
  return ((from + 180 - (site ? site.bearing-90 : alongshore) + 540) % 360) - 180;
}

// Adapted from foilgame-zhunan-windguru's zhunanSurfWave and holidayForecast.
// Preserve combined variance when splitting significant height into swell and chop.
export function conditions(slot, date='', events=[], sst=null, site=null) {
  const { wave_m: hs, wave_per_s: tp, wave_dir_deg, dir_deg, wspd_kt: knots, gust_kt } = slot;

  const windDirDeg = fromBearingToGame(dir_deg,site);
  const local=localConditions(slot,windDirDeg,date,events,sst,site);
  // Estimate the local short-period band. Partition Hs² rather than adding
  // another sea to a forecast that already includes wind waves.
  const period=Math.min(.75*tp,1.55+.06*knots,3.7);
  const estimated=Math.min(hs*.55,.16*period**2,Math.max(0,knots-2)*(.017+.024*local.rough));
  const chop=period>=1.5 && estimated>.02 ? estimated : 0;
  return {
    local, wind: knots / KNOTS_PER_MPS, windDirDeg, gustPeak: (gust_kt ?? knots) / KNOTS_PER_MPS,
    waves: {
      ...DEFAULT_WAVES, coastZ: site ? -600 : -590, shoreFadeStart: -250, shoreFadeWidth: 440, shoreScale: 0.24,
      seed:local.seed, gamma:5.5-2.3*local.rough, spreadDeg:17+32*local.rough,
      sharpen:1.38, skew:1.25, setWaves:2.2+0.18*tp, setMod:0.41-0.20*local.rough,
      hs: Math.sqrt(hs * hs - chop * chop), tp, dirDeg: fromBearingToGame(wave_dir_deg,site),
      hs2: chop, tp2: period, dir2Deg: windDirDeg, spread2Deg: 32, gamma2: 2.1,
    }
  };
}
