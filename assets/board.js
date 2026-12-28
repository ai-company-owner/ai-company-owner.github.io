'use strict';
const T=document.documentElement.lang==='en'?["Draw a line and it becomes a machine.", "Your turn. Draw a line anywhere on the screen.", "Your line is running the machine. Draw as many as you like.", "Keep drawing, then let go.", "Try drawing a longer line.", "This machine runs on your line. Draw as many as you like.", "Wiring it up and sending the current through."]:["線を描くと、機械になります。", "次はあなたの番です。画面に線を描いてみてください。", "あなたの線で、機械が動きだしました。何度でも描けます。", "そのまま自由に描いて、離してください。", "もう少し長い線を描いてみてください。", "あなたの線で動く機械です。何度でも描けます。", "配線をつないで、電気を流しています。"];
const cv=document.getElementById('stage'),g=cv.getContext('2d'),hint=document.getElementById('hint');
const TAU=Math.PI*2;let still=matchMedia('(prefers-reduced-motion:reduce)').matches;
let save=1,slow=0,W=0,H=0,dpr=1,time=0,small=false;

/* ───── 基板：部品を置き、CPUまでの配線を自動で探してつなぐ ───── */
const D=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
let C,cols,rows,occ,cpu,pins,parts,lines,jobs,jobAt,board,lit,bg,lg,pulses=[],pulseAt=0,sock;
const id=(x,y)=>y*cols+x,inside=(x,y)=>x>0&&y>0&&x<cols-1&&y<rows-1;
function route(s,dir){
 const goal=new Map();for(const p of pins)if(p.free&&!occ[id(p.x,p.y)])goal.set(id(p.x,p.y),p);if(!goal.size||!inside(...s))return null;
 const cost=new Float32Array(cols*rows*8).fill(1e9),prev=new Int32Array(cols*rows*8).fill(-1),heap=[];
 const push=(c,s)=>{let i=heap.push([c,s])-1;while(i){const p=i-1>>1;if(heap[p][0]<=c)break;heap[i]=heap[p];i=p}heap[i]=[c,s]};
 const pop=()=>{const t=heap[0],e=heap.pop();if(heap.length){let i=0;for(;;){let k=i*2+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=e[0])break;heap[i]=heap[k];i=k}heap[i]=e}return t};
 const s0=id(s[0],s[1])*8+dir;if(occ[s0>>3])return null;cost[s0]=0;push(0,s0);
 while(heap.length){const [c,k]=pop();if(c>cost[k])continue;const cell=k>>3,d=k&7,x=cell%cols,y=cell/cols|0,p=goal.get(cell);
  if(p){const q=[];for(let i=k;i>=0;i=prev[i])q.push([(i>>3)%cols,(i>>3)/cols|0]);p.free=false;return {pin:p,cells:q.reverse()}}
  for(const t of [0,1,-1]){const nd=(d+t+8)%8,[dx,dy]=D[nd],nx=x+dx,ny=y+dy;if(!inside(nx,ny)||occ[id(nx,ny)])continue;if(dx&&dy&&(occ[id(x+dx,y)]||occ[id(x,y+dy)]))continue;
   const n=id(nx,ny)*8+nd,v=c+(dx&&dy?1.42:1)+(t?1.1:0);if(v<cost[n]){cost[n]=v;prev[n]=k;push(v,n)}}}
 return null;
}
/* st:始点 d:向き tail:始点より手前に足す点 */
function wire(st,d,tail,wide,delay=0){
 const r=route(st,d);if(!r)return null;for(const [x,y] of r.cells)occ[id(x,y)]=1;
 const q=[tail,...r.cells,r.pin.ex||[r.pin.x-r.pin.dx,r.pin.y-r.pin.dy]],path=new Path2D();let L=0;
 q.forEach((p,i)=>{i?path.lineTo(p[0]*C,p[1]*C):path.moveTo(p[0]*C,p[1]*C);if(i)L+=Math.hypot(p[0]-q[i-1][0],p[1]-q[i-1][1])*C});
 const l={path,L,wide,born:time+delay,done:false,a:tail};lines.push(l);return l;
}
const kinds=[[3,2,'chip'],[2,3,'chip'],[2,1,'ic'],[1,2,'ic'],[1,1,'cap'],[1,0,'res'],[0,1,'res'],[1,1,'led']];
function put(cx,cy,[w,h,k]){
 for(let y=-h-1;y<=h+1;y++)for(let x=-w-1;x<=w+1;x++)if(!inside(cx+x,cy+y)||occ[id(cx+x,cy+y)])return 0;
 const cells=[];for(let y=-h;y<=h;y++)for(let x=-w;x<=w;x++){occ[id(cx+x,cy+y)]=1;cells.push(id(cx+x,cy+y))}
 const near=[cpu,{x:sock.x/C,y:sock.y/C}].sort((a,b)=>Math.hypot(a.x-cx,a.y-cy)-Math.hypot(b.x-cx,b.y-cy))[0];
 const side=[[0,1,0],[4,-1,0],[2,0,1],[6,0,-1]].map(([d,dx,dy])=>({d,dx,dy,s:(near.x-cx)*dx+(near.y-cy)*dy})).sort((a,b)=>b.s-a.s),want=k==='chip'?5:k==='ic'?3:1;let n=0;
 for(const s of side.slice(0,2)){const m=s.dx?h:w,f=(s.dx?near.y>cy:near.x>cx)?-1:1;
  for(let j=-m;j<=m&&n<want;j++){const i=j*f,e=[cx+(s.dx?s.dx*w:i),cy+(s.dy?s.dy*h:i)];if(wire([e[0]+s.dx,e[1]+s.dy],s.d,e,false,n*.05))n++}}
 if(!n){for(const c of cells)occ[c]=0;return -1}
 if(w*h>1)for(let i=-w;i<=w;i+=2)for(const dy of [-1,1])pins.push({x:cx+i,y:cy+dy*(h+1),dx:0,dy,free:true});
 parts.push({x:cx,y:cy,w,h,k,born:time,done:false});return 1;
}
function place(){let tries=0;for(let i=0;i<300&&tries<2;i++){const k=kinds[parts.length<(small?3:7)?Math.random()*3|0:Math.random()*kinds.length|0],r=put(1+Math.random()*(cols-2)|0,1+Math.random()*(rows-2)|0,k);if(r===1)return;if(r===-1)tries++}}
function build(){
 C=small?9:Math.max(11,Math.min(16,W/98));cols=Math.ceil(W/C)+1;rows=Math.ceil(H/C)+1;occ=new Uint8Array(cols*rows);parts=[];lines=[];pulses=[];
 const h=small?4:6;cpu={x:Math.round(cols*(small?.5:.32)),y:Math.round(rows*(small?.165:.29)),h};
 for(let y=-h;y<=h;y++)for(let x=-h;x<=h;x++)occ[id(cpu.x+x,cpu.y+y)]=1;
 pins=[];for(let i=-h+1;i<h;i++)for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]])pins.push({x:cpu.x+(dx?dx*(h+1):i),y:cpu.y+(dy?dy*(h+1):i),dx,dy,free:true});
 sock={x:home.x,y:home.y,r:home.s*1.2};
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(Math.hypot(x*C-sock.x,y*C-sock.y)<sock.r+C*.3)occ[id(x,y)]=1;
 for(let i=0;i<64;i++){const a=i/64*TAU;if(small?Math.sin(a)<-.75:Math.cos(a)<-.8)continue;const x=Math.round((sock.x+Math.cos(a)*(sock.r+C*.95))/C),y=Math.round((sock.y+Math.sin(a)*(sock.r+C*.95))/C);if(inside(x,y)&&!occ[id(x,y)]&&!pins.some(p=>p.x===x&&p.y===y))pins.push({x,y,ex:[(sock.x+Math.cos(a)*sock.r)/C,(sock.y+Math.sin(a)*sock.r)/C],free:true})}
 const b=cv.getBoundingClientRect();let left=64;
 for(const e of document.querySelectorAll('.top b,.top nav,.words h1 span,.under p,.under a,.under button')){const r=e.getBoundingClientRect();if(e.matches('.top b'))left=r.left;const right=e.matches('.under p')?Math.min(W-10,r.left+520):r.right;
  for(let y=Math.floor((r.top-b.top-9)/C);y<=(r.bottom-b.top+9)/C;y++)for(let x=Math.ceil((r.left-10)/C);x<=(right+10)/C;x++)if(inside(x,y))occ[id(x,y)]=1}
 const rail=Math.max(1,Math.round(left*.5/C));document.documentElement.style.setProperty('--rail',rail*C+'px');
 board=document.createElement('canvas');lit=document.createElement('canvas');for(const c of [board,lit]){c.width=cv.width;c.height=cv.height}
 bg=board.getContext('2d');lg=lit.getContext('2d');for(const q of [bg,lg]){q.setTransform(dpr,0,0,dpr,0,0);q.lineCap=q.lineJoin='round'}
 bg.fillStyle='#04110e';bg.fillRect(0,0,W,H);
 const gl=bg.createRadialGradient(sock.x,sock.y,0,sock.x,sock.y,sock.r*3);gl.addColorStop(0,'#0d2a24');gl.addColorStop(1,'#04110e00');bg.fillStyle=gl;bg.fillRect(0,0,W,H);
 for(const [q,c] of [[bg,'#14342c'],[lg,'#9fd0ff']]){q.fillStyle=c;for(let y=1;y<rows;y+=2)for(let x=1;x<cols;x+=2)q.fillRect(x*C-.8,y*C-.8,1.6,1.6)}
 socket();chip(bg,cpu.x,cpu.y,h,h,true);
 jobs=[];const nb=small?3:6;
 for(let i=0;i<nb;i++)jobs.push(()=>{if(small){const x=Math.round(sock.x/C)-(nb>>1)+i,y=Math.floor((sock.y-sock.r)/C)-1;return wire([x,y],6,[x,(sock.y-Math.sqrt(sock.r*sock.r-(x*C-sock.x)**2))/C],true)}const y=cpu.y+3+i,d=y*C-sock.y,x=Math.floor((sock.x-Math.sqrt(sock.r*sock.r-d*d))/C)-1;return wire([x,y],4,[(sock.x-Math.sqrt(sock.r*sock.r-d*d))/C,y],true)});
 jobs.unshift(()=>wire([rail,rows-2],6,[rail,rows+1],true));
 for(let i=0;i<(small?9:26);i++)jobs.push(place);jobAt=0;
 if(still)while(jobs.length)jobs.shift()();
}
function socket(){
 const {x,y,r}=sock,q=bg;q.beginPath();q.arc(x,y,r,0,TAU);q.fillStyle='#030b0a';q.fill();q.lineWidth=2;q.strokeStyle='#6d4529';q.stroke();
 q.lineWidth=C*.34;for(let i=0;i<72;i++){const a=i/72*TAU,e=i%6?.955:.925;q.strokeStyle=i%6?'#4a3120':'#a56b3f';q.lineCap='butt';q.beginPath();q.moveTo(x+Math.cos(a)*r*e,y+Math.sin(a)*r*e);q.lineTo(x+Math.cos(a)*r*.985,y+Math.sin(a)*r*.985);q.stroke()}q.lineCap='round';
 q.lineWidth=1;q.strokeStyle='#2c4a40';for(const k of [.86,.45]){q.beginPath();q.arc(x,y,r*k,0,TAU);q.stroke()}
}
function chip(q,cx,cy,w,h,big){
 const x=cx*C,y=cy*C,a=(w*2+1)*C,b=(h*2+1)*C,o=big?C*.5:C*.3;
 q.fillStyle='#00000088';q.beginPath();q.roundRect(x-a/2+o,y-b/2+o*1.6,a+o*.4,b+o*.4,4);q.fill();
 const pin=(X,Y,u,v)=>{const l=q.createLinearGradient(X,Y,X+u,Y+v);l.addColorStop(0,'#f0dcb6');l.addColorStop(1,'#8d7448');q.fillStyle=l;q.fillRect(X,Y,u,v)};
 for(let i=-w+(big?1:0);i<=w-(big?1:0);i++){pin(x+i*C-C*.18,y-b/2-C*.32,C*.36,C*.5);pin(x+i*C-C*.18,y+b/2-C*.18,C*.36,C*.5)}
 for(let i=-h+(big?1:0);i<=h-(big?1:0);i++){pin(x-a/2-C*.32,y+i*C-C*.18,C*.5,C*.36);pin(x+a/2-C*.18,y+i*C-C*.18,C*.5,C*.36)}
 const l=q.createLinearGradient(x-a/2,y-b/2,x+a/2,y+b/2);l.addColorStop(0,'#2a3334');l.addColorStop(.35,'#151b1c');l.addColorStop(1,'#080b0c');q.fillStyle=l;q.beginPath();q.roundRect(x-a/2,y-b/2,a,b,big?6:3);q.fill();
 q.lineWidth=1;q.strokeStyle='#ffffff2e';q.beginPath();q.moveTo(x-a/2+3,y+b/2-4);q.lineTo(x-a/2+.5,y-b/2+4);q.lineTo(x-a/2+4,y-b/2+.5);q.lineTo(x+a/2-4,y-b/2+.5);q.stroke();
 if(!big){q.fillStyle='#00000099';q.beginPath();q.arc(x-a/2+C*.6,y-b/2+C*.6,C*.2,0,TAU);q.fill()}
}
function part(q,p){
 const x=p.x*C,y=p.y*C;if(p.k==='chip'||p.k==='ic')return chip(q,p.x,p.y,p.w,p.h);
 q.fillStyle='#00000088';q.beginPath();
 if(p.k==='res'){const a=(p.w*2+1)*C*.86,b=(p.h*2+1)*C*.86;q.roundRect(x-a/2+3,y-b/2+5,a,b,2);q.fill();q.fillStyle='#d8c59b';q.beginPath();q.roundRect(x-a/2,y-b/2,a,b,2);q.fill();q.fillStyle='#15191a';p.w?q.fillRect(x-a*.3,y-b/2,a*.6,b):q.fillRect(x-a/2,y-b*.3,a,b*.6);return}
 if(p.k==='led'){const r=C*1.02;q.lineWidth=C*.72;q.strokeStyle='#00000088';q.beginPath();q.arc(x+3,y+5,r,0,TAU);q.stroke();q.lineCap='butt';for(let i=0;i<26;i++){const a=i/26*TAU;q.strokeStyle=['#d08a52','#7a4a28'][i%2];q.beginPath();q.arc(x,y,r,a,a+TAU/26+.02);q.stroke()}q.lineCap='round';return}
 const r=C*1.32;q.arc(x+r*.25,y+r*.42,r,0,TAU);q.fill();const l=q.createRadialGradient(x-r*.4,y-r*.45,r*.1,x,y,r),k=['#dfe6e6','#8b989a','#3d484a'];k.forEach((c,i)=>l.addColorStop(i/2,c));q.fillStyle=l;q.beginPath();q.arc(x,y,r,0,TAU);q.fill();
 if(p.k==='cap'){q.fillStyle='#2b3536';q.beginPath();q.arc(x,y,r,-.6,.6);q.fill();q.strokeStyle='#5b6a6c';q.lineWidth=1;q.beginPath();q.arc(x,y,r*.62,0,TAU);q.stroke()}
}
const copper=(q,l,on)=>{const w=C*(l.wide?.3:.2);q.strokeStyle='#020807';q.lineWidth=w+3.5;q.stroke(l.path);q.strokeStyle=on?'#ffd0a0':l.wide?'#b87646':'#80522f';q.lineWidth=w;q.stroke(l.path)};
function via(q,l,c){const [x,y]=l.a;if(y>=rows)return;q.fillStyle=c;q.beginPath();q.arc(x*C,y*C,C*.3,0,TAU);q.fill()}
function grown(){
 for(const l of lines)if(!l.done&&(time-l.born)*900>l.L){l.done=true;copper(bg,l);if(l.wide)via(bg,l,'#c98550');lg.strokeStyle='#2f86ff';lg.lineWidth=C*.75;lg.globalAlpha=.35;lg.stroke(l.path);lg.globalAlpha=1;lg.strokeStyle='#eaf6ff';lg.lineWidth=C*.24;lg.stroke(l.path)}
 for(const p of parts)if(!p.done&&time-p.born>.3){p.done=true;part(bg,p)}
}

