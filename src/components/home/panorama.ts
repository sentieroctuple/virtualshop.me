type Viewer = {
  view: { hlookat: number; vlookat: number; fov: number };
  actions: { loadxml(xml: string): void; loadscene(name:string, vars:null, flags:string, blend:string):void };
  events: { addListener(name:string, callback:()=>void):void };
  spheretoscreen(h:number,v:number): { x:number; y:number };
  unload():void;
};

const stage = document.querySelector<HTMLElement>('.stage')!;
const get = <T extends HTMLElement = HTMLElement>(selector: string) => stage.querySelector<T>(selector)!;
const all = (selector:string) => [...stage.querySelectorAll<HTMLButtonElement>(selector)];
const items = all('.mini'), spots = all('.spot');
const surface = get('.surface'), lens = get('#lens');
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const phone = window.matchMedia('(max-width: 700px)');
const play = get('[data-play]'), pause = get('[data-pause]'), expand = get('.expand');
const progress = get<HTMLProgressElement>('progress');
let viewer: Viewer;
let current = 0, active = false, guided = false, paused = false, moved = false;
let motion = 0, last = 0, elapsed = 0;
const duration = 6000;
const selected = () => items[current];
const data = () => selected().dataset;

function project() {
  if (!active) return;
  const w = lens.clientWidth, h = lens.clientHeight;
  const free = guided || stage.classList.contains('immersive');
  for (const spot of spots) {
    if (+spot.dataset.index! !== current) { spot.hidden = true; continue; }
    const point = viewer.spheretoscreen(Number(spot.dataset.h), Number(spot.dataset.v));
    if (!point) { spot.hidden=true; continue; }
    const { x, y } = point;
    spot.hidden = !(x > (!free && !phone.matches ? w * .53 : 38) && x < w - 38 &&
      y > (stage.classList.contains('immersive') ? 44 : 96) && y < h - (phone.matches && !free ? 42 : 126));
    if (spot.hidden) continue;
    spot.style.setProperty('--x', x+'px');
    spot.style.setProperty('--y', y+'px');
    spot.classList.toggle('flip', x > w - 252);
  }
}

function position() {
  const mobile = phone.matches;
  const dot = spots.find(n => Number(n.dataset.index) === current)!;
  // Keep the article in frame on portrait tablets, including across the ±180° seam.
  const bearing = Number(dot.dataset.h);
  const offset = ((bearing - Number(data().h) + 540) % 360) - 180;
  const framing = Math.min(1, lens.clientWidth / Math.max(lens.clientHeight, 1) / 1.5);
  const h = bearing - (mobile ? (guided ? 8 : 5) : offset * framing);
  const v = mobile ? Number(dot.dataset.v)+(current === 0 ? -8 : 4) : Number(data().v);
  return { h, v, fov: mobile ? 82 : Number(data().fov) };
}

function frame(time:number) {
  if (!guided || paused) return;
  if (last) elapsed += Math.min(time-last,120);
  last = time;
  if (elapsed >= duration) {
    if (current === items.length - 1) { finish(); return; }
    select(current + 1);
  }
  progress.value = (current + elapsed/duration) / items.length;
  if (!reduced.matches) viewer.view.hlookat = position().h + 15 * (.5 - .5*Math.cos(Math.PI*elapsed/duration));
  motion = requestAnimationFrame(frame);
}

function resetView() {
  const { h, v, fov } = position();
  viewer.view.hlookat=h; viewer.view.vlookat=v; viewer.view.fov=fov;
  project();
}

function select(index:number) {
  if (!guided) cancelAnimationFrame(motion);
  moved=false;
  current=(index+items.length)%items.length;
  elapsed=0;
  items.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===current)));
  get('.counter b').textContent=String(current+1).padStart(2,'0');
  get('.spot-name').textContent=selected().getAttribute('aria-label');
  viewer.actions.loadscene(data().scene!,null,'MERGE',reduced.matches?'NOBLEND':'BLEND(0.65)');
  resetView();
}

function togglePause(value:boolean) {
  cancelAnimationFrame(motion);
  paused=value;
  stage.classList.toggle('paused',paused);
  pause.setAttribute('aria-label',(paused?pause.dataset.playText:pause.dataset.pauseText)!);
  last=0;
  if (!paused && guided) motion=requestAnimationFrame(frame);
}

function tourMode(on:boolean) {
  guided=on;
  stage.classList.toggle('guided',on);
  get('.playing').hidden=!on;
  get('.headline').inert=on;
  togglePause(false);
  select(0);
  (on?pause:play).focus({preventScroll:true});
}
function finish(){ tourMode(false); }

function showImmersive(value:boolean) {
  stage.classList.toggle('immersive',value);
  expand.setAttribute('aria-label',(value?expand.dataset.exit:expand.dataset.enter)!);
  expand.setAttribute('aria-pressed',String(value));
  if(!value)stage.scrollIntoView({block:'start',behavior:'instant'});
  requestAnimationFrame(resetView);
}

