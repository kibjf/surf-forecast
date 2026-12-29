// Mean sea level intersects the beach at inland = 35 (halfway up the smoothstep).
export function zhunanBeachZ(x) {
  const dx=x-2720;
  if(dx>=-2250 && dx<=-130){
    const i=outline.findIndex(([a])=>a>=dx);
    if(i===0)return originalBeach(x);
    const [a,b]=outline[i-1],[c,d]=outline[i];
    const local=b+(d-b)*(dx-a)/(c-a)-600;
    const weight=Math.min(1,(dx+2250)/440,(-130-dx)/86);
    if(weight===1)return local;
    return local*weight+(1-weight)*originalBeach(x);
  }
  return originalBeach(x);
}
function originalBeach(x){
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


// Projected shoreline and groynes, © OpenStreetMap contributors (ODbL).
// The recessed inner quay is separate from the seaward harbour perimeter.
const outline=[[-2250,240],[-1780,267],[-1480,255],[-1329,240],[-1001,149],[-894,96],[-820,-32],
  [-773,-49],[-578,-93],[-553,-66],[-536,73],[-453,38],[-392,25],[-338,17],
  [-275,3],[-240,-4],[-182,0],[-130,-7]];
export const jetties=[[-774,-27,-582,424],[-576,-117,-509,247]];