/* ───── 機械：描いた線を、回転する腕の組み合わせへ分解する（離散フーリエ変換） ───── */
const N=240,K=44,LOOPS=3,cosT=new Float32Array(N),sinT=new Float32Array(N);for(let i=0;i<N;i++){cosT[i]=Math.cos(i/N*TAU);sinT[i]=Math.sin(i/N*TAU)}
let now={},from=null,mix=1,curve=new Float32Array(N*2),order=[],u=0,yaw=0,pitch=0,turn=11,mine=false,ink=null,grow=0,power=0,want=0;
let home={x:0,y:0,s:1},pose={x:0,y:0,s:1},start=null,look={x:.6,y:.5},mouse=null,link=null,tip=[0,0];
const M=12,lamp=new Float32Array(M*M),lampGoal=new Float32Array(M*M);
let ghost=null,shock=9,spark=0,plug=null,booted=false;
function even(p){const L=[0];for(let i=1;i<p.length;i++)L.push(L[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]));const out=[],all=L[L.length-1];let j=0;
 for(let i=0;i<N;i++){const d=all*i/N;while(j<L.length-2&&L[j+1]<d)j++;const f=(d-L[j])/((L[j+1]-L[j])||1);out.push([p[j][0]+(p[j+1][0]-p[j][0])*f,p[j][1]+(p[j+1][1]-p[j][1])*f])}return out}
