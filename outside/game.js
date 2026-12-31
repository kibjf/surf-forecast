import {surfSound} from './surfSound.js';
import {Run,danger} from './session.js?v=ww4';
import {surfer} from './scene.js?v=set1';

let join;
export function openGame(panel,view,date,hour){
  join??=createControls(panel);
  view.join((...args)=>join(date,hour,...args));
}

function createControls(panel){
  const stage=panel.querySelector('.sea-stage');
  const win=document.createElement('div');
  win.hidden=true;
  win.id='outside';
  win.setAttribute('aria-label','來試試看划水到 Outside');
  win.innerHTML=`

    <header><div><strong id="os-place"></strong> <span id="os-date"></span></div>
      <button id="os-camera" aria-label="切換人稱">第一人稱</button>
      <button id="os-pause" aria-label="暫停">Ⅱ</button>
      <button id="os-close" aria-label="關閉遊戲">×</button></header>
    <div id="os-menu">
      <div id="os-title">來試試看划水到 Outside</div>

      <div id="os-info"></div>
      <p id="os-goal"></p>
      <div id="os-instructions"><b>← →</b> 左划向右偏，右划向左偏，交替保持航向<br>
        <b>空白鍵</b> 或「潛越」連按 1–4 下，越快越深<br>
        <b>Q / E</b> 左右看，或拖曳海面轉頭，放開回正<br>
        海流與浪組空檔為遊戲模擬，並非現場觀測。</div>
      <button id="os-start">開始挑戰</button><button id="os-retry">重新開始</button>
    </div>
    <div id="os-live">
      <button id="os-audio" aria-label="海浪音效" aria-pressed="false"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z"/><path class="audible" d="M16 9q3 3 0 6m3-9q6 6 0 12"/><path class="muted" d="m16 10 5 5m0-5-5 5"/></svg></button>
      <button id="os-wind" aria-label="切換風線" title="模擬風速 · 點按切換風線">風線 <b></b></button>
      <div id="os-marker"><strong id="os-distance"></strong>
        <svg viewBox="0 0 28 24" aria-hidden="true"><path d="M14 2 26 22 14 17 2 22Z" /></svg>
      </div>
      <div id="os-cue"></div>
      <div id="os-keys">
        <button data-act="left">左划 <small>← A</small></button>
        <button data-act="dive">潛越 <small>SPACE</small></button>
        <button data-act="right">右划 <small>D →</small></button>
      </div>
    </div>`;
  stage.append(win);
  const el=id=>win.querySelector('#os-'+id);
  const sound=surfSound(el('audio'));
  const windButton=el('wind'), reading=windButton.querySelector('b');
  windButton.onclick=()=>{
    panel.querySelector('[data-wind]').click();
    el('pause').focus({preventScroll:true});
  };
  function wind(knots,color,on){
    const label=knots+' kt';
    if(reading.textContent!==label){
      reading.textContent=label;
      reading.style.color=color;
    }
    if(windButton.getAttribute('aria-pressed')!==String(on))
      windButton.setAttribute('aria-pressed',String(on));
  }
  let g,person,carry,mode,sync,leave,entry,first=true;
  el('camera').onclick=()=>{
    first=!first;el('camera').textContent=first?'第一人稱':'跟拍';
    el('pause').focus({preventScroll:true});sync();
  };
  let drag=null;
  const held=new Set();
  function resetLook(){
    drag=null;held.clear();g.glance=0;g.lift=0;
  }
  function show(state){
    resetLook();
    mode=win.dataset.mode=state;sound.play(mode==='play');
    el('pause').hidden=el('live').hidden=state!=='play';
    el('menu').hidden=state==='play';
    el('retry').hidden=state!=='pause';
    if(state==='play'){el('pause').focus({preventScroll:true});return}
    const end=state==='end';
    el('title').textContent=end?g.result:state==='pause'?'挑戰暫停':'來試試看划水到 Outside';

    el('instructions').hidden=end;
    el('goal').textContent=end?
      g.t.toFixed(1)+' 秒 · 划水 '+g.strokes+' 次 · 潛越 '+g.dives+' 次\n完美潛越 '+g.perfect+' 次 · 翻板 '+g.flips+' 次 · 後退 '+g.lost.toFixed(1)+' m · 體力 '+Math.round(g.stamina)+'%':
      g.buddy?'4 分鐘內靠近坐板的衝浪者，在他身邊 5 公尺內停留 5 秒。':'4 分鐘內划出 '+Math.ceil(g.target-g.start)+' 公尺，在外海停留 5 秒。';
    el('start').textContent=end?'再玩一次':state==='pause'?'繼續挑戰':'開始挑戰';
    el('start').focus({preventScroll:true});
  }
  function start(f=g.f){g=new Run(f);entry=0;carry=0;show('play')}
  el('start').onclick=()=>{mode==='pause'?show('play'):start();sync()};
  el('retry').onclick=()=>{start();sync()};
  el('pause').onclick=()=>show('pause');
  function exit(){
    if(win.hidden)return;
    resetLook();win.hidden=true;mode='closed';sound.close();person.hide();
    stage.classList.remove('surfing');
    leave();
    if(panel.classList.contains('inline-game'))panel.dispatchEvent(new Event('outside-close'));
    else panel.querySelector('#play-outside').focus({preventScroll:true});
  }
  el('close').onclick=exit;
  const pause=()=>{if(mode==='play')show('pause')};
  window.addEventListener('blur',pause);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
  const keys={ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',Space:'dive'};
  function act(action){
    if(mode!=='play'||entry<5)return;
    g.act(action);
    const key=win.querySelector('[data-act="'+action+'"]');
    key.getAnimations().forEach(a=>a.cancel());
    key.animate([{background:'#fff',color:'#064147',transform:'scale(.93)'},{}],170);
  }
  const glanceKeys={KeyQ:-1,KeyE:1};
  function glance(){g.glance=1.37*(Number(held.has('KeyE'))-Number(held.has('KeyQ')))}
  win.onkeyup=e=>{if(held.delete(e.code))glance()};
  win.onkeydown=e=>{
    if(mode==='play'&&glanceKeys[e.code]&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      e.preventDefault();held.add(e.code);glance();return;
    }
    if(e.code==='Escape'){mode==='play'?pause():exit();return}
    if(mode!=='play'||!keys[e.code]||e.altKey||e.metaKey||e.ctrlKey)return;
    e.preventDefault();e.stopPropagation();
    if(!e.repeat)act(keys[e.code]);
  };
  win.onpointerdown=e=>{
    if(e.button!==0||mode!=='play'||e.target.closest('header,#os-wind,#os-audio'))return;
    const rect=win.getBoundingClientRect();
    if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)return;
    e.preventDefault();
    const action=e.target.closest('[data-act]')?.dataset.act;
    if(action){act(action);return}
    if(drag)return;
    win.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,w:rect.width,h:rect.height,moved:false,
      side:e.clientX<rect.left+rect.width/2?'left':'right'};
  };
  win.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<7)return;
    drag.moved=true;
    g.glance=Math.max(-1.65,Math.min(1.65,dx*4/drag.w));
    g.lift=Math.max(-.46,Math.min(.47,-dy*1.7/drag.h));
  };
  win.onpointerup=win.onpointercancel=win.onlostpointercapture=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    if(e.type==='pointerup'&&!drag.moved)act(drag.side);
    drag=null;g.lift=0;glance();
  };
  win.querySelectorAll('[data-act]').forEach(b=>b.onclick=e=>{if(!e.detail)act(b.dataset.act)});
  function hud(){
    el('distance').textContent=g.hold?'保持 '+Math.max(0,5-g.hold).toFixed(1)+' 秒':Math.ceil(g.remaining)+' m';
    const flow=g.flow;
    const conditions=flow.jet>.28?'離岸流 · 模擬':Math.abs(flow.along)>.21?'沿岸流向'+(flow.along>0?'左':'右')+' · 模擬':'';
    const w=g.next;
    el('cue').textContent=entry<5?(entry<3.4?(g.buddy?'划到坐板者身邊 5 m 內，停留 5 秒':'拖曳海面或按 Q / E 轉頭'):'準備趴板 · 左右交替划水'):g.air<24?'氧氣偏低 · '+Math.round(g.air)+'%':g.t<g.until?g.note:g.diving?'潛越 × '+g.taps+'　'+g.depth.toFixed(1)+' m':
      w&&w.eta<3?danger(w).label+'　'+w.eta.toFixed(1)+' 秒'+(w.eta<1.15&&w.stage>=-1.1?' · 潛越！':''):
      g.stamina<16?'體力偏低 · 放慢划頻':g.hold?'':flow.group<.61&&g.f.profile.breaking?'浪組空檔':conditions;
  }
  function advance(dt){
    if(mode==='play'){
      carry+=dt;
      while(carry>=1/60){
        if(entry<5)entry=Math.min(5,entry+1/60);
        else g.step(1/60);
        carry-=1/60;
      }
      hud();
      if(g.result)show('end');
    }
    return g.clock+entry-5;
  }
  return (date,hour,scene,f,refresh,restore)=>{
    person??=surfer(scene);
    sync=refresh;leave=restore;
    el('place').textContent=panel.querySelector('.sea-label strong').textContent;
    f.origin=Number(panel.querySelector('#os-origin').value);
    const s=f.slot;
    el('date').textContent=date.slice(5).replace('-','/')+'　'+String(hour).padStart(2,'0')+':00';
    el('info').textContent='浪高 '+s.wave_m.toFixed(1)+' m　週期 '+s.wave_per_s+' s　'+(s.dir_zh||'')+'風 '+s.wspd_kt+' kt';

    win.hidden=false;
    stage.classList.add('surfing');
    start(f);
    stage.scrollIntoView({block:'center',behavior:'instant'});
    return {advance,pause,exit,wind,wake:person.wake,boardX:()=>g.x,running:()=>mode==='play',
      pose:(camera,shift,goalY)=>{
        const depth=person.pose(camera,shift,g,entry,first,goalY);
        sound.frame(g,depth,person.wake.w);
        const marker=el('marker'),info=person.target;
        marker.style.left=info.x*100+'%';marker.style.top=info.y*100+'%';
        marker.style.setProperty('--angle',info.angle+'deg');
        marker.hidden=entry<4.85||depth>.06||g.wash>0;
        return depth;
      }};
  };
}
