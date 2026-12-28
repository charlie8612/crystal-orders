// 對手的長砲管砲車在視野邊緣轟家，家裡有一群衝車：副官會怎麼做？上排有沒有「出去攔他」？
const L=require('../lib.js'),{K,R,U}=L.game();
const [name,na,ng,nf,mg,press,seed]=[process.argv[2],...process.argv.slice(3).map(Number)];
const w=L.world(5200+(seed||0),{deaf:false}),{g,P,E,X}=w;w.skip(200);const p=g.p[0],e=g.p[1];e.lv.siege=2;p.lv.siege=0;
const nat=g.sites.filter(q=>q.side===0&&!q.main).sort((a,b)=>Math.hypot(a.x-P.home.x,a.y-P.home.y)-Math.hypot(b.x-P.home.x,b.y-P.home.y))[0],ex=w.base(0,nat);
const my=[...w.put(0,'fast',nf,ex.x+60,ex.y),...w.put(0,'gun',mg,ex.x+60,ex.y+40)];w.run(1);
const D=Math.hypot(P.away.x-ex.x,P.away.y-ex.y),ux=(P.away.x-ex.x)/D,ang=[0,0.2,-0.2,0.35,-0.35,0.5,-0.5].map(a=>Math.atan2(P.away.y-ex.y,P.away.x-ex.x)+a).find(a=>!g.block[R.cellOf(ex.x+Math.cos(a)*280,ex.y+Math.sin(a)*280)]),ax=ex.x+Math.cos(ang)*275,ay=ex.y+Math.sin(ang)*275;
const A=w.put(1,'art',na,ax,ay),G=ng?w.put(1,'gun',ng,ax-Math.cos(ang)*30,ay-Math.sin(ang)*30):[];const vis=()=>A.filter(u=>!u.dead&&R.sees(g,0,u.x,u.y)).length,val=l=>l.filter(u=>!u.dead).reduce((a,u)=>a+U[u.k].cost,0);
const m0=val(my),a0=val(A)+val(G);let meetN=0,seen=0,hots={},T=0,hit=false,near=1e9;
w.go(A,ex.x,ex.y,'amove');A.forEach(u=>u.ord={t:'hold'});
const log=[],F=process.env.FORCE;for(let t=0;t<40;t+=0.5){if(F&&t===2){const c=A.find(u=>!u.dead);if(c){const q={x:c.x,y:c.y,v:val(A)+val(G),n:A.length+G.length,k:'art'};if(F==='meet')P.meet(P.threat()||q);else if(F==='charge')P.charge();else if(F==='duck')P.duck('按');else{for(const u of my)if(!u.dead){u.sq='x9'}}}}if(F==='rush'&&t>=2){const L=my.filter(u=>!u.dead),c=A.filter(u=>!u.dead)[0]||G.filter(u=>!u.dead)[0];if(c&&L.length)w.go(L,c.x,c.y,t<5&&A.some(u=>!u.dead)?'move':'amove')}w.run(0.5);X.left=99;T++;const H=X.hot.filter(Boolean).map(q=>q.id);H.forEach(h=>hots[h]=(hots[h]||0)+1);if(H.includes('meet'))meetN++;if(vis())seen++;
 if(press&&!hit&&H.includes('meet')&&t>2){const i=X.hot.findIndex(q=>q&&q.id==='meet');hit=X.hit(i)===null&&t;}
 const c=my.filter(u=>!u.dead);near=Math.min(near,...c.flatMap(u=>A.filter(z=>!z.dead).map(z=>Math.hypot(z.x-u.x,z.y-u.y))));
 if([1,4,8,14,20,30,39.5].includes(t))log.push(`${t}s 我${val(my)} 他${val(A)+val(G)} 看得到砲車${vis()} 上排[${H.map(h=>X.hot.find(q=>q&&q.id===h).name).join('、')}] 狀態 ${P.info.def||''}`)}
if(process.env.ONE){console.log(JSON.stringify([name,F||'不管',m0-val(my),a0-val(A)-val(G),val(my),val(A)+val(G)]));process.exit()}console.log(`## ${name}：我 衝車${nf} 槍兵${mg}（${m0}） 對 砲車${na} 槍兵${ng}（${a0}）${press?'，出現就按':''}\n  「出去攔他」出現 ${Math.round(meetN/T*100)}% 時間；看得到砲車 ${Math.round(seen/T*100)}%；最近貼到 ${Math.round(near)}；上排出現過 ${Object.entries(hots).map(([k,v])=>k+Math.round(v/T*100)+'%').join(' ')}${hit?`；第 ${hit} 秒按下`:''}\n  `+log.join('\n  '));
