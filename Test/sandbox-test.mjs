import {spawn} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {join,dirname} from 'node:path';
import {tmpdir} from 'node:os';
const root=dirname(dirname(fileURLToPath(import.meta.url)));
const chrome=spawn('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9347','--user-data-dir='+join(tmpdir(),'iv-sandbox-'+Date.now()),pathToFileURL(join(root,'index.html')).href+'?debug=1'],{stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
try {
 let pages;
 for(let i=0;i<60;i++){try{pages=await (await fetch('http://127.0.0.1:9347/json/list')).json(); if(pages.some(p=>p.url.includes('index.html')))break;}catch{} await sleep(200);}
 ws=new WebSocket(pages.find(p=>p.url.includes('index.html')).webSocketDebuggerUrl);
 await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});
 let id=0;const pending=new Map();const errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.method==='Runtime.exceptionThrown')errors.push(m.params);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}};
 const send=(method,params={})=>new Promise(r=>{pending.set(++id,r);ws.send(JSON.stringify({id,method,params}))});
 const evalJS=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails));return r.result?.result?.value};
 await send('Runtime.enable');
 for(let i=0;i<150;i++){if(await evalJS('typeof __IRON_VEIL__ !== "undefined"'))break;await sleep(100);}

 await evalJS("document.getElementById('difficulty-select').value='hard'; document.getElementById('sandbox-btn').click()");
 await sleep(800);
 let snap=await evalJS('__IRON_VEIL__.snapshot()');
 if(snap.mode!=='sandbox'||snap.sandbox.difficulty!=='hard'||snap.enemies<4||snap.towers.length!==7)throw Error('Sandbox startup '+JSON.stringify(snap));
 console.log('Hard sandbox:',snap.enemies,'bots,',snap.towers.length,'towers');
 let goals=[];
 for(let attempt=0;attempt<20;attempt++){
   await sleep(600);
   snap=await evalJS('__IRON_VEIL__.snapshot()');
   goals=snap.enemyList.filter(e=>e.goal&&e.squad!=null).map(e=>Math.round(e.goal.x)+','+Math.round(e.goal.y));
   if(new Set(goals).size>=2)break;
 }
 if(new Set(goals).size<2)throw Error('Squad goals did not diversify '+JSON.stringify({enemies:snap.enemyList,errors}));
 await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Digit3',key:'3'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Digit3',key:'3'});
 await evalJS('__IRON_VEIL__.damageTower(0, 10000)');
 snap=await evalJS('__IRON_VEIL__.snapshot()');
 if(snap.player.weapon!=='shotgun'||snap.towers[0].alive||!snap.sandbox.pickups.some(p=>p.type==='cache'))throw Error('Switch or loot failure');
 await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Escape',key:'Escape'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Escape',key:'Escape'});
 snap=await evalJS('__IRON_VEIL__.snapshot()');if(snap.state!=='paused')throw Error('Pause failed');
 await evalJS("document.getElementById('restart-btn').click()");
 snap=await evalJS('__IRON_VEIL__.snapshot()');if(snap.mode!=='sandbox'||snap.state!=='playing'||!snap.towers[0].alive)throw Error('Restart failed');
 await evalJS('__IRON_VEIL__.damagePlayer(1000)');
 snap=await evalJS('__IRON_VEIL__.snapshot()');if(snap.hp!==100||snap.state!=='playing')throw Error('Redeploy failed');
 await evalJS('__IRON_VEIL__.setPlayer(550, 1250); __IRON_VEIL__.spawnAt("grunt",550,1100)');
 await sleep(5500);
 snap=await evalJS('__IRON_VEIL__.snapshot()');if(!snap.sandbox.pickups.length||snap.enemies<4)throw Error('Drops or bots missing');
 if(!snap.sandbox.shots.bots||!snap.sandbox.shots.towers)throw Error('Bots or towers failed to fire: '+JSON.stringify(snap.sandbox.shots));
 console.log('Firing verified:',snap.sandbox.shots);
 await evalJS('__IRON_VEIL__.setInvincible(true)');
 const key=async(code,key)=>{await send('Input.dispatchKeyEvent',{type:'keyDown',code,key});await send('Input.dispatchKeyEvent',{type:'keyUp',code,key});};
 await key('Tab','Tab');
 snap=await evalJS('__IRON_VEIL__.snapshot()');
 if(snap.state!=='map')throw Error('Map did not open');
 await key('Tab','Tab');
 const missionTypes=new Set();
 for(let round=1;round<=3;round++){
   snap=await evalJS('__IRON_VEIL__.snapshot()');
   const m=snap.sandbox.run.mission;
   missionTypes.add(m.type);
   await evalJS('__IRON_VEIL__.setPlayer('+m.point.x+','+m.point.y+'); __IRON_VEIL__.clearWave()');
   if(m.type==='defense') {
     await evalJS('__IRON_VEIL__.tickMission(12.1)');
   } else if(m.type==='retrieval') {
     await sleep(180);
     await evalJS('__IRON_VEIL__.setPlayer('+m.destination.x+','+m.destination.y+')');
     await sleep(180);
   } else {
     await sleep(180);
     await evalJS('__IRON_VEIL__.setPlayer('+m.destination.x+','+m.destination.y+'); __IRON_VEIL__.setEscortUnit('+m.destination.x+','+m.destination.y+'); __IRON_VEIL__.tickMission(.1)');
   }
   snap=await evalJS('__IRON_VEIL__.snapshot()');
   if(snap.state!=='gear')throw Error('Mission choice missing '+JSON.stringify(snap.sandbox.run));
   await key('Digit1','1');
   snap=await evalJS('__IRON_VEIL__.snapshot()');
   if(snap.sandbox.run.round!==round+1||snap.state!=='playing'||!Object.keys(snap.sandbox.run.gear).length)throw Error('Mission advance failed');
 }
 if(missionTypes.size!==3)throw Error('Mission variety failed');
 const extraction=snap.sandbox.run.extraction;
 await evalJS('__IRON_VEIL__.setPlayer('+extraction.x+','+extraction.y+')');
 await sleep(180);
 snap=await evalJS('__IRON_VEIL__.snapshot()');
 if(snap.state!=='playing'||!snap.sandbox.run.extracting)throw Error('Extraction hold failed');
 await evalJS('__IRON_VEIL__.tickExtraction(8.1)');
 snap=await evalJS('__IRON_VEIL__.snapshot()');
 if(snap.state!=='runend')throw Error('Extraction failed');
 console.log('Map, defense, retrieval, escort, equipment and extraction passed.');
 await evalJS('__IRON_VEIL__.start(); __IRON_VEIL__.setInvincible(true)');
 await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Digit2',key:'2'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Digit2',key:'2'});
 const viewport=await evalJS('({w:innerWidth,h:innerHeight})');
 const start={x:Math.round(viewport.w*.72),y:Math.round(viewport.h*.4)};
 const end={x:Math.round(viewport.w*.24),y:Math.round(viewport.h*.65)};
 const mouseEvent=async (type,point,button,buttons)=>send('Input.dispatchMouseEvent',{type,...point,button,buttons,clickCount:1});
 const angleDelta=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',...start});
 await sleep(220);
 const first=await evalJS('__IRON_VEIL__.snapshot()');
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',...end});
 await sleep(320);
 const free=await evalJS('__IRON_VEIL__.snapshot()');
 if(angleDelta(first.player.aim,free.player.aim)<1)throw Error('Free mouse aim failed');
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',...start});
 await sleep(220);
 const firingStart=await evalJS('__IRON_VEIL__.snapshot()');
 await mouseEvent('mousePressed',start,'left',1);
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',...end,button:'left',buttons:1});
 await sleep(400);
 const held=await evalJS('__IRON_VEIL__.snapshot()');
 if(!held.player.firing||held.player.mag>=free.player.mag||angleDelta(held.player.aim,firingStart.player.aim)<1)
   throw Error('Aim while firing failed '+JSON.stringify({free:free.player,held:held.player}));
 await mouseEvent('mouseReleased',end,'left',0);
 await send('Input.dispatchMouseEvent',{type:'mouseMoved',...start});
 await sleep(250);
 const released=await evalJS('__IRON_VEIL__.snapshot()');
 if(released.player.firing||angleDelta(released.player.aim,held.player.aim)<1)throw Error('Aim after release failed');
 await send('Input.dispatchMouseEvent',{type:'mouseWheel',...start,deltaX:0,deltaY:120});
 await sleep(150);
 const state=await evalJS('__IRON_VEIL__.snapshot()');
 if(state.player.weapon!=='shotgun')throw Error('Wheel switch failed: '+state.player.weapon);
 await evalJS('__IRON_VEIL__.startSandbox(); __IRON_VEIL__.setInvincible(true)');
 await send('Input.dispatchKeyEvent',{type:'keyDown',code:'Digit3',key:'3'});
 await send('Input.dispatchKeyEvent',{type:'keyUp',code:'Digit3',key:'3'});
 await sleep(350);
 // Region effects are positional and persist outside the fire region briefly.
 for (const [x,y,name] of [[500,500,'Ashfall'],[1800,1260,'Ground Zero'],[2750,550,'Frostgrave'],[500,2100,'Dune'],[3100,2150,'Ironspine']]) {
   await evalJS('__IRON_VEIL__.setPlayer('+x+','+y+')');
   await sleep(180);
   const region=(await evalJS('__IRON_VEIL__.snapshot()')).sandbox.run;
   if(region.region!==name)throw Error('Region mismatch: '+JSON.stringify(region));

   if(name==='Ironspine' && region.rocks<10)throw Error('Mountain obstacles missing');
 }
 await evalJS('__IRON_VEIL__.setAmmo(1,5); __IRON_VEIL__.fire()');
 const reloading=await evalJS('__IRON_VEIL__.snapshot()');
 if(reloading.player.weapon!=='shotgun')throw Error('Empty magazine with reserve switched guns');
 await evalJS('__IRON_VEIL__.setAmmo(1,0); __IRON_VEIL__.fire()');
 const empty=await evalJS('__IRON_VEIL__.snapshot()');
 if(empty.player.weapon!=='pistol')throw Error('Depleted weapon did not switch to first available weapon');
 await evalJS("(()=>{const s=document.querySelectorAll('#loadout-selectors select');s[1].value='echo';s[1].dispatchEvent(new Event('change'));s[2].value='comet';s[2].dispatchEvent(new Event('change'));})()");
 await evalJS('__IRON_VEIL__.startSandbox(); __IRON_VEIL__.setInvincible(true)');
 await key('Digit2','2');
 if((await evalJS('__IRON_VEIL__.snapshot()')).player.weapon!=='echo')throw Error('Echo missing');
 await key('Digit3','3');
 if((await evalJS('__IRON_VEIL__.snapshot()')).player.weapon!=='comet')throw Error('Comet missing');
 const visibleSlots=await evalJS("Array.from(document.querySelectorAll('.weapon-slots .slot')).map(e=>e.dataset.weapon)");
 if(JSON.stringify(visibleSlots)!==JSON.stringify(['pistol','echo','comet']))throw Error('HUD loadout mismatch '+JSON.stringify(visibleSlots));
 await evalJS('__IRON_VEIL__.damageTower(6, 100000)');
 if((await evalJS('__IRON_VEIL__.snapshot()')).towers[6].alive)throw Error('Boss did not fall');
 const before=(await evalJS('__IRON_VEIL__.career()')).kills;
 await evalJS('__IRON_VEIL__.spawnAt("grunt",3100,2200); __IRON_VEIL__.defeatLastBot()');
 if((await evalJS('__IRON_VEIL__.career()')).kills!==before+1)throw Error('Career kill not recorded');
 await evalJS('__IRON_VEIL__.finishSandbox()');
 await evalJS("document.querySelector('#run-actions button').click()");
 if(!(await evalJS('__IRON_VEIL__.career()')).supply)throw Error('Crate reward missing');
 console.log('All five regions, mountain obstacles, loadout and automatic weapon switch passed.');
 console.log('Free mouse aim, held fire and wheel switching passed.');
 console.log('Weapon switch, loot, pause, restart, redeploy and spawning passed. Exceptions:',errors.length);
 if(errors.length)process.exitCode=1;
} finally {ws?.close();chrome.kill()}
