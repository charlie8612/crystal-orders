// 「守住陣地」怎麼打：從 tools/micro/pol/hold.js 搬過來，外面包一層讓網頁也能讀，再加上新兵種、砲車和護衛的分工。plan.js 每 4 步叫一次 think(c)，c 的欄位跟練習場一樣。
(function(root){
// 守家：站在碉堡（沒有碉堡就基地）前面排成弧形等他進來，每隻自己算哪一步最划算
const K={
  front:20,bfront:140,gap:22,agap:30,   // 陣線在碉堡前幾步／沒碉堡時在基地前幾步／每隻的間隔／對面有砲車時站開一點
  low:1.5,kill:0.5,                     // 集火：血少的優先、這一槍打得死的優先
  agg:2.35,cdw:0.1,wound:6,mar:10,out:3,// 打得到人的好處／還在裝填時只算一成／血越少越怕／射程邊緣留幾步／更怕衝車貼身
  shell:4,crowd:0.25,lead:0.0027,       // 躲砲彈／不擠在一起／離陣線越遠越不想追
  keep:0.03,step:0.28,                  // 不抖／一步多久
  go:0.4,hold:2.5,fd:0.08,fcap:3,
  ag:1.5,ef:2,er:120 };                 // 砲車先打槍兵；站在自己砲車旁邊的槍兵先打衝車（待辦 47）     // 衝車：幾成槍兵接上火才衝／衝多久／嫌遠／一個目標最多幾台
const BASE={gun:1,fast:1,art:1},kin=(k,U)=>BASE[k]?k:BASE[(U[k]||{}).like]?U[k].like:(U[k]||{}).range<30?'fast':'gun',cst=(k,U)=>(U[k]||{}).worth||(U[k]||{}).cost||50; // 新牌的兵：動作照牌檔寫的 like（像哪一種）；沒寫價錢當 50
const H=(x,y)=>Math.sqrt(x*x+y*y),Q=Math.SQRT1_2,DX=[0,1,Q,0,-Q,-1,-Q,0,Q],DY=[0,0,Q,1,Q,0,-Q,-1,-Q];
// 每一對的距離只算一次（gap＝扣掉兩邊身體）
let GP=new Float64Array(4096),HP=new Float64Array(64),NI=new Int32Array(256);
function dist(L,Z){const n=Z.length;if(GP.length<L.length*n)GP=new Float64Array(L.length*n*2);if(HP.length<n)HP=new Float64Array(n*2);for(let i=0,k=0;i<L.length;i++){const u=L[i],x=u.x,y=u.y,r=u.r;let b=-1,bq=1e9;for(let j=0;j<n;j++,k++){const z=Z[j],dx=z.x-x,dy=z.y-y,q=Math.sqrt(dx*dx+dy*dy)-z.r-r;GP[k]=q;if(q<bq){bq=q;b=j}}NI[i]=b}}
// 集火：一人一個目標，算好幾槍會死，打夠死就換下一個；回傳每隻要打第幾個（-1＝打不到人）
function aim(c,R){const U=c.U,L=c.L,Z=c.Z,n=Z.length,pick=new Int32Array(L.length).fill(-1),Q=[],E=K.ef>1&&L.some(u=>u.k==='art')?L.filter(u=>u.k==='art'):null;let pack=null;for(let j=0;j<n;j++)HP[j]=Z[j].hp;
  for(let i=0;i<L.length;i++){const u=L[i],r=R[i]+2,m=U[u.k].min||-99;let k=0;for(let j=0;j<n;j++){const q=GP[i*n+j];if(q<=r&&q>=m)k++}if(k)Q.push({i,u,r,m,k,wait:u.cd>0.134?1:0})}
  Q.sort((a,b)=>a.wait-b.wait||a.k-b.k||a.u.id-b.u.id);
  for(const {i,u,r,m,wait} of Q){const hit=U[u.k].hit;let b=-1,bs=-1,any=-1;
    for(let j=0;j<n;j++){const q=GP[i*n+j];if(q>r||q<m)continue;if(any<0)any=j;const z=Z[j],h=HP[j],d=hit[z.k];if(h<=0)continue;let s=cst(z.k,U)*(Math.min(d,h)/z.max*(1+K.low*(1-h/z.max))+(d>=h?K.kill:0));
      if(u.k==='art'){if(!pack){pack=new Int32Array(n);for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){const dx=Z[a].x-Z[b].x,dy=Z[a].y-Z[b].y;if(dx*dx+dy*dy<900){pack[a]++;pack[b]++}}}s*=(1+0.6*pack[j])*(kin(z.k,U)==='gun'?K.ag:1)}else if(E&&kin(z.k,U)==='fast'&&E.some(v=>H(v.x-u.x,v.y-u.y)<K.er))s*=K.ef;if(s>bs){bs=s;b=j}}
    if(b<0)b=any;else if(!wait)HP[b]-=hit[Z[b].k];pick[i]=b}
  return pick}
function think(c){
  const m=c.mem;m.n=(m.n||0)+1;const U=c.U,L=c.L,Z=c.Z,N=Z.length,R=L.map(u=>c.range(u)),ZR=Z.map(z=>c.range(z)+K.mar);dist(L,Z);
  // 靠山、敵人來的方向、陣線
  let base=null,bd=300,tur=null,td=240;if(c.anchor){base=c.anchor;tur=c.anchor.k==='tur'?c.anchor:null}else{ // anchor：副官指定靠著哪一座
  for(const b of c.mine)if(b.k==='exp'||b.k==='hq'){const d=H(b.x-c.goal.x,b.y-c.goal.y);if(d<bd){bd=d;base=b}}if(!base)base=c.goal;
  for(const b of c.mine)if(b.k==='tur'&&b.up){const d=H(b.x-base.x,b.y-base.y);if(d<td){td=d;tur=b}}}
  const A=tur||base;if(m.dx==null){m.dx=A.x<c.R.W/2?1:-1;m.dy=0;if(Z.length){let x=0,y=0;for(const z of Z){x+=z.x/Z.length;y+=z.y/Z.length}const d=H(x-A.x,y-A.y);if(d>60&&(x-A.x)*m.dx<0.2*d){m.dx=(x-A.x)/d;m.dy=(y-A.y)/d}}} // 平常先朝地圖中間；敵人從旁邊或後面來就直接面向他
  if(Z.length){let x=0,y=0;for(const z of Z){x+=z.x/Z.length;y+=z.y/Z.length}x-=A.x;y-=A.y;const d=H(x,y);if(d>90){m.dx+=(x/d-m.dx)*0.08;m.dy+=(y/d-m.dy)*0.08;const n=H(m.dx,m.dy)||1;m.dx/=n;m.dy/=n}}
  const fx=m.dx,fy=m.dy,F=tur?K.front:K.bfront,ox=A.x+fx*F,oy=A.y+fy*F;
  if(c.shells.length||Z.some(z=>z.k==='art'))m.art=c.t;const gap=m.art!=null&&c.t-m.art<6?K.agap:K.gap;
  const pick=aim(c,R);const kd=L.map(u=>kin(u.k,U));let n=0,en=0,ng=0,nw=0,wq=1e9;for(let i=0;i<L.length;i++){const u=L[i];if(kd[i]==='fast'){nw++;if(N)wq=Math.min(wq,GP[i*N+NI[i]])}else{ng++;if(pick[i]>=0)en++;if(kd[i]==='gun')n++}}
  // 衝車先躲在槍兵後面，槍兵接上火才一起衝；沒有槍兵就等他靠近
  if(nw&&(ng?en>=ng*K.go:wq<120))m.go=c.t;
  const go=m.go!=null&&c.t-m.go<K.hold,load=new Int32Array(N);let gi=0,wi=0;
  const rank=L.map((u,i)=>({u,i,s:u.y*fx-u.x*fy})).sort((p,q)=>p.s-q.s||p.u.id-q.u.id);
  for(const {u,i} of rank){const d=U[u.k],r=R[i],at=i*N,t=pick[i]<0?null:Z[pick[i]];const nz=N?Z[NI[i]]:null,nq=N?GP[at+NI[i]]:1e9;
    // 自己的位子：弧形，兩邊往前彎
    let w=0,f=-40;if(kd[i]==='gun'){w=(gi++-(n-1)/2)*gap;f=Math.min(60,w*w/260)}else if(kd[i]==='fast'){w=(wi++-(nw-1)/2)*24;f=ng?-28:0}
    let sx=ox-fy*w+fx*f,sy=oy+fx*w+fy*f;if(!c.free(sx,sy)){sx=ox-fy*w*0.5;sy=oy+fx*w*0.5}if(!c.free(sx,sy)){sx=ox;sy=oy}
    const post=e=>{if(H(u.x-sx,u.y-sy)>8)c.set(u,sx,sy,e);else c.set(u,null,null,e)};
    if(kd[i]==='fast'){let b=-1,bs=-1e9;
      for(let j=0;j<N;j++){const z=Z[j],q=GP[at+j];if(!go&&q>12)continue;const k=load[j],s=cst(z.k,U)*d.hit[z.k]/z.max-q*K.fd-(k>=K.fcap?20:0)+(u._w===z.id?1.5:0);if(s>bs){bs=s;b=j}}
      if(b>=0){const z=Z[b];u._w=z.id;load[b]++;c.set(u,z.x,z.y,t||z)}else post(t);continue}
    const boom=c.shells.filter(s=>H(s.tx-u.x,s.ty-u.y)<s.r+u.r+45);if((!nz||nq>200)&&!boom.some(s=>H(s.tx-u.x,s.ty-u.y)<s.r+u.r+30)){post(0);continue}
    // 八個方向加站著不動，挑最划算的一步：打得到人加分；踏進越多敵人的射程扣越多，血少的扣更多；會被砲彈砸到扣很多
    const e=t||nz;if(L.length>24&&(u.id+m.n)%2&&!boom.length&&u._k!=null&&u._t===m.n-1){if(u.cmd){c.set(u,u._k?u.x+DX[u._k]*20:null,u._k?u.y+DY[u._k]*20:null,e);continue}} // 人多時一半一半輪流想
    const spd=c.R.spdOf(c.g,u),st=spd*K.step,wk=1+K.wound*(1-u.hp/u.max),near=[],pal=[];let best=0,bs=-1e9;
    // 只有「走一步會跨過他射程邊緣」的敵人才要逐格算；怎麼走都打得到或都打不到的，對選哪一步沒差
    for(let j=0;j<N;j++){const z=Z[j],q=GP[at+j],zd=U[z.k];if(q-st>=ZR[j]||(q+st<=ZR[j]-K.mar&&!zd.min))continue;near.push({x:z.x,y:z.y,r:z.r+u.r,rr:ZR[j],min:zd.min||-99,v:zd.hit[u.k]/zd.every/u.max*wk*(z.k==='art'?0.3:1)*(zd.range<20?K.out:1)})}
    const lim=gap+st;for(const v of L){const dx=v.x-u.x,dy=v.y-u.y;if(dx<lim&&dx>-lim&&dy<lim&&dy>-lim&&v!==u)pal.push(v)}
    const g=e?d.hit[e.k]/d.every/e.max*K.agg*3*(u.cd<=K.step?1:K.cdw):0;
    for(let k=0;k<9;k++){const x=u.x+DX[k]*st,y=u.y+DY[k]*st;if(k&&!c.free(x,y))continue;let s=k===u._k?K.keep:0;
      for(const z of near){const q=H(z.x-x,z.y-y)-z.r;if(q<z.min)continue;const v=(z.rr-q)/K.mar;if(v>0)s-=v>1?z.v:v*z.v}
      if(e){const q=H(e.x-x,e.y-y)-e.r-u.r;s+=q<=r?g:-g*(q-r)/60;if(d.min&&q<d.min+20)s-=g}
      const f2=(x-ox)*fx+(y-oy)*fy-20;if(f2>0)s-=f2*K.lead;
      for(const v of pal){const q=H(v.x-x,v.y-y);if(q<gap)s-=(gap-q)/gap*K.crowd}
      for(const h of boom){const tt=Math.min(h.t,0.8)*spd,q=H(h.tx-u.x-DX[k]*tt,h.ty-u.y-DY[k]*tt)-u.r-h.r-2;if(q<0)s-=K.shell*U.art.hit[u.k]/u.max*(q<-12?1:0.6)}
      if(s>bs){bs=s;best=k}}
    u._k=best;u._t=m.n;if(best)c.set(u,u.x+DX[best]*st*1.5,u.y+DY[best]*st*1.5,e);else c.set(u,null,null,e)}
}
const api={name:'守家',K,think};
if(typeof module!=='undefined')module.exports=api;else root.HOLD=api;
})(this);
