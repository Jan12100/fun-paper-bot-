const SOL='So11111111111111111111111111111111111111112';
export const validMint=s=>typeof s==='string'&&/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
const numeric=x=>x===null||x===undefined||x===''?NaN:Number(x);
export function parsePair(p,mint,now) {
  if(p.chainId!=='solana'||p.baseToken?.address!==mint||p.quoteToken?.address!==SOL||!p.pairAddress)return null;
  const price=numeric(p.priceNative), liquidity=numeric(p.liquidity?.usd), volume=numeric(p.volume?.m5),
    buys=numeric(p.txns?.m5?.buys), sells=numeric(p.txns?.m5?.sells), change=numeric(p.priceChange?.m5), age=now-numeric(p.pairCreatedAt);
  if(![price,liquidity,volume,buys,sells,change,age].every(Number.isFinite)||price<=0||liquidity<0||volume<0||buys<0||sells<0||age<0)return null;
  return {mint,pair:p.pairAddress,symbol:String(p.baseToken.symbol||mint.slice(0,6)).slice(0,24),price,liquidity,volume,buys,sells,change,age,time:now};
}
export class Market {
  constructor(engine) {
    this.engine=engine; this.items=new Map(); this.status='Warte auf Daten'; this.discovery='Verbinde'; this.lastPoll=0; this.busy=false; this.ws=null; this.stopFlag=false;
  }
  add(mint,verified=false,symbol='') {
    if(!validMint(mint))return false;
    const old=this.items.get(mint);
    if(old){old.verified ||= verified; return true;}
    if(this.items.size>=30) {
      const removable=[...this.items.values()].filter(x=>!this.engine.positions.has(x.mint)&&!x.manual);
      // Keep newly migrated or actively quoted assets ahead of transient launches.
      removable.sort((a,b)=>a.priority-b.priority||a.created-b.created);
      if(!removable.length)return false;
      this.items.delete(removable[0].mint);
    }
    this.items.set(mint,{mint,symbol:String(symbol||mint.slice(0,6)).slice(0,24),verified,created:Date.now(),priority:0,manual:!verified,quote:null,samples:[]});
    return true;
  }
  connect() {
    if(this.stopFlag)return;
    try {
      const ws=new WebSocket('wss://pumpportal.fun/api/data'); this.ws=ws;
      ws.addEventListener('open',()=>{this.discovery='Verbunden';ws.send(JSON.stringify({method:'subscribeNewToken'}));ws.send(JSON.stringify({method:'subscribeMigration'}));});
      ws.addEventListener('message',e=>{
        try {
          const d=JSON.parse(e.data);
          if(!validMint(d.mint))return;
          if(d.txType==='create'||d.txType==='migration'||d.txType==='migrate'||d.pool==='pump-amm') {
            this.add(d.mint,true,d.symbol);
            const item=this.items.get(d.mint);
            if(item && d.txType!=='create')item.priority=2;
          }
        } catch {}
      });
      ws.addEventListener('error',()=>{this.discovery='Verbindungsfehler';});
      ws.addEventListener('close',()=>{this.discovery='Getrennt; neuer Versuch';if(!this.stopFlag)setTimeout(()=>this.connect(),15000).unref();});
    } catch {this.discovery='Nicht verfügbar';if(!this.stopFlag)setTimeout(()=>this.connect(),15000).unref();}
  }
  async poll() {
    if(this.busy||!this.items.size)return;
    this.busy=true;
    try {
      const mints=[...this.items.keys()];
      const response=await fetch('https://api.dexscreener.com/tokens/v1/solana/'+mints.join(','),{signal:AbortSignal.timeout(10000),headers:{accept:'application/json'}});
      if(!response.ok)throw Error('HTTP '+response.status);
      const data=await response.json(); if(!Array.isArray(data))throw Error('Ungültige Antwort');
      const now=Date.now(), quotes=[];
      for(const mint of mints) {
        const item=this.items.get(mint);if(!item)continue;
        const held=this.engine.positions.get(mint);
        const candidates=data.map(p=>parsePair(p,mint,now)).filter(Boolean).filter(p=>!held||p.pair===held.pair).sort((a,b)=>b.liquidity-a.liquidity);
        const q=candidates[0];if(!q)continue;
        if(item.samples.at(-1)?.pair!==q.pair)item.samples=[];
        item.samples.push(q); item.samples=item.samples.filter(p=>now-p.time<=120000).slice(-4);
        const first=item.samples[0];
        Object.assign(q,{verified:item.verified,samples:item.samples.length,trend:q.price/first.price-1,liquidityTrend:first.liquidity>0?q.liquidity/first.liquidity-1:-1});
        item.quote=q;item.symbol=q.symbol;item.priority=Math.max(item.priority,1);quotes.push(q);
      }
      this.lastPoll=now; this.status=quotes.length?'Kursdaten empfangen':'Keine passenden SOL-Handelspaare';
      this.engine.update(quotes,now);
    } catch(e) {this.status='Datenfehler – keine neuen Trades';this.engine.roll(Date.now());}
    finally {this.busy=false;}
  }
  state() {return {status:this.status,discovery:this.discovery,lastPoll:this.lastPoll,tokens:[...this.items.values()].map(({mint,symbol,verified,quote})=>({mint,symbol,verified,quote})).sort((a,b)=>(b.quote?.liquidity||0)-(a.quote?.liquidity||0))};}
  start(){this.connect();this.timer=setInterval(()=>this.poll(),20000);this.poll();}
  stop(){this.stopFlag=true;clearInterval(this.timer);this.ws?.close();}
}
