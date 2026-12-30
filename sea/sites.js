// Local x points left as viewed from shore. Distances in metres relative to
// the central swash line. Generalised from © OpenStreetMap contributors,
// ODbL https://www.openstreetmap.org/copyright and Google Maps imagery.
// Slopes are visual assumptions.
export const sites = {
  wuwei: {
    id:'wuwei', bearing:45, slope:0.072, curvature:0.00005, skew:0,
    outline:[[-2600,880],[-879,491],[-836,513],[-671,420],[-609,363],[-578,267],[-525,221],[-388,169],[-299,137],[-222,72],[-197,26],[-163,8],[179,2],[260,9],[395,21],[567,59],[662,55],[828,85],[1020,116],[1291,185],[3800,860]],
  },
  zhongjiao: {
    id:'zhongjiao', bearing:58, slope:0.055, curvature:0.00056, skew:0.025,
    outline:[[-2300,890],[-1680,1100],[-1250,237],[-1120,169],[-1020,155],[-825,147],[-628,100],[-575,67],[-493,91],[-469,104],[-451,108],[-429,94],[-398,69],[-342,41],[-276,15],[-186,4],[127,11],[152,26],[244,130],[257,165],[262,217],[382,259],[507,374],[651,465],[953,682],[1248,834],[3000,1480]],
  },
  houlong: {
    id:'houlong', bearing:304, slope:0.041, curvature:0.00004, skew:0,
    outline:[[-2600,-30],[-1100,-10],[-610,6],[-562,1],[-500,-112],[-340,-96],[-210,-105],[-173,-78],[-140,-12],[160,12],[320,39],[900,85],[2600,140]],
  },
  songbai: {
    id:'songbai', bearing:294, slope:0.041, curvature:0.00002, skew:0,
    outline:[[-2600,-55],[-1200,-22],[-580,-10],[-150,0],[150,5],[223,165],[310,130],[365,-10],[400,-95],[455,-95],[484,-120],[590,-40],[950,-20],[1600,45],[2600,110]],
  },
  feicui: {
    id:'feicui', bearing:62, slope:0.048, curvature:0.00042, skew:0.015,
    outline:[[-2600,560],[-1500,320],[-1190,230],[-952,118],[-860,-100],[-785,-145],[-610,-220],[-475,-245],[-330,-195],[-140,-20],[140,12],[320,85],[486,208],[784,630],[1250,1050],[1610,1500],[2120,2450],[2400,1900],[2800,1200]],
  },
  shimen: {
    id:'shimen', bearing:335, slope:0.064, curvature:0.00008, skew:0.08,
    outline:[[-2400,450],[-1300,720],[-940,797],[-640,460],[-462,223],[-260,88],[-140,34],[140,-18],[250,-55],[600,-75],[1200,50],[2067,397],[2600,260]],
  },
  wushi: {
    id:'wushi', bearing:107, slope:0.052, curvature:0.00003, skew:0.02,
    outline:[[-2600,40],[-1350,15],[-1045,3],[-940,-120],[-860,-340],[-640,-360],[-590,-120],[-567,121],[-259,142],[-232,12],[-140,2],[140,8],[406,34],[750,55],[1500,115],[2600,195]],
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
