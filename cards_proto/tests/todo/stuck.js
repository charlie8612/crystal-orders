// 抓卡住的工兵：兩邊都由電腦打，任何工兵 10 秒內沒有進度（沒換工作、沒躲、幾乎沒移動）就記下來
const B=__dirname+'/../../';
const K=require(B+'cards.js'),R=require(B+'../rts_proto/sim.js'),PL=require(B+'plan.js'),PK=require(B+'pick.js'),F=require(B+'foe.js');
const [k0,n]=process.argv.slice(2).map(Number),st=Object.keys(K.styles),T0=Date.now(),out=[];let games=0,wk=0;
for(let s=k0;Date.now()-T0<46000&&s<k0+n*100;s+=n){
  const g=R.make(5000+s,'normal'),P=PL.make(g,0),E=PL.make(g,1),a=F.make(g,P,{diff:'normal',style:st[s%st.length]}),b=F.make(g,E,{diff:'normal',style:st[(s*3+1)%st.length]}),M=new Map();games++;
  for(let i=0;i<30*600&&!g.over;i++){a.think(1/30);b.think(1/30);P.tick(1/30);E.tick(1/30);P.news=[];E.news=[];R.step(g,1/30);
    if(i%15)continue;
    for(const u of g.units){if(u.k!=='wrk')continue;let m=M.get(u.id);const key=u.dead||u.hide?'x'+i:(u.task?'T'+u.task.k:'')+u.job+(u.load||0);
      if(!m||m.key!==key||Math.hypot(u.x-m.x,u.y-m.y)>30){M.set(u.id,{key,x:u.x,y:u.y,t:g.t});wk+=!m;continue}
      if(!m.rep&&g.t-m.t>10){m.rep=1;const o=u.ore,h=g.blds.filter(z=>z.o===u.o&&!z.dead).map(z=>({k:z.k,d:Math.round(Math.hypot(z.x-u.x,z.y-u.y)),up:z.up})).sort((p,q)=>p.d-q.d).slice(0,3);
        out.push({seed:5000+s,t:Math.round(g.t),o:u.o,id:u.id,x:Math.round(u.x),y:Math.round(u.y),job:u.job,dig:!!u.digging,task:u.task?u.task.k:'',fear:u.fear>g.t,ore:o?{x:Math.round(o.x-u.x),y:Math.round(o.y-u.y),left:Math.round(o.left)}:null,free:R.mines?R.mines(g,u.o):'?',near:h,m})}
      if(m.rep&&out.length){const z=out.find(q=>q.seed===5000+s&&q.id===u.id&&q.m===m);if(z)z.len=Math.round(g.t-m.t)}
    }}
}
console.log(JSON.stringify({games,wk,out:out.map(({m,...z})=>z)}));