function solve(p){const q=even(p),c={};for(let k=-K;k<=K;k++){let a=0,b=0;for(let n=0;n<N;n++){const m=(((k*n)%N)+N)%N,x=q[n][0],y=q[n][1];a+=x*cosT[m]+y*sinT[m];b+=y*cosT[m]-x*sinT[m]}c[k]=[a/N,b/N]}return c}
function fit(p){let a=1e9,b=1e9,c=-1e9,d=-1e9;for(const [x,y] of p){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y)}const s=Math.max(c-a,d-b)/2||1,x=(a+c)/2,y=(b+d)/2;return {pts:p.map(q=>[(q[0]-x)/s,(q[1]-y)/s]),x,y,s}}
function load(p,at){
 const f=fit(p);from=Object.keys(now).length&&!at?mixed():null;now=solve(f.pts);mix=from&&!still?0:1;
 order=Object.keys(now).map(Number).filter(k=>k).sort((a,b)=>Math.hypot(...now[b])-Math.hypot(...now[a])).slice(0,60);
 if(at&&!still){start={x:f.x,y:f.y,s:f.s,t:0};pose={x:f.x,y:f.y,s:f.s};u=0;grow=0}
 /* CPUの表示灯にも同じ形を映す */
 lampGoal.fill(0);for(const [x,y] of even(f.pts))lampGoal[Math.min(M-1,(y*.94+1)/2*M|0)*M+Math.min(M-1,(x*.94+1)/2*M|0)]=1;
 trace();
}
function mixed(){if(mix>=1||!from)return now;const e=mix*mix*(3-2*mix),o={};for(let k=-K;k<=K;k++)o[k]=[from[k][0]+(now[k][0]-from[k][0])*e,from[k][1]+(now[k][1]-from[k][1])*e];return o}
function trace(){const c=mixed();curve.fill(0);for(const k of [0,...order]){const a=c[k][0],b=c[k][1];for(let n=0;n<N;n++){const m=(((k*n)%N)+N)%N;curve[n*2]+=a*cosT[m]-b*sinT[m];curve[n*2+1]+=a*sinT[m]+b*cosT[m]}}}
const shapes=[t=>[Math.cos(t)*(1+.55*Math.cos(5*t)),Math.sin(t)*(1+.55*Math.cos(5*t))],t=>[Math.sin(t)+2*Math.sin(2*t),Math.cos(t)-2*Math.cos(2*t)],t=>{const r=Math.exp(Math.cos(t))-2*Math.cos(4*t)+Math.sin(t/12)**5;return [Math.sin(t)*r,-Math.cos(t)*r]},t=>[Math.sin(2*t+.4)+.35*Math.sin(5*t),Math.sin(3*t)*.9]].map(f=>Array.from({length:361},(_,i)=>f(i/360*TAU)));
let which=0;

