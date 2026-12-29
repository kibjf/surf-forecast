// Mean sea level intersects the beach at inland = 35 (halfway up the smoothstep).
export function zhunanBeachZ(x) {
  // Subtle coastline curve + small harbor indentation around Longfeng Harbor (x ~ 1800)
  const curve = 45 * Math.sin(x * 0.00085) + 22 * Math.cos(x * 0.0021);
  const harborNotch = 55 * Math.exp(-(((x - 1800) / 220) ** 2));
  // Diagonal littoral sand accretion wedge south of Longfeng Harbor breakwater (漁港旁積沙斜灘 -> 往假日之森漸深!)
  const accInU = Math.max(0, Math.min(1, (x - 1900) / 85));
  const accIn = accInU * accInU * (3 - 2 * accInU);
  const accOutU = Math.max(0, Math.min(1, (x - 1985) / 720));
  const accOut = 1 - accOutU * accOutU * (3 - 2 * accOutU);
  const harborSandAccretion = 46 * accIn * accOut;
  return -460 - 55 - curve - harborNotch + harborSandAccretion - 35;
}

export const LONGFENG = { x: 1800, z: -490 };

