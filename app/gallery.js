import {createView} from '../sea/view.js?v=angles1';
import {levelAt} from '../sea/localConditions.js?v=coast7';
import {windColor} from '../sea/windFlow.js?v=windcolor1';
import {hourlyWeather} from '../sea/rain.js?v=rain2';

const angles=id=>[
  ['beach','岸邊看海'],['high','俯瞰浪組'],['curl','浪唇近看'],
  ['sea','海面視角'],['coast','看向岸邊'],['landmark',{zhunan:'龍鳳漁港',wuwei:'海防據點',zhongjiao:'中角突堤'}[id]]
];
const clock=h=>String(h).padStart(2,'0')+':00';
export function createGallery(root,{spots,dates,pretty,hoursFor,tideEvents,models,esc,select}){
  const items=spots.filter(sp=>models.some(m=>m.sp===sp)).map(sp=>({
    id:models.find(m=>m.sp===sp).id,sp,name:sp.key==='中角'?'中角灣':sp.key
  }));
  root.innerHTML=`
    <div class="gallery-title"><h2>3D 浪況</h2><button class="all-wind" aria-pressed="true">〰 風線</button></div>
    <div class="gallery-controls">
      <div class="gallery-days" role="group" aria-label="3D 預報日期">${dates.map(d=>`<button value="${d}">${pretty(d)}<small>${esc(d.slice(5).replace('-','/'))}</small></button>`).join('')}</div>
      <div class="gallery-hours" role="group" aria-label="3D 預報時間"></div>
    </div>
    <div class="wave-cards">${items.map(item=>`<article>
      <div class="spot-title"><h3>${esc(item.name)}</h3></div>
      <div hidden><button data-wind></button><button data-play></button><span data-rain></span><p class="sea-local"></p><p class="sea-estimate"></p></div>
      <button class="frame" type="button" aria-label="播放${esc(item.name)}" aria-pressed="false"><canvas width="640" height="360"></canvas><span>準備中</span></button>
      <div class="gallery-angles" role="group" aria-label="${esc(item.name)}視角">
        ${angles(item.id).map(([key,label])=>`<button type="button" data-view="${key}" aria-pressed="${key==='beach'}">${label}</button>`).join('')}
      </div>
      <div class="wave-values"></div><div class="wave-footer"><small></small><a></a></div>
    </article>`).join('')}</div>`;
  const days=root.querySelector('.gallery-days'),times=root.querySelector('.gallery-hours');
  const wind=root.querySelector('.all-wind');
  let date,hour,raf,revision=0;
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
    const hours=hoursFor(d);
    date=d;hour=h;
    for(const b of days.children)b.setAttribute('aria-pressed',String(b.value===d));
    if(times.dataset.date!==d){
      times.dataset.date=d;
      times.innerHTML=hours.map(x=>`<button value="${x}">${clock(x)}</button>`).join('')||'當天尚無預報';
    }
    for(const b of times.children)b.setAttribute('aria-pressed',String(Number(b.value)===h));
    for(const i of items){
      const {sp,card}=i;
      const n=sp.days.findIndex(x=>x.date===d);
      const slot=sp.days[n]?.slots?.find(s=>s.hour===h);
      const link=card.querySelector('a');
      i.sky=null;i.slot=slot;i.t=4.5;i.last=0;
      const valid=slot&&[slot.wave_m,slot.wave_per_s,slot.wave_dir_deg,slot.dir_deg,slot.wspd_kt].every(Number.isFinite)&&slot.wave_per_s>0;
      i.valid=!!valid;i.frame.disabled=!valid;i.dirty=!!valid;status(i);
      link.textContent='預報與遊戲 ›';
      link.hidden=!valid;
      const syncLink=()=>{
        const view=card.querySelector('[data-view][aria-pressed="true"]').dataset.view;
        link.href='./?'+new URLSearchParams({spot:i.id,date:d,hour:h,view})+'#forecast';
      };
      card.querySelector('.gallery-angles').onclick=syncLink;
      syncLink();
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
  function change(d,h){
    select(d,h);update(d,h);
    const url=new URL(location.href);
    url.searchParams.set('date',d);url.searchParams.set('hour',h);
    history.replaceState(null,'',url);
  }
  days.onclick=e=>{
    const b=e.target.closest('button');
    if(!b||b.value===date)return;
    const h=hoursFor(b.value).reduce((a,x)=>a==null||Math.abs(x-hour)<Math.abs(a-hour)?x:a,null);
    change(b.value,h);
  };
  times.onclick=e=>{
    const b=e.target.closest('button');
    if(b&&Number(b.value)!==hour)change(date,Number(b.value));
  };
  wind.onclick=()=>{
    for(const i of items)i.card.querySelector('[data-wind]').click();
    wind.setAttribute('aria-pressed',String(wind.getAttribute('aria-pressed')!=='true'));
  };
  document.addEventListener('visibilitychange',schedule);
  return update;
}
