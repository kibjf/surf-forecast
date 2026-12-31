import {createView} from '../sea/view.js?v=set1';
import {levelAt} from '../sea/localConditions.js?v=spots1';
import {windColor} from '../sea/windFlow.js?v=windcolor1';
import {hourlyWeather} from '../sea/rain.js?v=rain2';

const angles=[
  ['lookout','岸上俯瞰'],['beach','岸邊看海'],['coast','看向岸邊'],['high','俯瞰浪組']
];
const clock=h=>String(h).padStart(2,'0')+':00';
// A day runs left to right, midnight to midnight. Do not bridge missing observations.
function tideChart(events,h,esc){
  const valid=t=>!t.state.includes('缺')&&Number.isFinite(t.level);
  const at=levelAt(events,h);
  const samples=Array.from({length:97},(_,i)=>levelAt(events,i/4));
  const heights=samples.filter(valid).map(t=>t.level);
  if(!heights.length)return '潮位資料不足';
  const max=Math.max(...heights),range=Math.max(.01,max-Math.min(...heights));
  const y=v=>(4+22*(max-v)/range).toFixed(2);
  const path=samples.map((t,i)=>valid(t)?
    ((i&&valid(samples[i-1]))?'L':'M')+(i+4)+' '+y(t.level):'').join(' ');
  const x=4+h*4;
  const label=valid(at)?esc(at.state)+' '+(at.level>=.005?'+':'')+(Math.abs(at.level)<.005?0:at.level).toFixed(2)+' m':'潮位資料不足';
  return `<svg viewBox="0 0 104 30" role="img" aria-label="當日 0 至 24 時潮汐，${clock(h)} ${label}">
    <path d="${path}" fill="none" stroke="#83f4ee" stroke-width="2" stroke-linecap="round"/>
    ${valid(at)?`<path d="M${x} 1V29" stroke="white" stroke-opacity=".65" stroke-dasharray="2 2"/>
    <circle cx="${x}" cy="${y(at.level)}" r="3.5" fill="#ffcb73" stroke="#102630" stroke-width="1.2"/>`:''}
  </svg><span>${label}</span>`;
}
export function createGallery(root,{spots,dates,pretty,hoursFor,tideEvents,models,esc,select,playInline,surfScore}){
  const daylightHours=d=>hoursFor(d).filter(h=>h>=5&&h<=17);
  const available=dates.filter(d=>daylightHours(d).length);
  if(!available.length){
    root.textContent='05:00–17:00 暫無可用的 3D 預報';
    return ()=>{};
  }
  const displayNames={'中角':'中角灣','後龍':'後龍外埔漁港','松柏港':'松柏漁港','烏石':'烏石漁港'};
  const items=spots.filter(sp=>models.some(m=>m.sp===sp)).map(sp=>({
    id:models.find(m=>m.sp===sp).id,sp,name:displayNames[sp.key]??sp.key
  }));
  const requested=new URLSearchParams(location.search).get('view');
  let date,hour,raf,revision=0,angle=angles.some(([id])=>id===requested)?requested:'beach';
  root.innerHTML=`
    <div class="gallery-controls">
      <div class="compact-row">
        <button type="button" aria-controls="gallery-days" aria-expanded="false"></button>
        <button type="button" aria-controls="gallery-angles" aria-expanded="false"></button>
        <button class="all-wind" aria-pressed="true"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 1-3-3M4 16h9a3 3 0 1 1-3 3"/></svg>風線</button>
        <button type="button" class="share-waves" title="複製這個時段的分享連結" aria-label="複製分享連結">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/></svg>
        </button>
      </div>
      <div class="gallery-share-note" role="status"></div>
      <div class="gallery-days" id="gallery-days" hidden role="group" aria-label="3D 預報日期">${available.map(d=>`<button value="${d}">${pretty(d)}<small>${esc(d.slice(5).replace('-','/'))}</small></button>`).join('')}</div>
      <div class="gallery-hours" role="group" aria-label="3D 預報時間">
        <input type="range" min="0" step="1" aria-label="預報時段">
        <div class="hour-ticks"></div>
      </div>
      <div class="gallery-angles" id="gallery-angles" hidden role="group" aria-label="全部浪點視角">
        ${angles.map(([key,label])=>`<button type="button" data-view="${key}" aria-pressed="${key===angle}">${label}</button>`).join('')}
      </div>
    </div>
    <div class="wave-cards">${items.map(item=>`<article>
      <div hidden><button data-wind></button><button data-play></button><span data-rain></span><p class="sea-local"></p><p class="sea-estimate"></p></div>
      <div class="wave-screen">
        <button class="frame" title="左右拖曳轉視角，點一下播放或暫停" type="button" aria-label="播放${esc(item.name)}" aria-pressed="false"><canvas width="640" height="360"></canvas><span>準備中</span></button>
        <div class="wave-overlay">
          <div><h3>${esc(item.name)}</h3><div class="wave-values"></div></div>
          <div class="tide-mini"></div>
        </div>
        <a class="paddle-link" aria-label="${esc(item.name)} 划水GAME">划水<span>GAME</span></a>
      </div>
    </article>`).join('')}</div>`;
  const days=root.querySelector('.gallery-days'),times=root.querySelector('.gallery-hours');
  const slider=times.querySelector('input'),ticks=times.querySelector('.hour-ticks');
  const wind=root.querySelector('.all-wind');
  const cameras=root.querySelector('.gallery-angles');
  const bar=root.querySelector('.gallery-controls');
  const [dayBtn,viewBtn]=bar.querySelectorAll('[aria-controls]');
  function expand(active){
    for(const [button,panel] of [[dayBtn,days],[viewBtn,cameras]]){
      button.setAttribute('aria-expanded',String(button===active));
      panel.hidden=button!==active;
    }
  }
  for(const [button,panel] of [[dayBtn,days],[viewBtn,cameras]]){
    button.onclick=()=>expand(panel.hidden?button:null);
    panel.addEventListener('click',e=>{
      if(e.target.closest('button')){expand(null);button.focus({preventScroll:true})}
    });
  }
  bar.addEventListener('keydown',e=>{
    const active=bar.querySelector('[aria-expanded=true]');
    if(active&&e.key==='Escape'){expand(null);active.focus()}
  });
  viewBtn.textContent=angles.find(([id])=>id===angle)[1];
  const note=bar.querySelector('.gallery-share-note');
  let clearNote;
  function shareURL(){
    const url=new URL(location.pathname,location.origin);
    url.search=new URLSearchParams({date,hour,view:angle});
    url.hash='waves';
    return url;
  }
  bar.querySelector('.share-waves').onclick=async()=>{
    expand(null);
    const url=shareURL().href;
    const label=dayBtn.textContent+' '+clock(hour);
    clearTimeout(clearNote);
    try{
      await navigator.clipboard.writeText(url);
      note.textContent='已複製 '+label+' 的連結';
      clearNote=setTimeout(()=>note.replaceChildren(),2500);
    }catch{
      const input=document.createElement('input');
      input.readOnly=true;
      input.value=url;
      input.setAttribute('aria-label','分享連結');
      note.replaceChildren('請手動複製',input);
      input.focus({preventScroll:true});
      input.select();
    }
  };
  let activeGame=false;
  async function play(i,link){
    if(activeGame||!i.valid)return;
    activeGame=true;
    const label=link.innerHTML;
    link.textContent='準備下水…';
    try{
      await playInline(i.card,i.id,angle,date,hour,wind.getAttribute('aria-pressed')==='true');
    }catch(error){
      console.error(error);
      link.textContent='載入失敗，點此重試';
      return;
    }finally{
      activeGame=false;
      for(const item of items)item.last=0;
      checkVisibility();
    }
    link.innerHTML=label;
  }
  function syncLink(i){
    i.card.querySelector('a').href='./?'+new URLSearchParams({spot:i.id,date,hour,view:angle})+'#outside';
  }
  cameras.onclick=e=>{
    const button=e.target.closest('[data-view]');
    if(!button||button.dataset.view===angle)return;
    angle=button.dataset.view;
    note.replaceChildren();
    history.replaceState(history.state,'',shareURL());
    viewBtn.textContent=button.textContent;
    for(const b of cameras.children)b.setAttribute('aria-pressed',String(b===button));
    for(const i of items){
      i.view?.setAngle(angle);
      syncLink(i);
    }
  };
  function schedule(){
    if(!raf&&!root.hidden&&!document.hidden)raf=requestAnimationFrame(paint);
  }
  function status(i){
    i.frame.setAttribute('aria-pressed',String(i.playing&&i.valid));
    i.frame.ariaLabel=(i.playing?'暫停':'播放')+i.name;
    i.status.textContent=!i.valid?'此時段資料不足':i.playing?'Ⅱ 暫停':'▶ 播放';
  }
  const mast=document.querySelector('.mast'),tabs=mast.querySelector('.main-tabs');
  function paint(now){
    raf=0;
    if(activeGame||root.hidden||document.hidden)return;
    for(const i of items){
      if(!i.valid||!i.visible||(!i.playing&&!i.dirty&&!i.redraw))continue;
      if(!i.view){
        i.view=createView(i.card,null,true,()=>{i.redraw=true;schedule()});
        i.view.setAngle(angle);
        if(wind.getAttribute('aria-pressed')==='false')i.card.querySelector('[data-wind]').click();
      }
      if(i.playing)schedule();
      if(!i.dirty&&!i.redraw&&now-i.last<40)continue;
      if(i.dirty){
        i.view(i.slot,date,i.events,parseFloat(i.sp.sst),i.id,undefined,i.sp,i.sky);
        i.dirty=false;
      }
      const dt=i.playing&&i.last?Math.min(.15,(now-i.last)/1000):0;
      i.last=now;i.t+=dt;
      i.redraw=false;
      i.view.frame(i.t,dt);
    }
  }
  // Only the strip between the sticky controls and mobile tabs is visible.
  function checkVisibility(){
    if(root.hidden||document.hidden)return;
    const top=Math.max(mast.getBoundingClientRect().bottom,bar.getBoundingClientRect().bottom);
    const bottom=getComputedStyle(tabs).position==='fixed'?tabs.getBoundingClientRect().top:innerHeight;
    for(const i of items){
      const rect=i.frame.getBoundingClientRect();
      const visible=Math.min(rect.bottom,bottom)>Math.max(rect.top,top);
      if(i.visible!==visible){i.visible=visible;i.last=0}
    }
    schedule();
  }
  const sizes=new ResizeObserver(checkVisibility);
  for(const el of [bar,mast,tabs])sizes.observe(el);
  window.addEventListener('scroll',checkVisibility,{passive:true});
  window.addEventListener('resize',checkVisibility);
  root.querySelectorAll('article').forEach((card,index)=>{
    const i=items[index];
    const link=card.querySelector('.paddle-link');
    link.onclick=e=>{
      if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
      e.preventDefault();
      play(i,link);
    };
    i.card=card;i.frame=card.querySelector('.frame');i.status=i.frame.querySelector('span');
    i.playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    i.frame.onclick=()=>{i.playing=!i.playing;i.last=0;status(i);schedule()};
    sizes.observe(i.frame);
  });
  function update(d,h){
    const version=++revision;
    const hours=daylightHours(d);
    date=d;hour=h;
    note.replaceChildren();
    for(const b of days.children)b.setAttribute('aria-pressed',String(b.value===d));
    dayBtn.textContent=pretty(d)+' '+d.slice(5).replace('-','/');
    if(times.dataset.date!==d){
      times.dataset.date=d;
      slider.max=hours.length-1;
      slider.disabled=hours.length===1;
      times.style.setProperty('--slots',hours.length);
      ticks.innerHTML=hours.map(x=>`<button type="button" value="${x}">${clock(x)}</button>`).join('');
    }
    slider.value=hours.indexOf(h);
    slider.setAttribute('aria-valuetext',clock(h));
    times.style.setProperty('--progress',100*slider.value/Math.max(1,slider.max)+'%');
    for(const b of ticks.children)b.setAttribute('aria-pressed',String(Number(b.value)===h));
    for(const i of items){
      const {sp,card}=i;
      const n=sp.days.findIndex(x=>x.date===d);
      const slot=sp.days[n]?.slots?.find(s=>s.hour===h);
      const link=card.querySelector('a');
      i.sky=null;i.slot=slot;i.t=4.5;i.last=0;
      const valid=slot&&[slot.wave_m,slot.wave_per_s,slot.wave_dir_deg,slot.dir_deg,slot.wspd_kt].every(Number.isFinite)&&slot.wave_per_s>0;
      i.score=valid?surfScore(sp,slot):-Infinity;
      i.valid=!!valid;i.frame.disabled=!valid;i.dirty=!!valid;status(i);
      link.hidden=!valid;
      syncLink(i);
      const values=card.querySelector('.wave-values'),tide=card.querySelector('.tide-mini');
      values.textContent=tide.textContent='';
      if(!valid)continue;
      i.events=tideEvents(sp,n);
      tide.innerHTML=tideChart(i.events,h,esc);
      values.innerHTML=`<b>${slot.wave_m.toFixed(1)} m</b><span>${slot.wave_per_s} s</span><span>${esc(slot.dir_zh||'')}風 ${slot.wspd_kt} kt</span>`;
      values.lastElementChild.style.setProperty('--wind',windColor(slot.wspd_kt));

      hourlyWeather(sp,d,h).then(w=>{
        if(revision!==version||!w)return;
        i.sky=w;
        i.dirty=true;
        schedule();
      });
    }
    // Resolve ties in forecast order without moving any canvas.
    const best=items.reduce((winner,i)=>i.valid&&(!winner||i.score>winner.score)?i:winner,null);
    for(const i of items)i.card.classList.toggle('top-spot',i===best);
    checkVisibility();
  }
  function change(requestedDate,requestedHour){
    const d=available.find(day=>day>=requestedDate)??available.at(-1);
    const target=requestedHour??9;
    const h=daylightHours(d).reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a);
    update(d,h);
    select(d,h);
    history.replaceState(history.state,'',shareURL());
  }
  days.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||b.value===date)return;
    change(b.value,hour);
  };
  slider.oninput=()=>{
    const h=daylightHours(date)[slider.valueAsNumber];
    if(h!==hour)change(date,h);
  };
  ticks.onclick=e=>{
    const b=e.target.closest('button');
    if(b&&Number(b.value)!==hour)change(date,Number(b.value));
  };
  wind.onclick=()=>{
    for(const i of items)i.card.querySelector('[data-wind]').click();
    wind.setAttribute('aria-pressed',String(wind.getAttribute('aria-pressed')!=='true'));
  };
  document.addEventListener('visibilitychange',checkVisibility);
  return (d,h)=>{
    if(daylightHours(d).includes(h))update(d,h);
    else change(d,h);
  };
}