function start(k:Viewer) {
  viewer=k;
  const scenes=items.map(({dataset:d}) =>
    `<scene name="${d.scene}"><view hlookat="${d.h}" vlookat="${d.v}" fovtype="VFOV" fov="${d.fov}" fovmin="30" fovmax="100"/>
    <preview type="CUBESTRIP" url="/tour/scenes/${d.scene}/preview.jpg"/>
    <image><cube url="/tour/scenes/${d.scene}/tiles/%s/%l/%v-%h.jpg" multires="512,512,1024,2048"/></image></scene>`).join('');
  k.events.addListener('onviewchanged',project);
  k.events.addListener('onresize',project);
  k.events.addListener('onloadcomplete',()=>{
    if (active) { project(); return; }
    active=true;
    stage.classList.add('loaded');
    for (const el of [get('.rail'),get('.transport'),get('.direction'),play]) el.hidden=false;
    resetView();
    if (!reduced.matches && !phone.matches) {
      const initial = position().h;
      const start = performance.now();
      const enter=(time:number)=>{
        const t=Math.max(0,1-(time-start)/2150);
        viewer.view.hlookat=initial-5*t*t*t;
        if (t>0) motion=requestAnimationFrame(enter);
      };
      motion=requestAnimationFrame(enter);
    }
  });
  k.actions.loadxml(`<krpano onstart="loadscene(${data().scene},null,MERGE,NOBLEND)"><control usercontrol="off" disablewheel="true" capturetouch="false"/>${scenes}</krpano>`);
}

const script=document.createElement('script');
script.src='/tour/viewer.js';
script.onload=()=>{
  const embed = (window as Window & {embedpano?: (config:object)=>void}).embedpano;
  embed?.({target:lens,id:'home-preview',xml:null,passQueryParameters:false,focus:false,mwheel:false,capturetouch:false,onready:start});
};
if (document.createElement('canvas').getContext('webgl')) document.head.append(script);

stage.addEventListener('pointerdown',()=>{ if (!guided) cancelAnimationFrame(motion); },true);
items.forEach((item,i)=>item.onclick=()=>select(i));
get('[data-next]').onclick=()=>select(current+1);
get('[data-prev]').onclick=()=>select(current-1);
expand.onclick=()=>{
  showImmersive(!stage.classList.contains('immersive'));
  if (stage.classList.contains('immersive')) stage.requestFullscreen?.().catch(()=>{});
  else if(document.fullscreenElement===stage) void document.exitFullscreen();
};
document.addEventListener('fullscreenchange',()=>{ if (!document.fullscreenElement && stage.classList.contains('immersive'))showImmersive(false); });
play.onclick=()=>{stage.scrollIntoView({block:'start',behavior:'instant'});tourMode(true);};
get('[data-stop]').onclick=finish;
pause.onclick=()=>togglePause(!paused);
let lastWidth=window.innerWidth;
window.addEventListener('resize',()=>{
  if (lastWidth===window.innerWidth) return;
  lastWidth=window.innerWidth;
  if(!active || guided || moved) return;
  cancelAnimationFrame(motion);
  requestAnimationFrame(resetView);
});
document.addEventListener('visibilitychange',()=>{if(guided&&document.hidden)togglePause(true)});
new IntersectionObserver(entries=>{if(guided&&!entries[0].isIntersecting)togglePause(true)}).observe(stage);
for(const spot of spots) {
  spot.onclick=()=>{
    if(guided)togglePause(true);
    const dialog=get<HTMLDialogElement>('#'+spot.dataset.id);
    dialog.showModal();
    dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  };
}
let drag: {id:number;x:number;y:number;h:number;v:number}|undefined;
surface.addEventListener('pointerdown',e=>{
  if(!active||e.button!==0||!e.isPrimary)return;
  if(guided)togglePause(true);
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,h:viewer.view.hlookat,v:viewer.view.vlookat};
  surface.setPointerCapture(e.pointerId);
});
surface.addEventListener('pointermove',e=>{
  if(drag?.id!==e.pointerId)return;
  moved=true;
  const deg=viewer.view.fov/surface.clientHeight;
  viewer.view.hlookat=drag.h+(drag.x-e.clientX)*deg;
  if(e.pointerType==='mouse'||stage.classList.contains('immersive'))viewer.view.vlookat=Math.max(-48,Math.min(60,drag.v+(drag.y-e.clientY)*deg));
});
surface.addEventListener('lostpointercapture',()=>drag=undefined);
surface.onkeydown=e=>{
  if(!active || !['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();
  if(guided)togglePause(true);else cancelAnimationFrame(motion);
  moved=true;
  viewer.view.hlookat+=e.key==='ArrowLeft'?-8:8;
};
document.addEventListener('click',e=>{
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('.flyout[open]')) {
    if(e.target instanceof Element && (!menu.contains(e.target)||e.target.closest('a')))menu.open=false;
  }
});
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||document.querySelector('dialog[open]'))return;
  const menu=document.querySelector<HTMLDetailsElement>('.flyout[open]');
  if(menu){menu.open=false;menu.querySelector('summary')?.focus()}
  else if(guided)finish();
  else if(stage.classList.contains('immersive'))expand.click();
});
window.addEventListener('pagehide',e=>{ if(!e.persisted){cancelAnimationFrame(motion);viewer?.unload()} });
export {};
