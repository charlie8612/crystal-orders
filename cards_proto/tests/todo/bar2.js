const L=require('../lib.js'),{K,R}=L.game(),is=q=>['gun','fast','art'].includes(q.id)&&!q.aid;
const w=L.world(4100+ +process.argv[3]),{g,P,X}=w,mode=process.argv[2];w.skip(75);const bars=()=>g.blds.filter(b=>b.o===0&&b.k==='bar'&&!b.dead);w.put(0,'gun',4,P.home.x+90,P.home.y);
let paid=0,got=0;const n0=()=>P.army().length;
const buy=()=>{const i=w.find(is,80,()=>{g.p[0].gold=Math.max(g.p[0].gold,400)});if(i<0)return'沒出現';const q=X.trio[i],c=q.cost(),e=X.choose(i);if(e==null)paid++;return `${q.name} ${c}元 ${e==null?'買了':e}`};
const show=t=>console.log(`  ${t} 錢${Math.round(g.p[0].gold)} 兵${n0()} 兵營${bars().map(b=>(b.up?'好':'蓋')+(b.q.length?'練':'')).join(',')||'無'}｜`+P.plans.map(p=>K.C[p.card].name+':'+p.steps.map(s=>(s.k||s.t)+(s.ok?'✓':'')+(s.note?'('+s.note+')':'')).join('→')).join('；'));
bars().forEach(b=>{b.dead=true;b.hp=0});console.log('##',mode==='a'?'A 兵營沒了連買兩批，新兵營蓋到一半又被打掉':'B 兵營沒了連買兩批，去蓋的工兵被殺',process.argv[3]);
console.log('  第一批',buy());w.run(0.3);console.log('  第二批',buy());show('買完');
for(let t=0,hit=0;t<60;t+=0.5){w.run(0.5);X.left=99;if(!hit&&mode==='a'&&bars().length){w.run(2);bars().forEach(b=>{b.hp=0;b.dead=true});hit=1}if(!hit&&mode==='b'){const u=g.units.find(u=>u.o===0&&u.task&&u.task.k==='bar');if(u){u.hp=0;u.dead=true;hit=1}}if([5,20,40,59.5].includes(t))show('+'+t+'s')}
