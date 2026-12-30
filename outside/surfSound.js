// Procedural surf. No network, microphone or sound until the player opts in.
export function surfSound(button){
  const Context=window.AudioContext||window.webkitAudioContext;
  let ctx,master,filter,sea,hiss,pull,pan,enabled=false,playing=false;
  if(!Context)button.hidden=true;
  function init(){
    ctx=new Context();
    master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination);
    filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.45;filter.connect(master);
    const noise=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate);
    const samples=noise.getChannelData(0);
    for(let k=0;k<samples.length;k++)samples[k]=Math.random()*2-1;
    function layer(freq,q,rate,out){
      const source=ctx.createBufferSource(),band=ctx.createBiquadFilter(),gain=ctx.createGain();
      source.buffer=noise;source.loop=true;source.playbackRate.value=rate;
      band.type='bandpass';band.frequency.value=freq;band.Q.value=q;
      gain.gain.value=0;source.connect(band);band.connect(gain);gain.connect(out);source.start();
      return gain.gain;
    }
    pan=ctx.createStereoPanner?.();
    if(pan)pan.connect(filter);
    sea=layer(174,.54,.87,filter);
    hiss=layer(1650,.67,1.13,filter);
    pull=layer(830,.74,1.42,pan||filter);
  }
  function sync(){
    button.setAttribute('aria-pressed',String(enabled));
    if(!ctx)return;
    if(enabled&&playing)ctx.resume().catch(()=>{enabled=false;sync()});
    else ctx.suspend().catch(()=>{});
  }
  button.onclick=()=>{
    try{if(!ctx)init();enabled=!enabled;sync()}
    catch{button.hidden=true;enabled=false}
  };
  function frame(g,depth,drive){
    if(!enabled||!playing)return;
    const now=ctx.currentTime,sub=Math.min(1,Math.max(0,depth*5));
    const approach=Math.max(0,1-(g.next?.eta??5)/3);
    const crash=Math.min(1,g.impact+(g.wash>0?.78:0)+.29*drive);
    const stroke=age=>Math.exp(-(((age-.16)/.088)**2))+.55*Math.exp(-(((age-.455)/.065)**2));
    const left=stroke(g.t-g.track.left),right=stroke(g.t-g.track.right);
    const set=(param,value,tau)=>param.setTargetAtTime(value,now,tau);
    set(master.gain,.32,.08);
    set(filter.frequency,5400-5060*sub,.045);
    set(sea,.19+.23*approach+.56*crash+.15*sub+.04*Math.sin(g.clock*1.44),.12);
    set(hiss,.027+.07*approach+.23*crash+.025*drive,.065);
    set(pull,.29*(left+right),.029);
    if(pan)set(pan.pan,.71*(right-left),.032);
  }
  return {frame,play(on){playing=on;sync()},close(){
    enabled=playing=false;
    if(ctx){ctx.close().catch(()=>{});ctx=null}
    sync();
  }};
}
