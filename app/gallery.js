import {createView} from '../sea/view.js?v=views4';
import {levelAt} from '../sea/localConditions.js?v=coast7';
import {windColor} from '../sea/windFlow.js?v=windcolor1';
import {hourlyWeather} from '../sea/rain.js?v=rain2';

const angles=[
  ['lookout','岸上俯瞰'],['beach','岸邊看海'],['coast','看向岸邊'],['high','俯瞰浪組']
];
const clock=h=>String(h).padStart(2,'0')+':00';
export function createGallery(root,{spots,dates,pretty,hoursFor,tideEvents,models,esc,select}){
  const daylightHours=d=>hoursFor(d).filter(h=>h>=5&&h<=17);
  const available=dates.filter(d=>daylightHours(d).length);
  if(!available.length){
    root.textContent='05:00–17:00 暫無可用的 3D 預報';
    return ()=>{};
  }
  const items=spots.filter(sp=>models.some(m=>m.sp===sp)).map(sp=>({
    id:models.find(m=>m.sp===sp).id,sp,name:sp.key==='中角'?'中角灣':sp.key
  }));
  root.innerHTML=`
    <div class="gallery-title"><h2>3D 浪況</h2><button class="all-wind" aria-pressed="true">〰 風線</button></div>
    <div class="gallery-controls">
      <div class="gallery-days" role="group" aria-label="3D 預報日期">${available.map(d=>`<button value="${d}">${pretty(d)}<small>${esc(d.slice(5).replace('-','/'))}</small></button>`).join('')}</div>
      <div class="gallery-hours" role="group" aria-label="3D 預報時間">
        <input type="range" min="0" step="1" aria-label="預報時段">
        <div class="hour-ticks"></div>
      </div>
      <div class="gallery-angles" role="group" aria-label="全部浪點視角">
        ${angles.map(([key,label])=>`<button type="button" data-view="${key}" aria-pressed="${key==='beach'}">${label}</button>`).join('')}
      </div>
    </div>
    <div class="wave-cards">${items.map(item=>`<article>
      <div class="spot-title"><h3>${esc(item.name)}</h3></div>
      <div hidden><button data-wind></button><button data-play></button><span data-rain></span><p class="sea-local"></p><p class="sea-estimate"></p></div>
      <div class="wave-values"></div><small></small>
      <div class="wave-screen">
        <button class="frame" type="button" aria-label="播放${esc(item.name)}" aria-pressed="false"><canvas width="640" height="360"></canvas><span>準備中</span></button>
        <a class="paddle-link" aria-label="${esc(item.name)} 玩玩划水出浪區,(Game)">玩玩划水出浪區,<span>(Game)</span></a>
      </div>
    </article>`).join('')}</div>`;
  const days=root.querySelector('.gallery-days'),times=root.querySelector('.gallery-hours');
  const slider=times.querySelector('input'),ticks=times.querySelector('.hour-ticks');
  const wind=root.querySelector('.all-wind');
  let date,hour,raf,revision=0,angle='beach';
  const cameras=root.querySelector('.gallery-angles');
  function syncLink(i){
    i.card.querySelector('a').href='./?'+new URLSearchParams({spot:i.id,date,hour,view:angle})+'#outside';
  }
  cameras.onclick=e=>{
    const button=e.target.closest('[data-view]');
    if(!button||button.dataset.view===angle)return;
    angle=button.dataset.view;
    for(const b of cameras.children)b.setAttribute('aria-pressed',String(b===button));
    for(const i of items){
      i.view.setAngle(angle);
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
  function paint(now){
    raf=0;
    if(root.hidden||document.hidden)return;
    for(const i of items){
      if(!i.valid||!i.visible||(!i.playing&&!i.dirty))continue;
      if(i.playing)schedule();
      if(!i.dirty&&now-i.last<40)continue;
      if(i.dirty){
        i.view(i.slot,date,i.events,parseFloat(i.sp.sst),i.id,undefined,i.sp,i.sky);
        i.dirty=false;
      }
      const dt=i.playing&&i.last?Math.min(.15,(now-i.last)/1000):0;
      i.last=now;i.t+=dt;
      i.view.frame(i.t,dt);
    }
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries){
      const i=items.find(i=>i.frame===e.target);
      i.visible=e.isIntersecting;i.last=0;
    }
    schedule();
  },{rootMargin:'100px 0px'});
  root.querySelectorAll('article').forEach((card,index)=>{
    const i=items[index];
    i.card=card;i.frame=card.querySelector('.frame');i.status=i.frame.querySelector('span');
    i.view=createView(card,null,true);
    i.playing=!matchMedia('(prefers-reduced-motion: reduce)').matches;
    i.frame.onclick=()=>{i.playing=!i.playing;i.last=0;status(i);schedule()};
    observer.observe(i.frame);
  });
  function update(d,h){
    const version=++revision;
    const hours=daylightHours(d);
    date=d;hour=h;
    for(const b of days.children)b.setAttribute('aria-pressed',String(b.value===d));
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
      i.valid=!!valid;i.frame.disabled=!valid;i.dirty=!!valid;status(i);
      link.hidden=!valid;
      syncLink(i);
      const values=card.querySelector('.wave-values'),tide=card.querySelector('small');
      values.textContent=tide.textContent='';
      if(!valid)continue;
      i.events=tideEvents(sp,n);
      const {level,state}=levelAt(i.events,h);
      tide.textContent=state.includes('缺')?'潮位資料不足':state+' '+(level>=.005?'+':'')+(Math.abs(level)<.005?0:level).toFixed(2)+' m';
      values.innerHTML=`<b>${slot.wave_m.toFixed(1)} m</b><span>${slot.wave_per_s} s</span><span>${esc(slot.dir_zh||'')}風 ${slot.wspd_kt} kt</span>`;
      values.lastElementChild.style.setProperty('--wind',windColor(slot.wspd_kt));

      hourlyWeather(sp,d,h).then(w=>{
        if(revision!==version||!w)return;
        i.sky=w;
        i.dirty=true;
        schedule();
      });
    }
    schedule();
  }
  function change(requestedDate,requestedHour){
    const d=available.find(day=>day>=requestedDate)??available.at(-1);
    const target=requestedHour??9;
    const h=daylightHours(d).reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a);
    update(d,h);
    select(d,h);
    const url=new URL(location.href);
    url.searchParams.set('date',d);url.searchParams.set('hour',h);
    history.replaceState(null,'',url);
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
  document.addEventListener('visibilitychange',schedule);
  return (d,h)=>{
    if(daylightHours(d).includes(h))update(d,h);
    else change(d,h);
  };
}
