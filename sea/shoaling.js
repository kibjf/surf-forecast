// Linear refraction/shoaling on parallel contours. Treat the forecast Hs and
// period as a representative deep-water wave, not an individual measured crest.
const g = 9.81;
const tau = 2 * Math.PI;
export const beachSlope = 0.085; // planar approximation to the game's sandy foreshore
const gamma = 0.78; // representative depth-limited breaker index

export function shoreProfile(height, period, travelDeg) {
  if (![height, period, travelDeg].every(Number.isFinite) || height < 0 || period <= 0)
    throw new RangeError('Invalid wave parameters');
  const omega = tau / period;
  const k0 = omega ** 2 / g;
  const c0 = omega / k0;
  const L0 = tau / k0;
  const direction = travelDeg * Math.PI / 180;
  const normal = Math.max(0, -Math.sin(direction));
  const along = Math.cos(direction);
  const flux = height ** 2 * (c0 / 2) * normal;
  const steepness = height / L0;

  function atDepth(depth) {
    // Newton solve for kh in omega^2 = g k tanh(kh).
    const target = k0 * depth;
    let kh = Math.max(target, Math.sqrt(target));
    for (let i = 0; i < 6; i++) {
      const th = Math.tanh(kh);
      kh -= (kh * th - target) / (th + kh * (1 - th*th));
    }
    const k = kh / depth;
    const c = omega / k;
    const cg = 0.5 * c * (1 + 2 * kh / Math.sinh(2 * kh));
    // Snell's law preserves the alongshore wavenumber. Conserve energy
    // flux normal to the shoreline until depth-induced breaking.
    const cosTheta = Math.sqrt(Math.max(1e-10, 1 - (along*c/c0) ** 2));
    return {depth, length: tau / k, height: Math.sqrt(flux / (cg*cosTheta)),
      normalSpeed: c / cosTheta};
  }

  if (!flux) return {L0, steepness, breaking: null};
  let lo = 0, hi = Math.max(10, 3*height, L0/2);
  for (let i = 0; i < 36; i++) {
    const depth = (lo+hi)/2;
    if (atDepth(depth).height > gamma*depth) lo = depth;
    else hi = depth;
  }
  const breaking = atDepth(hi);
  const distance = hi / beachSlope;
  const approach = atDepth(hi + 20*beachSlope);
  const similarity = beachSlope / Math.sqrt(steepness);
  return {L0, steepness, breaking, distance, approach, similarity,
    delay: along / c0, acceleration: g*beachSlope/2};
}
