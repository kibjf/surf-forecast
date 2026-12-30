(()=>{
  const root=document.documentElement,key='surf-theme';
  let mode='dark',pending;
  try{if(localStorage.getItem(key)==='light')mode='light'}catch{}
  function apply(){
    root.dataset.theme=mode;
    document.querySelector('meta[name=theme-color]').content=mode==='dark'?'#09181f':'#f7f8f4';
    const b=document.querySelector('#theme-toggle');
    if(b)b.title=b.ariaLabel=mode==='dark'?'切換亮色':'切換暗色';
  }
  apply();
  window.addEventListener('storage',e=>{if(e.key===key){mode=e.newValue==='light'?'light':'dark';apply()}});
  window.addEventListener('beforeinstallprompt',e=>{
    if(!document.querySelector('#install-app'))return;
    e.preventDefault();pending=e;
  });
  window.addEventListener('DOMContentLoaded',()=>{
    const b=document.querySelector('#theme-toggle');
    apply();
    b.onclick=()=>{
      mode=mode==='dark'?'light':'dark';apply();
      try{localStorage.setItem(key,mode)}catch{}
    };
    const add=document.querySelector('#install-app');
    if(!add)return;
    const box=document.querySelector('#install-help');
    add.onclick=async()=>{
      if(pending){const event=pending;pending=null;await event.prompt();return}
      box.showModal();
    };
    window.addEventListener('appinstalled',()=>{add.hidden=true;box.close()});
  });
})();