/* ───── 放電 ───── */
const hash=n=>{const s=Math.sin(n*91.7)*4373.5;return s-Math.floor(s)},n1=x=>{const i=Math.floor(x);let f=x-i;f=f*f*(3-2*f);return (hash(i)+(hash(i+1)-hash(i))*f)*2-1},jag=(x,s)=>n1(x*2.3+s)+.52*n1(x*5.1-s*1.7)+.3*n1(x*11.7+s*2.3)+.18*n1(x*25+s*3.1);
const COLD=[[7,'#1f6bff',.14],[3,'#58b2ff',.34],[1,'#f3fbff',1]],HOT=[[7,'#ff5a14',.13],[3,'#ff9a3c',.32],[1,'#fff4de',1]];
function glow(path,w,a,c=COLD){g.lineCap=g.lineJoin='round';for(const [k,q,b] of c){g.globalAlpha=a*b;g.strokeStyle=q;g.lineWidth=w*k;g.stroke(path)}g.globalAlpha=1}
function bolt(x0,y0,x1,y1,s,w,a,amp=.13){
 const dx=x1-x0,dy=y1-y0,L=Math.hypot(dx,dy);if(L<4||a<.02)return;const n=Math.max(5,Math.min(46,L/9|0)),p=new Path2D(),b=new Path2D(),A=Math.min(L*amp,70);let bx=0,by=0;const at=.3+.4*hash(s);
 for(let i=0;i<=n;i++){const v=i/n,o=jag(v*L/150-time*1.5,s)*A*Math.sin(v*Math.PI)/1.2,x=x0+dx*v-dy/L*o,y=y0+dy*v+dx/L*o;i?p.lineTo(x,y):p.moveTo(x,y);if(v<=at){bx=x;by=y}}
 const ex=L*.24,q=hash(s+3)>.5?1:-1;b.moveTo(bx,by);for(let i=1;i<=9;i++){const v=i/9,o=jag(v*2-time*1.9,s+7)*10*v;b.lineTo(bx+dx/L*ex*v-dy/L*(ex*.5*v*q+o),by+dy/L*ex*v+dx/L*(ex*.5*v*q+o))}
 glow(p,w,a);glow(b,w*.5,a*.55);
}

