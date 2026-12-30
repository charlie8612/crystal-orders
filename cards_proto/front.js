// 「正面開打」怎麼打：從 tools/micro/pol/front.js 搬過來，外面包一層讓網頁也能讀，再加上新兵種、砲車和護衛的分工。plan.js 每 4 步叫一次 think(c)，c 的欄位跟練習場一樣。
(function(root){
// 正面會戰：雙方差不多時正面撞上，把會戰打到最好
const P={low:1.5,kill:0.6,D:0.97,Da:0.6,aD:0.9,band:8,see:260,look:110,grp:60,weak:0.4,wD:1.25,dead:0.15,lead:0.134,
  go:0.8,back:30,fd:0.08,fcap:3,guard:110,fg:4,dodge:3,row:20,arc:300,form:115,step:24,ag:1.5,ef:2,er:120}; // ag、ef、er：砲車和護衛的分工（待辦 47）
const BASE={gun:1,fast:1,art:1},kin=(k,U)=>BASE[k]?k:BASE[(U[k]||{}).like]?U[k].like:(U[k]||{}).range<30?'fast':'gun',cst=(k,U)=>(U[k]||{}).worth||(U[k]||{}).cost||50; // 新牌的兵：動作照牌檔寫的 like（像哪一種）；沒寫價錢當 50
const H=(x,y)=>Math.sqrt(x*x+y*y); // 不用 Math.hypot：各家瀏覽器最後一位可能不同，重播會對不上
// ---------- 共用小工具（可以直接抄） ----------
const mid=L=>{let x=0,y=0;for(const u of L){x+=u.x;y+=u.y}return{x:x/L.length,y:y/L.length}};
const nearest=(L,p)=>{let b=null,bd=1e9;for(const u of L){const d=H(u.x-p.x,u.y-p.y);if(d<bd){bd=d;b=u}}return b};
// 看一圈：每隻兵最近的敵人 b、距離 q、射程內打得到的 l。距離只在這裡算一次，後面共用
const scan=c=>c.L.map(u=>{const r=c.range(u)-1,m=c.U[u.k].min||-99,l=[];let b=null,bq=1e9;for(const z of c.Z){const q=H(u.x-z.x,u.y-z.y)-z.r-u.r;if(q<bq){bq=q;b=z}if(q<=r&&q>=m)l.push(z)}return{u,b,q:bq,l,late:u.cd<=0.134?0:1}});
// 挑目標：回傳 Map（兵 id → 射程內該打的敵人）。這 0.13 秒內會開火的先挑，前面的人已經打夠死的就換下一個；砲車算上濺到旁邊的
function aim(c,S=scan(c)){
  const left=new Map(),pick=new Map(),R=S.filter(e=>e.l.length),E=P.ef>1&&c.L.some(u=>u.k==='art')?c.L.filter(u=>u.k==='art'):null;for(const z of c.Z)left.set(z.id,z.hp);
  R.sort((a,b)=>a.late-b.late||a.l.length-b.l.length||a.u.id-b.u.id);
  for(const {u,l,late} of R){const hit=c.U[u.k].hit,art=u.k==='art';let b=null,bs=-1;
    for(const z of l){const h=left.get(z.id),d=hit[z.k];if(h<=0)continue;let s=cst(z.k,c.U)*(Math.min(d,h)/z.max*(1+P.low*(1-h/z.max))+(d>=h?P.kill:0));
      if(art)for(const w of c.Z)if(w!==z&&w.x-z.x<36&&z.x-w.x<36){const g=H(w.x-z.x,w.y-z.y)-w.r;if(g<24)s+=cst(w.k,c.U)*hit[w.k]*(g<12?1:0.6)/w.max}
      const zk=kin(z.k,c.U);if(art)s*=zk==='gun'?P.ag:1;else if(zk==='fast'&&E&&E.some(v=>H(v.x-u.x,v.y-u.y)<P.er))s*=P.ef; // 砲車先打槍兵；站在自己砲車旁邊的槍兵先打衝車
      if(s>bs){bs=s;b=z}}
    if(!b)b=l[0];else if(!late)left.set(b.id,left.get(b.id)-hit[b.k]);pick.set(u.id,b)}
  return pick}
// 展開站位：把 L 沿著垂直於 (fx,fy) 的方向排成一條、兩端往前彎；回傳 Map（兵 id → 位置）。左右次序照原本的，不會互相穿來穿去；被石頭擋住的排第二列
function spread(c,L,ax,ay,fx,fy,gap,arc){const lx=-fy,ly=fx,S=L.map(u=>({u,s:(u.x-ax)*lx+(u.y-ay)*ly})).sort((a,b)=>a.s-b.s||a.u.id-b.u.id),n=S.length,ok=[],out=new Map();
  for(let row=0;ok.length<n&&row<4;row++)for(const sg of [1,-1])for(let k=sg>0?0:1;k<=n/2&&ok.length<n;k++){const s=sg*k*gap,f=s*s/2/arc-row*gap,x=ax+lx*s+fx*f,y=ay+ly*s+fy*f;if(!c.free(x,y)||!c.clear(ax-fx*row*gap,ay-fy*row*gap,x,y))break;ok.push({s:s+row*0.01,x,y})}
  if(!ok.length)ok.push({s:0,x:ax,y:ay});ok.sort((a,b)=>a.s-b.s);S.forEach((e,i)=>out.set(e.u.id,ok[Math.min(i,ok.length-1)]));return out}
// 往後退：後面是牆就斜著滑
function away(c,u,ux,uy,t){for(const [a,b] of [[1,0],[0.7,0.7],[0.7,-0.7],[0,1],[0,-1]]){const x=u.x+(ux*a-uy*b)*30,y=u.y+(uy*a+ux*b)*30;if(c.free(x,y)&&c.clear(u.x,u.y,x,y))return c.set(u,x,y,t)}c.set(u,null,null,t)}
// 躲砲彈：來得及走出落點才走，邊走邊照打。最後才叫，蓋掉前面的走位
function dodge(c){for(const s of c.shells)for(const u of c.L){const d=H(u.x-s.tx,u.y-s.ty),R=s.r+u.r+P.dodge;if(!u.cmd||d>=R||(R-P.dodge-d)/c.U[u.k].spd>=s.t+0.02)continue;
  let ux=(u.x-s.tx)/(d||1),uy=(u.y-s.ty)/(d||1);if(d<3){const e=c.home,l=H(e.x-u.x,e.y-u.y)||1,k=u.id&1?1:-1;ux=-(e.y-u.y)/l*k;uy=(e.x-u.x)/l*k} // 正中間：左右分開跑
  const x=s.tx+ux*(R+6),y=s.ty+uy*(R+6);if(c.free(x,y))c.set(u,x,y,u.cmd.tgt)}}
// 行軍：全隊朝路上同一個點走，不會繞石頭走成兩半；走太前面的等一下。追到最後看到他的地方為止，再回目標站好；從頭到尾沒打到人（撲空）才回頭往家裡找
function march(c){const m=c.mem,to=()=>m.to==='last'?m.last:m.to==='home'?c.home:c.goal;
  if(!m.wp||c.t-m.wt>0.5){m.wt=c.t;m.o=mid(c.L);let g=to();if(H(m.o.x-g.x,m.o.y-g.y)<70&&!(m.met&&m.to!=='last')){m.to=m.to==='last'&&H(m.o.x-c.goal.x,m.o.y-c.goal.y)>150||m.to==='home'?'goal':'home';g=to()}
    g=c.R.freeNear(c.g,g.x,g.y);const a=nearest(c.L,m.o),q=c.R.path(c.g,a.x,a.y,g.x,g.y);let k=0,d=0;while(k<q.length-1&&d<P.look){d+=H(q[k+1][0]-q[k][0],q[k+1][1]-q[k][1]);k++}m.wp={x:q[k][0],y:q[k][1]}}
  const o=mid(c.L),dx=m.wp.x-o.x,dy=m.wp.y-o.y,l=H(dx,dy)||1;for(const u of c.L)if(((u.x-o.x)*dx+(u.y-o.y)*dy)/l>P.grp)c.set(u,null,null);else c.set(u,m.wp.x,m.wp.y)}
// ---------- 正面的打法 ----------
function form(c){ // 快接觸了：槍線先排好，再整排往前；砲車、衝車跟在線後面
  const kd=u=>kin(u.k,c.U),G=c.L.filter(u=>kd(u)==='gun'),Q=G.length?G:c.L,o=mid(Q),z=nearest(c.Z,nearest(Q,o)),e=mid(c.Z.filter(v=>H(v.x-z.x,v.y-z.y)<150)),l=H(e.x-o.x,e.y-o.y)||1,fx=(e.x-o.x)/l,fy=(e.y-o.y)/l;
  const q=c.free(o.x,o.y)?o:nearest(Q,o),sl=spread(c,Q,q.x,q.y,fx,fy,P.row,P.arc);let bad=0;for(const u of Q){const p=sl.get(u.id);if(H(p.x-u.x,p.y-u.y)>16)bad++}
  const go=bad<=Q.length*0.2?P.step:0;for(const u of Q){const p=sl.get(u.id);c.set(u,p.x+fx*go,p.y+fy*go)}
  if(Q!==c.L)for(const u of c.L)if(kd(u)!=='gun'){const b=u.k==='art'?55:P.back,s=((u.x-o.x)*-fy+(u.y-o.y)*fx)*0.6;c.set(u,o.x-fx*b-fy*s,o.y-fy*b+fx*s)}}
function wings(c,S){ // 衝車整隊的狀態：槍線接上火才一起衝，之前待在槍線後面
  const kd=u=>kin(u.k,c.U),G=c.L.filter(u=>kd(u)==='gun'),rest=c.L.filter(u=>kd(u)!=='fast'),F=c.L.filter(u=>kd(u)==='fast');let n=0;for(const e of S)if(kd(e.u)==='gun'&&e.q<=c.range(e.u)+5)n++;
  const m=c.mem;if(!rest.length||(G.length?n>=G.length*P.go:c.Z.some(z=>c.gap(rest[0],z)<120)))m.go=c.t;const go=m.go!=null&&c.t-m.go<2.5,a=mid(rest.length?rest:F),e=mid(c.Z),l=H(a.x-e.x,a.y-e.y)||1;
  return{go,load:new Map(),thief:new Set(c.Z.filter(z=>kin(z.k,c.U)==='fast'&&rest.some(v=>c.gap(v,z)<P.guard))),x:a.x+(a.x-e.x)/l*P.back,y:a.y+(a.y-e.y)/l*P.back}}
function wing(c,u,W,t){const hit=c.U[u.k].hit;let b=null,bs=-1e9;
  for(const z of c.Z){const q=c.gap(u,z),near=W.thief.has(z);if(!W.go&&!near&&q>12)continue;const s=cst(z.k,c.U)*hit[z.k]/z.max+(near?P.fg:0)-q*P.fd-((W.load.get(z.id)||0)>=P.fcap?20:0);if(s>bs){bs=s;b=z}}
  if(b){W.load.set(b.id,(W.load.get(b.id)||0)+1);return c.set(u,b.x,b.y,t||b)}
  if(H(W.x-u.x,W.y-u.y)<40)c.set(u,null,null,t);else c.set(u,W.x,W.y,t)}
function fight(c,S){ // 站在射程邊邊：裝填時退一步，快裝好就上前開槍；這樣自然排成弧形，只有他最前面的打得到我
  const arty=c.press||c.Z.some(z=>z.k==='art'),pick=aim(c,S),W=wings(c,S);
  for(const {u,b,q:bq} of S){if(kin(u.k,c.U)==='fast'){wing(c,u,W,pick.get(u.id));continue}
    const r=c.range(u),t=pick.get(u.id)||b;
    let D=u.k==='art'?P.aD:arty?P.Da:P.D; // 他有砲車就壓上去，站在邊邊只會白挨轟
    if(u.hp<u.max*P.weak)D=Math.max(D,P.wD); // 殘血站後面，裝好了才上前開一槍
    const L=H(u.x-b.x,u.y-b.y)||1;
    if(bq>D*r+P.band||(bq>r-3&&u.hp>u.max*P.dead&&u.cd<=P.lead+(bq-r+3)/c.U[u.k].spd))c.set(u,b.x,b.y,t);else if(bq<D*r-P.band)away(c,u,(u.x-b.x)/L,(u.y-b.y)/L,t);else c.set(u,null,null,t)}}
const api={name:'正面',P,tools:{mid,nearest,scan,aim,spread,away,dodge,march},think(c){
  if(c.Z.length){const z=nearest(c.Z,mid(c.L));c.mem.last={x:z.x,y:z.y};c.mem.to='last'}
  const S=scan(c);let near=1e9;for(const e of S)if(e.q<near)near=e.q;
  if(near>P.see)march(c);else if(near>P.form)form(c);else{c.mem.met=true;fight(c,S)}
  if(P.dodge)dodge(c)}};
if(typeof module!=='undefined')module.exports=api;else root.FRONT=api;
})(this);
