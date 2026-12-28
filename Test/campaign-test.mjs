import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9351','--user-data-dir='+join(tmpdir(),'iv-campaign-'+Date.now()),pathToFileURL(join(root,'index.html')).href+'?debug=1'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try {
 let pages;
 for(let i=0;i<60;i++){try{pages=await (await fetch('http://127.0.0.1:9351/json/list')).json(); if(pages.some(p=>p.url.includes('index.html')))break;}catch{} await sleep(200);}
 ws=new WebSocket(pages.find(p=>p.url.includes('index.html')).webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let id=0;const pending=new Map();const errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
 const send=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
 const evalJS=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value};

 await send('Runtime.enable');
 for(let i=0;i<150;i++){if(await evalJS('typeof __IRON_VEIL__ !== "undefined"'))break;await sleep(100);}
 await evalJS('__IRON_VEIL__.start(); __IRON_VEIL__.setInvincible(true)');
 const get=()=>evalJS('__IRON_VEIL__.campaign()');
 const slots=await evalJS("Array.from(document.querySelectorAll('.weapon-slots .slot')).map(e=>({key:e.dataset.weapon,visible:getComputedStyle(e).display!=='none'}))");
 if(slots.length!==3||slots.some(s=>!s.visible)||new Set(slots.map(s=>s.key)).size!==3)throw Error('Invalid visible slots '+JSON.stringify(slots));
 await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Digit4',key:'4'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Digit4',key:'4'});
 if((await evalJS('__IRON_VEIL__.snapshot()')).player.weapon!==slots[0].key)throw Error('Unequipped slot selected');
 await evalJS('__IRON_VEIL__.setAmmo(1,Infinity); __IRON_VEIL__.fire()');
 let fired=await evalJS('__IRON_VEIL__.snapshot()');
 if(fired.player.weapon!==slots[0].key)throw Error('Infinite reserve switched guns');
 await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Digit2',key:'2'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Digit2',key:'2'});
 await sleep(250);
 await evalJS('__IRON_VEIL__.setAmmo(1,5); __IRON_VEIL__.fire()');
 fired=await evalJS('__IRON_VEIL__.snapshot()');
 if(fired.player.weapon!==slots[1].key)throw Error('Reserve ammo switched guns');
 await sleep(250);
 await evalJS('__IRON_VEIL__.setAmmo(1,0); __IRON_VEIL__.fire()');
 fired=await evalJS('__IRON_VEIL__.snapshot()');
 if(fired.player.weapon!==slots[2].key)throw Error('Total zero did not switch guns');
 await evalJS('__IRON_VEIL__.start(); __IRON_VEIL__.setInvincible(true)');
 const initial=await get();
 if(initial.region!=='Frostgrave'||initial.loadout.length!==3)throw Error('Initial campaign '+JSON.stringify(initial));
 for(let stage=0;stage<5;stage++){
   let state=await get();
   if(state.stage!==stage)throw Error('Stage mismatch '+JSON.stringify(state));
   if(stage===2){
     await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Digit2',key:'2'});
     await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Digit2',key:'2'});
     await evalJS('__IRON_VEIL__.tickTerrain(4.2)');
     if(!(await get()).jammed)throw Error('Ashfall did not lock switching');
     await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Digit3',key:'3'});
     await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Digit3',key:'3'});
     if((await evalJS('__IRON_VEIL__.snapshot()')).player.weapon!==slots[1].key)throw Error('Heat lock allowed manual switching');
     await sleep(250);
     await evalJS('__IRON_VEIL__.setAmmo(2,5); __IRON_VEIL__.fire()');
     let shot=await evalJS('__IRON_VEIL__.snapshot()');
     if(shot.player.weapon!==slots[1].key || shot.player.mag!==1)throw Error('Heat lock blocked firing');
     await sleep(250);
     await evalJS('__IRON_VEIL__.fire()');
     shot=await evalJS('__IRON_VEIL__.snapshot()');
     if(shot.player.weapon!==slots[0].key)throw Error('Empty magazine did not return to default');
   }
   if(stage===0){
     const relay=state.mission.points[0];
     await evalJS('__IRON_VEIL__.setPlayer('+relay.x+','+relay.y+'); __IRON_VEIL__.tickCampaign(.1)');
     if((await get()).mission.phase!=='defend')throw Error('Relay did not activate');
     await evalJS('__IRON_VEIL__.tickCampaign(3.1)');
     if(!(await get()).mission.eventTriggered)throw Error('Skyfall did not trigger');
     await evalJS('__IRON_VEIL__.tickCampaign(5)');
     if((await get()).mission.phase!=='towers')throw Error('Defense did not finish');
   }
   for(let t=0;t<3;t++)await evalJS('__IRON_VEIL__.damageTower('+t+',100000)');
   await evalJS('__IRON_VEIL__.tickCampaign(0)');
   state=await get();
   if(!state.mission.ready)throw Error('Relay not ready');
   if(stage===0){
     if(state.mission.phase!=='extract')throw Error('Extraction not started');
     const exit=state.mission.points[1];
     await evalJS('__IRON_VEIL__.setPlayer('+exit.x+','+exit.y+'); __IRON_VEIL__.tickCampaign(4.1)');
     continue;
   }
   const visits=[1,3].includes(stage)?2:1;
   for(let j=0;j<visits;j++){
     const p=state.mission.points[j];
     await evalJS('__IRON_VEIL__.setPlayer('+p.x+','+p.y+'); __IRON_VEIL__.tickCampaign(10)');
   }
 }
 const end=await evalJS('__IRON_VEIL__.snapshot()');
 if(end.end?.type!=='victory')throw Error('Campaign did not finish '+JSON.stringify(end.end));
 if(errors.length)throw Error(JSON.stringify(errors));
 console.log('Five finite missions, region progression, heat jam and final victory passed.');
} finally {ws?.close();chrome.kill()}
