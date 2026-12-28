import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9348','--user-data-dir='+join(tmpdir(),'iv-sandbox-'+Date.now()),pathToFileURL(join(root,'index.html')).href+'?debug=1'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try {
 let pages;
 for(let i=0;i<60;i++){try{pages=await (await fetch('http://127.0.0.1:9348/json/list')).json(); if(pages.some(p=>p.url.includes('index.html')))break;}catch{} await sleep(200);}
 ws=new WebSocket(pages.find(p=>p.url.includes('index.html')).webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let id=0;const pending=new Map();const errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
 const send=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
 const evalJS=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value};

 await send('Runtime.enable');
 for(let i=0;i<100;i++){if(await evalJS('typeof __IRON_VEIL__ !== "undefined"'))break;await sleep(100);}

 await evalJS('__IRON_VEIL__.startSandbox(); __IRON_VEIL__.clearWave();');
 const collect=async type=>{
   await evalJS('(()=>{const p=__IRON_VEIL__.snapshot().player; __IRON_VEIL__.spawnSandboxPower('+JSON.stringify(type)+',p.x,p.y)})()');
   await sleep(450);
 };
 await collect('shield');
 let snap=await evalJS('__IRON_VEIL__.snapshot()');
 let powers=await evalJS('__IRON_VEIL__.sandboxPowerState()');
 if(snap.sandbox.buffs.shield<=0||powers.shieldPoints<=0)throw Error('Shield pickup failed');
 await evalJS('__IRON_VEIL__.damagePlayer(20)');
 let after=await evalJS('__IRON_VEIL__.snapshot()');
 if(after.hp<=snap.hp-20)throw Error('Shield did not absorb damage');
 console.log('Shield pickup and absorption passed');
 await collect('support');
 powers=await evalJS('__IRON_VEIL__.sandboxPowerState()');
 if(powers.drones!==2)throw Error('Support drones missing');
 await evalJS('(()=>{const p=__IRON_VEIL__.snapshot().player; __IRON_VEIL__.spawnAt("brute",p.x+100,p.y-40)})()');
 const initialBrute=(await evalJS('__IRON_VEIL__.snapshot()')).enemyList.find(e=>e.type==='brute').hp;
 await sleep(1800);
 snap=await evalJS('__IRON_VEIL__.snapshot()');
 const brute=snap.enemyList.find(e=>e.type==='brute');
 if(brute && brute.hp>=initialBrute)throw Error('Drones did not assist');
 console.log('Support drones passed');
 await collect('laser');
 snap=await evalJS('__IRON_VEIL__.snapshot()');
 if(snap.sandbox.buffs.laser<=0)throw Error('Laser pickup failed');
 await evalJS('__IRON_VEIL__.setMouseWorld(900,900)');
 await sleep(300);
 await evalJS('__IRON_VEIL__.fire()');
 powers=await evalJS('__IRON_VEIL__.sandboxPowerState()');
 if(!powers.effects.includes('#ff72df'))throw Error('Laser beam missing');
 await collect('burst');
 powers=await evalJS('__IRON_VEIL__.sandboxPowerState()');
 if(!powers.effects.includes('burst'))throw Error('Bomb warning missing');
 await sleep(2400);
 powers=await evalJS('__IRON_VEIL__.sandboxPowerState()');
 if(powers.effects.includes('burst'))throw Error('Bomb did not resolve');
 console.log('Laser and delayed bomb pickup passed; exceptions:',errors.length);
 if(errors.length)process.exitCode=1;
} catch(e){console.error(e);process.exitCode=1} finally {ws?.close();chrome.kill()}
