// 「衝掉砲車」怎麼打：從 tools/micro/pol/dive.js 原樣搬過來，只在外面包一層讓網頁也能讀。要改打法就去那邊練好再整份換掉。
// plan.js 每 4 步叫一次 think(c)，c 的欄位跟練習場 tools/micro/arena.js 一樣；worth(我方, 對方) 是值不值得衝。
(function(root){
// 衝砲車：集合好一起衝，誰近先咬誰（砲車優先一點、敵方衝車放最後），所有人躲砲彈落點，槍兵散開跟上去換槍。
// P 是全部會調的數字；設成 0 就是關掉那條規則（量「拿掉會掉幾分」用）
const P={
  dodge:1,                                   // 1 躲砲彈落點
  hold:1,wait:4,tight:75,safe:150,sync:0.4,  // 2 先集合：最多等幾秒、衝車彼此多近算到齊、等的時候離敵人多遠、槍兵和衝車抵達時間最多差幾秒
  art:50,car:120,                            // 3 挑最近的咬：砲車當作近 50 步、敵方衝車當作遠 120 步
  cap:3,stick:40,                            // 4 一個目標最多幾台咬（快死的更少）、換目標要近多少才值得
  slot:1,                                    // 5 咬的時候各占一個方位，並且抓提前量
  spread:40,                                 // 6 對面有砲車時，槍兵彼此至少隔多遠
  close:60,local:1,                          // 7 槍兵貼多近打；身邊敵人比自己人多就先退回隊伍
  ghost:1,                                   // 8 霧裡的砲車用砲彈起點推位置
};
const H=(x,y)=>Math.sqrt(x*x+y*y),D2=(a,b)=>{const x=a.x-b.x,y=a.y-b.y;return x*x+y*y};
const ROT=[[1,0],[0.5,0.866],[0.5,-0.866],[-0.5,0.866],[-0.5,-0.866],[-1,0]]; // 咬的六個方位
const DIR=[[1,0],[0.707,0.707],[0,1],[-0.707,0.707],[-1,0],[-0.707,-0.707],[0,-1],[0.707,-0.707]];
const xs=l=>{const a=new Float64Array(l.length);for(let i=0;i<a.length;i++)a[i]=l[i].x;return a},ys=l=>{const a=new Float64Array(l.length);for(let i=0;i<a.length;i++)a[i]=l[i].y;return a}; // 座標抄成陣列，內圈比較快
const near=(u,l)=>{let b=null,bd=1e18;for(const z of l){const d=D2(u,z);if(d<bd){bd=d;b=z}}return b};
const cen=l=>{let x=0,y=0;for(const u of l){x+=u.x;y+=u.y}return{x:x/l.length,y:y/l.length}};
const away=(u,e,k)=>{const d=H(u.x-e.x,u.y-e.y)||1;return[u.x+(u.x-e.x)/d*k,u.y+(u.y-e.y)/d*k]};

// 值不值得衝：槍兵算 1、衝車算 1.5、砲車算 1.5，按剩血打折，我方 ÷ 對方。
// 1 以上放心衝；0.6～1 是硬換（沒有衝車的話會虧）；0.6 以下不要衝，退出射程
const PT={gun:1,fast:1.5,art:1.5};
// 新牌的兵（大力士、大哥……）：份量＝價錢÷50，跟三種基本兵同一把尺；動作照牌檔寫的 like（像哪一種）
const pt=(k,U)=>PT[k]??(U&&U[k]&&U[k].cost?U[k].cost/50:1),kin=(k,U)=>PT[k]?k:PT[(U[k]||{}).like]?U[k].like:(U[k]||{}).range<30?'fast':'gun';
function worth(L,Z,U){let a=0,b=0;for(const u of L)a+=pt(u.k,U)*u.hp/u.max;for(const z of Z)b+=pt(z.k,U)*z.hp/z.max;return b?a/b:9}

function think(c){
  const m=c.mem,U=c.U,Z=c.Z,F=[],G=[],A=[],zg=[],own={fast:F,gun:G,art:A};
  for(const u of c.L)own[kin(u.k,U)].push(u);for(const z of Z)if(z.k==='gun')zg.push(z);
  if(!m.vel){m.vel=new Map();m.art=new Map();m.job=new Map();m.aim=new Map()}
  if(m.gx!==c.goal.x||m.gy!==c.goal.y){m.gx=c.goal.x;m.gy=c.goal.y;m.goal={x:m.gx,y:m.gy};for(let r=20;r<200&&!c.free(m.goal.x,m.goal.y);r+=20)for(const [a,b] of DIR)if(c.free(m.gx+a*r,m.gy+b*r)){m.goal={x:m.gx+a*r,y:m.gy+b*r};break}} // 目標點卡在石頭裡就換旁邊
  const goal=m.goal;
  // 敵人往哪走（抓提前量用）
  for(const z of Z){const p=m.vel.get(z.id);if(p&&c.t>p.t&&c.t-p.t<0.3){const k=0.5/(c.t-p.t);p.vx=p.vx*0.5+(z.x-p.x)*k;p.vy=p.vy*0.5+(z.y-p.y)*k;p.x=z.x;p.y=z.y;p.t=c.t}else m.vel.set(z.id,{x:z.x,y:z.y,t:c.t,vx:0,vy:0})}
  // 砲車在哪：看得到就更新；看不到的用砲彈起點推；走到附近沒看到、或 12 秒沒消息就忘掉
  for(const z of Z)if(z.k==='art')m.art.set(z.id,{id:z.id,x:z.x,y:z.y,r:z.r,hp:z.hp,t:c.t,k:'art',z});
  if(P.ghost)for(const s of c.shells){let q=null,qd=4900;for(const a of m.art.values()){const d=D2(a,s);if(d<qd){qd=d;q=a}}if(!q){const id='s'+Math.round(s.x)+','+Math.round(s.y);m.art.set(id,{id,x:s.x,y:s.y,r:U.art.r,hp:U.art.hp,t:c.t,k:'art',z:null})}else if(q.t<c.t){q.x=s.x;q.y=s.y;q.t=c.t}}
  for(const [k,a] of m.art)if((a.t<c.t||!a.z)&&(a.z&&a.z.dead||c.t-a.t>12||c.L.some(u=>D2(u,a)<12100)))m.art.delete(k);
  const arts=[...m.art.values()],foes=Z.length?Z:arts;

  // 走路。會走進砲彈落點就改走八個方向裡最安全、又最順路的
  const go=(u,x,y,t)=>{if(x==null){x=u.x;y=u.y}
    if(P.dodge&&c.shells.length){const sp=U[u.k].spd,R=25+u.r,R2=R*R,r2=(R-11)*(R-11),dx=x-u.x,dy=y-u.y,l=H(dx,dy)||1,ux=l>1?dx/l:0,uy=l>1?dy/l:0;
      const hurt=(ex,ey,lim)=>{let v=0;for(const s of c.shells){const k=Math.min(lim,sp*s.t),px=u.x+ex*k-s.tx,py=u.y+ey*k-s.ty,q=px*px+py*py;if(q<R2)v+=q<r2?56:32}return v};
      const hot=hurt(ux,uy,l);if(hot){let b=null,bs=hot-(l>1?8:0)-0.5;for(const e of DIR){if(!c.free(u.x+e[0]*30,u.y+e[1]*30))continue;const s=hurt(e[0],e[1],999)-(e[0]*ux+e[1]*uy)*8;if(s<bs){bs=s;b=e}}if(b){x=u.x+b[0]*50;y=u.y+b[1]*50}}}
    c.set(u,x,y,t)};
  // 遠程挑目標：打掉的錢最多的先打，剋的、殘血的加分，已經夠打死就換人
  const N=Z.length,ZX=xs(Z),ZY=ys(Z),ZR=new Float64Array(N),put=new Float64Array(N),base=new Float64Array(N);for(let i=0;i<N;i++){const z=Z[i],e=U[z.k];ZR[i]=z.r;base[i]=(e.worth||e.cost||50)/e.hp*(1+1.6*(1-z.hp/e.hp))}let crowd=null;
  const pick=u=>{if(u.cd>=0.14){const z=m.aim.get(u.id);if(z&&!z.dead)return z} // 還在裝填：槍口先對著上一個目標，不用重挑
    const r=c.range(u)+u.r,d=U[u.k],lo=d.min?d.min+u.r:-1;let b=-1,bs=0;
    if(d.splash&&!crowd)crowd=Z.map(z=>{let k=1;for(const v of Z)if(v!==z&&D2(v,z)<900)k*=1.5;return k});
    for(let i=0;i<N;i++){const dx=ZX[i]-u.x,dy=ZY[i]-u.y,q=dx*dx+dy*dy,far=r+ZR[i];if(q>far*far)continue;const z=Z[i];if(lo>0&&q<(lo+z.r)*(lo+z.r)||z.hp<=put[i])continue;let s=d.hit[z.k]*base[i]*(d.good&&d.good[0]===z.k?1.5:1);if(d.splash)s*=crowd[i];else if(z.k==='art')s*=0.6;if(s>bs){bs=s;b=i}}
    if(b<0){m.aim.delete(u.id);return null}if(u.cd<0.14)put[b]+=d.hit[Z[b].k];m.aim.set(u.id,Z[b]);return Z[b]};

  // 集合：衝車靠攏、站在槍兵射程外，等到槍兵也差不多同時到；最多等 wait 秒，有人被打到六成血就不等了
  if(!m.go){if(!P.hold||!F.length||c.force)m.go=1;else if(foes.length){
    if(m.see==null)m.see=c.t;m.mid=near(cen(F),F);let n=0,d=1e9;for(const u of F){if(D2(u,m.mid)<P.tight*P.tight)n++;d=Math.min(d,Math.sqrt(D2(u,near(u,foes))))}
    let ok=n>=F.length*0.85;if(ok&&G.length&&P.sync){const g=cen(G),e=near(g,foes);ok=(H(e.x-g.x,e.y-g.y)-130)/U.gun.spd<Math.max(0,d-40)/U.fast.spd+P.sync}
    if(ok||c.t-m.see>P.wait||F.some(u=>u.hp<u.max*0.6))m.go=1}}
  const hold=!m.go,wait=(u,t)=>{const e=foes.length?near(u,foes):null;if(!e)return go(u,goal.x,goal.y,t);if(D2(u,e)<P.safe*P.safe){const [x,y]=away(u,e,50);return go(u,x,y,t)}if(u!==m.mid&&D2(u,m.mid)>1600)return go(u,m.mid.x,m.mid.y,t);go(u,null,null,t)};

  // 衝車：誰近先咬誰
  const val=z=>FV[z.k],FV={},load=new Map(),team=new Map(),cand=arts.slice();for(const z of Z)if(z.k!=='art')cand.push(z);for(const k of ['gun','fast','art'])FV[k]=U.fast.hit[k]/U[k].hp*U[k].cost;
  const CX=xs(cand),CY=ys(cand),C0=cand.map(z=>-(z.k==='art'?P.art:z.k==='fast'?-P.car:0)-(1-z.hp/U[z.k].hp)*50);
  for(const u of F){
    let hit=null;for(let i=0;i<N;i++){const dx=ZX[i]-u.x,dy=ZY[i]-u.y,q=10+u.r+ZR[i];if(dx*dx+dy*dy>q*q)continue;const z=Z[i];if(!hit||val(z)>val(hit)||val(z)===val(hit)&&z.hp<hit.hp)hit=z} // 路過碰得到的都順手打
    if(hold){wait(u,hit);continue}if(!cand.length){go(u,goal.x,goal.y,hit);continue}
    const job=m.job.get(u.id);let b=null,bs=1e9;for(let i=0;i<cand.length;i++){const dx=CX[i]-u.x,dy=CY[i]-u.y;let s=Math.sqrt(dx*dx+dy*dy)+C0[i];if(s-P.stick>=bs)continue;const z=cand[i];if(job===z.id)s-=P.stick;if(s>=bs)continue;const n=load.get(z.id)||0,cap=Math.min(P.cap,Math.ceil(z.hp/U.fast.hit[z.k]*0.8));if(n>=cap)s+=120*(n-cap+1);if(s<bs){bs=s;b=z}}
    load.set(b.id,(load.get(b.id)||0)+1);m.job.set(u.id,b.id);const q=[u,D2(u,b),hit||b.z||b],l=team.get(b);if(l)l.push(q);else team.set(b,[q]);
  }
  for(const [z,l] of team){l.sort((a,b)=>a[1]-b[1]||a[0].id-b[0].id);const v=m.vel.get(z.id),f=l[0][0],d0=Math.sqrt(l[0][1])||1,ax=(f.x-z.x)/d0,ay=(f.y-z.y)/d0;let used=0;
    for(const [u,dd,t] of l){let x=z.x,y=z.y;if(P.slot){
        if(v&&v.t===c.t){const e=Math.min(1,Math.max(0,Math.sqrt(dd)-25)/U.fast.spd);x+=v.vx*e;y+=v.vy*e}
        const ring=z.r+u.r+3;let bi=-1,bs=1e18,bx=x,by=y;for(let i=0;i<6;i++){if(used>>i&1)continue;const [p,q]=ROT[i],sx=x+(ax*p-ay*q)*ring,sy=y+(ay*p+ax*q)*ring,s=(sx-u.x)*(sx-u.x)+(sy-u.y)*(sy-u.y);if(s<bs){bs=s;bi=i;bx=sx;by=sy}}if(bi>=0){used|=1<<bi;x=bx;y=by}}
      go(u,x,y,t)}}

  // 槍兵：散開跟上去換槍；附近沒有敵方槍兵了就去貼砲車（貼到它打不到的距離）
  const QX=xs(zg),QY=ys(zg),GX=xs(G),GY=ys(G),sp2=arts.length?P.spread*P.spread:0;
  for(const u of G){const t=pick(u);if(hold){wait(u,t);continue}if(!Z.length){const a=near(u,arts)||goal;go(u,a.x,a.y,null);continue}
    let gn=null,g2=1e18,foe=0,pal=1,sx=0,sy=0; // 最近的敵方槍兵、身邊敵人和自己人各幾個、離太近的自己人往哪推
    for(let i=0;i<QX.length;i++){const dx=QX[i]-u.x,dy=QY[i]-u.y,d=dx*dx+dy*dy;if(d<g2){g2=d;gn=zg[i]}if(d<22500)foe++}
    for(let i=0;i<GX.length;i++){const dx=u.x-GX[i],dy=u.y-GY[i],d=dx*dx+dy*dy;if(d<14400&&d>0){pal++;if(d<sp2){const l=Math.sqrt(d);sx+=dx/l;sy+=dy/l}}}
    const rush=arts.length&&g2>40000,n=rush?near(u,arts):gn||near(u,Z);let x=null,y=null,back=false;
    if(P.local&&!c.force&&gn&&!rush&&foe>pal*P.local){for(const v of F)if(D2(v,gn)<14400)pal+=1.5;back=foe>pal*P.local}
    if(back)[x,y]=away(u,gn,40);else if(c.gap(u,n)>(n.k==='art'?25:P.close)){x=n.x;y=n.y}
    const l=H(sx,sy);if(l>0.3){const bx=x==null?0:x-u.x,by=y==null?0:y-u.y,bl=H(bx,by)||1;x=u.x+(bx/bl+sx/l*0.8)*40;y=u.y+(by/bl+sy/l*0.8)*40}
    go(u,x,y,t)}

  // 我的砲車：跟在後面打，被貼近就往退路走
  for(const u of A){const t=pick(u);if(hold&&!t){wait(u,t);continue}if(!Z.length){const a=near(u,arts)||goal;go(u,a.x,a.y,null);continue}
    const e=near(u,Z),q=c.gap(u,e);if(q<110&&u.cd>0.3)go(u,c.home.x,c.home.y,t);else if(q>c.range(u)-10)go(u,e.x,e.y,null);else go(u,null,null,t)}
}
const api={name:'衝砲車',think,worth,P};if(typeof module!=='undefined')module.exports=api;else root.DIVE=api;
})(this);
