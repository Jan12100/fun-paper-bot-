import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { timingSafeEqual } from 'node:crypto';
import { Engine } from './engine.js';
import { Market,validMint } from './market.js';

const password=process.env.DASHBOARD_PASSWORD;
if(!password||password.length<12)throw new Error('DASHBOARD_PASSWORD muss mindestens 12 Zeichen enthalten.');
const engine=new Engine(), market=new Market(engine);
const files=new Map([['/',['index.html','text/html']],['/app.js',['app.js','text/javascript']],['/style.css',['style.css','text/css']]]);
const assets=new Map(await Promise.all([...files].map(async ([url,[name,type]])=>[url,{data:await readFile(new URL('./'+name,import.meta.url)),type}])));
function authenticated(req) {
  const expected=Buffer.from('Bearer '+password), given=Buffer.from(req.headers.authorization||'');
  return expected.length===given.length&&timingSafeEqual(expected,given);
}
function send(res,code,body) {res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(body));}
async function body(req) {
  let chunks='',size=0;
  for await (const chunk of req) {size+=chunk.length;if(size>2048)throw Error('Anfrage zu groß');chunks+=chunk;}
  return JSON.parse(chunks||'{}');
}
const server=http.createServer(async (req,res)=>{
  res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  try {
    const path=new URL(req.url,'http://localhost').pathname;
    if(req.method==='GET'&&path==='/health')return send(res,200,{ok:true});
    const asset=assets.get(path);
    if(req.method==='GET'&&asset){res.writeHead(200,{'Content-Type':asset.type+'; charset=utf-8'});return res.end(asset.data);}
    if(!path.startsWith('/api/'))return send(res,404,{error:'Nicht gefunden'});
    if(!authenticated(req))return send(res,401,{error:'Dashboard-Passwort falsch oder fehlt.'});
    if(req.method==='GET'&&path==='/api/state'){engine.roll(Date.now());return send(res,200,{...engine.state(),market:market.state()});}
    if(req.method==='POST'&&path==='/api/start'){if(!engine.start())return send(res,409,{error:'Tages-Risikostopp aktiv. Warte auf den nächsten UTC-Tag.'});return send(res,200,{ok:true});}
    if(req.method==='POST'&&path==='/api/stop'){engine.stop();return send(res,200,{ok:true});}
    if(req.method==='POST'&&path==='/api/watch'){
      const {mint}=await body(req);
      if(!validMint(mint)||!market.add(mint,false))return send(res,400,{error:'Ungültige Adresse oder Liste voll.'});
      return send(res,200,{ok:true});
    }
    return send(res,404,{error:'Nicht gefunden'});
  } catch {if(!res.headersSent)send(res,400,{error:'Anfrage konnte nicht verarbeitet werden.'});}
});
server.requestTimeout=15000;
server.listen(Number(process.env.PORT||3000),'0.0.0.0',()=>{console.log('Paper-Bot bereit. Keine Wallet, keine echten Trades.');if(process.env.TEST_OFFLINE!=='1')market.start();});
process.on('SIGTERM',()=>{market.stop();server.close(()=>process.exit(0));});
