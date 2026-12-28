const L=require('../lib.js'),{K,R,U,B}=L.game(),is=q=>['gun','fast','art'].includes(q.id);
const kill=(g,b)=>{b.hp=0;b.dead=true;};
function go(name,setup,after){const w=L.world(4100),{g,P,X}=w;w.skip(75);const bars=()=>g.blds.filter(b=>b.o===0&&b.k==='bar'&&!b.dead);
  w.put(0,'gun',4,P.home.x+90,P.home.y);const c=setup(w,bars);g.p[0].gold=400;w.run(0.5);
  const n0=P.army().length,g0=g.p[0].gold,i=w.find(is,80,()=>{g.p[0].gold=400});if(i<0)return console.log('##',name,'沒出現練兵牌');const q=X.trio[i],cost=q.cost(),G1=g.p[0].gold,e=X.choose(i);
  console.log(`\n## ${name}\n  出牌「${q.name}」${q.line||''} 標價 ${cost}，按之前 ${Math.round(G1)} 元、之後 ${Math.round(g.p[0].gold)} 元，回傳 ${e}`);
  for(let t=0;t<=60;t+=0.5){w.run(0.5);if(after)after(w,bars,t);X.left=99;if([1,5,10,20,30,45,60].includes(t))console.log(`  +${t}s 錢 ${Math.round(g.p[0].gold)} 兵 ${P.army().length}（原 ${n0}）兵營 ${bars().map(b=>(b.up?'好':'蓋'+Math.round(b.t))+(b.q.length?'練'+b.q[0].k:'')).join(',')||'無'}；計畫：${P.plans.map(p=>K.C[p.card].name+'['+p.steps.map(s=>s.t+(s.k||'')+(s.ok?'✓':'')+(s.note?'｜'+s.note:'')+(s.owe?'｜欠'+s.owe:'')).join(' → ')+']').join('；')||'無'}`)}
}
const which=process.argv[2];
if(which==='1')go('1 兵營全沒了，再按練兵',(w,b)=>b().forEach(z=>kill(w.g,z)));
if(which==='2')go('2 練到一半，兵營被打掉',(w)=>{},(w,b,t)=>{if(t===2)b().forEach(z=>w.g.blds.includes(z)&&(z.hp=0.01,R.hurt?R.hurt(w.g,z,99,null):kill(w.g,z)))});
if(which==='3')go('3 後面的被打掉，前線那座還在蓋',(w,b)=>{const z=w.bld(0,'bar',w.P.home.x+500,w.P.home.y);z.up=false;z.t=0;z.hp=50;b().filter(q=>q!==z).forEach(q=>kill(w.g,q))});
if(which==='4')go('4 兵營全沒了，家門口還有敵人',(w,b)=>{b().forEach(z=>kill(w.g,z));w.put(1,'gun',6,w.P.home.x+230,w.P.home.y)});
