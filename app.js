const $=id=>document.getElementById(id);
let password='', state=null, timer=null, samples=[], busy=false, generation=0;
const sol=n=>Number.isFinite(n)?n.toFixed(5)+' SOL':'—';
const signed=n=>Number.isFinite(n)?(n>=0?'+':'')+sol(n):'—';
const percent=n=>Number.isFinite(n)?(n>=0?'+':'')+n.toFixed(1)+' %':'—';
const usd=n=>Number.isFinite(n)?new Intl.NumberFormat('de-DE',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(n):'—';
const time=n=>n?new Date(n).toLocaleTimeString('de-DE'):'—';
function set(id,t){$(id).textContent=t;}
async function api(path,method='GET',data){
  const res=await fetch('/api/'+path,{method,headers:{Authorization:'Bearer '+password,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,cache:'no-store'});
  if(!res.ok){let msg='Server nicht erreichbar';try{msg=(await res.json()).error||msg;}catch{}throw Error(msg);}
  return res.json();
}
function rows(id,data,cols,fn,empty) {
  const parent=$(id);parent.replaceChildren();
  if(!data.length){const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=cols;td.textContent=empty;tr.append(td);parent.append(tr);return;}
  for(const entry of data){const tr=document.createElement('tr');for(const v of fn(entry)){const td=document.createElement('td');if(Array.isArray(v)){td.textContent=v[0];td.className=v[1];}else td.textContent=v;tr.append(td);}parent.append(tr);}
}
function tint(n){return n>=0?'up':'down';}
function draw(){
  const c=$('chart'),rect=c.getBoundingClientRect();if(!rect.width)return;
  const dpr=window.devicePixelRatio||1;c.width=rect.width*dpr;c.height=rect.height*dpr;
  const ctx=c.getContext('2d');ctx.scale(dpr,dpr);const w=rect.width,h=rect.height;
  ctx.clearRect(0,0,w,h);ctx.strokeStyle='#304239';ctx.lineWidth=1;
  for(let i=0;i<4;i++){const y=12+i*(h-30)/3;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke();}
  if(!samples.length)return;
  const lo=Math.min(...samples)-.0001,hi=Math.max(...samples)+.0001;
  const coords=samples.map((v,i)=>[8+(w-16)*i/Math.max(1,samples.length-1),12+(h-30)*(hi-v)/(hi-lo)]);
  ctx.strokeStyle='#a6f58c';ctx.lineWidth=2.5;ctx.beginPath();coords.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();
  const [x,y]=coords.at(-1);ctx.fillStyle='#a6f58c';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();
}
window.addEventListener('resize',draw);
function render(s){
  const market=s.market;
  set('equity',sol(s.equity));set('cash','Frei: '+sol(s.cash));set('daily',signed(s.daily));$('daily').className=tint(s.daily);
  set('realized','Realisiert: '+signed(s.realized));set('count',s.positions.length+' / '+s.rules.maxPositions);set('history-count',s.totalTrades+' abgeschlossene Trades');
  set('bot-status',s.halted?'Risikostopp aktiv':s.running?'Aktiv – wartet auf passende Signale':'Pausiert');
  $('start').disabled=s.running||s.halted;$('stop').disabled=!s.running;
  const stale=s.positions.some(p=>p.stale);
  set('notice',stale?'Veraltete Kurse: Portfolio-Schätzung unsicher; keine neuen Einstiege.':market.status+' · Freemium-Daten können verzögert sein.');
  set('feed-status','Token-Feed: '+market.discovery+' · Letzter Kursabruf: '+time(market.lastPoll));
  if(!samples.length||samples.at(-1)!==s.equity)samples.push(s.equity);if(samples.length>120)samples.shift();
  set('chart-label','Aktuelle Schätzung: '+sol(s.equity)+' · '+samples.length+' Wertänderungs-Punkte');draw();
  rows('tokens',market.tokens,5,t=>{
    const q=t.quote,fresh=q&&Date.now()-q.time<=45000;
    let signal='Warte auf Kurs';if(q){signal=!fresh?'Veraltet':!t.verified?'Nur Beobachtung':q.liquidity<20000?'Liquidität zu gering':q.age<900000?'Zu jung':q.volume<3000?'Volumen zu gering':'Strategie prüft';}
    return [t.symbol,q?Number(q.price).toPrecision(5):'—',q?[percent(q.change),tint(q.change)]:'—',q?usd(q.liquidity):'—',signal];
  },'Noch keine Tokens empfangen.');
  rows('positions',s.positions,4,p=>[p.symbol,sol(p.stake),[signed(p.pnl),tint(p.pnl)],p.stale?'Veraltet':time(p.lastQuote)],'Keine offenen Positionen.');
  rows('history',s.history,4,p=>[p.symbol,[signed(p.pnl),tint(p.pnl)],p.reason,time(p.closedAt)],'Noch keine abgeschlossenen Trades.');
  $('logs').replaceChildren();for(const log of s.logs.slice(0,12)){const li=document.createElement('li');li.textContent=time(log.time)+' · '+log.message;$('logs').append(li);}
}
async function refresh(){
  if(!password||busy)return;
  busy=true;const g=generation;
  try {const next=await api('state');if(g!==generation)return;state=next;render(state);}
  catch(e){if(g===generation){set('notice','Verbindung unterbrochen: '+e.message);$('start').disabled=true;$('stop').disabled=true;}}
  finally{busy=false;}
}
$('login-form').addEventListener('submit',async e=>{e.preventDefault();password=$('password').value;set('login-error','Verbinde…');
  try{const initial=await api('state');state=initial;$('password').value='';$('login').hidden=true;$('dashboard').hidden=false;set('login-error','');samples=[];render(state);clearInterval(timer);timer=setInterval(refresh,5000);}
  catch(e){password='';set('login-error',e.message);}
});
$('logout').addEventListener('click',()=>{generation++;clearInterval(timer);password='';state=null;samples=[];$('dashboard').hidden=true;$('login').hidden=false;});
async function action(path,data){try{await api(path,'POST',data);await refresh();}catch(e){set('notice',e.message);}}
$('start').onclick=()=>action('start');$('stop').onclick=()=>action('stop');
$('watch-form').addEventListener('submit',e=>{e.preventDefault();const mint=$('mint').value.trim();action('watch',{mint});$('mint').value='';});
$('export').onclick=()=>{
  if(!state)return;
  const blob=new Blob([JSON.stringify({exportedAt:new Date().toISOString(),simulation:true,...state},null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='pump-paper-export.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
