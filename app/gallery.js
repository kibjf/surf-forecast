import {createView} from '../sea/view.js?v=wuwei1';
import {levelAt} from '../sea/localConditions.js?v=coast7';
import {windColor} from '../sea/windFlow.js?v=windcolor1';
import {hourlyWeather} from '../sea/rain.js?v=rain2';

const simple={'後龍':'houlong','松柏港':'songbai','翡翠灣':'feicui','石門婚紗廣場':'shimen','烏石':'wushi'};
const clock=h=>String(h).padStart(2,'0')+':00';
export function createGallery(root,{spots,dates,pretty,hoursFor,tideEvents,models,esc,select}){
  const items=spots.map(sp=>{
    const model=models.find(m=>m.sp===sp);
    return {id:model?.id??simple[sp.key],sp,detailed:!!model,name:sp.key==='中角'?'中角灣':sp.key};
  }).filter(i=>i.id).sort((a,b)=>Number(b.detailed)-Number(a.detailed));
  root.innerHTML=`
    <div class="gallery-title"><h2>3D 浪況</h2><button class="all-wind" aria-pressed="true">〰 風線</button></div>
    <div class="gallery-controls">
      <select aria-label="3D 預報日期">${dates.map(d=>`<option value="${d}">${pretty(d)}　${esc(d.slice(5).replace('-','/'))}</option>`).join('')}</select>
      <button aria-label="前一時段">‹</button><select aria-label="3D 預報時間"></select><button aria-label="下一時段">›</button>
    </div>
    <p class="gallery-note">點畫面播放或暫停，每次播放一個浪點。簡化海岸依預報與假設坡度示意，尚未用當地影片校正。</p>
    <div class="wave-cards">${items.map(item=>`<article>
      <div class="spot-title"><h3>${esc(item.name)}</h3><span class="${item.detailed?'specific':''}">${item.detailed?'專屬地形':'簡化海岸'}</span></div>
      <button class="frame" type="button" aria-label="播放${esc(item.name)}" aria-pressed="false"><canvas width="640" height="360"></canvas><span>準備中</span></button>
      <div class="wave-values"></div><div class="wave-footer"><small></small><a></a></div>
    </article>`).join('')}</div>`;
  const [day,time]=root.querySelectorAll('select');
  const [prev,next]=root.querySelectorAll('.gallery-controls button');
  const wind=root.querySelector('.all-wind');
  const panel=document.createElement('div');
  panel.innerHTML='<canvas></canvas><button data-wind></button><button data-play></button><span data-rain></span><p class="sea-local"></p><p class="sea-estimate"></p>';
  const source=panel.querySelector('canvas');
  const view=createView(panel,null,true);
  let current,active,raf,last=0,pending=[],revision=0;
  function schedule(){
    if(!raf&&!root.hidden&&!document.hidden)raf=requestAnimationFrame(paint);
  }
  function play(item){
    active=item;
    for(const i of items){
      const on=i===item;
      i.frame.setAttribute('aria-pressed',String(on));
      i.frame.ariaLabel=(on?'暫停':'播放')+i.name;
      if(i.ready)i.status.textContent=on?'Ⅱ 暫停':'▶ 播放';
    }
    last=0;schedule();
  }
  function paint(now){
    raf=0;
    if(root.hidden||document.hidden)return;
    const item=pending.shift()??active;
    if(!item)return;
    if(current!==item){
      view(item.slot,day.value,item.events,parseFloat(item.sp.sst),item.id,undefined,item.sp,item.sky);
      current=item;
    }
    const dt=item===active&&last?Math.min(.12,(now-last)/1000):0;
    if(item===active)last=now;
    item.t+=dt;
    view.frame(item.t,dt);
    item.ctx.drawImage(source,0,0);
    item.ready=true;
    item.status.textContent=item===active?'Ⅱ 暫停':'▶ 播放';
    item.frame.disabled=false;
    if(pending.length||active?.visible)schedule();
  }
  const observer=new IntersectionObserver(entries=>{
    for(const e of entries)items.find(i=>i.frame===e.target).visible=e.isIntersecting;
    if(active?.visible)schedule();
  });
  root.querySelectorAll('article').forEach((card,index)=>{
    const i=items[index];
    i.card=card;i.frame=card.querySelector('.frame');i.status=i.frame.querySelector('span');
    i.ctx=card.querySelector('canvas').getContext('2d',{alpha:false});
    i.frame.onclick=()=>{play(active===i?null:i)};
    observer.observe(i.frame);
  });
  function update(d,h){
    const version=++revision;
    const hours=hoursFor(d);
    day.value=d;
    time.innerHTML=hours.map(x=>`<option value="${x}">${clock(x)}</option>`).join('');
    time.value=String(h);
    time.disabled=!hours.length;
    prev.disabled=time.selectedIndex<=0;next.disabled=time.selectedIndex>=hours.length-1;
    current=null;pending=[];
    for(const i of items){
      const {sp,card}=i;
      const n=sp.days.findIndex(x=>x.date===d);
      const slot=sp.days[n]?.slots?.find(s=>s.hour===h);
      const link=card.querySelector('a');
      i.sky=null;i.slot=slot;i.ready=false;i.frame.disabled=true;i.t=4.5;
      i.ctx.clearRect(0,0,640,360);
      const valid=slot&&[slot.wave_m,slot.wave_per_s,slot.wave_dir_deg,slot.dir_deg,slot.wspd_kt].every(Number.isFinite)&&slot.wave_per_s>0;
      i.status.textContent=valid?'準備中':'此時段資料不足';
      link.textContent=i.detailed?'預報與遊戲 ›':'數值預報 ›';
      link.hidden=!valid;
      if(i.detailed)link.href='./?'+new URLSearchParams({spot:i.id,date:d,hour:h,view:'beach'})+'#forecast';
      else Object.assign(link.dataset,{jump:'spot-'+sp.wg_id,date:d,hour:h});
      if(!i.detailed){link.href='#forecast';link.onclick=e=>e.preventDefault()}
      const values=card.querySelector('.wave-values'),tide=card.querySelector('small');
      values.textContent=tide.textContent='';
      if(!valid)continue;
      i.events=tideEvents(sp,n);
      const {level,state}=levelAt(i.events,h);
      tide.textContent=state.includes('缺')?'潮位資料不足':state+' '+(level>=.005?'+':'')+(Math.abs(level)<.005?0:level).toFixed(2)+' m';
      values.innerHTML=`<b>${slot.wave_m.toFixed(1)} m</b><span>${slot.wave_per_s} s</span><span>${esc(slot.dir_zh||'')}風 ${slot.wspd_kt} kt</span>`;
      values.lastElementChild.style.setProperty('--wind',windColor(slot.wspd_kt));
      pending.push(i);
      hourlyWeather(sp,d,h).then(w=>{
        if(revision!==version||!w)return;
        i.sky=w;
        if(current===i)current=null;
        if(!pending.includes(i))pending.push(i);
        schedule();
      });
    }
    play(pending.includes(active)?active:matchMedia('(prefers-reduced-motion: reduce)').matches?null:pending[0]);
  }
  function change(){
    const d=day.value,h=hoursFor(d).reduce((a,b)=>a==null||Math.abs(b-time.value)<Math.abs(a-time.value)?b:a,null);
    select(d,h);update(d,h);
    const url=new URL(location.href);
    url.searchParams.set('date',d);url.searchParams.set('hour',h);
    history.replaceState(null,'',url);
  }
  day.onchange=time.onchange=change;
  prev.onclick=()=>{time.selectedIndex--;change()};
  next.onclick=()=>{time.selectedIndex++;change()};
  wind.onclick=()=>{
    panel.querySelector('[data-wind]').click();
    wind.setAttribute('aria-pressed',panel.querySelector('[data-wind]').getAttribute('aria-pressed'));
    pending=items.filter(i=>i.ready||pending.includes(i));schedule();
  };
  document.addEventListener('visibilitychange',schedule);
  return update;
}