function size(){
 const w=cv.clientWidth,h=cv.clientHeight;if(w<60||(w===W&&h===H))return;W=w;H=h;dpr=Math.min(devicePixelRatio||1,1.5)*save;small=W<760;cv.width=W*dpr;cv.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0);
 home=small?{x:W*.46,y:H*.42,s:Math.min(W*.29,H*.155)}:{x:W*.68,y:H*.44,s:Math.min(W*.185,H*.30)};if(!start)pose={...home};build();if(still){time=99;grown();grow=power=1;for(let i=0;i<M*M;i++)lamp[i]=lampGoal[i]}
}
const stops=[[255,214,120],[255,142,38],[222,62,26],[132,22,40],[20,56,62],[4,17,14]];
function tint(a,l){const x=Math.min(.999,a)*(stops.length-1),i=x|0,f=x-i,p=stops[i],q=stops[i+1];return `rgb(${(p[0]+(q[0]-p[0])*f)*l|0},${(p[1]+(q[1]-p[1])*f)*l|0},${(p[2]+(q[2]-p[2])*f)*l|0})`}
const total=N*LOOPS,px=new Float32Array(total+N+4),py=new Float32Array(total+N+4);
function machine(){
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),S=pose.s,D=1.05;
 const put=(x,y,z)=>{const X=x*cy+z*sy,Z=-x*sy+z*cy,Y=y*cp-Z*sp,q=3.6/(3.6-(y*sp+Z*cp));return [pose.x+X*S*q,pose.y+Y*S*q]};
 const head=u*N,base=Math.floor(head),part=head-base,count=Math.floor(total*grow);
 for(let i=0;i<=count+N;i++){const n=((base-i)%N+N)%N;let x=curve[n*2],y=curve[n*2+1];const age=(i+part)/N;if(i===0){const m=(n+1)%N;x+=(curve[m*2]-x)*part;y+=(curve[m*2+1]-y)*part}
  const r=age*.30,c=Math.cos(r),s=Math.sin(r),k=1-age*.09,q=put((x*c-y*s)*k,(x*s+y*c)*k,-(i?age:0)*D);px[i]=q[0];py[i]=q[1]}
 g.globalAlpha=power;g.lineJoin='round';g.lineWidth=.9;
 for(let i=(count-2)&~1;i>=0;i-=2){const a=i,b=i+2,c=b+N,d=a+N,ex=px[b]-px[a],ey=py[b]-py[a],l=Math.hypot(ex,ey)||1,age=i/total;
  g.fillStyle=g.strokeStyle=tint(age*.9+.10,.74+.34*(ex*.6-ey*.8)/l);g.beginPath();g.moveTo(px[a],py[a]);g.lineTo(px[b],py[b]);g.lineTo(px[c],py[c]);g.lineTo(px[d],py[d]);g.closePath();g.fill();g.stroke()}
 g.globalCompositeOperation='lighter';const f=new Path2D(),lim=Math.min(N,count);for(let i=0;i<lim;i++)i?f.lineTo(px[i],py[i]):f.moveTo(px[i],py[i]);glow(f,small?1.6:2.2,power*.95,HOT);g.globalCompositeOperation='source-over';
 if(grow<.5){const e=new Path2D();for(let i=0;i<=N;i++){const n=i%N,q=put(curve[n*2],curve[n*2+1],0);i?e.lineTo(q[0],q[1]):e.moveTo(q[0],q[1])}g.globalCompositeOperation='lighter';glow(e,1.5,power*(1-grow*2)*.8,HOT);g.globalCompositeOperation='source-over'}
 /* 銅の腕。関節の間を放電が走る */
 const c=mixed();let x=c[0][0],y=c[0][1],p=put(x,y,0),n=0;const joints=[p];g.globalAlpha=power;
 for(const k of order){const a=k*u*TAU,co=Math.cos(a),si=Math.sin(a),r=Math.hypot(...c[k]);
  if(n<9&&r>.03){g.strokeStyle='rgba(255,208,160,.26)';g.lineWidth=1;g.beginPath();for(let j=0;j<=36;j++){const q=put(x+Math.cos(j/36*TAU)*r,y+Math.sin(j/36*TAU)*r,0);j?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1])}g.stroke()}
  x+=c[k][0]*co-c[k][1]*si;y+=c[k][0]*si+c[k][1]*co;const q=put(x,y,0);if(n<8)joints.push(q);else if(n===order.length-1)joints.push(q);p=q;n++}
 tip=p;g.lineCap='round';
 for(const [w,col,o] of [[8,'#020807',1.5],[5.2,'#b3703f',0],[1.5,'#ffe2c0',-1]]){g.strokeStyle=col;for(let i=1;i<joints.length;i++){g.lineWidth=Math.max(w*.28,w*(1-i*.1));g.beginPath();g.moveTo(joints[i-1][0]+o*.4,joints[i-1][1]+o);g.lineTo(joints[i][0]+o*.4,joints[i][1]+o);g.stroke()}}
 joints.slice(0,-1).forEach((q,i)=>{const r=Math.max(2.4,7.5-i*.8);g.fillStyle='#020807';g.beginPath();g.arc(q[0],q[1]+1,r+1.6,0,TAU);g.fill();g.fillStyle='#e0a06c';g.beginPath();g.arc(q[0],q[1],r,0,TAU);g.fill();g.fillStyle='#2a160a';g.beginPath();g.arc(q[0],q[1],r*.4,0,TAU);g.fill()});
 g.globalAlpha=1;g.globalCompositeOperation='lighter';for(let i=1;i<Math.min(5,joints.length);i++)bolt(...joints[i-1],...joints[i],i*13.7,1.1,power*(.35+spark*.6),.16);
 for(const [r,a] of [[22,.10],[12,.22],[5,.95]]){g.globalAlpha=a*power;g.fillStyle=r===5?'#fff':'#ff9a3c';g.beginPath();g.arc(tip[0],tip[1],r,0,TAU);g.fill()}g.globalAlpha=1;g.globalCompositeOperation='source-over';
}
function draw(){
 if(!board)return;g.globalCompositeOperation='source-over';g.globalAlpha=1;g.drawImage(board,0,0,W,H);g.lineCap=g.lineJoin='round';
 for(const l of lines)if(!l.done&&time>l.born){const v=(time-l.born)*900;g.setLineDash([v,l.L*2]);copper(g,l);g.setLineDash([Math.min(v,34),l.L*2]);g.lineDashOffset=-Math.max(0,v-34);g.strokeStyle='#ffe9d2';g.lineWidth=C*.24;g.stroke(l.path);g.lineDashOffset=0}g.setLineDash([]);
 for(const p of parts)if(!p.done){const e=Math.min(1,(time-p.born)/.3),s=1.35-.35*e*(2-e);g.save();g.globalAlpha=e;g.translate(p.x*C,p.y*C);g.scale(s,s);g.translate(-p.x*C,-p.y*C);part(g,p);g.restore()}
 g.globalCompositeOperation='lighter';
 for(const q of pulses){const l=q.l,a=Math.max(0,q.p-(q.hot?90:42)),b=Math.min(l.L,q.p);if(b<=a)continue;g.setLineDash(q.out?[0,l.L-b,b-a,l.L*2]:[0,a,b-a,l.L*2]);for(const [w,c] of [[1.5,'rgba(30,110,255,.20)'],[.8,'rgba(90,180,255,.42)'],[.26,'#f3fbff']]){g.lineWidth=C*w;g.strokeStyle=c;g.stroke(l.path)}}g.setLineDash([]);
 /* 起動の光が基板全体へ広がる */
 if(shock<1.5){const e=shock/1.5,r=e*Math.hypot(W,H)*.95,x=cpu.x*C,y=cpu.y*C,w=170;g.save();g.beginPath();g.arc(x,y,r,0,TAU);if(r>w)g.arc(x,y,r-w,0,TAU,true);g.clip();g.globalAlpha=(1-e)*.75;g.drawImage(lit,0,0,W,H);g.restore()}
 g.globalCompositeOperation='source-over';
 const s=(cpu.h*2+1)*C,m=s*.17,k=(s-m*2)/M,X=cpu.x*C-s/2+m,Y=cpu.y*C-s/2+m;g.fillStyle='#050908';g.beginPath();g.roundRect(X-m*.4,Y-m*.4,s-m*1.2,s-m*1.2,4);g.fill();
 for(let i=0;i<M*M;i++){const v=lamp[i];g.fillStyle=`rgb(${26+v*229|0},${32+v*170|0},${30+v*96|0})`;g.fillRect(X+(i%M)*k+k*.14,Y+(i/M|0)*k+k*.14,k*.72,k*.72)}
 if(power>.01&&grow>0)machine();
 g.globalCompositeOperation='lighter';
 if(spark>.02){const a=[cpu.x*C+(small?0:s/2),cpu.y*C+(small?s/2:0)],b=start?[pose.x,pose.y]:[home.x,home.y];bolt(...a,...b,5.1,2.6,Math.min(1,spark*1.3));bolt(...a,...b,61.3,1.4,spark*.8,.2);bolt(...a,...b,29.9,1.1,spark*.6,.27)}
 const to=link||mouse;if(to&&!ink&&!plug&&power>.5&&!start){const d=Math.hypot(to[0]-tip[0],to[1]-tip[1]),a=link?1:Math.max(0,1-d/(home.s*2.1));bolt(...tip,...to,17.7,1.8,Math.min(1,a*1.6));bolt(...tip,...to,83.1,1,Math.min(1,a*.9),.2)}
 g.globalCompositeOperation='source-over';
 const line=(pts,w,c)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();pts.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.stroke()};
 if(ink&&ink.length>1){line(ink,9,'#02080799');line(ink,5,'#f3b27c');line(ink,1.6,'#fff1df');if(ghost){const [x,y]=ink[ink.length-1];for(const [r,c] of [[26,'#ffb36b22'],[15,'#ffb36b55'],[7,'#fff']]){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,TAU);g.fill()}}}
 if(plug){const v=plug.t;line(plug.pts,8,'#020807');line(plug.pts,4.5,'#d98f58');g.setLineDash([Math.min(1,v/.5)*plug.L,9999]);for(const [w,c] of [[8,'#020807'],[4.5,'#d98f58']]){g.strokeStyle=c;g.lineWidth=w;g.stroke(plug.path)}g.setLineDash([]);
  if(v>.45){const e=Math.min(1,(v-.45)/.55);g.globalCompositeOperation='lighter';const f=new Path2D(),n=Math.max(2,plug.pts.length*Math.min(1,e*1.6)|0);plug.pts.slice(0,n).forEach((q,i)=>i?f.lineTo(q[0],q[1]):f.moveTo(q[0],q[1]));glow(f,2.6,.9);if(e>.5){g.setLineDash([(e-.5)*2*plug.L,9999]);glow(plug.path,2.6,.9);g.setLineDash([])}g.globalCompositeOperation='source-over'}}
}
function show(){const f=fit(shapes[which]),k=home.s*.86;ghost={pts:f.pts.map(q=>[home.x+q[0]*k,home.y+q[1]*k]),t:0};ink=null;hint.textContent=T[0]}
function fire(force){shock=0;spark=force;for(const l of lines)if(l.done)pulses.push({l,p:0,out:true,hot:true})}
function step(dt){
 if(!board)return;
 /* 重い環境では解像度を自動で下げる */
 slow=slow*.97+dt*.03;if(slow>.028&&save>.6&&time>3){save*=.8;slow=.016;const t=board,l=lit,re=(o)=>{const c=document.createElement('canvas');c.width=W*dpr;c.height=H*dpr;const q=c.getContext('2d');q.drawImage(o,0,0,c.width,c.height);q.setTransform(dpr,0,0,dpr,0,0);q.lineCap=q.lineJoin='round';return [c,q]};dpr*=.8;cv.width=W*dpr;cv.height=H*dpr;g.setTransform(dpr,0,0,dpr,0,0);[board,bg]=re(t);[lit,lg]=re(l)}time+=dt;shock+=dt;spark*=Math.exp(-1.5*dt);grown();
 if(jobs.length){jobAt-=dt;if(jobAt<0){jobAt=.07;jobs.shift()()}}
 if(!booted&&!ghost&&!ink&&!plug&&time>1.3)show();
 if(ghost){ghost.t+=dt;const e=Math.min(1,ghost.t/2.1),k=e*e*(3-2*e),n=Math.max(1,Math.round(ghost.pts.length*k));ink=ghost.pts.slice(0,n);if(e>=1){const p=ghost.pts;ghost=null;ink=null;connect(p,p,true)}}
 pulseAt-=dt;if(pulseAt<0&&lines.length){pulseAt=.28;const l=lines[Math.random()*lines.length|0];if(l.done&&pulses.length<9)pulses.push({l,p:0,out:l.wide||Math.random()<.4})}
 for(const q of pulses)q.p+=(q.hot?760:300)*dt;pulses=pulses.filter(q=>q.p<q.l.L+90);
 power+=((ink||plug?.12:want)-power)*(1-Math.exp(-(ink||plug?5:4)*dt));
 const hot=u*N|0,near=new Set();for(let i=0;i<10;i++){const n=(hot-i+N)%N;near.add(Math.min(M-1,(curve[n*2+1]*.94+1)/2*M|0)*M+Math.min(M-1,(curve[n*2]*.94+1)/2*M|0))}
 for(let i=0;i<M*M;i++){const t=booted?(shock<.25?1:lampGoal[i]*(near.has(i)?1:.42)):0;lamp[i]+=(t-lamp[i])*(1-Math.exp(-7*dt))}
 if(plug){plug.t+=dt;if(plug.t>1.05){const p=plug.loop,demo=plug.demo;plug=null;mine=!demo;booted=true;want=1;load(p,true);power=1;fire(1.15);turn=11;hint.textContent=demo?T[1]:T[2]}}
 u=(u+dt/8)%1;if(mix<1){mix=Math.min(1,mix+dt/1.6);trace()}if(grow<1&&booted)grow=Math.min(1,grow+dt/4);
 if(start){start.t+=dt;const a=Math.max(0,Math.min(1,(start.t-.45)/1.6)),e=a*a*(3-2*a);for(const k of ['x','y','s'])pose[k]=start[k]+(home[k]-start[k])*e;if(a>=1)start=null}
 const face=start?Math.max(0,Math.min(1,(start.t-.45)/1.6)):1,ty=(-.42+Math.sin(time*.35)*.14+(look.x-.5)*-.45)*face,tp=(.24+Math.cos(time*.28)*.08+(look.y-.5)*.3)*face,k=start&&start.t<.45?1:1-Math.exp(-3*dt);yaw+=(ty-yaw)*k;pitch+=(tp-pitch)*k;
 if(!mine&&!ink&&!plug&&booted){turn-=dt;if(turn<0){turn=11;which=(which+1)%shapes.length;show()}}
}
const at=e=>{const r=cv.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top]};
cv.addEventListener('pointerdown',e=>{if(e.button||(plug&&!plug.demo))return;ghost=null;plug=null;ink=[at(e)];cv.setPointerCapture(e.pointerId);hint.textContent=T[3]});
cv.addEventListener('pointermove',e=>{const p=at(e);mouse=p;look={x:p[0]/W,y:p[1]/H};if(ink&&!ghost){const l=ink[ink.length-1];if(Math.hypot(p[0]-l[0],p[1]-l[1])>3)ink.push(p);if(still)draw()}});
cv.addEventListener('pointerleave',()=>mouse=null);
function done(){
 if(!ink||ghost)return;let p=ink;ink=null;let len=0;for(let i=1;i<p.length;i++)len+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);
 if(len<90){hint.textContent=T[4];if(still)draw();return}
 const s=fit(p).s,a=p[0],b=p[p.length-1],loop=Math.hypot(a[0]-b[0],a[1]-b[1])<s*.7?[...p,a]:[...p,...p.slice(0,-1).reverse()];
 if(still){load(loop,true);hint.textContent=T[5];for(let i=0;i<M*M;i++)lamp[i]=lampGoal[i];draw();return}
 connect(p,loop,false);
}
/* 描き終わりから、CPUの一番近い辺へ45度と直線だけで配線する */
function connect(p,loop,demo){
 const b=p[p.length-1];
 const h=(cpu.h+.5)*C,cx=cpu.x*C,cy=cpu.y*C,dx=b[0]-cx,dy=b[1]-cy,side=Math.abs(dx)>Math.abs(dy),lim=v=>Math.max(-h*.7,Math.min(h*.7,v)),e=side?[cx+Math.sign(dx)*h,cy+lim(dy)]:[cx+lim(dx),cy+Math.sign(dy)*h],vx=e[0]-b[0],vy=e[1]-b[1],m=Math.min(Math.abs(vx),Math.abs(vy)),k=[b[0]+Math.sign(vx)*m,b[1]+Math.sign(vy)*m],path=new Path2D();
 path.moveTo(...b);path.lineTo(...k);path.lineTo(...e);plug={pts:p,loop,path,L:Math.hypot(k[0]-b[0],k[1]-b[1])+Math.hypot(e[0]-k[0],e[1]-k[1]),t:0,demo};if(!demo)hint.textContent=T[6];
}
cv.addEventListener('pointerup',e=>{done();if(e.pointerType==='touch')mouse=null});cv.addEventListener('pointercancel',()=>{if(!ghost)ink=null});
for(const a of document.querySelectorAll('.hero a')){a.addEventListener('pointerenter',e=>{if(e.pointerType==='touch')return;const r=a.getBoundingClientRect(),b=cv.getBoundingClientRect();link=[(r.left+r.right)/2-b.left,(r.top<b.top+120?r.bottom+4:r.top-4)-b.top]});a.addEventListener('pointerleave',()=>link=null)}
load(shapes[0]);mix=1;

