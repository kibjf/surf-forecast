// Visual fit for the three idealised shore slopes. The solver's similarity
// combines slope, incident height and deep-water wavelength. None of these
// weights feed the encounter energy, speed or timing.
const unit=x=>Math.max(0,Math.min(1,x));
export function breakerShape(profile,site,local){
  const H=profile.breaking?.height??0;
  const bay=site?.id==='zhongjiao';
  const slope=site?.slope??.085;
  const steep=unit((slope-.055)/.03);
  const plunge=unit(((profile.similarity??0)-.29)/.42);
  // Shorter shelves have less distance to develop a full-height breaker.
  const t=unit((H-(1.4-.62*steep))/(1.2-.23*steep));
  const power=t*t*(3-2*t);
  // Keep the original Zhongjiao shape. Let a steep, clean face throw
  // farther, and spread a rough, foam-rich landing across more water.
  const reach=bay?1:.86+.26*plunge+.12*steep-.09*local.rough;
  const spread=bay?1:.91+.26*local.foam+.14*local.rough-.16*steep;
  // Visual adjustment for the moderate surf in the Dec 30 cameras.
  // Fade it out at both extremes. No changes to the forecast or collisions.
  const fade=x=>{const a=unit(x);return a*a*(3-2*a)};
  const moderate=fade((H-.38)/.84)*(1-fade((H-1.85)/1.18));
  const bayWash=bay?moderate:0;
  const shoreWash=site?.id==='wuwei'?moderate:0;
  // Visual shoulder parameters only. A gentler, curved bay carries a
  // longer spilling front. The steeper Wuwei shore has shorter sections.
  const low=unit(-(local.level??0)/.75);
  const swell=unit(((profile.breaking?.length??0)-12)/46);
  const chop=local.rough;
  const shoulder=!site ? [1,.78,.28,.48] : bay ?
    [1.34+.36*swell+.20*low-.18*chop,.84-.15*chop,.32,.39] :
    [1.06+.23*swell+.08*low-.11*chop,.69-.19*chop,.47,.24];
  // Light-wind, small-to-moderate surf. The two east-facing cameras
  // show smoother outer lines than the foam left by an earlier breaker.
  const clean=1-fade((chop-.12)/.38);
  const lines=[0,bayWash*clean,shoreWash*clean];
  // Wuwei 07:00 and 11:00 clips: even moderate faces pitch in sections.
  // Keep the original calm-water and storm limits.
  const pitch=Math.max(power*(1-.41*shoreWash),.88*lines[2]);
  const lipTide=site?.id==='wuwei'?(local.lipTide??1):1;
  return {lines,shoulder,power:unit(pitch*lipTide),lipTide,
    reach:reach*Math.sqrt(lipTide),spread,bayWash,shoreWash};
}
