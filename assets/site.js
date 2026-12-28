'use strict';
/* 画面に入ったものへ電気を届ける。画面と、変更前後の切り替え */
{const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const io=new IntersectionObserver(l=>{for(const e of l)if(e.isIntersecting)e.target.classList.add('on')},{rootMargin:'0px 0px -18% 0px'});
 document.querySelectorAll('.lit').forEach(e=>io.observe(e));
 for(const box of document.querySelectorAll('[data-switch]')){
  const buttons=[...box.querySelectorAll('.steps button')],views=[...box.querySelectorAll('.view')];let at=0,timer=0,own=false;
  const pick=i=>{at=i;views.forEach((v,k)=>{v.classList.toggle('now',k===i);v.setAttribute('aria-hidden',k!==i)});buttons.forEach((b,k)=>b.setAttribute('aria-pressed',k===i))};
  buttons.forEach((b,i)=>b.onclick=()=>{own=true;clearInterval(timer);pick(i)});pick(0);
  if(box.dataset.switch==='auto'&&!still)new IntersectionObserver(e=>{clearInterval(timer);if(e[0].isIntersecting&&!own)timer=setInterval(()=>{if(at===views.length-1)clearInterval(timer);else pick(at+1)},3200)},{threshold:.3}).observe(box);
 }
}
