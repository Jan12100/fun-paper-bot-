export const RULES = Object.freeze({
  initial: 1, positionCap: .02, risk: .005, dailyLimit: .02,
  maxPositions: 2, stop: .10, target: .20, fee: .01, slip: .01,
  minLiquidity: 20000, minVolume: 3000, minTrades: 20,
  maxAge: 45000, maxHold: 30*60*1000
});
const dayOf = (now) => new Date(now).toISOString().slice(0,10);
export class Engine {
  constructor(now=Date.now()) {
    this.cash=RULES.initial; this.positions=new Map(); this.history=[]; this.seen=new Set();
    this.running=false; this.halted=false; this.day=dayOf(now); this.dayStart=RULES.initial;
    this.logs=[]; this.lossStreak=0; this.totalTrades=0; this.realized=0;
  }
  log(message,now=Date.now()) { this.logs.unshift({time:now,message}); this.logs.length=Math.min(this.logs.length,60); }
  proceeds(p,price) { return p.qty*price*(1-RULES.slip)*(1-RULES.fee); }
  equity() { return this.cash+[...this.positions.values()].reduce((s,p)=>s+this.proceeds(p,p.price),0); }
  roll(now) {
    if(dayOf(now)!==this.day) {
      this.day=dayOf(now); this.dayStart=this.equity(); this.halted=false; this.lossStreak=0;
      this.running=false; this.log('Neuer UTC-Tag: Bot pausiert. Start manuell möglich.',now);
    }
  }
  guard(now) {
    if(this.equity()<=this.dayStart*(1-RULES.dailyLimit)||this.lossStreak>=3) {
      if(!this.halted) this.log('Risikostopp: Tagesverlustgrenze oder drei Verlusttrades erreicht.',now);
      this.halted=true; this.running=false;
    }
  }
  start(now=Date.now()) { this.roll(now); this.guard(now); if(this.halted)return false; this.running=true; this.log('Automatische Paper-Einstiege aktiviert.',now); return true; }
  stop(now=Date.now()) { this.running=false; this.log('Neue Einstiege pausiert; offene Positionen werden weiter überwacht.',now); }
  close(mint,reason,now) {
    const p=this.positions.get(mint); if(!p)return;
    const value=this.proceeds(p,p.price), pnl=value-p.stake;
    this.cash+=value; this.positions.delete(mint);
    this.totalTrades++; this.realized+=pnl; this.lossStreak=pnl<0?this.lossStreak+1:0;
    this.history.unshift({...p,exit:p.price,closedAt:now,pnl,reason});
    this.history.length=Math.min(this.history.length,300);
    this.log('Verkauf (simuliert): '+p.symbol+' · '+reason,now);
    this.guard(now);
  }
  update(quotes, now=Date.now()) {
    this.roll(now);
    const fresh=quotes.filter(q=>Number.isFinite(q.price)&&q.price>0&&Number.isFinite(q.time)&&now-q.time>=0&&now-q.time<=RULES.maxAge);
    for(const q of fresh) {
      const p=this.positions.get(q.mint);
      if(!p||p.pair!==q.pair)continue;
      p.price=q.price; p.lastQuote=q.time;
      const change=this.proceeds(p,p.price)/p.stake-1;
      if(change<=-RULES.stop)this.close(q.mint,'Stop-Loss',now);
      else if(change>=RULES.target)this.close(q.mint,'Take-Profit',now);
      else if(now-p.openedAt>=RULES.maxHold)this.close(q.mint,'Zeitlimit',now);
    }
    this.guard(now);
    if(!this.running||this.halted||[...this.positions.values()].some(p=>now-p.lastQuote>RULES.maxAge))return;
    for(const q of fresh) {
      if(this.positions.size>=RULES.maxPositions||this.halted||!this.running)break;
      if(this.seen.has(q.mint)||this.positions.has(q.mint)||!this.signal(q,now))continue;
      const eq=this.equity(), stake=Math.min(this.cash,eq*RULES.positionCap,eq*RULES.risk/(RULES.stop+2*(RULES.fee+RULES.slip)));
      if(stake<=0.00001)continue;
      const qty=stake*(1-RULES.fee)/(q.price*(1+RULES.slip));
      const p={mint:q.mint,pair:q.pair,symbol:q.symbol,stake,qty,entry:q.price,price:q.price,openedAt:now,lastQuote:q.time};
      this.cash-=stake; this.positions.set(q.mint,p); this.seen.add(q.mint);
      this.log('Kauf (simuliert): '+q.symbol,now); this.guard(now);
    }
  }
  signal(q,now) {
    const trades=q.buys+q.sells;
    return q.verified && q.liquidity>=RULES.minLiquidity && q.volume>=RULES.minVolume &&
      trades>=RULES.minTrades && q.sells>=5 && q.buys/trades>=.55 && q.buys/trades<=.8 &&
      q.change>=1 && q.change<=8 && q.age>=15*60*1000 && q.age<=7*86400000 &&
      q.samples>=3 && q.trend>0 && q.trend<=.08 && q.liquidityTrend>=-.10;
  }
  state(now=Date.now()) {
    return {running:this.running,halted:this.halted,cash:this.cash,equity:this.equity(),daily:this.equity()-this.dayStart,
      realized:this.realized,totalTrades:this.totalTrades,lossStreak:this.lossStreak,day:this.day,
      positions:[...this.positions.values()].map(p=>({...p,pnl:this.proceeds(p,p.price)-p.stake,stale:now-p.lastQuote>RULES.maxAge})),
      history:this.history,logs:this.logs,rules:RULES};
  }
}
