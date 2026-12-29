// Local x points left as viewed from shore. Distances in metres relative to
// the central swash line. Generalised from © OpenStreetMap contributors,
// ODbL https://www.openstreetmap.org/copyright . Slopes are visual assumptions.
export const sites = {
  wuwei: {
    id:'wuwei', bearing:45, slope:0.072, curvature:0.00005, skew:0,
    outline:[[-2600,880],[-879,491],[-836,513],[-671,420],[-609,363],[-578,267],[-525,221],[-388,169],[-299,137],[-222,72],[-197,26],[-163,8],[179,2],[260,9],[395,21],[567,59],[662,55],[828,85],[1020,116],[1291,185],[3800,860]],
  },
  zhongjiao: {
    id:'zhongjiao', bearing:58, slope:0.055, curvature:0.00056, skew:0.025,
    outline:[[-2300,890],[-1680,1100],[-1250,237],[-1120,169],[-1020,155],[-825,147],[-628,100],[-575,67],[-493,91],[-469,104],[-451,108],[-429,94],[-398,69],[-342,41],[-276,15],[-186,4],[127,11],[152,26],[244,130],[257,165],[262,217],[382,259],[507,374],[651,465],[953,682],[1248,834],[3000,1480]],
  }
};
export function shoreline(site,x){
  const d=Math.abs(x), center=x*(site.curvature*x+site.skew);
  if(d<=100)return center;
  const p=site.outline;
  let i=1;
  while(i<p.length-1 && p[i][0]<x)i++;
  const [a,b]=p[i-1], [c,e]=p[i];
  const edge=b+(e-b)*(x-a)/(c-a);
  const t=Math.min(1,(d-100)/27);
  return center+(edge-center)*t*t*(3-2*t);
}