let last=0,seen=true,run=0;
/* コマ数が少ない環境でも、実際の時間どおりに進める（1コマで最大0.5秒分） */
function loop(ms){run=0;let left=last?Math.min((ms-last)/1000,.5):.016;last=ms;do{const dt=Math.min(left,.034);step(dt);left-=dt}while(left>.001);draw();go();if(!run)last=0}
function go(){if(!run&&seen&&!still&&!document.hidden)run=requestAnimationFrame(loop)}
new IntersectionObserver(e=>{seen=e[0].isIntersecting;go()}).observe(cv);
document.addEventListener('visibilitychange',go);
let rs;addEventListener('resize',()=>{clearTimeout(rs);rs=setTimeout(()=>{size();draw()},80)});
/* 「動きを減らす」設定の人には止めて見せ、見たい時だけ動かす。選んだことはこのブラウザーに残す */
if(still){const en=document.documentElement.lang==='en',b=document.createElement('button'),keep=v=>{try{v?localStorage.setItem('motion','on'):localStorage.removeItem('motion')}catch{}};
 const name=()=>b.textContent=still?(en?'Play the animation':'動きを再生する'):(en?'Stop the animation':'動きを止める');
 try{still=localStorage.getItem('motion')!=='on'}catch{}
 b.type='button';b.className='go play';name();document.querySelector('.under .go').before(b);
 b.addEventListener('click',()=>{if(!still){keep(false);location.reload();return}still=false;keep(true);name();time=power=grow=0;last=0;lamp.fill(0);size();draw();go()})}
size();draw();go();
