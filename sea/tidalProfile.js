// Idealised intertidal transect at Holiday Forest. Metres inland from mean
// water. Keep the original dune elevations above the upper beach.
export function sandHeight(d){
  if(d<0)return Math.max(-4,d*.033-.0014*Math.max(0,-d-34)**2);
  const u=Math.min(1,.5+d/120);
  const original=8*u*u*(3-2*u)-4;
  const w=Math.min(1,Math.max(0,(d-16)/25));
  const blend=w*w*(3-2*w);
  return original*blend+.083*d*(1-blend);
}
export function tidalOffset(level,site){
  if(site)return -level/site.slope;
  if(!level)return 0;
  let a=-76,b=60;
  for(let i=0;i<26;i++){
    const m=(a+b)/2;
    if(sandHeight(m)<level)a=m;else b=m;
  }
  return -(a+b)/2;
}
