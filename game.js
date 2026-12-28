(() => {

  "use strict";



  // =========================================================================

  // Utilities

  // =========================================================================



  const TAU = Math.PI * 2;

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  const lerp = (a, b, t) => a + (b - a) * t;

  const rand = (min, max) => min + Math.random() * (max - min);

  const randInt = (min, max) => Math.floor(rand(min, max + 1));

  const distance = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

  const padNumber = (value, length = 2) => String(Math.max(0, Math.floor(value))).padStart(length, "0");

  const scoreText = (value) => String(Math.max(0, Math.floor(value))).padStart(6, "0");



  function angleDiff(target, current) {

    let diff = (target - current + Math.PI) % TAU;

    if (diff < 0) diff += TAU;

    return diff - Math.PI;

  }



  function turnToward(current, target, maxStep) {

    const diff = angleDiff(target, current);

    if (Math.abs(diff) <= maxStep) return target;

    return current + Math.sign(diff) * maxStep;

  }



  function mulberry32(seed) {

    let a = seed >>> 0;

    return function random() {

      a |= 0;

      a = (a + 0x6d2b79f5) | 0;

      let t = Math.imul(a ^ (a >>> 15), 1 | a);

      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;

      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;

    };

  }



  function roundRectPath(context, x, y, width, height, radius) {

    const r = Math.min(radius, Math.abs(width) / 2, Math.abs(height) / 2);

    context.beginPath();

    context.moveTo(x + r, y);

    context.arcTo(x + width, y, x + width, y + height, r);

    context.arcTo(x + width, y + height, x, y + height, r);

    context.arcTo(x, y + height, x, y, r);

    context.arcTo(x, y, x + width, y, r);

    context.closePath();

  }



  function formatTime(seconds) {

    const total = Math.max(0, Math.floor(seconds));

    return `${padNumber(Math.floor(total / 60))}:${padNumber(total % 60)}`;

  }



  function hexToRgba(hex, alpha) {

    const value = parseInt(hex.slice(1), 16);

    const r = (value >> 16) & 255;

    const g = (value >> 8) & 255;

    const b = value & 255;

    return `rgba(${r}, ${g}, ${b}, ${alpha})`;

  }



  function safeStorageGet(key, fallback) {

    try {

      const value = window.localStorage.getItem(key);

      return value === null ? fallback : value;

    } catch (error) {

      return fallback;

    }

  }



  function safeStorageSet(key, value) {

    try {

      window.localStorage.setItem(key, value);

    } catch (error) {

      // Local storage is optional for the game.

    }

  }



  // =========================================================================

  // Constants and level data

  // =========================================================================



  const WORLD = { w: 3600, h: 2500, pad: 30 };

  const NAV_CELL = 60;

  const NAV_RADIUS = 24;

  const SPAWN = { x: 1800, y: 1260 };

  const PLAYER_MAX_HP = 100;

  const TOWER_MAX_HP = 480;

  const BEST_KEY = "iron-veil-best-v1";

  const RANK_KEY = "assault-protocol-rank-v1";
  const RANKS = [
    {kills:0,name:"Recruit"}, {kills:15,name:"Enforcer"}, {kills:50,name:"Vanguard"},
    {kills:120,name:"Commander"}, {kills:250,name:"Overlord"}, {kills:500,name:"Protocol Zero"}
  ];
  let career = {kills:0, crates:0, supply:null};
  try {
    const saved = JSON.parse(safeStorageGet(RANK_KEY, "{}"));
    career.kills = Math.max(0, Number(saved.kills)||0);
    career.crates = Math.max(0, Number(saved.crates)||0);
    career.supply = ["shield","rapid","ammo"].includes(saved.supply) ? saved.supply : null;
  } catch (error) {}
  function saveCareer() { safeStorageSet(RANK_KEY, JSON.stringify(career)); }
  function currentRank() {
    let level=0;
    for(let i=0;i<RANKS.length;i++) if(career.kills>=RANKS[i].kills) level=i;
    return { ...RANKS[level], level, next:RANKS[level+1]?.kills };
  }
  function rankBadge(level) {
    const bars=Array.from({length:Math.min(level+1,5)},(_,i)=>
      '<path d="M8 '+(10+i*3)+'l8 4 8-4"/>').join("");
    return '<svg class="rank-badge" viewBox="0 0 32 32" aria-hidden="true"><path class="rank-outline" d="M16 1 29 6 27 22 16 31 5 22 3 6Z"/><g fill="none" stroke="currentColor" stroke-width="1.6">'+bars+'</g></svg>';
  }
  function refreshCareer() {
    const rank=currentRank(), el=document.getElementById("career-summary");
    if(el) el.innerHTML=rankBadge(rank.level)+"<span>"+rank.name+" · "+career.kills+" kills</span>";
  }

  const MUTE_KEY = "iron-veil-muted-v1";
  const VOLUME_KEY = "assault-protocol-volume-v1";



  const WEAPONS = {

    pistol: {

      key: "pistol",

      name: "M9 SIDEARM",

      tag: "RAPID",

      magSize: 12,

      startMag: 12,

      startReserve: Infinity,

      rpm: 430,

      damage: 18,

      spread: 0.024,

      pellets: 1,

      speed: 1680,

      reload: 1.05,

      shake: 2.4,

      bulletRadius: 2.1,

      color: "#ffffff",

      sound: "pistol",

    },

    smg: {

      key: "smg",

      name: "VX-9 SMG",

      tag: "AUTO",

      magSize: 32,

      startMag: 32,

      startReserve: 160,

      rpm: 800,

      damage: 10.5,

      spread: 0.065,

      pellets: 1,

      speed: 1580,

      reload: 1.5,

      shake: 1.7,

      bulletRadius: 1.8,

      color: "#ffe18a",

      sound: "smg",

    },

    shotgun: {

      key: "shotgun",

      name: "BR-12 BREACHER",

      tag: "HEAVY",

      magSize: 6,

      startMag: 6,

      startReserve: 36,

      rpm: 92,

      damage: 10,

      spread: 0.2,

      pellets: 8,

      speed: 1380,

      reload: 2.05,

      shake: 6.6,

      bulletRadius: 2.3,

      color: "#ffb45e",

      sound: "shotgun",

    },

  };



  // Fictional loadout variants with distinct arcade firing patterns.

  Object.assign(WEAPONS, {

    prism: {

      key: "prism", name: "PRISM ARRAY", tag: "SPREAD", magSize: 18, startMag: 18,

      startReserve: 108, rpm: 240, damage: 8, spread: 0.11, pellets: 3,

      speed: 1450, reload: 1.55, shake: 2.8, bulletRadius: 2.2,

      color: "#c6a1ff", sound: "smg",

    },

    nova: {

      key: "nova", name: "NOVA PULSE", tag: "IMPACT", magSize: 5, startMag: 5,

      startReserve: 30, rpm: 105, damage: 65, spread: 0.018, pellets: 1,

      speed: 900, reload: 2.1, shake: 7, bulletRadius: 6,

      color: "#ff83bf", sound: "shotgun",

    },

    arc: {

      key: "arc", name: "ARC STREAM", tag: "PRECISION", magSize: 24, startMag: 24,

      startReserve: 144, rpm: 510, damage: 15, spread: 0.012, pellets: 1,

      speed: 1900, reload: 1.65, shake: 1.5, bulletRadius: 2.5,

      color: "#80d9ff", sound: "pistol",

    },

  });

  Object.assign(WEAPONS, {
    echo: { key: "echo", name: "ECHO FAN", tag: "WIDE", magSize: 10, startMag: 10,
      startReserve: 70, rpm: 165, damage: 9, spread: .23, pellets: 6, speed: 1350,
      reload: 1.8, shake: 4, bulletRadius: 2.1, color: "#86e4ff", sound: "shotgun" },
    comet: { key: "comet", name: "COMET BURST", tag: "HEAVY AUTO", magSize: 20, startMag: 20,
      startReserve: 120, rpm: 330, damage: 23, spread: .04, pellets: 1, speed: 1250,
      reload: 2.0, shake: 3.5, bulletRadius: 3.5, color: "#ff9073", sound: "smg" }
  });

  // Guns with their own behaviour: blast, pierce and wall bounce.
  Object.assign(WEAPONS, {
    rocket: { key: "rocket", name: "HAVOC ROCKET", tag: "BLAST", magSize: 3, startMag: 3,
      startReserve: 18, rpm: 55, damage: 30, spread: .015, pellets: 1, speed: 760,
      reload: 2.4, shake: 8, bulletRadius: 6, color: "#ff5a3c", sound: "shotgun",
      splashRadius: 130, splashDamage: 100 },
    rail: { key: "rail", name: "LANCE RAIL", tag: "PIERCE", magSize: 4, startMag: 4,
      startReserve: 24, rpm: 50, damage: 120, spread: .004, pellets: 1, speed: 3000,
      reload: 2.2, shake: 6, bulletRadius: 3.2, color: "#7ff6ff", sound: "pistol", pierce: 4 },
    ricochet: { key: "ricochet", name: "RICOCHET RIFLE", tag: "BOUNCE", magSize: 24, startMag: 24,
      startReserve: 144, rpm: 360, damage: 16, spread: .03, pellets: 1, speed: 1400,
      reload: 1.7, shake: 2, bulletRadius: 2.6, color: "#a6ff5c", sound: "smg", bounces: 3 }
  });

  const WEAPON_ORDER = ["pistol", "smg", "shotgun", "prism", "nova", "arc", "echo", "comet", "rocket", "rail", "ricochet"];



  const LOADOUT_KEY = "assault-protocol-loadout-v1";
  let loadout = ["pistol","smg","shotgun"];
  try {
    const saved=JSON.parse(safeStorageGet(LOADOUT_KEY,"null"));
    if(Array.isArray(saved) && saved.length===3 && new Set(saved).size===3 && saved.every(k=>WEAPONS[k])) loadout=saved;
  } catch(error) {}
  const CAMPAIGN_STAGES = [
    {region:1,objective:"hold",seconds:3,name:"Frost Relay"},
    {region:2,objective:"visit",name:"Sand Relay"},
    {region:0,objective:"hold",seconds:5,name:"Ember Relay"},
    {region:3,objective:"visit",name:"Summit Relay"},
    {region:4,objective:"hold",seconds:8,name:"Citadel Relay"}
  ];
  let campaignStage=0, campaignMission=null, campaignDifficulty="normal", regionHeat=0, regionJammed=false;
  function currentTerrain() {
    if(G.mode==="sandbox") return sandboxRegion(player.x,player.y);
    if(G.mode==="campaign") {
      const index=CAMPAIGN_STAGES[campaignStage].region;
      return index===4 ? CENTRAL_REGION : SANDBOX_REGIONS[index];
    }
    return null;
  }
  function updateLoadoutUI() {
    const slots=Array.from(document.querySelectorAll(".weapon-slots .slot"));
    const labels={pistol:"M9",smg:"VX-9",shotgun:"BR-12",prism:"PRISM",nova:"NOVA",arc:"ARC",echo:"ECHO",comet:"COMET",rocket:"ROCKET",rail:"RAIL",ricochet:"RICO"};
    slots.forEach((el,index)=>{
      const key=loadout[index], def=WEAPONS[key];
      el.dataset.weapon=key;
      el.classList.remove("is-hidden");
      el.querySelector("kbd").textContent=String(index+1);
      el.querySelector("span").textContent=labels[key] || key.toUpperCase();
      el.querySelector("small").textContent=def.startReserve===Infinity?"∞":String(def.startReserve);
      el.setAttribute("aria-label","Select "+def.name);
    });
  }
  function bindLoadout() {
    const holder=document.getElementById("loadout-selectors");
    if(!holder) return;
    const selects=[];
    for(let i=0;i<3;i++){
      const label=document.createElement("label");label.textContent="Slot "+(i+1);
      const select=document.createElement("select");
      for(const key of WEAPON_ORDER) {const opt=document.createElement("option");opt.value=key;opt.textContent=WEAPONS[key].name;select.append(opt);}
      select.value=loadout[i];label.append(select);holder.append(label);selects.push(select);
      select.addEventListener("change",()=>{
        const old=loadout[i], key=select.value, other=loadout.indexOf(key);
        if(other>=0 && other!==i){loadout[other]=old;selects[other].value=old;}
        loadout[i]=key;safeStorageSet(LOADOUT_KEY,JSON.stringify(loadout));updateLoadoutUI();
      });
    }
    updateLoadoutUI();
  }
  function updateTerrainEffects(dt) {
    if(!player || !["campaign","sandbox"].includes(G.mode)) return;
    const region=currentTerrain();
    if(region?.pattern==="F") regionHeat=Math.min(5,regionHeat+dt*(G.mode==="sandbox" && sandboxRun?.regionEventTime>0 ? 1.5 : 1));
    else regionHeat=Math.max(0,regionHeat-dt*1.5);
    const wasJammed=regionJammed;
    if(regionHeat>=4) regionJammed=true;
    if(regionHeat<=1) regionJammed=false;
    if(regionJammed && !wasJammed) announce("HEAT LOCK","FIRING ACTIVE · MANUAL SWITCHING LOCKED","danger");
    if(!regionJammed && wasJammed) announce("SYSTEM COOLED","WEAPON CONTROLS RESTORED","teal");
    const el=document.getElementById("heat-status");
    if(el) {
      el.classList.toggle("is-hidden",regionHeat<=0);
      el.textContent=regionJammed?"SWITCH LOCK · EXIT TO COOL":"HEAT "+Math.ceil(regionHeat/4*100)+"%";
    }
  }
  function setupCampaignStage() {
    const stage=CAMPAIGN_STAGES[campaignStage];
    campaignMission={progress:0,visits:0,ready:false,phase:"approach",elapsed:0,eventTriggered:false,eventStep:0};
    regionHeat=0;regionJammed=false;
    const difficulty={easy:.8,normal:1,hard:1.25}[campaignDifficulty]||1;
    const variants=CAMPAIGN_TOWER_VARIANTS[campaignStage] || CAMPAIGN_TOWER_VARIANTS[0];
    for(let i=0;i<towers.length;i++){
      const tower=towers[i];
      if(campaignStage%2) tower.x=WORLD.w-tower.x;
      if(campaignStage>=2 && campaignStage%3===2) tower.y=WORLD.h-tower.y;
      tower.maxHp=tower.hp=Math.round(TOWER_MAX_HP*(1+campaignStage*.17)*difficulty);
      tower.variant=variants[i%variants.length];
      tower.phase="ready";
      tower.phaseTimer=rand(1.4,2.4);
      tower.attackCycle=0;tower.pendingAttack=null;tower.chargeMax=1;
      tower.bossPhase=1;tower.enraged=false;tower.resetAt=Infinity;
      tower.lockX=tower.x;tower.lockY=tower.y;tower.lockAngle=tower.angle;
    }
    if(campaignStage===CAMPAIGN_STAGES.length-1) {
      const boss=towers[2]; let point={x:1800,y:960};
      for(let n=0;n<40 && circleBlocked(point.x,point.y,95);n++){
        const a=n*2.399;point={x:1800+Math.cos(a)*(n+1)*9,y:960+Math.sin(a)*(n+1)*9};
      }
      boss.x=point.x;boss.y=point.y;boss.radius=82;boss.variant="boss";
      boss.maxHp=boss.hp=Math.round(boss.maxHp*1.6);boss.attackCycle=0;
    }
    if(campaignStage>0) {
      for(let i=0;i<28+campaignStage*8;i++){
        const x=120+((i*397+campaignStage*131)%3300),y=120+((i*263+campaignStage*193)%2240);
        const w=stage.region===3?48:stage.region===2?70:100,h=stage.region===3?48:24;
        if(distance(x,y,SPAWN.x,SPAWN.y)<180 || circleBlocked(x+w/2,y+h/2,Math.max(w,h)/2+15)) continue;
        walls.push({x,y,w,h,kind:"concrete",alive:true,hp:Infinity,maxHp:Infinity,cracks:[]});
      }
    }
    navGrid=null;
    sandboxHazards=[];sandboxFireFields=[];
    campaignMission.points=[findFreeNear({x:2520,y:1250},0,160),findFreeNear({x:1100,y:780},0,160)];
    updateTowerPips();
    const briefs=[
      "REACH THE RELAY // HOLD 8s // EXTRACT",
      "DISABLE WATCHTOWERS // ACTIVATE 2 RELAYS // RESIST THE AIRSTRIKE",
      "DISABLE WATCHTOWERS // HOLD THE RELAY IN THE HEAT LOCK",
      "BREAK THE SUMMIT GARRISON // ACTIVATE 2 RELAYS",
      "BREACH THE CITADEL // DEFEAT THE OVERLORD"
    ];
    announce("MISSION "+padNumber(campaignStage+1)+" // "+stage.name.toUpperCase(),
      currentTerrain().name.toUpperCase()+" // "+briefs[campaignStage], "amber");
    Media.regionCue(currentTerrain().name);
  }
  function campaignPoint(index=0) {
    return campaignMission?.points?.[index];
  }
  function deployRelaySquad() {
    const relay=campaignPoint(0);
    const count=campaignDifficulty==="hard"?4:campaignDifficulty==="easy"?2:3;
    for(let i=0;i<count;i++){
      const side=i%2===0?1:-1;
      const point=findFreeNear({x:relay.x+side*(300+Math.floor(i/2)*75),y:relay.y-160+Math.floor(i/2)*260},15,100);
      const bot=spawnEnemy(i===2?"brute":"scout",point);
      bot.campaignRole=i===2?"guard":side===1?"east":"west";
      bot.spawnTime=1;
    }
  }
  function updateRelayEncounter(dt) {
    const m=campaignMission, relay=campaignPoint(0), exit=campaignPoint(1);
    const near=p=>distance(player.x,player.y,p.x,p.y)<85;
    if(m.phase==="approach"){
      if(near(relay)){
        m.phase="defend";m.progress=0;m.elapsed=0;
        deployRelaySquad();
        announce("RELAY ACTIVATED","HOLD THE RELAY FOR 8 SECONDS","amber");
      }
      return;
    }
    if(m.phase==="defend"){
      m.elapsed+=dt;
      if(near(relay)) m.progress=Math.min(8,m.progress+dt);
      if(!m.eventTriggered && m.elapsed>=3){
        m.eventTriggered=true;
        sandboxHazards.push({x:relay.x,y:relay.y,radius:105,timer:2,max:2,damage:12,type:"air"});
        deployRelaySquad();
        announce("SKYFALL INBOUND","LEAVE THE MARKED ZONE, THEN RETURN","danger");
      }
      if(m.progress>=8){
        m.phase="towers";m.ready=true;
        announce("RELAY SECURED","DISABLE THE WATCHTOWERS","teal");
      }
      return;
    }
    if(m.phase==="towers"){
      if(!towers.some(t=>t.alive)){
        m.phase="extract";m.progress=0;
        playAssetSound("extraction-available");
        announce("TOWERS OFFLINE","REACH THE EXTRACTION BEACON","teal");
      }
      return;
    }
    if(m.phase==="extract"){
      m.progress=near(exit)?Math.min(4,m.progress+dt):0;
      if(m.progress>=4) completeCampaignStage();
    }
  }
  function spawnCampaignSquad(center, types) {
    for (const type of types) spawnEnemy(type, findFreeNear(center, 15, 95));
  }
  function updateCampaignMission(dt) {
    if(G.mode!=="campaign" || !campaignMission || G.end) return;
    if(campaignStage===0){updateRelayEncounter(dt);return;}
    const m=campaignMission, stage=CAMPAIGN_STAGES[campaignStage];
    m.elapsed=(m.elapsed||0)+dt;
    const remaining=towers.filter(t=>t.alive).length;
    const relay=campaignPoint(0);
    if(remaining) {
      if(campaignStage===1 && !m.eventTriggered && m.elapsed>=6) {
        m.eventTriggered=true;
        sandboxHazards.push({x:player.x,y:player.y,radius:120,timer:1.8,max:1.8,damage:18,type:"air"});
        if(relay) sandboxHazards.push({x:relay.x,y:relay.y,radius:105,timer:2,max:2,damage:16,type:"air"});
        spawnCampaignSquad(relay||player,["scout","scout"]);
        announce("SANDSTORM AIRSTRIKE","MARKED ZONES INBOUND // DUNE GARRISON LANDING","danger");
      } else if(campaignStage===2 && !m.eventTriggered && remaining<=2) {
        m.eventTriggered=true;
        if(relay) {
          sandboxHazards.push({x:relay.x,y:relay.y,radius:95,timer:1.8,max:1.8,damage:14,type:"fire"});
          spawnCampaignSquad(relay,["defender","scout","support"]);
        }
        announce("EMBER GARRISON","RELAY GUARDS DEPLOYED // CINDER ZONE MARKED","danger");
      } else if(campaignStage===4 && remaining===1 && !m.eventTriggered) {
        m.eventTriggered=true;
        spawnCampaignSquad({x:1800,y:960},["elite","brute"]);
        announce("CITADEL LAST WALL","OVERLORD BODYGUARDS DEPLOYED","danger");
      }
      return;
    }
    if(!m.ready){
      m.ready=true;
      const titles=["","AIRSPACE CLEAR","TOWERS OFFLINE","TOWERS OFFLINE","OVERLORD DEFEATED"];
      const subs=["","COMPLETE THE RELAY SEQUENCE","HOLD THE RELAY // HEAT LOCKS SWITCHING","COMPLETE THE RELAY SEQUENCE","HOLD THE CITADEL RELAY FOR 8 SECONDS"];
      announce(titles[campaignStage]||"TOWERS OFFLINE",subs[campaignStage]||"COMPLETE THE RELAY OBJECTIVE","amber");
    }
    if(stage.objective==="visit") {
      const point=campaignPoint(m.visits);
      if(point && distance(player.x,player.y,point.x,point.y)<75){
        m.visits++;
        if(m.visits>=2){ completeCampaignStage(); return; }
        if(campaignStage===3 && !m.eventStep) {
          m.eventStep=1;
          const next=campaignPoint(1);
          if(next) {
            sandboxHazards.push({x:next.x,y:next.y,radius:110,timer:2,max:2,damage:18,type:"air"});
            spawnCampaignSquad(next,["defender","support","scout"]);
          }
          announce("SUMMIT ALARM","SECOND RELAY GUARDED // SKYFALL MARKED","danger");
        } else {
          announce("RELAY ONLINE",campaignStage===1?"REACH THE SECOND RELAY // SANDSTORM AHEAD":"REACH THE FINAL RELAY","teal");
        }
      }
    } else {
      const near=relay && distance(player.x,player.y,relay.x,relay.y)<85;
      if(campaignStage===4) {
        m.progress=near ? Math.min(stage.seconds,m.progress+dt) : 0;
        if(near && m.progress<stage.seconds) {
          m.eventStep=(m.eventStep||0)+dt;
          if(m.eventStep>=2.2) {
            m.eventStep=0;
            sandboxHazards.push({x:player.x,y:player.y,radius:110,timer:1.6,max:1.6,damage:16,
              type:m.attackToggle?"fire":"air"});
            m.attackToggle=!m.attackToggle;
            if(enemies.filter(e=>!e.dead).length<10) spawnCampaignSquad(relay,["scout"]);
          }
        }
        if(m.progress>=stage.seconds){ completeCampaignStage(); return; }
      } else {
        m.progress=near ? m.progress+dt : 0;
        if(m.progress>=stage.seconds){ completeCampaignStage(); return; }
      }
    }
  }
  function updateCampaignHud() {
    if(G.mode!=="campaign" || !campaignMission) return;
    const stage=CAMPAIGN_STAGES[campaignStage], m=campaignMission;
    const title=document.querySelector(".obj-title");
    const relayTask=m.phase==="approach"?"REACH THE RELAY":m.phase==="defend"?
      "DEFEND RELAY "+Math.floor(m.progress)+"/8s":m.phase==="extract"?
      "EXTRACT "+Math.floor(m.progress)+"/4s":"DISABLE TOWERS "+towers.filter(t=>t.alive).length+"/3";
    const task=campaignStage===0?relayTask:!m.ready?"DISABLE THE WATCHTOWERS":stage.objective==="visit"
      ? "ACTIVATE RELAYS "+m.visits+"/2" : "HOLD RELAY "+Math.floor(m.progress)+"/"+stage.seconds+"s";
    title.textContent="MISSION "+padNumber(campaignStage+1)+" / 05 · "+task;
    const region=document.getElementById("campaign-region");
    if(region) region.textContent=currentTerrain().name+" · "+campaignDifficulty.toUpperCase();
  }
  function drawCampaignGuidance() {
    if(G.mode!=="campaign" || !campaignMission || G.state!=="playing") return;
    const m=campaignMission;
    if(campaignStage===0 ? m.phase==="towers" : !m.ready) return;
    const p=campaignPoint(campaignStage===0?(m.phase==="extract"?1:0):m.visits);
    if(!p) return;
    context.save();context.strokeStyle="#ffd078";context.fillStyle="rgba(255,190,90,.13)";
    context.lineWidth=3;context.setLineDash([8,5]);context.beginPath();
    context.arc(p.x,p.y,78,0,TAU);context.fill();context.stroke();context.setLineDash([]);
    context.fillStyle="#ffd078";context.font="700 15px monospace";context.textAlign="center";
    context.fillText(campaignStage===0 && m.phase==="extract"?"EXTRACTION":"RELAY",p.x,p.y-90);context.restore();
  }

  function fireCampaignTower(tower, difficulty, attack) {
    const def = TOWER_VARIANTS[tower.variant] || TOWER_VARIANTS.burst;
    if (attack === "fire" || attack === "air" || attack === "field") {
      const radius = towerHazardRadius(attack);
      const timer = attack === "air" ? 1.6 : attack === "fire" ? 1.35 : 1.45;
      sandboxHazards.push({ x: tower.lockX, y: tower.lockY, radius, timer, max: timer,
        damage: (attack === "air" ? 22 : attack === "fire" ? 12 : 16) * difficulty, type: attack });
    } else if (attack === "swarm") {
      const alive = enemies.filter(e => !e.dead).length;
      if (alive < 16) {
        const count = tower.variant === "boss" ? ((tower.bossPhase || 1) >= 3 ? 4 : 3) : 3;
        const types = count >= 4 ? ["elite", "brute", "scout", "scout"] : ["brute", "scout", "scout"];
        const origin = { x: tower.x + Math.cos(tower.angle) * 120, y: tower.y + Math.sin(tower.angle) * 120 };
        for (let n = 0; n < count; n++) spawnEnemy(types[n % types.length], findFreeNear(origin, 10, 60));
      }
    } else {
      const offsets = attack === "burst" ? [-0.17, 0, 0.17] :
        attack === "pulse" ? Array.from({ length: 8 }, (_, i) => i * TAU / 8) : [0];
      const base = tower.lockAngle;
      for (const offset of offsets) {
        const angle = base + offset;
        const bx = tower.x + Math.cos(angle) * (tower.radius + 24);
        const by = tower.y + Math.sin(angle) * (tower.radius + 24);
        spawnEnemyBullet(bx, by, angle, attack === "long" ? 680 : attack === "pulse" ? 430 : 500,
          (attack === "long" ? 20 : attack === "burst" ? 11 : 9) * difficulty, 5, def.color);
      }
    }
    tower.recoil = 1;
    const mx = tower.x + Math.cos(tower.lockAngle) * (tower.radius + 24);
    const my = tower.y + Math.sin(tower.lockAngle) * (tower.radius + 24);
    addMuzzleFlash(mx, my, tower.lockAngle, { color: def.color, key: "tower", pellets: 1 });
    if (distance(tower.x, tower.y, player.x, player.y) < 1200) playAssetSound("tower-attack",()=>Sound.towerShot());
  }
  function updateCampaignTowers(dt) {
    const difficulty={easy:.8,normal:1,hard:1.2}[campaignDifficulty]||1;
    for(let i=0;i<towers.length;i++){
      const t=towers[i]; if(!t.alive) continue;
      const def=TOWER_VARIANTS[t.variant] || TOWER_VARIANTS.burst;
      t.recoil=Math.max(0,t.recoil-dt*6);
      updateBossPhase(t);
      const tempo=towerTempo(t);
      const range=950+(t.variant==="boss"?140:0);
      const d=distance(t.x,t.y,player.x,player.y);
      const visible=player.alive && d<range && lineOfSight(t.x,t.y,player.x,player.y);
      t.hasLos=visible;
      const aim=Math.atan2(player.y-t.y,player.x-t.x);
      t.phaseTimer=(t.phaseTimer??1)-dt;
      if(t.phase==="ready"){
        if(visible){
          t.angle=turnToward(t.angle,aim,dt*3.2);
          if(t.phaseTimer<=0){
            const attack=nextTowerAttack(t);
            t.pendingAttack=attack;
            t.phase="charge";
            t.lockX=player.x;t.lockY=player.y;
            t.lockAngle=attack==="pulse" ? aim : Math.atan2(t.lockY-t.y,t.lockX-t.x);
            let charge=attack==="air"?1.55:attack==="fire"?1.3:attack==="field"?1.45:(def.charge||1.1);
            charge=Math.max(attack==="air"?1.0:0.85,charge*tempo);
            t.chargeMax=charge;t.phaseTimer=charge;
            if(d<900) playAssetSound("tower-charge",()=>Sound.towerWarning(t.variant==="boss"?"boss":attack==="air"?"air":"fire"),
              {rate:1.2/Math.max(.5,t.chargeMax)});
          }
        }
      } else if(t.phase==="charge"){
        if(t.pendingAttack!=="pulse") t.angle=turnToward(t.angle,t.lockAngle,dt*6);
        if(t.phaseTimer<=0){
          fireCampaignTower(t,difficulty,t.pendingAttack||"fire");
          t.phase="exposed";
          t.phaseTimer=(def.exposed||1.4)*Math.max(0.75,tempo);
          t.pendingAttack=null;
        }
      } else if(t.phase==="exposed"){
        if(t.phaseTimer<=0){
          t.phase="ready";
          t.phaseTimer=((def.cooldown||2.5)*tempo)/(0.85+difficulty*0.15);
        }
      } else {
        t.phase="ready";t.phaseTimer=rand(.8,1.6);
      }
      t.fireTimer=t.phase==="charge" ? t.phaseTimer : 1;
    }
    for(const h of sandboxHazards){
      h.timer-=dt;
      if(h.timer<=0 && h.timer>-dt){
        const color=h.type==="air"?"rgba(255,184,117,.85)":h.type==="field"?"rgba(170,140,255,.85)":"rgba(255,112,70,.8)";
        addRing(h.x,h.y,12,h.radius,color,.4);
        if(distance(h.x,h.y,player.x,player.y)<h.radius) damagePlayer(h.damage,1,0);
        if(h.type==="fire") sandboxFireFields.push({x:h.x,y:h.y,radius:h.radius,life:3,tick:0,damage:3*difficulty});
      }
    }
    sandboxHazards=sandboxHazards.filter(h=>h.timer>0);
    for(const f of sandboxFireFields){
      f.life-=dt;f.tick-=dt;
      if(f.tick<=0 && distance(f.x,f.y,player.x,player.y)<f.radius){damagePlayer(f.damage,1,0);f.tick=.8;}
    }
    sandboxFireFields=sandboxFireFields.filter(f=>f.life>0);
  }
  function drawHazardTelegraph(h, accent) {
    const danger = h.type === "air" ? "#ffb875" : h.type === "field" ? "#b59cff" : "#ff8053";
    const fill = h.type === "air" ? "rgba(255,170,95,0.16)" : h.type === "field" ? "rgba(160,130,255,0.16)" : "rgba(255,95,45,0.18)";
    const progress = clamp(1 - h.timer / Math.max(0.01, h.max || 1), 0, 1);
    context.save();
    context.fillStyle = fill; context.strokeStyle = accent || danger; context.lineWidth = 3;
    context.beginPath(); context.arc(h.x, h.y, h.radius, 0, TAU); context.fill(); context.stroke();
    context.strokeStyle = danger; context.lineWidth = 2;
    context.beginPath(); context.arc(h.x, h.y, h.radius * progress, 0, TAU); context.stroke();
    context.fillStyle = danger;
    context.beginPath(); context.arc(h.x, h.y, 5 + progress * 6, 0, TAU); context.fill();
    context.setLineDash([6, 6]); context.lineWidth = 1.5;
    context.beginPath(); context.moveTo(h.x, h.y); context.lineTo(h.x, h.y - h.radius); context.stroke();
    context.setLineDash([]);
    context.fillStyle = "#ffe0c2"; context.font = "700 12px monospace"; context.textAlign = "center";
    context.fillText(towerAttackLabel(h.type || "fire") + " " + Math.max(0, h.timer).toFixed(1) + "s", h.x, h.y - h.radius - 9);
    context.restore();
  }
  function drawCampaignHazards() {
    if(G.mode!=="campaign") return;
    context.save();
    for(const t of towers) if(t.alive && t.phase==="charge"){
      const def=TOWER_VARIANTS[t.variant] || TOWER_VARIANTS.burst;
      const attack=t.pendingAttack || "fire";
      const radius=towerHazardRadius(attack);
      const timer=Math.max(0,t.phaseTimer).toFixed(1)+"s";
      const progress=clamp(1-t.phaseTimer/Math.max(.01,t.chargeMax||1),0,1);
      if(radius>0){
        drawHazardTelegraph({x:t.lockX,y:t.lockY,radius,timer:t.phaseTimer,max:t.chargeMax||1,type:attack}, def.color);
      } else if(attack==="pulse"){
        context.strokeStyle=def.color;context.lineWidth=3;context.setLineDash([8,6]);
        context.beginPath();context.arc(t.x,t.y,t.radius+18+progress*90,0,TAU);context.stroke();context.setLineDash([]);
        context.fillStyle=def.color;context.font="700 12px monospace";context.textAlign="center";
        context.fillText("PULSE "+timer,t.x,t.y-t.radius-40);
      } else {
        const offsets=attack==="burst"?[-0.17,0,0.17]:[0];
        context.strokeStyle=hexToRgba(def.color,0.72);context.lineWidth=attack==="long"?3:1.5;
        context.setLineDash(attack==="long"?[12,6]:[7,8]);
        for(const off of offsets){
          const a=t.lockAngle+off;
          context.beginPath();context.moveTo(t.x+Math.cos(a)*(t.radius+16),t.y+Math.sin(a)*(t.radius+16));
          context.lineTo(t.x+Math.cos(a)*(t.radius+16+560*progress),t.y+Math.sin(a)*(t.radius+16+560*progress));context.stroke();
        }
        context.setLineDash([]);
        context.fillStyle=def.color;context.font="700 12px monospace";context.textAlign="center";
        context.fillText(towerAttackLabel(attack)+" "+timer,t.x,t.y-t.radius-40);
      }
    }
    for(const h of sandboxHazards) drawHazardTelegraph(h);
    for(const f of sandboxFireFields){
      context.fillStyle="rgba(255,85,28,.24)";context.beginPath();context.arc(f.x,f.y,f.radius,0,TAU);context.fill();
    }
    context.restore();
  }

  function completeCampaignStage() {
    if(campaignStage===CAMPAIGN_STAGES.length-1){triggerEnd("victory");return;}
    Media.playCue("cue-mission-complete");
    const score=G.score, elapsed=G.elapsed, time=G.time, hp=player.hp, weapons=player.weapons, weapon=player.weapon;
    campaignStage++;buildLevel();
    G.score=score+1000;G.elapsed=elapsed;G.time=time;
    player.hp=Math.min(player.maxHp,hp+20);player.weapons=weapons;player.weapon=weapon;
    setupCampaignStage();beginWave(campaignStage+1,true);updateHud(true);
  }

  const SANDBOX_POWERS = {

    rapid: { label: "RAPID FIRE", symbol: "R", color: "#ffd36c", duration: 10 },

    speed: { label: "SPEED", symbol: "S", color: "#70caff", duration: 10 },

    overcharge: { label: "OVERCHARGE", symbol: "+", color: "#e695ff", duration: 10 },

    dash: { label: "DASH BOOST", symbol: "D", color: "#79ffc1", duration: 10 },

    ammo: { label: "AMMO", symbol: "A", color: "#ffb565" },

    cache: { label: "SUPPLY CACHE", symbol: "C", color: "#ffeb86" },
    gear: { label: "WEAPON CACHE", symbol: "W", color: "#c69aff" },
    shield: { label: "SHIELD", symbol: "◇", color: "#a89cff", duration: 14 },
    support: { label: "SUPPORT DRONES", symbol: "N", color: "#78efb0", duration: 20 },
    laser: { label: "LASER", symbol: "L", color: "#ff72df", duration: 10 },
    burst: { label: "BOMB DROP", symbol: "B", color: "#ff9464" },

  };

  const SANDBOX_POWER_IDS = ["rapid", "speed", "overcharge", "dash", "ammo", "shield", "support", "laser", "burst"];

  // Gun crates: a one-magazine weapon that drops at random in Sandbox.
  const GUN_DROPS = ["rocket", "rail", "ricochet", "nova", "echo", "comet", "prism", "arc"];
  const GUN_DROP_CHANCE = 0.25;
  for (const key of GUN_DROPS) {
    SANDBOX_POWERS["gun:" + key] = { label: WEAPONS[key].name, symbol: "G", color: WEAPONS[key].color, gun: key };
  }
  let bonusGun = null;

  function equipBonusGun(key) {
    const previous = bonusGun ? bonusGun.previous : player.weapon;
    dropBonusGun();
    // A gun already in the loadout just gets extra ammo.
    if (loadout.includes(key)) {
      player.weapons[key].reserve += WEAPONS[key].magSize * 2;
      announce(WEAPONS[key].name, "+2 MAGAZINES // LOADOUT AMMO RESTOCKED", "amber");
      updateHud(true);
      return;
    }
    bonusGun = { key, previous };
    player.weapons[key] = { mag: WEAPONS[key].magSize, reserve: 0 };
    player.weapon = key;
    player.reloadTimer = 0;
    player.reloadTotal = 0;
    player.fireCooldown = 0;
    player.emptyTimer = 0;
    announce(WEAPONS[key].name, "TEMP WEAPON // ONE MAGAZINE // SWITCHING DISCARDS IT", "amber");
    updateHud(true);
  }

  function dropBonusGun() {
    if (!bonusGun) return;
    delete player.weapons[bonusGun.key];
    if (player.weapon === bonusGun.key) {
      player.weapon = bonusGun.previous;
      player.reloadTimer = 0;
      player.reloadTotal = 0;
    }
    bonusGun = null;
  }

  let sandboxBuffs = { rapid: 0, speed: 0, overcharge: 0, dash: 0, shield: 0, support: 0, laser: 0 };
  let sandboxPowerEffects = [];
  let supportDrones = [];
  let shieldPoints = 0;

  let sandboxDropTimer = 0;



  const MAP_OFFSET = { x: 600, y: 400 };

  const TOWER_DEFS = [

    { id: "A", area: "NW", x: 470, y: 430 },

    { id: "B", area: "NE", x: 1930, y: 430 },

    { id: "C", area: "S", x: 1220, y: 1330 },

  ].map(t => ({ ...t, x: t.x + MAP_OFFSET.x, y: t.y + MAP_OFFSET.y }));

  const SANDBOX_TOWERS = [

    { id: "D", area: "W", x: 300, y: 1250 },

    { id: "E", area: "E", x: 3280, y: 780 },

    { id: "F", area: "SE", x: 3100, y: 2140 },

  ];

  // Sandbox opponents have their own balance so campaign tuning stays unchanged.

  const SANDBOX_DIFFICULTIES = {

    easy: { label: "Easy", botLimit: 4, spawn: 2.8, gruntHp: 115, bruteHp: 190, speed: 1.15, botDamage: 9, bruteDamage: 9, rate: 1.1, botRange: 700, turn: 3.5, aimError: 0.09, lead: 0, towerHp: 0.8, towerRange: 760, towerRate: 1.3, damage: 0.8, loot: 0.55 },

    normal: { label: "Normal", botLimit: 8, spawn: 1.7, gruntHp: 200, bruteHp: 380, speed: 1.75, botDamage: 24, bruteDamage: 18, rate: 0.7, botRange: 850, turn: 4.8, aimError: 0.055, lead: 0.12, towerHp: 1.2, towerRange: 1000, towerRate: 0.9, damage: 1.4, loot: 0.7 },

    hard: { label: "Hard", botLimit: 12, spawn: 1.15, gruntHp: 360, bruteHp: 650, speed: 2.45, botDamage: 36, bruteDamage: 25, rate: 0.5, botRange: 1000, turn: 6, aimError: 0.035, lead: 0.22, towerHp: 1.7, towerRange: 1150, towerRate: 0.7, damage: 1.9, loot: 0.85 },

    extreme: { label: "Extreme", botLimit: 16, spawn: 0.8, gruntHp: 600, bruteHp: 1000, speed: 2.8, botDamage: 48, bruteDamage: 32, rate: 0.38, botRange: 1150, turn: 7, aimError: 0.02, lead: 0.32, towerHp: 2.2, towerRange: 1300, towerRate: 0.55, damage: 2.4, loot: 1 },

  };

  let sandboxDifficulty = "normal";

  let sandboxFireCounts = { bots: 0, towers: 0 };

  function sandboxProfile() { return SANDBOX_DIFFICULTIES[sandboxDifficulty]; }



  // Local 2-player "Moving Guns" duel arena.

  const ARENA = { w: 1600, h: 1000, pad: 34 };

  const ARENA_KILL_TARGET = 5;

  const ARENA_SPAWNS = [

    { x: 180, y: 500, angle: 0 },

    { x: 1420, y: 500, angle: Math.PI },

  ];

  const ARENA_PLAYER_DEFS = [

    {

      id: 0,

      label: "PLAYER 1",

      short: "P1",

      color: "#f2f2f2",

      bright: "#ffffff",

      mid: "#2c6f65",

      dark: "#12302d",

      keys: { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD", fire: ["Space", "KeyF"] },

    },

    {

      id: 1,

      label: "PLAYER 2",

      short: "P2",

      color: "#ffb45e",

      bright: "#ffe0ba",

      mid: "#8a5a2c",

      dark: "#3b2814",

      keys: { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight", fire: ["Enter", "Slash", "Numpad0", "NumpadEnter"] },

    },

  ];

  // Rotational symmetry around the arena centre keeps both spawns fair.

  const ARENA_WALL_DEFS = [

    { x: 755, y: 455, w: 90, h: 90 },

    { x: 515, y: 300, w: 170, h: 34 },

    { x: 515, y: 300, w: 34, h: 170 },

    { x: 915, y: 666, w: 170, h: 34 },

    { x: 1051, y: 530, w: 34, h: 170 },

    { x: 330, y: 470, w: 150, h: 34 },

    { x: 1120, y: 496, w: 150, h: 34 },

    { x: 730, y: 165, w: 140, h: 34 },

    { x: 730, y: 801, w: 140, h: 34 },

  ];



  // Arena power-ups: timed crates that spawn around the duel grid and are

  // collected by driving over them. Weapon modes override each other; speed,

  // shield and extra lives stack independently.

  const ARENA_POWERUPS = {

    bigcanon: { id: "bigcanon", label: "BIG CANNON", kind: "weapon", color: "#ff7b55", duration: 8, weight: 1.15 },

    extralife: { id: "extralife", label: "EXTRA LIFE", kind: "life", color: "#7dff8a", weight: 0.9 },

    moreguns: { id: "moreguns", label: "MORE GUNS", kind: "weapon", color: "#ffd84d", duration: 8, weight: 1.1 },

    laser: { id: "laser", label: "LASER", kind: "weapon", color: "#ff5ce1", duration: 6.5, weight: 1 },

    speed: { id: "speed", label: "SPEED", kind: "buff", color: "#5cc8ff", duration: 8, weight: 1.1 },

    shield: { id: "shield", label: "SHIELD", kind: "buff", color: "#9d8cff", duration: 8, weight: 1 },

  };

  const ARENA_POWERUP_IDS = Object.keys(ARENA_POWERUPS);

  const ARENA_POWERUP_FIRST_DELAY = 2.6;

  const ARENA_POWERUP_INTERVAL_MIN = 4.6;

  const ARENA_POWERUP_INTERVAL_MAX = 6.4;

  const ARENA_POWERUP_MAX_ACTIVE = 3;

  const ARENA_POWERUP_TTL = 13;

  const ARENA_POWERUP_RADIUS = 19;

  const ARENA_EXTRA_LIFE_MAX = 2;



  const WALL_DEFS = [

    // Central approach and spawn cover

    { x: 930, y: 1050, w: 160, h: 34, kind: "concrete" },

    { x: 1310, y: 1050, w: 160, h: 34, kind: "concrete" },

    { x: 1080, y: 1120, w: 240, h: 34, kind: "concrete" },

    { x: 900, y: 690, w: 220, h: 34, kind: "concrete" },

    { x: 1280, y: 690, w: 220, h: 34, kind: "concrete" },

    { x: 780, y: 760, w: 34, h: 180, kind: "concrete" },

    { x: 1586, y: 760, w: 34, h: 180, kind: "concrete" },

    { x: 1010, y: 930, w: 78, h: 78, kind: "crate" },

    { x: 1312, y: 930, w: 78, h: 78, kind: "crate" },



    // North central yard

    { x: 920, y: 170, w: 560, h: 34, kind: "concrete" },

    { x: 1108, y: 270, w: 86, h: 86, kind: "crate" },

    { x: 1306, y: 270, w: 86, h: 86, kind: "crate" },

    { x: 820, y: 250, w: 34, h: 280, kind: "concrete" },

    { x: 1546, y: 250, w: 34, h: 280, kind: "concrete" },



    // Northwest tower fortifications

    { x: 230, y: 590, w: 320, h: 34, kind: "concrete" },

    { x: 620, y: 240, w: 34, h: 250, kind: "concrete" },

    { x: 300, y: 300, w: 80, h: 80, kind: "crate" },

    { x: 596, y: 580, w: 74, h: 74, kind: "crate" },

    { x: 250, y: 760, w: 34, h: 300, kind: "concrete" },

    { x: 560, y: 900, w: 230, h: 34, kind: "concrete" },



    // Northeast tower fortifications

    { x: 1850, y: 590, w: 320, h: 34, kind: "concrete" },

    { x: 1746, y: 240, w: 34, h: 250, kind: "concrete" },

    { x: 2020, y: 300, w: 80, h: 80, kind: "crate" },

    { x: 1730, y: 580, w: 74, h: 74, kind: "crate" },

    { x: 2116, y: 760, w: 34, h: 300, kind: "concrete" },

    { x: 1610, y: 900, w: 230, h: 34, kind: "concrete" },



    // South tower fortifications

    { x: 900, y: 1200, w: 200, h: 34, kind: "concrete" },

    { x: 1320, y: 1200, w: 200, h: 34, kind: "concrete" },

    { x: 900, y: 1450, w: 210, h: 34, kind: "concrete" },

    { x: 1310, y: 1450, w: 210, h: 34, kind: "concrete" },

    { x: 840, y: 1280, w: 34, h: 200, kind: "concrete" },

    { x: 1526, y: 1280, w: 34, h: 200, kind: "concrete" },

    { x: 1080, y: 1530, w: 80, h: 80, kind: "crate" },

    { x: 1260, y: 1530, w: 80, h: 80, kind: "crate" },



    // Midfield cover

    { x: 300, y: 1000, w: 250, h: 34, kind: "concrete" },

    { x: 1850, y: 1000, w: 250, h: 34, kind: "concrete" },

    { x: 680, y: 1130, w: 76, h: 76, kind: "crate" },

    { x: 1644, y: 1130, w: 76, h: 76, kind: "crate" },

    { x: 420, y: 1250, w: 34, h: 220, kind: "concrete" },

    { x: 1946, y: 1250, w: 34, h: 220, kind: "concrete" },

  ].map(w => ({ ...w, x: w.x + MAP_OFFSET.x, y: w.y + MAP_OFFSET.y }));

  // Cover in the expanded outskirts.

  WALL_DEFS.push(

    { x: 160, y: 850, w: 220, h: 34, kind: "concrete" },

    { x: 380, y: 550, w: 34, h: 230, kind: "concrete" },

    { x: 140, y: 1570, w: 34, h: 240, kind: "concrete" },

    { x: 290, y: 1900, w: 230, h: 34, kind: "concrete" },

    { x: 460, y: 1400, w: 76, h: 76, kind: "crate" },

    { x: 980, y: 130, w: 260, h: 34, kind: "concrete" },

    { x: 1510, y: 120, w: 34, h: 220, kind: "concrete" },

    { x: 2150, y: 140, w: 250, h: 34, kind: "concrete" },

    { x: 2650, y: 250, w: 34, h: 230, kind: "concrete" },

    { x: 3090, y: 420, w: 220, h: 34, kind: "concrete" },

    { x: 3300, y: 1100, w: 34, h: 250, kind: "concrete" },

    { x: 3110, y: 1480, w: 250, h: 34, kind: "concrete" },

    { x: 3240, y: 1750, w: 78, h: 78, kind: "crate" },

    { x: 2850, y: 2290, w: 260, h: 34, kind: "concrete" },

    { x: 2390, y: 2290, w: 34, h: 150, kind: "concrete" },

    { x: 1500, y: 2310, w: 270, h: 34, kind: "concrete" },

    { x: 990, y: 2290, w: 34, h: 150, kind: "concrete" },

    { x: 650, y: 2120, w: 80, h: 80, kind: "crate" }

  );



  const ENEMY_DEFS = {

    grunt: {

      hp: 42,

      radius: 13.5,

      speed: 108,

      preferred: 270,

      damage: 6,

      bulletSpeed: 400,

      fireRate: 1.7,

      spread: 0.07,

      score: 120,

      color: "#ff7b62",

      dark: "#55251f",

      barrel: 27,

    },

    brute: {

      hp: 145,

      radius: 21,

      speed: 63,

      preferred: 225,

      damage: 12,

      bulletSpeed: 315,

      fireRate: 2.35,

      spread: 0.045,

      score: 300,

      color: "#ffb25e",

      dark: "#5a331b",

      barrel: 38,

    },

  };



  // Sandbox-only roles keep the campaign roster unchanged.

  Object.assign(ENEMY_DEFS, {

    scout: { hp: 42, radius: 12, speed: 145, preferred: 230, damage: 6, bulletSpeed: 440, fireRate: 1.4, spread: 0.05, score: 160, color: "#72e4ff", dark: "#204456", barrel: 24 },

    defender: { hp: 145, radius: 19, speed: 52, preferred: 340, damage: 12, bulletSpeed: 330, fireRate: 2.1, spread: 0.05, score: 260, color: "#ffce74", dark: "#59411e", barrel: 35 },

    support: { hp: 55, radius: 14, speed: 90, preferred: 420, damage: 5, bulletSpeed: 360, fireRate: 2.1, spread: 0.08, score: 230, color: "#8affaa", dark: "#23563a", barrel: 24 },

    elite: { hp: 145, radius: 23, speed: 78, preferred: 300, damage: 12, bulletSpeed: 390, fireRate: 1.8, spread: 0.05, score: 600, color: "#dc9aff", dark: "#502b63", barrel: 40 },

  });

  const SANDBOX_REGIONS = [
    { name: "Ashfall", landmark: "Ember Station", lx: 650, ly: 330, x: 0, y: 0, w: 1800, h: 1250, color: "#ff6948", pattern: "F", line: "Fire rains. Death follows." },
    { name: "Frostgrave", landmark: "Frost Relay", lx: 3020, ly: 300, x: 1800, y: 0, w: 1800, h: 1250, color: "#a8dfff", pattern: "S", line: "It slows you. Not them." },
    { name: "Dune", landmark: "Sand Depot", lx: 620, ly: 1740, x: 0, y: 1250, w: 1800, h: 1250, color: "#e4ba75", pattern: "D", line: "The sand shifts. So does your aim." },
    { name: "Ironspine", landmark: "Summit Vault", lx: 2650, ly: 2070, x: 1800, y: 1250, w: 1800, h: 1250, color: "#b7b5c4", pattern: "M", line: "Every path has a price." }
  ];
  const CENTRAL_REGION = { name: "Ground Zero", x: 1250, y: 800, w: 1100, h: 900, color: "#ff4655", pattern: "C", line: "No cover lasts forever." };

  const TOWER_VARIANTS = {

    burst: { label: "Burst Tower", color: "#ff986a", charge: 0.85, cooldown: 2.2, exposed: 1.3 },

    field: { label: "Field Tower", color: "#a995ff", charge: 1.4, cooldown: 2.8, exposed: 1.6 },

    pulse: { label: "Pulse Tower", color: "#70dfff", charge: 1.1, cooldown: 2.5, exposed: 1.4 },

    long: { label: "Sentinel Tower", color: "#ffd578", charge: 1.8, cooldown: 2.9, exposed: 1.8 },

    fire: { label: "Cinder Tower", color: "#ff8053", charge: 1.35, cooldown: 3.1, exposed: 1.7 },
    air: { label: "Skyfall Tower", color: "#ffb875", charge: 1.7, cooldown: 3.4, exposed: 1.8 },
    swarm: { label: "Hive Tower", color: "#d9a0ff", charge: 1.8, cooldown: 5, exposed: 2 },
    boss: { label: "Citadel Overlord", color: "#ff4058", charge: 1.6, cooldown: 3.5, exposed: 2.2 },
  };

  for (const [variantKey, def] of Object.entries(TOWER_VARIANTS)) {
    def.cycle = variantKey === "boss" ? ["fire", "air", "swarm"] : [variantKey];
  }

  function towerHazardRadius(attack) {
    return attack === "air" ? 125 : attack === "fire" ? 85 : attack === "field" ? 95 : 0;
  }

  function towerAttackLabel(attack) {
    return ({ fire: "CINDER", air: "SKYFALL", field: "SHOCK FIELD", swarm: "HIVE", burst: "BURST",
      pulse: "PULSE", long: "RAIL", boss: "OVERLORD" })[attack] || String(attack || "ATTACK").toUpperCase();
  }

  function nextTowerAttack(tower) {
    const def = TOWER_VARIANTS[tower.variant] || TOWER_VARIANTS.burst;
    const cycle = def.cycle || [tower.variant || "fire"];
    const index = Number.isFinite(tower.attackCycle) ? tower.attackCycle : 0;
    tower.attackCycle = index + 1;
    return cycle[Math.abs(index) % cycle.length];
  }

  function towerTempo(tower) {
    if (tower.variant !== "boss") return 1;
    const phase = tower.bossPhase || 1;
    return phase >= 3 ? 0.68 : phase === 2 ? 0.84 : 1;
  }

  function updateBossPhase(tower) {
    if (!tower || tower.variant !== "boss" || !tower.alive) return;
    const ratio = tower.maxHp > 0 ? tower.hp / tower.maxHp : 0;
    const phase = ratio <= 0.33 ? 3 : ratio <= 0.66 ? 2 : 1;
    if (phase > (tower.bossPhase || 1)) {
      tower.bossPhase = phase;
      tower.enraged = true;
      if (phase === 2) announce("CITADEL PHASE II", "OVERLORD SYSTEMS ACCELERATED", "danger");
      else announce("CITADEL PHASE III", "OVERLORD ENRAGED // ATTACKS ACCELERATED", "danger");
      addRing(tower.x, tower.y, 30, 160, "rgba(255,64,88,0.85)", 0.6);
      playAssetSound("boss-phase",()=>Sound.towerWarning("boss"));
    }
  }

  const CAMPAIGN_TOWER_VARIANTS = [
    ["long", "air", "burst"],
    ["air", "fire", "field"],
    ["fire", "swarm", "burst"],
    ["long", "pulse", "field"],
    ["pulse", "air", "boss"]
  ];

  const LOOT_RARITIES = {

    common: { label: "Common", color: "#b6c6c2", power: 1 },

    uncommon: { label: "Uncommon", color: "#7de8a0", power: 1.17 },

    rare: { label: "Rare", color: "#65baff", power: 1.35 },

    epic: { label: "Epic", color: "#c185ff", power: 1.7 },

    legendary: { label: "Legendary", color: "#ffd66b", power: 2.2 },

  };

  // Equipment bonuses are additive. Items with matching sets unlock a bonus.

  const RUN_GEAR = [

    { id: "focus", slot: "weapon", set: "precision", title: "Focus module", stats: { damage: 0.24, fire: -0.08 }, text: "+24% damage, 8% slower fire" },

    { id: "cycler", slot: "weapon", set: "momentum", title: "Cycle module", stats: { fire: 0.18, damage: -0.08 }, text: "+18% fire rate, 8% less damage" },

    { id: "balanced", slot: "weapon", set: "precision", title: "Balanced module", stats: { damage: 0.12, reload: 0.12 }, text: "+12% damage, 12% faster reload" },

    { id: "plate", slot: "armor", set: "fortify", title: "Reinforced plating", stats: { health: 45, armor: 0.16, speed: -0.08 }, text: "+45 HP, 16% protection, 8% slower" },

    { id: "flex", slot: "armor", set: "momentum", title: "Flexible plating", stats: { speed: 0.16, armor: -0.06 }, text: "+16% speed, 6% more incoming damage" },

    { id: "fieldkit", slot: "armor", set: "fortify", title: "Field plating", stats: { health: 20, pickup: 0.35 }, text: "+20 HP, 35% stronger supplies" },

    { id: "servo", slot: "utility", set: "momentum", title: "Servo rig", stats: { speed: 0.10, dash: 0.25 }, text: "+10% speed, 25% faster dash recharge" },

    { id: "loader", slot: "utility", set: "precision", title: "Loader rig", stats: { reload: 0.25 }, text: "25% faster reload" },

    { id: "recovery", slot: "utility", set: "fortify", title: "Recovery rig", stats: { pickup: 0.4, armor: 0.06 }, text: "+40% supplies, 6% protection" },

  ];

  const GEAR_SETS = {

    precision: { label: "Precision set", stats: { damage: 0.10 } },

    momentum: { label: "Momentum set", stats: { speed: 0.10 } },

    fortify: { label: "Fortify set", stats: { armor: 0.10 } },

  };

  const MISSION_LABELS = { defense: "Defend relay", retrieval: "Retrieve data", escort: "Escort survey unit" };

  let sandboxSites = [];

  let sandboxDirector = { nextId: 0, deployTimer: 0, squads: new Map() };

  let gearRewardAdvances = false;

  let sandboxRun = null;

  let sandboxHazards = [];
  let sandboxFireFields = [];

  let sandboxChoice = [];

  let sandboxWeaponCacheChoices = [];

  let weaponCacheChoiceOpen = false;



  // =========================================================================

  // DOM references

  // =========================================================================



  const canvas = document.getElementById("game");

  const context = canvas.getContext("2d", { alpha: false });



  const dom = {

    hud: document.getElementById("hud"),

    hpValue: document.getElementById("hp-value"),

    hpFill: document.getElementById("hp-fill"),

    hpBar: document.querySelector(".hp-bar"),

    dashFill: document.getElementById("dash-fill"),

    score: document.getElementById("score"),

    wave: document.getElementById("wave"),

    hostiles: document.getElementById("hostiles"),

    towerCounter: document.getElementById("tower-counter"),

    towerPips: Array.from(document.querySelectorAll(".tower-pip")),

    weaponName: document.getElementById("weapon-name"),

    weaponTag: document.getElementById("weapon-tag"),

    bonusWeapon: document.getElementById("bonus-weapon"),

    ammoValue: document.getElementById("ammo-value"),

    ammoReserve: document.getElementById("ammo-reserve"),

    reloadFill: document.getElementById("reload-fill"),

    weaponSlots: Array.from(document.querySelectorAll(".slot")),

    announce: document.getElementById("announce"),

    announceTitle: document.getElementById("announce-title"),

    announceSub: document.getElementById("announce-sub"),

    damageFlash: document.getElementById("damage-flash"),

    lowHealth: document.getElementById("low-health"),

    menuScreen: document.getElementById("menu-screen"),

    pauseScreen: document.getElementById("pause-screen"),

    endScreen: document.getElementById("end-screen"),

    startButton: document.getElementById("start-btn"),

    resumeButton: document.getElementById("resume-btn"),

    restartButton: document.getElementById("restart-btn"),

    quitButton: document.getElementById("quit-btn"),

    againButton: document.getElementById("again-btn"),

    endMenuButton: document.getElementById("end-menu-btn"),


    pauseWave: document.getElementById("pause-wave"),

    pauseScore: document.getElementById("pause-score"),

    pauseTowers: document.getElementById("pause-towers"),

    endKicker: document.getElementById("end-kicker"),

    endTitle: document.getElementById("end-title"),

    endDesc: document.getElementById("end-desc"),

    endScore: document.getElementById("end-score"),

    endWaves: document.getElementById("end-waves"),

    endTowers: document.getElementById("end-towers"),

    endTime: document.getElementById("end-time"),

    endBest: document.getElementById("end-best"),

    newBest: document.getElementById("new-best"),

    arenaButton: document.getElementById("arena-btn"),

    arenaHud: document.getElementById("arena-hud"),

    arenaP1Card: document.getElementById("arena-p1-card"),

    arenaP2Card: document.getElementById("arena-p2-card"),

    arenaP1Score: document.getElementById("arena-p1-score"),

    arenaP2Score: document.getElementById("arena-p2-score"),

    arenaP1Hp: document.getElementById("arena-p1-hp"),

    arenaP2Hp: document.getElementById("arena-p2-hp"),

    arenaP1Status: document.getElementById("arena-p1-status"),

    arenaP2Status: document.getElementById("arena-p2-status"),

    arenaP1Powers: document.getElementById("arena-p1-powers"),

    arenaP2Powers: document.getElementById("arena-p2-powers"),

    arenaTime: document.getElementById("arena-time"),

    arenaPauseScreen: document.getElementById("arena-pause-screen"),

    arenaPauseP1: document.getElementById("arena-pause-p1"),

    arenaPauseP2: document.getElementById("arena-pause-p2"),

    arenaResumeButton: document.getElementById("arena-resume-btn"),

    arenaRestartButton: document.getElementById("arena-restart-btn"),

    arenaQuitButton: document.getElementById("arena-quit-btn"),

    arenaEndScreen: document.getElementById("arena-end-screen"),

    arenaEndTitle: document.getElementById("arena-end-title"),

    arenaEndDesc: document.getElementById("arena-end-desc"),

    arenaEndP1: document.getElementById("arena-end-p1"),

    arenaEndP2: document.getElementById("arena-end-p2"),

    arenaEndTime: document.getElementById("arena-end-time"),

    arenaAgainButton: document.getElementById("arena-again-btn"),

    arenaMenuButton: document.getElementById("arena-menu-btn"),

    soundToggle: document.getElementById("sound-toggle"),

    soundState: document.getElementById("sound-state"),

  };



  // =========================================================================

  // Audio (small procedural synthesizer, no external assets)

  // =========================================================================



  const Sound = (() => {

    let audioContext = null;

    let master = null;

    let noiseBuffer = null;

    let muted = safeStorageGet(MUTE_KEY, "0") === "1";

    let volume = clamp(Number(safeStorageGet(VOLUME_KEY, "0.7")), 0, 1);

    if (!Number.isFinite(volume)) volume = 0.7;

    const MASTER_BASE = 0.3;

    function applyVolume() {
      if (master) {
        try { master.gain.value = MASTER_BASE * volume; } catch (error) {}
      }
      syncAssetAudio(volume,muted);
    }



    function init() {

      if (audioContext) {

        if (audioContext.state === "suspended") {

          audioContext.resume().catch(() => {});

        }

        return;

      }

      try {

        const AudioCtor = window.AudioContext || window.webkitAudioContext;

        if (!AudioCtor) return;

        audioContext = new AudioCtor();

        master = audioContext.createGain();

        master.gain.value = MASTER_BASE * volume;

        master.connect(audioContext.destination);



        const length = Math.floor(audioContext.sampleRate * 1.2);

        noiseBuffer = audioContext.createBuffer(1, length, audioContext.sampleRate);

        const data = noiseBuffer.getChannelData(0);

        let last = 0;

        for (let i = 0; i < length; i += 1) {

          const white = Math.random() * 2 - 1;

          last = last * 0.75 + white * 0.25;

          data[i] = last;

        }

      } catch (error) {

        audioContext = null;

      }

    }



    function ready() {

      if (!audioContext || !audioContext || !master || muted) return false;

      if (audioContext.state === "suspended") {

        audioContext.resume().catch(() => {});

      }

      return true;

    }



    function noise(duration, volume, filterType, frequency, q = 0.8, delay = 0) {

      if (!ready()) return;

      try {

        const now = audioContext.currentTime + delay;

        const source = audioContext.createBufferSource();

        source.buffer = noiseBuffer;

        source.loop = true;

        const filter = audioContext.createBiquadFilter();

        filter.type = filterType;

        filter.frequency.setValueAtTime(frequency, now);

        filter.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.45), now + duration);

        filter.Q.value = q;

        const gain = audioContext.createGain();

        gain.gain.setValueAtTime(0.0001, now);

        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.006);

        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        source.connect(filter);

        filter.connect(gain);

        gain.connect(master);

        source.start(now);

        source.stop(now + duration + 0.03);

      } catch (error) {

        // Audio is decorative; never let it interrupt gameplay.

      }

    }



    function tone(frequency, endFrequency, duration, type, volume, delay = 0) {

      if (!ready()) return;

      try {

        const now = audioContext.currentTime + delay;

        const osc = audioContext.createOscillator();

        osc.type = type;

        osc.frequency.setValueAtTime(Math.max(20, frequency), now);

        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);

        const gain = audioContext.createGain();

        gain.gain.setValueAtTime(0.0001, now);

        gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, volume), now + 0.004);

        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

        osc.connect(gain);

        gain.connect(master);

        osc.start(now);

        osc.stop(now + duration + 0.02);

      } catch (error) {

        // Ignore optional audio errors.

      }

    }



    syncAssetAudio(volume,muted);

    return {

      init,

      isMuted: () => muted,

      getVolume: () => volume,

      setVolume(value) {

        const parsed = Number(value);

        volume = clamp(Number.isFinite(parsed) ? parsed : 0, 0, 1);

        volume = Math.round(volume * 100) / 100;

        safeStorageSet(VOLUME_KEY, String(volume));

        applyVolume();

        return volume;

      },

      toggle() {

        muted = !muted;

        safeStorageSet(MUTE_KEY, muted ? "1" : "0");
        syncAssetAudio(volume,muted);

        if (!muted) init();

        return muted;

      },

      click() {

        tone(520, 720, 0.04, "square", 0.035);

      },

      shot(kind) {

        if (kind === "smg") {

          noise(0.055, 0.085, "bandpass", 2200, 0.9);

          tone(210, 80, 0.035, "square", 0.035);

        } else if (kind === "shotgun") {

          noise(0.2, 0.2, "lowpass", 850, 0.7);

          tone(105, 35, 0.16, "sine", 0.1);

          noise(0.09, 0.075, "highpass", 2800, 0.7);

        } else {

          noise(0.075, 0.11, "lowpass", 1900, 0.8);

          tone(180, 55, 0.06, "square", 0.045);

        }

      },

      enemyShot() {

        noise(0.045, 0.045, "bandpass", 1100, 1);

        tone(155, 80, 0.045, "sawtooth", 0.028);

      },

      towerWarning(kind) {
        if(kind==="boss") { tone(180,360,.28,"sawtooth",.045); tone(360,180,.22,"triangle",.035); }
        else if(kind==="air") { tone(390,760,.22,"sine",.04); }
        else { tone(540,310,.14,"triangle",.035); }
      },
      towerShot() {

        noise(0.16, 0.12, "lowpass", 700, 0.7);

        tone(90, 38, 0.15, "sine", 0.09);

      },

      hit() {

        tone(760, 460, 0.035, "square", 0.025);

      },

      kill() {

        noise(0.11, 0.055, "highpass", 1200, 0.6);

        tone(320, 110, 0.1, "triangle", 0.04);

      },

      hurt() {

        noise(0.14, 0.15, "lowpass", 420, 0.8);

        tone(120, 48, 0.16, "sawtooth", 0.08);

      },

      dash() {

        noise(0.13, 0.06, "bandpass", 1700, 0.7);

      },

      reload() {

        tone(300, 220, 0.03, "square", 0.03);

        tone(190, 240, 0.035, "square", 0.025, 0.055);

      },

      reloadDone() {

        tone(460, 580, 0.035, "square", 0.032);

        noise(0.03, 0.025, "highpass", 3000, 0.7);

      },

      empty() {

        tone(220, 170, 0.025, "square", 0.028);

      },

      pickup() {

        tone(610, 650, 0.06, "sine", 0.05);

        tone(930, 1120, 0.1, "sine", 0.045, 0.07);

      },

      explosion() {

        noise(0.55, 0.3, "lowpass", 480, 0.6);

        tone(90, 28, 0.48, "sine", 0.18);

        noise(0.18, 0.11, "highpass", 1700, 0.6);

      },

      wave() {

        tone(170, 145, 0.22, "sawtooth", 0.045);

        tone(220, 185, 0.22, "sawtooth", 0.04, 0.18);

        noise(0.16, 0.03, "bandpass", 700, 0.8, 0.02);

      },

      victory() {

        tone(330, 330, 0.16, "triangle", 0.07);

        tone(440, 440, 0.16, "triangle", 0.065, 0.14);

        tone(660, 660, 0.32, "triangle", 0.07, 0.28);

        tone(880, 880, 0.4, "sine", 0.045, 0.42);

      },

      defeat() {

        noise(0.5, 0.2, "lowpass", 360, 0.7);

        tone(150, 38, 0.7, "sawtooth", 0.075);

      },

    };

  })();



  // =========================================================================

  // Optional media slots (assets/media-manifest.json). All media is optional:

  // missing files, file:// pages, blocked autoplay and slow networks must

  // never block gameplay, so every hook degrades to a silent no-op.

  // =========================================================================

  function playAssetSound(name, fallback=null, options={}) {
    const sfx=window.AssaultSFX;
    if(!sfx || typeof sfx.play!=="function"){
      if(typeof fallback==="function") fallback();
      return Promise.resolve(false);
    }
    try {
      return Promise.resolve(sfx.play(name,options)).then(played=>{
        if(!played && typeof fallback==="function") fallback();
        return Boolean(played);
      }).catch(()=>{
        if(typeof fallback==="function") fallback();
        return false;
      });
    } catch(error) {
      if(typeof fallback==="function") fallback();
      return Promise.resolve(false);
    }
  }

  function syncAssetAudio(volume=Sound.getVolume(),muted=Sound.isMuted()) {
    window.AssaultSFX?.setLevel(volume,muted);
  }

  const MEDIA_MANIFEST_URL = "assets/media-manifest.json";

  const Media = (() => {

    let manifest = null;

    let loading = null;

    let introPlayed = false;

    let introDismissed = false;

    let activeIntroClose = null;

    let cueTimer = null;

    const probes = new Map();

    const httpProtocol = () => window.location.protocol === "http:" || window.location.protocol === "https:";

    function slotById(id) {

      const slots = Array.isArray(manifest?.slots) ? manifest.slots : [];

      return slots.find(slot => slot && slot.id === id && typeof slot.path === "string" && slot.path && slot.enabled !== false) || null;

    }

    function loadManifest() {

      if (manifest) return Promise.resolve(manifest);

      if (!httpProtocol() || typeof fetch !== "function") return Promise.resolve(null);

      if (!loading) {

        loading = fetch(MEDIA_MANIFEST_URL, { cache: "no-store" })

          .then(response => response.ok ? response.json() : null)

          .then(data => {

            if (data && Array.isArray(data.slots)) manifest = data;

            return manifest;

          })

          .catch(() => null);

      }

      return loading;

    }

    async function probe(id) {

      await loadManifest();

      const slot = slotById(id);

      if (!slot || !httpProtocol() || typeof fetch !== "function") return null;

      if (!probes.has(slot.path)) {

        probes.set(slot.path, fetch(slot.path, { method: "HEAD", cache: "no-store" })

          .then(response => (response.ok || response.status === 206) ? slot : null)

          .catch(() => null));

      }

      return probes.get(slot.path);

    }

    function dismissIntro() {

      introDismissed = true;

      if (activeIntroClose) activeIntroClose();

    }

    function playIntro(fromUserGesture = false) {

      if (introPlayed) return false;

      if (!fromUserGesture) return false;

      introPlayed = true;

      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;

      const overlay = document.getElementById("intro-overlay");

      const video = document.getElementById("intro-video");

      const skip = document.getElementById("intro-skip");

      if (!overlay || !video) return false;

      const slot = slotById("intro") || { path: "assets/video/intro.mp4", maxDuration: 8 };

      if (!httpProtocol() || introDismissed) return false;

      let closed = false;

      let guard = null;

      let limit = null;

      const close = () => {

        if (closed) return;

        closed = true;

        if (guard) window.clearTimeout(guard);

        if (limit) window.clearTimeout(limit);

        overlay.classList.add("is-hidden");

        overlay.setAttribute("aria-hidden", "true");

        overlay.dataset.state = "idle";

        try { video.pause(); video.removeAttribute("src"); video.load(); } catch (error) {}

        window.removeEventListener("keydown", onKey, true);

        document.removeEventListener("pointerdown", onPointer, true);

        skip?.removeEventListener("click", onSkip);

        if (activeIntroClose === close) activeIntroClose = null;

      };

      const onSkip = event => { event.preventDefault(); event.stopPropagation(); close(); };

      const onKey = () => { if (!closed) close(); };

      const onPointer = event => {
        if (closed || event.target === skip) return;
        if (video.muted) {
          video.muted = false;
          video.volume = 1;
          return;
        }
        close();
      };

      activeIntroClose = close;

      skip?.addEventListener("click", onSkip);

      window.addEventListener("keydown", onKey, true);

      document.addEventListener("pointerdown", onPointer, true);

      overlay.dataset.state = "loading";

      overlay.classList.remove("is-hidden");

      overlay.setAttribute("aria-hidden", "false");

      video.muted = false;
      video.volume = 1;

      video.playsInline = true;

      video.preload = "auto";

      const maxMs = clamp(Number(slot.maxDuration) || 6, 1, 12) * 1000;

      guard = window.setTimeout(close, 2500);

      video.addEventListener("ended", close, { once: true });

      video.addEventListener("error", close, { once: true });

      video.src = slot.path;

      try {

        video.play().then(() => {

          if (closed) return;

          if (guard) window.clearTimeout(guard);

          overlay.dataset.state = "playing";

          limit = window.setTimeout(close, maxMs);

        }).catch(close);

      } catch (error) { close(); }

      return true;

    }

    async function regionCue(regionName) {

      const cue = document.getElementById("region-cue");

      const video = document.getElementById("region-cue-video");

      const label = document.getElementById("region-cue-label");

      if (!cue || !video || !regionName) return;

      if (cueTimer) { window.clearTimeout(cueTimer); cueTimer = null; }

      const slug = String(regionName).toLowerCase().replace(/[^a-z0-9]+/g, "-");

      const slot = await probe("region-" + slug);

      if (!slot) { cue.classList.add("is-hidden"); return; }

      if (label) label.textContent = String(slot.caption || regionName).toUpperCase();

      try {

        video.muted = true;

        video.playsInline = true;

        video.src = slot.path;

        video.currentTime = 0;

        await video.play();

        cue.classList.remove("is-hidden");

        cueTimer = window.setTimeout(() => {

          cue.classList.add("is-hidden");

          try { video.pause(); } catch (error) {}

        }, clamp(Number(slot.maxDuration) || 3.2, 1, 5) * 1000);

      } catch (error) { cue.classList.add("is-hidden"); }

    }

    async function playCue(id) {

      const slot = await probe(id);

      if (!slot || typeof Audio !== "function" || Sound.isMuted()) return false;

      try {

        const audio = new Audio(slot.path);

        audio.volume = clamp(Number(slot.volume) || 0.6, 0, 1) * Sound.getVolume();

        audio.play().catch(() => {});

        return true;

      } catch (error) { return false; }

    }

    return {

      loadManifest, probe, playIntro, dismissIntro, regionCue, playCue,

      state: () => ({ manifest: Boolean(manifest), introPlayed, introOpen: Boolean(activeIntroClose) }),

    };

  })();



  // =========================================================================

  // Runtime state

  // =========================================================================



  const view = {

    w: window.innerWidth,

    h: window.innerHeight,

    dpr: Math.min(window.devicePixelRatio || 1, 2),

  };



  const camera = { x: 0, y: 0, shakeX: 0, shakeY: 0 };

  const mouse = { x: window.innerWidth / 2, y: window.innerHeight / 2, down: false, inside: true };

  const keys = new Set();
  let touchEnabled = false;
  const touchInput = {
    sticks: { move: { x: 0, y: 0 }, aim: { x: 0, y: 0 }, duel0: { x: 0, y: 0 }, duel1: { x: 0, y: 0 } },
    pointers: new Map(), fires: new Map(), aimAngle: null
  };

  function resetTouchInput() {
    touchInput.pointers.clear();
    touchInput.fires.clear();
    touchInput.aimAngle = null;
    for (const stick of Object.values(touchInput.sticks)) { stick.x = 0; stick.y = 0; }
    document.querySelectorAll(".stick-knob").forEach(knob => knob.style.removeProperty("transform"));
    document.querySelectorAll(".touch-controls .is-held").forEach(el => el.classList.remove("is-held"));
  }

  function bindTouchControls() {
    const coarse = window.matchMedia("(pointer: coarse)");
    const noHover = window.matchMedia("(hover: none)");
    let touchDetected = false;
    function applyMode() {
      touchEnabled = touchDetected || coarse.matches || (navigator.maxTouchPoints > 0 && noHover.matches);
      document.body.classList.toggle("touch-enabled", touchEnabled);
      resetTouchInput();
    }
    function noteTouch(event) {
      if (event.type === "touchstart" || event.pointerType === "touch" || event.pointerType === "pen") {
        if (!touchDetected) { touchDetected = true; applyMode(); }
      }
    }
    window.addEventListener("pointerdown", noteTouch, { capture: true, passive: true });
    window.addEventListener("touchstart", noteTouch, { capture: true, passive: true });
    if (coarse.addEventListener) coarse.addEventListener("change", applyMode);
    if (noHover.addEventListener) noHover.addEventListener("change", applyMode);
    applyMode();
    document.querySelectorAll("[data-stick]").forEach(el => {
      const name = el.dataset.stick;
      function move(event) {
        const p = touchInput.pointers.get(event.pointerId);
        if (!p || p.el !== el) return;
        event.preventDefault();
        const rect = el.getBoundingClientRect();
        const dx = event.clientX - (rect.left + rect.width / 2);
        const dy = event.clientY - (rect.top + rect.height / 2);
        const radius = rect.width * 0.34 || 1;
        const length = Math.hypot(dx, dy);
        const magnitude = Math.min(1, length / radius);
        const stick = touchInput.sticks[name];
        stick.x = length > 0 ? dx / length * magnitude : 0;
        stick.y = length > 0 ? dy / length * magnitude : 0;
        if (magnitude < 0.12) { stick.x = 0; stick.y = 0; }
        if (name === "aim" && magnitude >= 0.12) touchInput.aimAngle = Math.atan2(dy, dx);
        el.querySelector(".stick-knob").style.transform =
          "translate(" + (stick.x * radius) + "px," + (stick.y * radius) + "px)";
      }
      el.addEventListener("pointerdown", event => {
        if (!touchEnabled || G.state !== "playing" || [...touchInput.pointers.values()].some(p => p.el === el)) return;
        event.preventDefault();
        touchInput.pointers.set(event.pointerId, { el, name });
        el.setPointerCapture(event.pointerId);
        el.classList.add("is-held");
        move(event);
      });
      el.addEventListener("pointermove", move);
      const release = event => {
        const p = touchInput.pointers.get(event.pointerId);
        if (!p || p.el !== el) return;
        touchInput.pointers.delete(event.pointerId);
        touchInput.sticks[name].x = 0; touchInput.sticks[name].y = 0;
        el.querySelector(".stick-knob").style.removeProperty("transform");
        el.classList.remove("is-held");
      };
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => el.addEventListener(type, release));
    });
    document.querySelectorAll("[data-fire]").forEach(el => {
      el.addEventListener("pointerdown", event => {
        if (!touchEnabled || G.state !== "playing") return;
        event.preventDefault(); el.setPointerCapture(event.pointerId);
        touchInput.fires.set(event.pointerId, el.dataset.fire); el.classList.add("is-held");
      });
      const release = event => {
        touchInput.fires.delete(event.pointerId); el.classList.remove("is-held");
      };
      ["pointerup", "pointercancel", "lostpointercapture"].forEach(type => el.addEventListener(type, release));
    });
    document.querySelectorAll("[data-action]").forEach(el => el.addEventListener("click", () => {
      if (!touchEnabled || G.state !== "playing") return;
      const action = el.dataset.action;
      if (action === "pause") togglePause();
      else if (G.mode === "arena") return;
      else if (action === "reload") startReload();
      else if (action === "dash") attemptDash();

      else if (action === "map" && G.mode === "sandbox") toggleRunMap();
      else if (action === "track" && G.mode === "sandbox" && sandboxRun.extraction)
        sandboxRun.trackExtraction = !sandboxRun.trackExtraction;
      else if (action === "weapon" && player) {
        selectWeapon(loadout[(loadout.indexOf(player.weapon) + 1) % loadout.length]);
      }
    }));
    window.addEventListener("blur", resetTouchInput);
  }



  const G = {

    state: "menu",

    mode: "campaign",

    clock: 0,

    time: 0,

    score: 0,

    wave: 1,

    best: Number(safeStorageGet(BEST_KEY, "0")) || 0,

    end: null,

    shake: 0,

    hitMarker: 0,

    toSpawn: [],

    spawnTimer: 0,

    breakTimer: null,

    maxActive: 8,

    elapsed: 0,

    debugInvincible: false,

  };



  let player = null;

  let walls = [];

  let towers = [];

  let enemies = [];

  let bullets = [];

  let particles = [];

  let pickups = [];

  let floatTexts = [];

  let decals = [];

  let campaignBackground = null;

  let arenaBackground = null;

  let backgroundCanvas = null;

  let navGrid = null;

  let announceTimeout = 0;

  let lastFrame = performance.now();

  let lastHudState = {};

  let lastArenaHudState = {};



  // Moving Guns local-duel state.

  let arena = null;

  let arenaPlayers = [];

  let arenaWalls = [];

  let arenaBullets = [];

  let arenaPickups = [];



  // =========================================================================

  // Canvas setup and background

  // =========================================================================



  function resizeCanvas() {

    view.w = window.innerWidth;

    view.h = window.innerHeight;

    view.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.max(1, Math.round(view.w * view.dpr));

    canvas.height = Math.max(1, Math.round(view.h * view.dpr));

    canvas.style.width = `${view.w}px`;

    canvas.style.height = `${view.h}px`;

    context.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    context.imageSmoothingEnabled = true;

    if (player) updateCamera(0, true);

  }



  function buildBackground() {

    const bg = document.createElement("canvas");

    bg.width = WORLD.w;

    bg.height = WORLD.h;

    const c = bg.getContext("2d");

    const random = mulberry32(0x1a2b3c4d);



    const base = c.createLinearGradient(0, 0, WORLD.w, WORLD.h);

    base.addColorStop(0, "#11181b");

    base.addColorStop(0.45, "#0e1417");

    base.addColorStop(1, "#0b1012");

    c.fillStyle = base;

    c.fillRect(0, 0, WORLD.w, WORLD.h);



    // Big worn floor plates.

    for (let y = 0; y < WORLD.h; y += 180) {

      for (let x = 0; x < WORLD.w; x += 180) {

        const tone = 0.012 + random() * 0.018;

        c.fillStyle = random() > 0.5 ? `rgba(180, 212, 204, ${tone})` : `rgba(0, 0, 0, ${tone + 0.01})`;

        c.fillRect(x + 1, y + 1, 178, 178);

      }

    }



    // Fine grid and expansion joints.

    c.lineWidth = 1;

    for (let x = 0; x <= WORLD.w; x += 90) {

      c.strokeStyle = x % 360 === 0 ? "rgba(150, 190, 180, 0.06)" : "rgba(150, 190, 180, 0.026)";

      c.beginPath();

      c.moveTo(x + 0.5, 0);

      c.lineTo(x + 0.5, WORLD.h);

      c.stroke();

    }

    for (let y = 0; y <= WORLD.h; y += 90) {

      c.strokeStyle = y % 360 === 0 ? "rgba(150, 190, 180, 0.06)" : "rgba(150, 190, 180, 0.026)";

      c.beginPath();

      c.moveTo(0, y + 0.5);

      c.lineTo(WORLD.w, y + 0.5);

      c.stroke();

    }



    // Central operating lane.

    const lane = c.createLinearGradient(0, 650, 0, 1080);

    lane.addColorStop(0, "rgba(0, 0, 0, 0)");

    lane.addColorStop(0.5, "rgba(0, 0, 0, 0.2)");

    lane.addColorStop(1, "rgba(0, 0, 0, 0)");

    c.fillStyle = lane;

    c.fillRect(560, 650, 1280, 430);



    c.save();

    c.globalAlpha = 0.16;

    c.strokeStyle = "#c6a868";

    c.lineWidth = 5;

    c.setLineDash([42, 38]);

    c.beginPath();

    c.moveTo(1200, 105);

    c.lineTo(1200, 1595);

    c.stroke();

    c.setLineDash([28, 34]);

    c.beginPath();

    c.moveTo(110, 860);

    c.lineTo(2290, 860);

    c.stroke();

    c.restore();



    // Painted sector markings.

    c.save();

    c.translate(1200, 855);

    c.rotate(-Math.PI / 2);

    c.fillStyle = "rgba(188, 220, 210, 0.022)";

    c.font = "700 138px Bahnschrift, Arial Narrow, sans-serif";

    c.textAlign = "center";

    c.textBaseline = "middle";

    c.fillText("SECTOR 07", 0, 0);

    c.restore();



    c.save();

    c.globalAlpha = 0.06;

    c.strokeStyle = "#8ab8ae";

    c.lineWidth = 2;

    for (let i = 0; i < 32; i += 1) {

      const x = random() * WORLD.w;

      const y = random() * WORLD.h;

      c.beginPath();

      c.moveTo(x, y);

      let px = x;

      let py = y;

      const segments = randInt(2, 5);

      for (let j = 0; j < segments; j += 1) {

        px += rand(-55, 55);

        py += rand(-38, 38);

        c.lineTo(px, py);

      }

      c.stroke();

    }

    c.restore();



    // Oil and water stains.

    for (let i = 0; i < 26; i += 1) {

      const x = random() * WORLD.w;

      const y = random() * WORLD.h;

      const radius = rand(28, 130);

      const stain = c.createRadialGradient(x, y, 0, x, y, radius);

      stain.addColorStop(0, `rgba(2, 6, 7, ${rand(0.12, 0.28)})`);

      stain.addColorStop(1, "rgba(2, 6, 7, 0)");

      c.fillStyle = stain;

      c.beginPath();

      c.ellipse(x, y, radius, radius * rand(0.35, 0.8), random() * TAU, 0, TAU);

      c.fill();

    }



    // Small ground debris.

    for (let i = 0; i < 900; i += 1) {

      const x = random() * WORLD.w;

      const y = random() * WORLD.h;

      const size = rand(0.5, 2.2);

      c.fillStyle = random() > 0.7 ? "rgba(186, 203, 190, 0.11)" : "rgba(0, 0, 0, 0.22)";

      c.fillRect(x, y, size, size * rand(0.4, 1.4));

    }



    // Watchtower painted pads.

    for (const tower of TOWER_DEFS) {

      c.save();

      c.translate(tower.x, tower.y);

      c.fillStyle = "rgba(0, 0, 0, 0.2)";

      c.beginPath();

      c.arc(0, 0, 98, 0, TAU);

      c.fill();

      c.strokeStyle = "rgba(255, 180, 94, 0.16)";

      c.lineWidth = 2;

      c.setLineDash([9, 13]);

      c.beginPath();

      c.arc(0, 0, 88, 0, TAU);

      c.stroke();

      c.setLineDash([]);

      c.strokeStyle = "rgba(255, 180, 94, 0.1)";

      c.lineWidth = 8;

      for (let a = 0; a < TAU; a += TAU / 8) {

        c.beginPath();

        c.arc(0, 0, 103, a + 0.03, a + 0.26);

        c.stroke();

      }

      c.fillStyle = "rgba(255, 180, 94, 0.12)";

      c.font = "600 11px Consolas, monospace";

      c.textAlign = "center";

      c.textBaseline = "middle";

      c.fillText(`TWR-${tower.id}`, 0, 121);

      c.restore();

    }



    // Perimeter barriers.

    c.fillStyle = "#070b0c";

    c.fillRect(0, 0, WORLD.w, 28);

    c.fillRect(0, WORLD.h - 28, WORLD.w, 28);

    c.fillRect(0, 0, 28, WORLD.h);

    c.fillRect(WORLD.w - 28, 0, 28, WORLD.h);



    for (let x = 0; x < WORLD.w; x += 92) {

      c.fillStyle = x % 184 === 0 ? "rgba(255, 180, 94, 0.17)" : "rgba(255, 255, 255, 0.04)";

      c.fillRect(x, 5, 42, 5);

      c.fillRect(x + 22, WORLD.h - 13, 42, 5);

    }

    for (let y = 0; y < WORLD.h; y += 92) {

      c.fillStyle = y % 184 === 0 ? "rgba(255, 180, 94, 0.14)" : "rgba(255, 255, 255, 0.035)";

      c.fillRect(5, y, 5, 42);

      c.fillRect(WORLD.w - 13, y + 18, 5, 42);

    }



    // Boundary warning line.

    c.strokeStyle = "rgba(255, 180, 94, 0.1)";

    c.lineWidth = 1;

    c.setLineDash([6, 10]);

    c.strokeRect(38.5, 38.5, WORLD.w - 77, WORLD.h - 77);

    c.setLineDash([]);



    campaignBackground = bg;

    backgroundCanvas = bg;

  }



  function buildArenaBackground() {

    const bg = document.createElement("canvas");

    bg.width = ARENA.w;

    bg.height = ARENA.h;

    const c = bg.getContext("2d");

    const random = mulberry32(0x5eeda11a);



    const base = c.createLinearGradient(0, 0, ARENA.w, ARENA.h);

    base.addColorStop(0, "#111a1d");

    base.addColorStop(0.5, "#0d1417");

    base.addColorStop(1, "#0b1113");

    c.fillStyle = base;

    c.fillRect(0, 0, ARENA.w, ARENA.h);



    // Floor plates.

    for (let y = 0; y < ARENA.h; y += 160) {

      for (let x = 0; x < ARENA.w; x += 160) {

        const tone = 0.012 + random() * 0.018;

        c.fillStyle = random() > 0.5 ? `rgba(180, 212, 204, ${tone})` : `rgba(0, 0, 0, ${tone + 0.012})`;

        c.fillRect(x + 1, y + 1, 158, 158);

      }

    }



    // Fine grid.

    c.lineWidth = 1;

    for (let x = 0; x <= ARENA.w; x += 80) {

      c.strokeStyle = x % 320 === 0 ? "rgba(150, 190, 180, 0.065)" : "rgba(150, 190, 180, 0.028)";

      c.beginPath();

      c.moveTo(x + 0.5, 0);

      c.lineTo(x + 0.5, ARENA.h);

      c.stroke();

    }

    for (let y = 0; y <= ARENA.h; y += 80) {

      c.strokeStyle = y % 320 === 0 ? "rgba(150, 190, 180, 0.065)" : "rgba(150, 190, 180, 0.028)";

      c.beginPath();

      c.moveTo(0, y + 0.5);

      c.lineTo(ARENA.w, y + 0.5);

      c.stroke();

    }



    // Centre duelling circle and cross lanes.

    c.save();

    c.translate(ARENA.w / 2, ARENA.h / 2);

    const centreGlow = c.createRadialGradient(0, 0, 20, 0, 0, 330);

    centreGlow.addColorStop(0, "rgba(242, 242, 242, 0.055)");

    centreGlow.addColorStop(1, "rgba(242, 242, 242, 0)");

    c.fillStyle = centreGlow;

    c.beginPath();

    c.arc(0, 0, 330, 0, TAU);

    c.fill();

    c.strokeStyle = "rgba(154, 210, 198, 0.14)";

    c.lineWidth = 2;

    c.setLineDash([18, 14]);

    c.beginPath();

    c.arc(0, 0, 206, 0, TAU);

    c.stroke();

    c.setLineDash([]);

    c.strokeStyle = "rgba(154, 210, 198, 0.07)";

    c.lineWidth = 1;

    c.beginPath();

    c.arc(0, 0, 250, 0, TAU);

    c.stroke();

    c.fillStyle = "rgba(188, 220, 210, 0.028)";

    c.font = "700 96px Bahnschrift, Arial Narrow, sans-serif";

    c.textAlign = "center";

    c.textBaseline = "middle";

    c.fillText("DUEL GRID", 0, 0);

    c.restore();



    // Painted spawn pads.

    ARENA_SPAWNS.forEach((spawn, index) => {

      const def = ARENA_PLAYER_DEFS[index];

      c.save();

      c.translate(spawn.x, spawn.y);

      c.fillStyle = "rgba(0, 0, 0, 0.22)";

      c.beginPath();

      c.arc(0, 0, 58, 0, TAU);

      c.fill();

      c.strokeStyle = index === 0 ? "rgba(242, 242, 242, 0.34)" : "rgba(255, 180, 94, 0.34)";

      c.lineWidth = 2;

      c.setLineDash([10, 9]);

      c.beginPath();

      c.arc(0, 0, 50, 0, TAU);

      c.stroke();

      c.setLineDash([]);

      c.strokeStyle = index === 0 ? "rgba(242, 242, 242, 0.18)" : "rgba(255, 180, 94, 0.18)";

      c.lineWidth = 8;

      for (let a = 0; a < TAU; a += TAU / 8) {

        c.beginPath();

        c.arc(0, 0, 59, a + 0.03, a + 0.28);

        c.stroke();

      }

      c.fillStyle = index === 0 ? "rgba(242, 242, 242, 0.55)" : "rgba(255, 180, 94, 0.55)";

      c.font = "700 11px Consolas, monospace";

      c.textAlign = "center";

      c.textBaseline = "middle";

      c.fillText(`${def.short} // START`, 0, 76);

      c.restore();

    });



    // Worn diagonal lane stripes toward the flanks.

    c.save();

    c.globalAlpha = 0.12;

    c.strokeStyle = "#c6a868";

    c.lineWidth = 4;

    c.setLineDash([34, 30]);

    c.beginPath();

    c.moveTo(120, 160);

    c.lineTo(120, 840);

    c.moveTo(ARENA.w - 120, 160);

    c.lineTo(ARENA.w - 120, 840);

    c.stroke();

    c.restore();



    // Stains, scuffs and debris.

    for (let i = 0; i < 22; i += 1) {

      const x = random() * ARENA.w;

      const y = random() * ARENA.h;

      const radius = rand(26, 110);

      const stain = c.createRadialGradient(x, y, 0, x, y, radius);

      stain.addColorStop(0, `rgba(2, 6, 7, ${rand(0.12, 0.26)})`);

      stain.addColorStop(1, "rgba(2, 6, 7, 0)");

      c.fillStyle = stain;

      c.beginPath();

      c.ellipse(x, y, radius, radius * rand(0.35, 0.8), random() * TAU, 0, TAU);

      c.fill();

    }

    for (let i = 0; i < 520; i += 1) {

      const x = random() * ARENA.w;

      const y = random() * ARENA.h;

      const size = rand(0.5, 2);

      c.fillStyle = random() > 0.7 ? "rgba(186, 203, 190, 0.11)" : "rgba(0, 0, 0, 0.22)";

      c.fillRect(x, y, size, size * rand(0.4, 1.4));

    }



    // Perimeter frame.

    c.fillStyle = "#060a0b";

    c.fillRect(0, 0, ARENA.w, 22);

    c.fillRect(0, ARENA.h - 22, ARENA.w, 22);

    c.fillRect(0, 0, 22, ARENA.h);

    c.fillRect(ARENA.w - 22, 0, 22, ARENA.h);

    for (let x = 0; x < ARENA.w; x += 76) {

      c.fillStyle = x % 152 === 0 ? "rgba(255, 180, 94, 0.18)" : "rgba(255, 255, 255, 0.04)";

      c.fillRect(x, 4, 36, 4);

      c.fillRect(x + 18, ARENA.h - 9, 36, 4);

    }

    for (let y = 0; y < ARENA.h; y += 76) {

      c.fillStyle = y % 152 === 0 ? "rgba(255, 180, 94, 0.16)" : "rgba(255, 255, 255, 0.035)";

      c.fillRect(4, y, 4, 36);

      c.fillRect(ARENA.w - 9, y + 16, 4, 36);

    }

    c.strokeStyle = "rgba(255, 180, 94, 0.11)";

    c.lineWidth = 1;

    c.setLineDash([6, 10]);

    c.strokeRect(30.5, 30.5, ARENA.w - 61, ARENA.h - 61);

    c.setLineDash([]);



    arenaBackground = bg;

  }



  // =========================================================================

  // Level setup

  // =========================================================================



  function freshWeapons() {

    const result = {};

    for (const key of loadout) {

      const def = WEAPONS[key];

      result[key] = {

        mag: def.startMag,

        reserve: def.startReserve,

      };

    }

    return result;

  }



  function buildLevel() {

    walls = WALL_DEFS.map((definition, index) => {

      const crate = definition.kind === "crate";

      const random = mulberry32(index * 7919 + 13);

      const cracks = [];

      if (crate) {

        for (let i = 0; i < 6; i += 1) {

          cracks.push({

            x1: random() * (definition.w - 10) + 5,

            y1: random() * (definition.h - 10) + 5,

            x2: random() * (definition.w - 10) + 5,

            y2: random() * (definition.h - 10) + 5,

          });

        }

      }

      return {

        ...definition,

        alive: true,

        hp: crate ? 170 : Infinity,

        maxHp: crate ? 170 : Infinity,

        cracks,

      };

    });



    towers = TOWER_DEFS.map((definition, index) => ({

      ...definition,

      radius: 56,

      hp: TOWER_MAX_HP,

      maxHp: TOWER_MAX_HP,

      angle: -Math.PI / 2 + index * 0.3,

      fireTimer: rand(1.2, 2.2),

      alive: true,

      flash: 0,

      recoil: 0,

      hasLos: false,

      pulse: rand(0, TAU),

    }));



    player = {

      x: SPAWN.x,

      y: SPAWN.y,

      radius: 15,

      hp: PLAYER_MAX_HP,

      maxHp: PLAYER_MAX_HP,

      aim: -Math.PI / 2,

      vx: 0,

      vy: 0,

      speed: 262,

      weapon: loadout[0],

      weapons: freshWeapons(),

      fireCooldown: 0,

      reloadTimer: 0,

      reloadTotal: 0,

      emptyTimer: 0,

      muzzle: 0,

      recoil: 0,

      recoilVisual: 0,

      dashTime: 0,

      dashCooldown: 0,

      dashAngle: 0,

      dashParticleTimer: 0,

      invulnerable: 0,

      hurtFlash: 0,

      step: 0,

      walkPhase: 0,

      moving: false,

      alive: true,

      dustTimer: 0,

      ghostTimer: 0,

    };



    enemies = [];

    bullets = [];

    particles = [];

    pickups = [];

    floatTexts = [];

    decals = [];

    navGrid = null;



    G.state = G.state === "menu" ? "menu" : G.state;

    G.time = 0;

    G.elapsed = 0;

    G.score = 0;

    G.wave = 1;

    G.end = null;

    G.shake = 0;

    G.hitMarker = 0;

    G.toSpawn = [];

    G.spawnTimer = 0;

    G.breakTimer = null;

    G.maxActive = 8;

    G.debugInvincible = false;
    bonusGun = null;

    lastHudState = {};



    mouse.down = false;

    mouse.x = view.w / 2 + 120;

    mouse.y = view.h / 2 - 60;

    keys.clear();



    updateTowerPips();

    updateHud(true);

    updateCamera(0, true);

  }



  // =========================================================================

  // Main flow

  // =========================================================================



  function setSandboxHud(enabled) {

    document.querySelector(".obj-title").textContent = enabled ? "SANDBOX COMBAT" : "DESTROY THE WATCHTOWERS";

    document.getElementById("tower-pips").classList.toggle("is-hidden", enabled);

    document.getElementById("sandbox-status").classList.toggle("is-hidden", !enabled);

    document.getElementById("sandbox-hint").classList.toggle("is-hidden", !enabled);

    document.querySelector(".objective-panel .panel-head span").textContent = enabled ? "SANDBOX // LIVE" : "PRIMARY OBJECTIVE";

    document.getElementById("tower-counter").classList.toggle("is-hidden", enabled);
    document.getElementById("sandbox-region-label").classList.toggle("is-hidden", !enabled);
    document.body.classList.toggle("is-sandbox", enabled);
    document.getElementById("campaign-region")?.classList.toggle("is-hidden",enabled);

  }



  function startSandbox() {

    startGame();

    G.mode = "sandbox";

    G.toSpawn = [];

    const selected = document.getElementById("difficulty-select").value;

    sandboxDifficulty = Object.hasOwn(SANDBOX_DIFFICULTIES, selected) ? selected : "normal";

    const profile = sandboxProfile();

    for (const tower of towers) {

      tower.maxHp = Math.round(TOWER_MAX_HP * profile.towerHp);

      tower.hp = tower.maxHp;

    }

    for (const def of SANDBOX_TOWERS) {

      const maxHp = Math.round(TOWER_MAX_HP * profile.towerHp);

      towers.push({ ...def, radius: 56, hp: maxHp, maxHp, angle: 0, fireTimer: rand(1, 2), alive: true, flash: 0, recoil: 0, hasLos: false, pulse: rand(0, TAU) });

    }

    enemies = [];

    sandboxFireCounts = { bots: 0, towers: 0 };

    sandboxBuffs = { rapid: 0, speed: 0, overcharge: 0, dash: 0, shield: 0, support: 0, laser: 0 };
    sandboxPowerEffects = [];
    supportDrones = [];
    shieldPoints = 0;

    sandboxHazards = [];
    sandboxFireFields = [];

    sandboxRun = {

      round: 1, kills: 0, lives: 3, relay: null, relayDone: false, extraction: null,

      eventTimer: 35, eventTime: 0, gear: {}, mission: null, missionDeck: [], discovered: new Set(),

      weaponMod: null,

      lastContact: null, contactTime: 0, event: "", extracted: false, currentRegion: null,

      regionEventTimer: 0, regionEventTime: 0, regionEventPattern: null, extractPulse: 0

    };

    for (const region of SANDBOX_REGIONS) {

      walls.push({ x: region.lx - 70, y: region.ly - 40, w: 140, h: 80, kind: "concrete", alive: true, hp: Infinity, maxHp: Infinity, cracks: [] });

    }

    sandboxSites = [];

    sandboxDirector = { nextId: 0, deployTimer: 2, squads: new Map(), recentSpawns: [] };

    gearRewardAdvances = false;

    weaponCacheChoiceOpen = false;

    sandboxWeaponCacheChoices = [];

    setupSandboxRegions();

    beginMission();

    deploySandboxSquad(["grunt", "scout", "defender", "support"]);

    const variants = ["fire", "air", "swarm", "pulse", "long", "field"];

    towers.forEach((tower, i) => {

      tower.variant = variants[i % variants.length];

      tower.phase = "ready";

      tower.phaseTimer = rand(0.8, 2);

      tower.lockAngle = tower.angle;

      tower.lockX = tower.x;

      tower.lockY = tower.y;

      tower.attackCycle = 0;

      tower.bossPhase = 1;

      tower.enraged = false;

    });

    if(career.supply) {
      if(career.supply==="ammo") {
        for(const key of loadout) if(player.weapons[key].reserve!==Infinity)
          player.weapons[key].reserve+=WEAPONS[key].magSize;
      } else if(career.supply==="shield") { sandboxBuffs.shield=15; shieldPoints=60; }
      else if(career.supply==="rapid") sandboxBuffs.rapid=15;
      career.supply=null; saveCareer();
    }

    const bossHp = Math.round(TOWER_MAX_HP * profile.towerHp * 2.2);
    towers.push({ id: "Z", area: "Ground Zero", x: 1800, y: 960, radius: 82,
      hp: bossHp, maxHp: bossHp, angle: 0, alive: true, flash: 0, recoil: 0,
      variant: "boss", phase: "ready", phaseTimer: 2, lockAngle: 0, attackCycle: 0,
      bossPhase: 1, enraged: false, lockX: 1800, lockY: 960, hasLos: false, pulse: rand(0, TAU) });

    sandboxDropTimer = 1;
    bonusGun = null;

    setSandboxHud(true);

    announce("SANDBOX", "ACTIVE BOTS // WATCHTOWERS // LOOT", "teal");

    updateSandboxStatus();

  }



  function inCentralRegion(x, y) {
    const r = CENTRAL_REGION;
    return window.AssaultTerrain.shieldDistance((x-r.x)/r.w,(y-r.y)/r.h) >= 0;
  }

  function sandboxRegion(x, y) {
    if (inCentralRegion(x, y)) return CENTRAL_REGION;
    return SANDBOX_REGIONS[(y >= 1250 ? 2 : 0) + (x >= 1800 ? 1 : 0)];
  }

  function deploySandboxSquad(types, fixedPoint = null) {

    const recent = (sandboxDirector.recentSpawns ||= []);

    const now = G.time;

    for (let i = recent.length - 1; i >= 0; i--) if (now - recent[i].time > 14) recent.splice(i, 1);

    const extraction = sandboxRun?.extraction;

    const extractionClear = extraction ? (sandboxRun.extracting ? 480 : 240) : 0;

    function safeSpawn(x, y, minPlayerDistance) {

      if (circleBlocked(x, y, 65)) return false;

      if (x < WORLD.pad + 90 || y < WORLD.pad + 90 || x > WORLD.w - WORLD.pad - 90 || y > WORLD.h - WORLD.pad - 90) return false;

      if (minPlayerDistance && distance(x, y, player.x, player.y) < minPlayerDistance) return false;

      if (extraction && distance(x, y, extraction.x, extraction.y) < extractionClear) return false;

      return true;

    }

    let point = null;

    if (fixedPoint) {

      const fx = fixedPoint.x, fy = fixedPoint.y;

      if (safeSpawn(fx, fy, 180)) point = { x: fx, y: fy };

      else {

        for (let i = 0; i < 40 && !point; i++) {

          const a = rand(0, TAU), d = rand(12, 65);

          const x = fx + Math.cos(a) * d, y = fy + Math.sin(a) * d;

          if (safeSpawn(x, y, 180)) point = { x, y };

        }

      }

    }

    if (!point) {

      let best = null, bestScore = -Infinity;

      for (let i = 0; i < 90; i++) {

        const a = rand(0, TAU), d = rand(680, 1000);

        const x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;

        if (!safeSpawn(x, y, 560)) continue;

        const angle = Math.atan2(y - player.y, x - player.x);

        const recentPenalty = recent.some(r => Math.abs(Math.atan2(Math.sin(angle - r.angle), Math.cos(angle - r.angle))) < 0.65);

        const visible = lineOfSight(x, y, player.x, player.y);

        const score = (visible ? 0 : 3) + (recentPenalty ? -4 : 2) + rand(0, 1);

        if (score > bestScore) { bestScore = score; best = { x, y }; }

        if (score >= 4.5) break;

      }

      if (best) point = best;

    }

    if (!point) {

      for (let i = 0; i < 70 && !point; i++) {

        const a = rand(0, TAU), d = rand(560, 860);

        const x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;

        if (safeSpawn(x, y, 460)) point = { x, y };

      }

    }

    if (!point) {

      // Deterministic far-corner fallback that still respects collision bounds,

      // player spacing and the extraction safe zone.

      const margin = WORLD.pad + 100;

      let best = null, bestDistance = -1;

      for (let y = margin; y <= WORLD.h - margin; y += 130) {

        for (let x = margin; x <= WORLD.w - margin; x += 130) {

          if (!safeSpawn(x, y, 0)) continue;

          const d = distance(x, y, player.x, player.y);

          if (d > bestDistance) { bestDistance = d; best = { x, y }; }

        }

      }

      point = best || findFreeNear(player, 460, 700);

    }

    recent.push({ angle: Math.atan2(point.y - player.y, point.x - player.x), time: now });

    if (recent.length > 5) recent.shift();

    const id = ++sandboxDirector.nextId;

    const squad = { id, point, patrol: findFreeNear(sandboxRun.mission.point, 180, 420), age: 0,

      contact: null, contactAge: Infinity, members: [], deployUntil: G.time + 2.5 };

    sandboxDirector.squads.set(id, squad);

    types.forEach((type, slot) => {

      const position = findFreeNear(point, 15, 85);

      spawnEnemy(type, position);

      const e = enemies[enemies.length - 1];

      e.squadId = id; e.slot = slot; e.spawnTime = 1.55 + slot * 0.2; e.spawnDuration = e.spawnTime;

      e.brainTimer = 0; e.goal = null; e.detour = 0; e.detourSide = slot % 2 ? 1 : -1;

      e.stuckTimer = 1.2; e.stuckX = e.x; e.stuckY = e.y;

      squad.members.push(e);

    });

    addRing(point.x, point.y, 25, 105, "rgba(255,125,80,0.7)", 1.1);

    return { id, point };

  }



  function updateSandboxDirector(dt) {

    const director = sandboxDirector;

    director.deployTimer -= dt;

    if (director.deployTimer <= 0) {

      const alive = enemies.filter(e => !e.dead).length;

      const central = inCentralRegion(player.x, player.y);
      const room = sandboxProfile().botLimit + (central ? 5 : 0) - alive;

      if (room > 0) {

        const roles = ["grunt", "scout", "defender", "support", "brute"];

        if (sandboxRun.round >= 3) roles.push("elite");

        const types = [roles[randInt(0, roles.length - 1)]];

        if (room >= 2 && Math.random() < 0.75) types.push("scout");

        if (room >= 3 && Math.random() < 0.4) types.push("support");

        deploySandboxSquad(types);

      }

      director.deployTimer = sandboxProfile().spawn * rand(1.8, 2.6) * (inCentralRegion(player.x, player.y) ? (sandboxRun.regionEventTime>0 ? 0.3 : 0.45) : 1);

    }

    for (const [id, squad] of director.squads) {

      squad.age += dt; squad.contactAge += dt;

      squad.members = squad.members.filter(e => !e.dead);

      if (!squad.members.length) { director.squads.delete(id); continue; }

      for (const e of squad.members) {

        if (e.spawnTime > 0) continue;

        const d = distance(e.x, e.y, player.x, player.y);

        const fog = siteAt(player.x, player.y, "fog");

        if (d < (fog ? 230 : sandboxProfile().botRange) && lineOfSight(e.x, e.y, player.x, player.y)) {

          squad.contact = { x: player.x, y: player.y, vx: player.vx, vy: player.vy };

          squad.contactAge = 0;

          break;

        }

      }

    }

    // Nearby squads share recent sightings through the simulation's radio.

    for (const squad of director.squads.values()) {

      if (squad.contactAge < 1) continue;

      for (const other of director.squads.values()) {

        if (other.contactAge < 1 && distance(squad.point.x, squad.point.y, other.point.x, other.point.y) < 850) {

          squad.contact = { ...other.contact }; squad.contactAge = other.contactAge + 0.5; break;

        }

      }

    }

    director.historyTimer = (director.historyTimer || 0) - dt;

    if (director.historyTimer <= 0) {

      director.historyTimer = 0.5;

      director.history ||= [];

      if ([...director.squads.values()].some(s=>s.contactAge===0)) director.history.push({ x: player.x, y: player.y });

      if (director.history.length > 12) director.history.shift();

    }

  }



  function sandboxBotGoal(e, dt) {

    const squad = sandboxDirector.squads.get(e.squadId);

    e.brainTimer -= dt;

    e.detour = Math.max(0, e.detour - dt);

    e.stuckTimer -= dt;

    if (e.stuckTimer <= 0) {

      if (distance(e.x, e.y, e.stuckX, e.stuckY) < 18) {

        e.detourSide *= -1; e.detour = 2; e.brainTimer = 0; e.path = null;

      }

      e.stuckX = e.x; e.stuckY = e.y; e.stuckTimer = 1.2;

    }

    if (e.brainTimer <= 0 || !e.goal) {

      e.brainTimer = rand(0.8, 1.25);

      const contact = squad && squad.contactAge < 4 ? squad.contact : null;

      let desired;

      if (!contact) {

        const center = squad ? (squad.age < 3.5 ? squad.point : squad.patrol) : { x: e.anchorX, y: e.anchorY };

        const a = (e.slot || 0) * 2.1 + G.time * 0.25;

        desired = { x: center.x + Math.cos(a) * 65, y: center.y + Math.sin(a) * 65 };

      } else if (squad.age < 3 && distance(e.x, e.y, squad.point.x, squad.point.y) > 100) {

        desired = squad.point;

      } else {

        const slot = (e.slot || 0) + (e.squadId % 4) * 0.25;

        const history = sandboxDirector.history || [];

        const revisits = history.slice(0, -3).filter(p => distance(p.x, p.y, contact.x, contact.y) < 95).length;

        const lead = Math.min(0.8, 0.25 + revisits * 0.12);

        const a = slot * 2.399 + squad.id * 0.7 + Math.sin(G.time * 0.4 + slot) * 0.22 + (e.detour > 0 ? e.detourSide * 1.2 : 0);

        const radius = e.type === "scout" ? 190 : e.type === "support" ? 350 :

          e.type === "defender" ? 300 : e.type === "elite" ? 230 : 260;

        desired = { x: contact.x + contact.vx * lead + Math.cos(a) * radius,

          y: contact.y + contact.vy * lead + Math.sin(a) * radius };

        const heading = Math.hypot(contact.vx, contact.vy) > 20
          ? Math.atan2(contact.vy, contact.vx) : Math.atan2(contact.y-squad.point.y, contact.x-squad.point.x);
        const side = (e.slot || 0) % 2 ? 1 : -1;
        if (e.type === "scout" || e.type === "elite") {
          const flank = heading + side * Math.PI / 2;
          desired = { x: contact.x + contact.vx*.55 + Math.cos(flank)*210,
            y: contact.y + contact.vy*.55 + Math.sin(flank)*210 };
        } else if (e.type === "defender" || e.type === "brute") {
          desired = { x: contact.x + Math.cos(heading)*220 + Math.cos(heading+side*Math.PI/2)*65,
            y: contact.y + Math.sin(heading)*220 + Math.sin(heading+side*Math.PI/2)*65 };
        } else if (e.type === "grunt") {
          desired = { x: contact.x + Math.cos(heading+side*1.9)*270,
            y: contact.y + Math.sin(heading+side*1.9)*270 };
        }

        // When a recently observed route repeats, some agents choose a

        // different waypoint on that route instead of following the same loop.

        const repeat = history.findIndex((p, i) => i < history.length - 4 && distance(p.x, p.y, contact.x, contact.y) < 95);

        if (repeat >= 0 && (e.slot || 0) % 2 === 0 && e.type !== "support") {

          const next = history[Math.min(repeat + 3, history.length - 1)];

          desired = { x: next.x + Math.cos(a) * 65, y: next.y + Math.sin(a) * 65 };

        }

        if (e.type === "support") {

          const ally = squad.members.filter(a => a !== e && !a.dead).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];

          if (ally && ally.hp < ally.maxHp * 0.7) desired = { x: ally.x, y: ally.y };

        }

      }

      e.goal = findFreeNear(desired, 0, 60);

      e.path = null; e.pathIndex = 0;

    }

    const goal = e.goal;

    if (!lineOfSight(e.x, e.y, goal.x, goal.y)) {

      if (!e.path) { e.path = findPathToPlayer(e, goal); e.pathIndex = 0; }

      while (e.path?.[e.pathIndex] && distance(e.x, e.y, e.path[e.pathIndex].x, e.path[e.pathIndex].y) < 25) e.pathIndex++;

      const w = e.path?.[e.pathIndex];

      if (w) return { angle: Math.atan2(w.y - e.y, w.x - e.x), stop: false };

    }

    return { angle: Math.atan2(goal.y - e.y, goal.x - e.x), stop: distance(e.x, e.y, goal.x, goal.y) < 28 };

  }



  function updateSandboxEnemies(dt) {

    const profile = sandboxProfile();

    for (const e of enemies) {

      if (e.dead) continue;

      e.flash = Math.max(0, e.flash - dt); e.muzzle = Math.max(0, e.muzzle - dt);

      e.weakFlash = Math.max(0, (e.weakFlash || 0) - dt);

      if (e.spawnTime > 0) { e.spawnTime -= dt; continue; }

      const def = ENEMY_DEFS[e.type], d = distance(e.x, e.y, player.x, player.y);

      const visible = d < profile.botRange && (!siteAt(player.x, player.y, "fog") || d < 230) && lineOfSight(e.x, e.y, player.x, player.y);

      const aim = Math.atan2(player.y + player.vy * profile.lead - e.y, player.x + player.vx * profile.lead - e.x);

      const plan = sandboxBotGoal(e, dt);

      e.aim = turnToward(e.aim, visible ? aim : plan.angle, dt * profile.turn);

      if (e.type === "support") {

        e.supportTimer -= dt;

        if (e.supportTimer <= 0) {

          e.supportTimer = 3.5;

          for (const ally of enemies) if (ally !== e && !ally.dead && ally.hp < ally.maxHp && distance(ally.x, ally.y, e.x, e.y) < 180) {

            ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.14);

            addRing(ally.x, ally.y, 8, 27, "rgba(130,255,170,0.65)", 0.4);

          }

        }

      }

      const angle = steerEnemy(e, plan.angle);

      const speed = e.speed * (e.type === "elite" && e.hp < e.maxHp * 0.4 ? 1.3 : 1) *

        (siteAt(e.x, e.y, "vines") ? 0.7 : 1);

      let vx = plan.stop ? 0 : Math.cos(angle) * speed, vy = plan.stop ? 0 : Math.sin(angle) * speed;

      for (const other of enemies) {

        if (other === e || other.dead || other.spawnTime > 0) continue;

        const dx = e.x - other.x, dy = e.y - other.y, dist = Math.hypot(dx, dy);

        const min = e.radius + other.radius + 9;

        if (dist > 0.01 && dist < min) { vx += dx / dist * speed * (1 - dist / min); vy += dy / dist * speed * (1 - dist / min); }

      }

      const length = Math.hypot(vx, vy), limit = speed * 1.3;

      if (length > limit) { vx *= limit / length; vy *= limit / length; }

      moveEntity(e, vx * dt, vy * dt); e.step += dt * 6;

      if (visible) {

        e.fireTimer -= dt;

        if (e.fireTimer <= 0 && Math.abs(angleDiff(aim, e.aim)) < 0.12) {

          enemyFire(e, def); e.fireTimer = def.fireRate * profile.rate * rand(0.82, 1.22);

        }

      } else e.fireTimer = Math.max(e.fireTimer, 0.35);

    }

    enemies = enemies.filter(e => !e.dead);

  }



  function findFreeNear(origin, min, max) {

    for (let i = 0; i < 100; i++) {

      const a = rand(0, TAU), d = rand(min, max);

      const x = clamp(origin.x + Math.cos(a) * d, WORLD.pad + 45, WORLD.w - WORLD.pad - 45);

      const y = clamp(origin.y + Math.sin(a) * d, WORLD.pad + 45, WORLD.h - WORLD.pad - 45);

      if (!circleBlocked(x, y, 40)) return { x, y };

    }

    return { x: origin.x, y: origin.y };

  }



  function setupSandboxRegions() {
    // Landmarks are optional. Terrain effects cover the entire region.
    SANDBOX_REGIONS.forEach((region, i) => {
      const offsets = [
        [[-150, -80, 90, 24], [90, 65, 90, 24]],
        [[-135, 65, 24, 100], [110, -125, 24, 100]],
        [[-160, -90, 24, 100], [-90, 95, 110, 24]],
        [[-150, 65, 100, 24], [90, -100, 100, 24]]
      ][i];
      for (const [dx, dy, w, h] of offsets) {
        const x = region.lx + dx, y = region.ly + dy;
        if (!circleBlocked(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 8))
          walls.push({ x, y, w, h, kind: "concrete", alive: true, hp: Infinity, maxHp: Infinity, cracks: [] });
      }
    });
    // Regional routes use different cover patterns, with open gaps between clusters.
    for (let ri=0;ri<SANDBOX_REGIONS.length;ri++) {
      if(ri===3) continue;
      const region=SANDBOX_REGIONS[ri];
      for(let i=0;i<15;i++) {
        const cx=region.x+130+(i%5)*325, cy=region.y+150+Math.floor(i/5)*390;
        const shapes=ri===0 ? [[-45,-24,90,22],[25,12,22,55]] :
          ri===1 ? [[-65,-15,130,22]] : [[-42,-22,50,26],[15,12,45,24]];
        for(const [dx,dy,w,h] of shapes) {
          const x=cx+dx,y=cy+dy,mx=x+w/2,my=y+h/2;
          if(inCentralRegion(mx,my) || distance(mx,my,region.lx,region.ly)<180 ||
             circleBlocked(mx,my,Math.max(w,h)/2+12)) continue;
          walls.push({x,y,w,h,kind:"concrete",alive:true,hp:Infinity,maxHp:Infinity,cracks:[]});
        }
      }
    }
    // Deterministic rock formations provide actual collision throughout the mountains.
    for (let i = 0; i < 100; i++) {
      const x = 1830 + ((i * 193 + 47) % 1700);
      const y = 1280 + ((i * 317 + 91) % 1150);
      const w = 35 + (i % 4) * 13, h = 30 + (i % 3) * 15;
      if (inCentralRegion(x + w / 2, y + h / 2) ||
          distance(x + w / 2, y + h / 2, 2650, 2070) < 175 ||
          circleBlocked(x + w / 2, y + h / 2, Math.max(w, h) / 2 + 18)) continue;
      walls.push({ x, y, w, h, kind: "rock", alive: true, hp: Infinity, maxHp: Infinity, cracks: [] });
    }
    navGrid = null;
  }

  function siteAt(x, y, type) {

    return sandboxSites.find(s => (!type || s.type === type) && distance(x, y, s.x, s.y) < s.radius);

  }



  function updateRegionalSites(dt) {
    const run = sandboxRun;
    const region = sandboxRegion(player.x, player.y);
    if (run.currentRegion !== region.name) {
      run.currentRegion = region.name;
      run.regionEventTimer = 22; run.regionEventTime = 0; run.regionEventPattern = null;
      announce(region.name.toUpperCase(), region.line, region === CENTRAL_REGION || region.pattern === "F" ? "danger" : "teal");
      Media.regionCue(region.name);
    }
    const previousRegionEvent = run.regionEventTime || 0;
    run.regionEventTime = Math.max(0, previousRegionEvent - dt);
    if (previousRegionEvent > 0 && run.regionEventTime <= 0 && run.regionEventPattern) {
      G.score += 250;
      addFloatText(player.x, player.y - 26, "REGION EVENT SURVIVED +250", "#ffd66b");
      run.regionEventPattern = null;
    }
    run.regionEventTimer = (run.regionEventTimer || 0) - dt;
    if (run.regionEventTimer <= 0) {
      run.regionEventTimer = 30; run.regionEventTime = 8; run.regionEventPattern = region.pattern;
      const messages = { F: ["HEAT SURGE", "Switch lock builds faster."], S: ["WHITEOUT", "Visibility is reduced."],
        D: ["SANDSTORM", "Aim spread is increased."], M: ["ROCKFALL", "Watch the marked impact zone."],
        C: ["CITADEL ALERT", "Enemy deployments are accelerated."] };
      const msg = messages[region.pattern]; announce(msg[0], msg[1], "amber");
      if (region.pattern === "M") {
        sandboxHazards.push({ x: player.x + player.vx * .35, y: player.y + player.vy * .35,
          radius: 95, timer: 1.8, max: 1.8, damage: 14 * sandboxProfile().damage,
          type: "air" });
      }
    }
    for (const region of SANDBOX_REGIONS) {

      if (!sandboxRun.discovered.has(region.name) && distance(player.x, player.y, region.lx, region.ly) < 190) {

        sandboxRun.discovered.add(region.name);

        G.score += 350;

        spawnPickup(region.lx + 105, region.ly + 22, "gear", "rare");

        announce("LANDMARK DISCOVERED", region.landmark.toUpperCase() + " // EQUIPMENT CACHE", "teal");

      }

    }

  }



  function beginMission() {

    if (!sandboxRun.missionDeck.length) {

      sandboxRun.missionDeck = ["defense", "retrieval", "escort"];

      for (let i = 2; i > 0; i--) {

        const j = randInt(0, i);

        [sandboxRun.missionDeck[i], sandboxRun.missionDeck[j]] = [sandboxRun.missionDeck[j], sandboxRun.missionDeck[i]];

      }

    }

    const point = findRunSpot(350, 650);

    const region = sandboxRegion(point.x, point.y);

    const preferred = { "Ashfall": "defense", "Frostgrave": "retrieval", "Dune": "escort", "Ironspine": "retrieval", "Ground Zero": "defense" }[region.name];

    const index = sandboxRun.missionDeck.indexOf(preferred);

    const type = index >= 0 ? sandboxRun.missionDeck.splice(index, 1)[0] : sandboxRun.missionDeck.pop();

    const destination = findFreeNear(point, 260, 460);

    sandboxRun.mission = { type, region: region.name, point, destination, progress: 0, started: false, carrying: false,

      done: false, unit: { ...point, radius: 12, hp: 100, pathTimer: 0, path: null, pathIndex: 0 } };

    sandboxRun.relay = point;

    sandboxRun.relayDone = false;

  }



  function completeMission() {

    const m = sandboxRun.mission;

    if (m.done) return;

    m.done = true;
    playAssetSound("mission-complete");

    sandboxRun.relayDone = true;

    sandboxRun.relay = null;

    G.score += 800 + sandboxRun.round * 100;

    const healed = Math.min(15, player.maxHp - player.hp);

    player.hp = Math.min(player.maxHp, player.hp + 15);

    for (const key of loadout) {

      if (player.weapons[key].reserve !== Infinity) player.weapons[key].reserve += WEAPONS[key].magSize;

    }

    sandboxRun.lastMissionReward = "+1 magazine each" + (healed > 0 ? ", +" + Math.round(healed) + " HP" : "");

    addFloatText(player.x, player.y - 28, "MISSION BONUS +1 MAG", "#ffd66b");

    offerGear(true, sandboxRun.round % 3 === 0 ? "epic" : "rare");

  }



  function findRunSpot(min, max) {

    for (let i = 0; i < 80; i++) {

      const a = rand(0, TAU), d = rand(min, max);

      const x = player.x + Math.cos(a) * d, y = player.y + Math.sin(a) * d;

      if (!circleBlocked(x, y, 42)) return { x, y };

    }

    return { x: player.x, y: player.y };

  }



  function fireSandboxTower(tower) {

    const profile = sandboxProfile(), a = tower.lockAngle;

    const x = tower.x + Math.cos(a) * 82, y = tower.y + Math.sin(a) * 82;

    sandboxFireCounts.towers++;

    const attack = nextTowerAttack(tower);
    if (attack === "fire" || attack === "air") {
      const fire = attack === "fire";
      sandboxHazards.push({ x: tower.lockX, y: tower.lockY, radius: fire ? 85 : 125,
        timer: fire ? 1.15 : 1.6, max: fire ? 1.15 : 1.6, damage: (fire ? 12 : 30)*profile.damage,
        type: attack });
    } else if (attack === "swarm") {
      const p = findFreeNear({x:tower.x+Math.cos(a)*125,y:tower.y+Math.sin(a)*125}, 15, 55);
      const room=sandboxProfile().botLimit+5-enemies.filter(e=>!e.dead).length;
      if(room>0) deploySandboxSquad(["scout","grunt","scout"].slice(0,room), p);
    } else if (tower.variant === "field") {

      sandboxHazards.push({ x: tower.lockX, y: tower.lockY, radius: 95, timer: 1.35, max: 1.35, damage: 26 * profile.damage, type: "field" });

    } else {

      const offsets = tower.variant === "burst" ? [-0.18, 0, 0.18] :

        tower.variant === "pulse" ? Array.from({ length: 8 }, (_, i) => i * TAU / 8) : [0];

      for (const offset of offsets) {

        const angle = a + offset;

        const bx = tower.x + Math.cos(angle) * 82, by = tower.y + Math.sin(angle) * 82;

        spawnEnemyBullet(bx, by, angle, tower.variant === "long" ? 640 : 460,

          (tower.variant === "long" ? 18 : 10) * profile.damage, 5, TOWER_VARIANTS[tower.variant].color);

      }

    }

    tower.recoil = 1;

    addMuzzleFlash(x, y, a, { color: TOWER_VARIANTS[tower.variant].color, key: "tower", pellets: 1 });

    if (distance(tower.x, tower.y, player.x, player.y) < 1100) playAssetSound("tower-attack",()=>Sound.towerShot());

  }



  function updateSandboxTowers(dt) {

    const profile = sandboxProfile();

    for (const tower of towers) {

      tower.recoil = Math.max(0, tower.recoil - dt * 6);

      if (!tower.alive) continue;

      const def = TOWER_VARIANTS[tower.variant] || TOWER_VARIANTS.burst;
      updateBossPhase(tower);
      const tempo = towerTempo(tower);

      const visible = distance(tower.x, tower.y, player.x, player.y) < profile.towerRange &&

        lineOfSight(tower.x, tower.y, player.x, player.y) && player.alive;

      tower.hasLos = visible;

      tower.phaseTimer -= dt;

      if (tower.phase === "ready") {

        if (visible) {

          tower.angle = turnToward(tower.angle, Math.atan2(player.y - tower.y, player.x - tower.x), dt * 3 / profile.towerRate);

          if (tower.phaseTimer <= 0) {

            tower.phase = "charge";
            tower.phaseTimer = Math.max(0.85, def.charge * tempo * Math.max(0.7, profile.towerRate) * (sandboxRun.event === "surge" && sandboxRun.eventTime > 0 ? 0.8 : 1));
            tower.chargeMax = tower.phaseTimer;
            if(distance(tower.x,tower.y,player.x,player.y)<900) playAssetSound("tower-charge",()=>Sound.towerWarning(tower.variant),
              {rate:1.2/Math.max(.5,tower.chargeMax)});

            tower.lockX = player.x;

            tower.lockY = player.y;

            tower.lockAngle = Math.atan2(tower.lockY - tower.y, tower.lockX - tower.x);

          }

        }

      } else if (tower.phase === "charge") {

        tower.angle = turnToward(tower.angle, tower.lockAngle, dt * 6);

        if (tower.phaseTimer <= 0) {

          fireSandboxTower(tower);

          tower.phase = "exposed";

          tower.phaseTimer = def.exposed * Math.max(.75, tempo);

        }

      } else if (tower.phase === "exposed" && tower.phaseTimer <= 0) {

        tower.phase = "ready";

        tower.phaseTimer = def.cooldown * tempo * profile.towerRate * (sandboxRun.event === "surge" && sandboxRun.eventTime > 0 ? 0.55 : 1);

      }

      tower.fireTimer = tower.phase === "charge" ? 0.2 : 1;

    }

    for (const hazard of sandboxHazards) {

      hazard.timer -= dt;

      if (hazard.timer <= 0 && hazard.timer > -dt) {

        addRing(hazard.x, hazard.y, 12, hazard.radius, "rgba(190,155,255,0.8)", 0.45);

        addSparks(hazard.x, hazard.y, "#a995ff", 18, 220);

        if (distance(hazard.x, hazard.y, player.x, player.y) < hazard.radius) damagePlayer(hazard.damage, 1, 0);
        if (hazard.type === "fire") sandboxFireFields.push({x:hazard.x,y:hazard.y,
          radius:hazard.radius,life:4,tick:0,damage:hazard.damage*.32});

      }

    }

    sandboxHazards = sandboxHazards.filter(h => h.timer > 0);

    for (const field of sandboxFireFields) {
      field.life -= dt; field.tick -= dt;
      if (field.tick <= 0 && distance(field.x,field.y,player.x,player.y)<field.radius) {
        damagePlayer(field.damage,1,0); field.tick=.8;
      }
    }
    sandboxFireFields = sandboxFireFields.filter(f=>f.life>0);

  }



  function toggleRunMap() {

    const panel = document.getElementById("map-panel");

    if (G.state === "map") {

      panel.classList.add("is-hidden");

      G.state = "playing";

      lastFrame = performance.now();

      return;

    }

    if (G.mode !== "sandbox" || G.state !== "playing") return;

    G.state = "map";

    mouse.down = false;

    keys.clear();

    panel.classList.remove("is-hidden");

    const gear = Object.values(sandboxRun.gear).map(item => RUN_GEAR.find(g => g.id === item.id));

    const sets = Object.keys(GEAR_SETS).filter(set => gear.filter(g => g.set === set).length >= 2);

    document.getElementById("map-gear").textContent = "Equipment: " + (gear.map(g => g.title).join(", ") || "Default loadout") +

      " | Sets: " + (sets.map(s => GEAR_SETS[s].label).join(", ") || "None");

    const map = document.getElementById("run-map");

    const c = map.getContext("2d"), sx = map.width / WORLD.w, sy = map.height / WORLD.h;

    c.clearRect(0, 0, map.width, map.height);
    if (window.AssaultTerrain) c.drawImage(window.AssaultTerrain.terrain(), 0, 0, map.width, map.height);
    c.font = "700 13px monospace"; c.textAlign = "center";
    for (const region of SANDBOX_REGIONS) {
      c.fillStyle = "#e8e8e8";
      c.fillText(region.name.toUpperCase(), (region.x + region.w/2)*sx, (region.y+70)*sy);
    }
    const central = CENTRAL_REGION;
    c.fillStyle = "#ff8790";
    c.fillText("GROUND ZERO", (central.x+central.w/2)*sx, (central.y+central.h/2-90)*sy);

    c.fillStyle = "rgba(160,160,168,0.28)";

    for (const wall of walls) if (wall.alive) c.fillRect(wall.x * sx, wall.y * sy, Math.max(2, wall.w * sx), Math.max(2, wall.h * sy));

    const dot = (p, color, radius) => {

      if (!p) return;

      c.fillStyle = color; c.beginPath(); c.arc(p.x * sx, p.y * sy, radius, 0, TAU); c.fill();

    };

    if (window.AssaultTerrain) {
      const points=[[.21,.22],[.78,.22],[.21,.78],[.78,.78],[.5,.504]];
      points.forEach(([x,y],i)=>window.AssaultTerrain.drawSymbol(c,i,x*map.width,y*map.height,30));
    }
    for (const tower of towers) if (tower.alive) {
      if(tower.variant==="boss") window.AssaultTerrain?.drawSymbol(c,4,tower.x*sx,tower.y*sy,23);
      else dot(tower, TOWER_VARIANTS[tower.variant].color, 5);
    }

    const mission = sandboxRun.mission;

    dot(mission.point, "#f2f2f2", 5);

    if (mission.type !== "defense") dot(mission.destination, "#8affaa", 4);

    if (mission.type === "escort" && mission.started) dot(mission.unit, "#ffffff", 3);

    for (const site of sandboxSites) dot(site, "#ff9560", 2);

    dot(sandboxRun.extraction, "#ffd66b", 6);

    dot(player, "#ffffff", 5);

  }



  function showRunPanel(title, subtitle, actions) {

    const panel = document.getElementById("run-panel");

    document.getElementById("run-title").textContent = title;

    document.getElementById("run-subtitle").textContent = subtitle;

    const choices = document.getElementById("run-actions");

    choices.replaceChildren();

    actions.forEach((action, index) => {

      const button = document.createElement("button");

      button.type = "button";

      button.className = "button ghost run-option";

      const name = document.createElement("strong");

      name.textContent = action.title;

      const desc = document.createElement("small");

      desc.textContent = action.text || "";

      button.append(name, desc);

      button.addEventListener("click", action.run);

      choices.appendChild(button);

    });

    panel.classList.remove("is-hidden");

    mouse.down = false;

    keys.clear();

  }



  function equippedStats() {

    const stats = { damage: 0, fire: 0, health: 0, armor: 0, speed: 0, reload: 0, pickup: 0, dash: 0 };

    if (!sandboxRun) return stats;

    const sets = {};

    for (const item of Object.values(sandboxRun.gear)) {

      const def = RUN_GEAR.find(g => g.id === item.id);

      if (!def) continue;

      const scale = item.scale || 1;

      for (const [key, value] of Object.entries(def.stats)) stats[key] += value * scale;

      sets[def.set] = (sets[def.set] || 0) + 1;

    }

    for (const [set, count] of Object.entries(sets)) {

      if (count >= 2) for (const [key, value] of Object.entries(GEAR_SETS[set].stats)) stats[key] += value;

    }

    return stats;

  }



  function offerGear(advance, rarity = "common") {

    gearRewardAdvances = advance;

    weaponCacheChoiceOpen = false;

    G.state = "gear";

    const candidates = RUN_GEAR.filter(g => sandboxRun.gear[g.slot]?.id !== g.id);

    const picks = [];

    // One offer per slot so every crate is a real weapon / armor / utility choice.

    for (const slot of ["weapon", "armor", "utility"]) {

      const pool = candidates.filter(g => g.slot === slot);

      if (pool.length) picks.push(pool[randInt(0, pool.length - 1)]);

    }

    for (const extra of candidates) {

      if (picks.length >= 3) break;

      if (!picks.includes(extra)) picks.push(extra);

    }

    sandboxChoice = picks.slice(0, 3);

    sandboxRun.rewardTier = rarity;

    const actions = sandboxChoice.map((item, index) => {

      const equipped = sandboxRun.gear[item.slot];

      const setMate = Object.values(sandboxRun.gear).some(entry => entry.slot !== item.slot && RUN_GEAR.find(g => g.id === entry.id)?.set === item.set);

      const notes = [];

      if (equipped) notes.push("Replaces " + RUN_GEAR.find(g => g.id === equipped.id).title);

      if (setMate && GEAR_SETS[item.set]) notes.push("Completes " + GEAR_SETS[item.set].label + " bonus");

      return {

        title: (index + 1) + " - " + item.title,

        text: item.slot.toUpperCase() + " / " + item.set + " · " + item.text + (notes.length ? " · " + notes.join(" · ") : ""),

        run: () => chooseRunUpgrade(index)

      };

    });

    if (!advance) actions.push({ title: "Keep current equipment", text: "Leave your loadout unchanged", run: () => {

      document.getElementById("run-panel").classList.add("is-hidden");

      G.state = "playing"; lastFrame = performance.now();

    } });

    const tier = LOOT_RARITIES[rarity] || LOOT_RARITIES.common;

    const rewardLine = advance && sandboxRun.lastMissionReward ? "Mission reward: " + sandboxRun.lastMissionReward + ". " : "";

    showRunPanel(advance ? "MISSION COMPLETE" : "EQUIPMENT CACHE",

      rewardLine + tier.label + " equipment. One item per slot; two items from the same set grant a bonus. Rarity increases item stats.", actions);

  }

  function weaponCacheMod(key) {
    const name = WEAPONS[key]?.name || key.toUpperCase();
    if (key === "smg") return {
      weapon: key, title: "Overdrive / SMG", text: "+30% fire rate · 15% less damage per round",
      fire: 0.30, damage: -0.15, reserveScale: 1
    };
    if (key === "shotgun") return {
      weapon: key, title: "Breacher / Shotgun", text: "+30% pellet damage · 25% less reserve ammo",
      fire: 0, damage: 0.30, reserveScale: 0.75
    };
    return {
      weapon: key, title: "Stabilizer / " + name, text: "45% tighter spread · 10% less damage",
      fire: 0, damage: -0.10, spreadScale: 0.55, reserveScale: 1
    };
  }

  function offerWeaponCache(rarity = "rare") {
    if (!sandboxRun) return;
    weaponCacheChoiceOpen = true;
    gearRewardAdvances = false;
    sandboxWeaponCacheChoices = loadout.slice(0, 3).map(weaponCacheMod);
    sandboxRun.rewardTier = rarity;
    G.state = "gear";
    const current = sandboxRun.weaponMod;
    const actions = sandboxWeaponCacheChoices.map((mod, index) => ({
      title: `${index + 1} - ${mod.title}`,
      text: `${mod.text}${current ? ` · Replaces ${current.title}` : " · Run-long"}`,
      run: () => chooseWeaponCache(index)
    }));
    showRunPanel("WEAPON CACHE", "Choose one weapon tune. It replaces your current cache upgrade for this run.", actions);
  }

  function chooseWeaponCache(index) {
    if (!weaponCacheChoiceOpen || G.state !== "gear" || !sandboxWeaponCacheChoices[index]) return;
    const next = sandboxWeaponCacheChoices[index];
    const previous = sandboxRun.weaponMod;
    for (const key of loadout) {
      const reserve = player.weapons[key]?.reserve;
      if (reserve === Infinity || reserve == null) continue;
      let adjusted = reserve;
      if (previous?.weapon === key) adjusted /= previous.reserveScale || 1;
      if (next.weapon === key) adjusted *= next.reserveScale || 1;
      player.weapons[key].reserve = Math.max(0, Math.round(adjusted));
    }
    sandboxRun.weaponMod = next;
    weaponCacheChoiceOpen = false;
    sandboxWeaponCacheChoices = [];
    document.getElementById("run-panel").classList.add("is-hidden");
    G.state = "playing";
    lastFrame = performance.now();
    updateHud(true);
    announce("CACHE INSTALLED", next.title.toUpperCase(), "teal");
  }



  function chooseRunUpgrade(index) {

    if (G.state !== "gear" || !sandboxChoice[index]) return;

    const item = sandboxChoice[index];

    const tier = LOOT_RARITIES[sandboxRun.rewardTier] || LOOT_RARITIES.common;

    sandboxRun.gear[item.slot] = { id: item.id, scale: 1 + (tier.power - 1) * 0.35 };

    const previousMax = player.maxHp;

    player.maxHp = PLAYER_MAX_HP + Math.round(equippedStats().health);

    player.hp = Math.min(player.maxHp, player.hp + Math.max(0, player.maxHp - previousMax));

    if (gearRewardAdvances) {

      sandboxRun.round++;

      G.wave = sandboxRun.round;

      sandboxRun.kills = 0;

      if (sandboxRun.round === 4) {
        sandboxRun.extraction = findRunSpot(350, 600); sandboxRun.trackExtraction = true;
        playAssetSound("extraction-available");
      }

      beginMission();

    }

    document.getElementById("run-panel").classList.add("is-hidden");

    G.state = "playing";

    lastFrame = performance.now();

    announce("EQUIPMENT READY", item.title.toUpperCase(), "teal");

  }



  function finishSandboxRun(extracted) {
    G.state = "runend";
    sandboxRun.extracted = extracted;
    if (extracted) Media.playCue("cue-extraction");
    const rank=currentRank();
    const taunts=["You did it, punk.","Damn, you made it count.","Still standing. Hell of a run."];
    const subtitle="Round "+sandboxRun.round+" · "+sandboxRun.kills+" eliminations this round · "+
      career.kills+" lifetime kills · "+rank.name+" · "+taunts[randInt(0,taunts.length-1)];
    showRunPanel(extracted ? "EXTRACTION COMPLETE" : "RUN ENDED", subtitle, [
      {title:"Open reward crate",text:"Claim a supply bonus for your next Sandbox run",run:()=>{
        if(sandboxRun.crateOpened) return;
        sandboxRun.crateOpened=true;
        playAssetSound("crate-open");
        const rewards=["shield","rapid","ammo"];
        career.supply=rewards[randInt(0,2)]; career.crates++; saveCareer();
        showRunPanel("CRATE OPENED", "Reward unlocked // "+career.supply.toUpperCase()+" for your next run.", [
          {title:"Play again",text:"Start a new Sandbox run",run:()=>{document.getElementById("run-panel").classList.add("is-hidden");startSandbox();}},
          {title:"Main menu",text:"Return to mode selection",run:returnToMenu}
        ]);
      }},
      {title:"Play again",text:"Start a new sandbox run",run:()=>{document.getElementById("run-panel").classList.add("is-hidden");startSandbox();}},
      {title:"Main menu",text:"Return to mode selection",run:returnToMenu}
    ]);
  }

  function interactSandbox() {

    if (G.mode !== "sandbox" || G.state !== "playing" || !sandboxRun) return;

    const near = (p, r = 65) => p && distance(player.x, player.y, p.x, p.y) < r;

    const run = sandboxRun, m = run.mission;

    if (near(run.extraction) && !run.extracting) {

      run.extracting = true;

      run.extractProgress = 0;

      announce("EXTRACTION REQUESTED", "HOLD THE ZONE FOR 8 SECONDS // BEACON REPELS BOTS", "amber");

      return;

    }

    if (!m.done && m.type === "retrieval") {

      if (!m.carrying && near(m.point)) {

        m.carrying = true; run.relay = m.destination;

        announce("DATA RECOVERED", "DELIVER TO THE RELAY", "teal"); return;

      }

      if (m.carrying && near(m.destination)) { completeMission(); return; }

    }

    if (!m.done && m.type === "escort" && !m.started && near(m.point)) {

      m.started = true; announce("SURVEY UNIT ONLINE", "LEAD THE UNIT TO THE EXIT", "teal"); return;

    }

    for (const tower of towers) {

      if (tower.alive && near({ x: tower.x + 90, y: tower.y }) && (tower.jamCooldown || 0) <= G.time) {

        tower.phase = "exposed"; tower.phaseTimer = 8; tower.jamCooldown = G.time + 35;

        G.score += 100;

        announce("TOWER OVERRIDE", "CORE EXPOSED FOR 8 SECONDS", "teal"); return;

      }

    }

    for (const region of SANDBOX_REGIONS) {

      if (near({ x: region.lx + 105, y: region.ly }) && !run.terminals?.has(region.name)) {

        if (!run.terminals) run.terminals = new Set();

        run.terminals.add(region.name); G.score += 300;

        spawnPickup(region.lx + 105, region.ly + 25, "gear", "epic");

        announce("TERMINAL OPENED", "EPIC EQUIPMENT CACHE", "amber"); return;

      }

    }

  }



  function updateMission(dt) {

    const run = sandboxRun, m = run.mission;

    if (!m || m.done || G.state !== "playing") return;

    if (m.type === "defense") {

      const inside = distance(player.x, player.y, m.point.x, m.point.y) < 100;

      const contested = enemies.some(e => !e.dead && distance(e.x, e.y, m.point.x, m.point.y) < 95);

      m.progress = clamp(m.progress + (inside ? (contested ? 0.45 : 1) : -0.35) * dt, 0, 12);

      if (m.progress >= 12) completeMission();

    } else if (m.type === "escort" && m.started) {

      const u = m.unit;

      if (distance(player.x, player.y, u.x, u.y) < 220) {

        const d = distance(u.x, u.y, player.x, player.y);

        const target = distance(player.x, player.y, m.destination.x, m.destination.y) < 90 ? m.destination : player;

        const targetDist = distance(u.x, u.y, target.x, target.y);

        if (targetDist > (target === player ? 58 : 24)) {

          let a = Math.atan2(target.y - u.y, target.x - u.x);

          if (!lineOfSight(u.x, u.y, target.x, target.y)) {

            u.pathTimer -= dt;

            if (u.pathTimer <= 0 || !u.path) { u.path = findPathToPlayer(u, target); u.pathIndex = 0; u.pathTimer = 0.7; }

            while (u.path?.[u.pathIndex] && distance(u.x, u.y, u.path[u.pathIndex].x, u.path[u.pathIndex].y) < 24) u.pathIndex++;

            const w = u.path?.[u.pathIndex];

            if (w) a = Math.atan2(w.y - u.y, w.x - u.x);

          }

          moveEntity(u, Math.cos(a) * 105 * dt, Math.sin(a) * 105 * dt);

        }

      }

      const pressure = enemies.filter(e => !e.dead && distance(e.x, e.y, u.x, u.y) < 120).length;

      u.hp = Math.max(0, u.hp - pressure * dt * 2);

      if (u.hp <= 0) {

        Object.assign(u, m.point, { hp: 100 }); m.started = false;

        announce("SURVEY UNIT RESET", "REACTIVATE AT THE BEACON", "amber");

      } else if (distance(u.x, u.y, m.destination.x, m.destination.y) < 45 &&

        distance(player.x, player.y, m.destination.x, m.destination.y) < 90) completeMission();

    }

  }



  const SANDBOX_EVENT_LABELS = { supply: "SUPPLY DROP", elite: "ELITE HUNT", surge: "TOWER SURGE", blackout: "BLACKOUT" };

  const REGION_EVENT_LABELS = { F: "HEAT SURGE", S: "WHITEOUT", D: "SANDSTORM", M: "ROCKFALL", C: "CITADEL ALERT" };

  function triggerSandboxEvent(forced = null) {

    if (!sandboxRun) return false;

    const events = ["supply", "elite", "surge", "blackout"];

    const pool = events.filter(e => e !== sandboxRun.event);

    const name = forced && events.includes(forced) ? forced : pool[randInt(0, pool.length - 1)];

    sandboxRun.event = name;

    sandboxRun.eventTime = 12;

    sandboxRun.eventTimer = 35;

    if (name === "supply") {

      const spot = findRunSpot(250, 450);

      spawnPickup(spot.x, spot.y, "cache", "epic");

      spawnPickup(spot.x + 34, spot.y, "medkit", "rare");

      announce("SUPPLY DROP", "EPIC CACHE + MEDKIT NEARBY // GRAB IT BEFORE IT FADES", "amber");

    } else if (name === "elite") {

      deploySandboxSquad(["elite", "support"]);

      announce("ELITE HUNT", "ELITE + SUPPORT INBOUND // KILL FOR RARE GEAR", "danger");

    } else if (name === "surge") {

      announce("TOWER SURGE", "TOWERS RECHARGE FASTER // DESTROY ONE FOR +600", "danger");

    } else {

      announce("BLACKOUT", "VISIBILITY REDUCED // SURVIVE 12s FOR +400 + OVERCHARGE", "amber");

    }

    return true;

  }

  function updateRunObjectives(dt) {

    if (!sandboxRun || G.state !== "playing") return;

    updateRegionalSites(dt);
    if (G.state !== "playing") return;
    interactSandbox();

    if (!sandboxRun.extracting) updateMission(dt);

    if (G.state !== "playing") return;

    if (sandboxRun.extracting && sandboxRun.extraction) {

      const ex = sandboxRun.extraction;
      const inside = distance(player.x, player.y, ex.x, ex.y) < 90;

      sandboxRun.extractProgress = inside ? (sandboxRun.extractProgress || 0) + dt : 0;

      if (!inside) sandboxRun.extracting = false;
      else {
        // Beacon defense pulse keeps spawning bots from camping the pad.
        sandboxRun.extractPulse = (sandboxRun.extractPulse ?? 1.2) - dt;
        if (sandboxRun.extractPulse <= 0) {
          sandboxRun.extractPulse = 1.6;
          addRing(ex.x, ex.y, 24, 165, "rgba(255,214,107,0.8)", 0.45);
          for (const enemy of enemies) {
            if (enemy.dead || enemy.spawnTime > 0) continue;
            if (distance(enemy.x, enemy.y, ex.x, ex.y) < 165) damageEnemy(enemy, 26 + sandboxRun.round * 8, ex.x, ex.y);
          }
        }
      }

      if (sandboxRun.extractProgress >= 8) { finishSandboxRun(true); return; }

    }

    sandboxRun.contactTime = Math.max(0, sandboxRun.contactTime - dt);

    const previousEventTime = sandboxRun.eventTime;
    sandboxRun.eventTime = Math.max(0, sandboxRun.eventTime - dt);
    if (previousEventTime > 0 && sandboxRun.eventTime <= 0) {
      if (sandboxRun.event === "blackout") {
        G.score += 400;
        sandboxBuffs.overcharge = Math.max(sandboxBuffs.overcharge, 6);
        addFloatText(player.x, player.y - 26, "BLACKOUT SURVIVED +400", "#ffd66b");
      }
    }

    sandboxRun.eventTimer -= dt;

    if (sandboxRun.eventTimer <= 0) triggerSandboxEvent();

  }



  function activateSandboxSpecial(type, scale = 1) {
    const cue={shield:"shield-activate",support:"drone-arrive",laser:"laser-activate",burst:"bomb-warning"}[type];
    if(cue) playAssetSound(cue);
    if (type === "shield") {
      sandboxBuffs.shield = Math.max(sandboxBuffs.shield, 14 * scale);
      shieldPoints = Math.min(140, shieldPoints + 80 * scale);
    } else if (type === "support") {
      sandboxBuffs.support = Math.max(sandboxBuffs.support, 20 * scale);
      if (!supportDrones.length) {
        supportDrones = [-1, 1].map(side => ({
          x: player.x + side * 25, y: player.y, side, timer: 0.5, aim: 0, radius: 8
        }));
      }
    } else if (type === "laser") {
      sandboxBuffs.laser = Math.max(sandboxBuffs.laser, 10 * scale);
    } else if (type === "burst") {
      const target = enemies.filter(e => !e.dead && e.spawnTime <= 0 &&
        distance(e.x, e.y, player.x, player.y) < 450)
        .sort((a, b) => distance(a.x, a.y, player.x, player.y) - distance(b.x, b.y, player.x, player.y))[0];
      sandboxPowerEffects.push({ kind: "burst", x: target ? target.x : player.x,
        y: target ? target.y : player.y, delay: 1.25, radius: 155, scale });
    } else return false;
    return true;
  }

  function addSandboxBeam(x, y, endX, endY, color, life = 0.16) {
    sandboxPowerEffects.push({ kind: "beam", x, y, endX, endY, color, life, maxLife: life });
  }

  function fireSandboxLaser(damage) {
    const x = player.x, y = player.y;
    const endX = x + Math.cos(player.aim) * 650;
    const endY = y + Math.sin(player.aim) * 650;
    const hit = traceBullet({ team: "player", x, y, radius: 3 }, endX, endY);
    addSandboxBeam(x, y, hit ? hit.x : endX, hit ? hit.y : endY, "#ff72df");
    if (hit) handleBulletHit({ team: "player", damage: Math.max(28, damage * 1.5) }, hit);
  }

  function updateSandboxPowers(dt) {
    if (sandboxBuffs.shield <= 0 && shieldPoints > 0) {
      shieldPoints=0;playAssetSound("shield-deplete");
    }
    if (sandboxBuffs.support <= 0) supportDrones = [];
    for (const drone of supportDrones) {
      const targetX = player.x + Math.cos(G.time * 1.8) * 10 + drone.side * 34;
      const targetY = player.y + Math.sin(G.time * 1.8 + drone.side) * 17 + 12;
      const blend = 1 - Math.exp(-5 * dt);
      drone.x += (targetX - drone.x) * blend;
      drone.y += (targetY - drone.y) * blend;
      drone.timer -= dt;
      if (drone.timer > 0) continue;
      const target = enemies.filter(e => !e.dead && e.spawnTime <= 0 &&
        distance(drone.x, drone.y, e.x, e.y) < 400 && lineOfSight(drone.x, drone.y, e.x, e.y))
        .sort((a, b) => distance(a.x, a.y, drone.x, drone.y) - distance(b.x, b.y, drone.x, drone.y))[0];
      if (!target) { drone.timer = 0.25; continue; }
      drone.aim = Math.atan2(target.y - drone.y, target.x - drone.x);
      drone.timer = 0.85;
      addSandboxBeam(drone.x, drone.y, target.x, target.y, "#78efb0", 0.2);
      damageEnemy(target, 10, target.x, target.y);
    }
    for (const effect of sandboxPowerEffects) {
      if (effect.kind === "beam") { effect.life -= dt; continue; }
      effect.delay -= dt;
      if (effect.delay > 0) continue;
      playAssetSound("bomb-impact");
      addExplosion(effect.x, effect.y, 1.4);
      addRing(effect.x, effect.y, 15, effect.radius, "rgba(255,148,100,0.85)", 0.5);
      for (const enemy of enemies) {
        if (enemy.dead || enemy.spawnTime > 0) continue;
        const d = distance(effect.x, effect.y, enemy.x, enemy.y);
        if (d < effect.radius) damageEnemy(enemy, (70 - 35 * d / effect.radius) * effect.scale, effect.x, effect.y);
      }
      for (const tower of towers) {
        if (tower.alive && distance(effect.x, effect.y, tower.x, tower.y) < effect.radius)
          damageTower(tower, 45 * effect.scale);
      }
    }
    sandboxPowerEffects = sandboxPowerEffects.filter(e => e.kind === "beam" ? e.life > 0 : e.delay > 0);
  }

  function drawSandboxPowers(time) {
    if (G.mode !== "sandbox" || !player) return;
    context.save();
    if (sandboxBuffs.shield > 0 && shieldPoints > 0) {
      context.strokeStyle = "rgba(168,156,255,0.85)";
      context.fillStyle = "rgba(168,156,255,0.12)";
      context.lineWidth = 2;
      context.beginPath(); context.arc(player.x, player.y, 29 + Math.sin(time * 4) * 1.5, 0, TAU);
      context.fill(); context.stroke();
    }
    for (const drone of supportDrones) {
      context.save(); context.translate(drone.x, drone.y); context.rotate(drone.aim);
      context.fillStyle = "#18372b"; context.strokeStyle = "#78efb0"; context.lineWidth = 1.5;
      context.beginPath(); context.moveTo(11, 0); context.lineTo(-5, -8);
      context.lineTo(-8, 0); context.lineTo(-5, 8); context.closePath(); context.fill(); context.stroke();
      context.fillStyle = "#b8ffd8"; context.fillRect(-2, -2, 5, 4); context.restore();
    }
    for (const effect of sandboxPowerEffects) {
      if (effect.kind === "beam") {
        context.globalAlpha = clamp(effect.life / effect.maxLife, 0, 1);
        context.strokeStyle = effect.color; context.lineWidth = 5;
        context.beginPath(); context.moveTo(effect.x, effect.y); context.lineTo(effect.endX, effect.endY); context.stroke();
        context.strokeStyle = "#ffffff"; context.lineWidth = 1.5; context.stroke(); context.globalAlpha = 1;
      } else {
        context.fillStyle = "rgba(255,100,65,0.13)";
        context.strokeStyle = "#ff9464"; context.lineWidth = 2;
        context.beginPath(); context.arc(effect.x, effect.y, effect.radius, 0, TAU); context.fill(); context.stroke();
        context.beginPath(); context.arc(effect.x, effect.y, effect.radius * clamp(effect.delay / 1.25, 0, 1), 0, TAU); context.stroke();
        context.fillStyle = "#ffd3b8"; context.font = "bold 12px monospace"; context.textAlign = "center";
        context.fillText("BURST " + effect.delay.toFixed(1) + "s", effect.x, effect.y - effect.radius - 8);
      }
    }
    context.restore();
  }

  function updateSandboxStatus() {
    const mission = sandboxRun.mission;
    const hints = {
      defense: "Stay in the marked zone for 12s. Nearby bots slow the hold.",
      retrieval: mission.carrying ? "Deliver the data to the teal beacon." : "Touch the data beacon to collect it, then deliver it.",
      escort: mission.started ? "Lead the survey unit to the exit. Stay close to protect it." : "Touch the survey unit to activate the escort."
    };
    const hintText = sandboxRun.extracting ? "Stay inside the extraction zone for 8s. The beacon repels nearby bots." :
      hints[mission.type] + (sandboxRun.extraction ? " Q switches tracking." : "");
    document.getElementById("touch-controls").classList.toggle("has-extraction", Boolean(sandboxRun.extraction));
    const displayHint = touchEnabled ? hintText.replace("Q switches tracking", "Track switches tracking") : hintText;
    const hint = document.getElementById("sandbox-hint");
    if (hint.textContent !== displayHint) hint.textContent = displayHint;
    const region = sandboxRegion(player.x, player.y).name;
    const regionEl = document.getElementById("sandbox-region-label");
    regionEl.textContent = region;
    const title = document.querySelector(".obj-title");
    const titleText = sandboxRun.extracting ? "Hold extraction zone" : sandboxRun.extraction && mission.done ? "Reach extraction" : MISSION_LABELS[mission.type];
    if (title.textContent !== titleText) title.textContent = titleText;
    const chips = [
      ["Lives", sandboxRun.lives, "lives"],
      ["Towers", towers.filter(t => t.alive).length, "neutral"],
      ["Rank", currentRank().name, "rank"]
    ];
    if (mission.type === "defense") chips.push(["Hold", Math.floor(mission.progress) + "/12s", "accent"]);
    if (mission.type === "retrieval" && mission.carrying) chips.push(["Data", "Carried", "accent"]);
    if (mission.type === "escort" && mission.started) chips.push(["Unit", Math.ceil(mission.unit.hp) + "%", "accent"]);
    if (sandboxRun.extraction && !sandboxRun.extracting) chips.push(["Extract", "Ready", "accent"]);
    if (sandboxRun.extracting) chips.push(["Extract", Math.floor(sandboxRun.extractProgress || 0) + "/8s", "accent"]);
    if ((sandboxRun.regionEventTime || 0) > 0) {
      const label = REGION_EVENT_LABELS[sandboxRegion(player.x, player.y).pattern] || "REGION EVENT";
      chips.push([label, Math.ceil(sandboxRun.regionEventTime) + "s", "event"]);
    }
    if (sandboxRun.eventTime > 0) chips.push([SANDBOX_EVENT_LABELS[sandboxRun.event] || sandboxRun.event, Math.ceil(sandboxRun.eventTime) + "s", "event"]);
    for (const [key, time] of Object.entries(sandboxBuffs)) {
      if (time > 0 && (key !== "shield" || shieldPoints > 0))
        chips.push([SANDBOX_POWERS[key].label, Math.ceil(time) + "s" + (key === "shield" ? " / " + Math.ceil(shieldPoints) : ""), "accent"]);
    }
    const status = document.getElementById("sandbox-status");
    const signature = JSON.stringify(chips);
    if (status.dataset.signature !== signature) {
      status.dataset.signature = signature;
      status.replaceChildren(...chips.map(([label, value, kind]) => {
        const chip = document.createElement("span");
        chip.className = "hud-chip chip-" + kind;
        const name = document.createElement("span");
        name.textContent = label;
        const number = document.createElement("b");
        number.textContent = value;
        if(kind==="rank") {
          const badge=document.createElement("span");
          badge.innerHTML=rankBadge(currentRank().level); chip.append(badge);
        }
        chip.append(name, number);
        return chip;
      }));
    }
  }

  function updateSandbox(dt) {

    const profile = sandboxProfile();

    updateSandboxDirector(dt);

    updateSandboxEnemies(dt);

    updateSandboxTowers(dt);

    updateRunObjectives(dt);

    for (const key of Object.keys(sandboxBuffs)) sandboxBuffs[key] = Math.max(0, sandboxBuffs[key] - dt);
    updateSandboxPowers(dt);

    for (const tower of towers) {

      if (!tower.alive && G.time >= tower.resetAt) {

        tower.alive = true;

        tower.hp = tower.maxHp;

        tower.flash = 0.15;

        addRing(tower.x, tower.y, 20, 75, "rgba(242, 242, 242, 0.7)", 0.4);

      }

      tower.flash = Math.max(0, tower.flash - dt);

    }

    sandboxDropTimer -= dt;

    if (sandboxDropTimer <= 0) {

      const active = pickups.filter(p => SANDBOX_POWERS[p.type]).length;

      if (active < 6) {

        for (let attempt = 0; attempt < 35; attempt += 1) {

          const angle = rand(0, TAU);

          const dist = rand(110, 520);

          const x = clamp(player.x + Math.cos(angle) * dist, WORLD.pad + 30, WORLD.w - WORLD.pad - 30);

          const y = clamp(player.y + Math.sin(angle) * dist, WORLD.pad + 30, WORLD.h - WORLD.pad - 30);

          if (circleBlocked(x, y, 24) || pickups.some(p => distance(x, y, p.x, p.y) < 65)) continue;

          const gunOnField = pickups.some(p => SANDBOX_POWERS[p.type]?.gun);
          const type = !gunOnField && Math.random() < GUN_DROP_CHANCE
            ? "gun:" + GUN_DROPS[randInt(0, GUN_DROPS.length - 1)]
            : SANDBOX_POWER_IDS[randInt(0, SANDBOX_POWER_IDS.length - 1)];

          spawnPickup(x, y, type);

          addRing(x, y, 8, 34, hexToRgba(SANDBOX_POWERS[type].color, 0.7), 0.4);

          break;

        }

      }

      sandboxDropTimer = rand(2.5, 4.5);

    }

    updateSandboxStatus();

  }



  function startGame() {
    dismissBootScreen();
    Media.dismissIntro();
    setControlsOpen(false);

    document.getElementById("run-panel").classList.add("is-hidden");

    document.getElementById("map-panel").classList.add("is-hidden");

    setSandboxHud(false);

    Sound.init();

    G.mode = "campaign";
    regionHeat=0;regionJammed=false;
    document.getElementById("heat-status")?.classList.add("is-hidden");
    G.state = "playing";

    backgroundCanvas = campaignBackground;

    campaignStage=0;
    campaignDifficulty=document.getElementById("campaign-difficulty")?.value || "normal";
    buildLevel();
    setupCampaignStage();

    G.state = "playing";

    snapCamera();

    document.body.classList.add("is-playing");

    document.body.classList.remove("is-arena", "danger-state");

    dom.menuScreen.classList.add("is-hidden");

    dom.pauseScreen.classList.add("is-hidden");

    dom.endScreen.classList.add("is-hidden");

    dom.arenaPauseScreen.classList.add("is-hidden");

    dom.arenaEndScreen.classList.add("is-hidden");

    dom.arenaHud.classList.add("is-hidden");

    dom.hud.classList.remove("is-hidden");

    dom.lowHealth.style.opacity = "0";

    dom.damageFlash.style.opacity = "0";

    dom.newBest.classList.remove("is-visible");

    if (document.activeElement && typeof document.activeElement.blur === "function") {

      document.activeElement.blur();

    }

    keys.clear();

    mouse.down = false;



    beginWave(1, true);

    announce("MISSION 01 // "+CAMPAIGN_STAGES[0].name.toUpperCase(), "FROSTGRAVE // DISABLE THE TOWERS", "teal");

    Sound.wave();

    updateHud(true);

    lastFrame = performance.now();

  }



  function snapCamera() {

    updateCamera(0, true);

  }



  function togglePause() {

    if (G.mode === "arena") {

      toggleArenaPause();

      return;

    }

    if (G.state === "playing" && !G.end) {

      G.state = "paused";

      keys.clear();

      mouse.down = false;

      dom.pauseWave.textContent = padNumber(G.wave);

      dom.pauseScore.textContent = scoreText(G.score);

      dom.pauseTowers.textContent = `${towers.filter((tower) => tower.alive).length} / 3`;

      dom.pauseScreen.classList.remove("is-hidden");

      document.body.classList.remove("is-playing");

    } else if (G.state === "paused") {

      G.state = "playing";

      dom.pauseScreen.classList.add("is-hidden");

      document.body.classList.add("is-playing");

      keys.clear();

      mouse.down = false;

      lastFrame = performance.now();

    }

  }



  function returnToMenu() {
    Media.dismissIntro();
    setSandboxHud(false);

    document.getElementById("run-panel").classList.add("is-hidden");

    document.getElementById("map-panel").classList.add("is-hidden");

    G.mode = "campaign";

    G.state = "menu";

    G.end = null;

    backgroundCanvas = campaignBackground;

    buildLevel();

    arena = null;

    arenaPlayers = [];

    arenaBullets = [];

    arenaPickups = [];

    dom.hud.classList.add("is-hidden");

    dom.arenaHud.classList.add("is-hidden");

    dom.pauseScreen.classList.add("is-hidden");

    dom.endScreen.classList.add("is-hidden");

    dom.arenaPauseScreen.classList.add("is-hidden");

    dom.arenaEndScreen.classList.add("is-hidden");

    dom.menuScreen.classList.remove("is-hidden");

    dom.announce.classList.remove("show");

    dom.lowHealth.style.opacity = "0";

    dom.damageFlash.style.opacity = "0";

    document.body.classList.remove("is-playing", "is-arena", "danger-state");

    updateBestLabels();

    updateCamera(0, true);

  }



  function triggerEnd(type) {

    if (G.end) return;

    if (type === "victory") {

      const towerBonus = 500 * G.wave;

      const healthBonus = Math.round(player.hp) * 15;

      G.score += towerBonus + healthBonus;

      G.end = { type, timer: 1.65 };

      mouse.down = false;

      announce("TOWERS OFFLINE", "SECTOR SECURED", "amber");

      addShake(11);

      playAssetSound("victory",()=>Sound.victory());

    } else {

      G.end = { type, timer: 1.35 };

      mouse.down = false;

      player.hp = 0;

      player.alive = false;

      addExplosion(player.x, player.y, 1.25);

      addShake(22);

      announce("SIGNAL LOST", "OPERATOR DOWN", "danger");

      playAssetSound("defeat",()=>Sound.defeat());

    }

  }



  function completeEnding() {

    if (!G.end) return;

    const type = G.end.type;

    G.state = type === "victory" ? "victory" : "gameover";

    document.body.classList.remove("is-playing");

    dom.hud.classList.add("is-hidden");

    dom.announce.classList.remove("show");



    const previousBest = G.best;

    if (G.score > G.best) {

      G.best = Math.floor(G.score);

      safeStorageSet(BEST_KEY, String(G.best));

    }

    updateBestLabels();



    dom.endScreen.classList.remove("is-hidden");

    dom.endScreen.classList.toggle("is-fail", type !== "victory");

    dom.endKicker.innerHTML =

      type === "victory"

        ? '<span class="eyebrow-line"></span>OPERATION COMPLETE'

        : '<span class="eyebrow-line"></span>OPERATOR KIA';

    dom.endTitle.innerHTML = type === "victory" ? "BASTION<br><em>CLEARED</em>" : "SIGNAL<br><em>LOST</em>";

    dom.endDesc.textContent =

      type === "victory"

        ? "All three watchtowers are scrap. The sector is quiet again — for now."

        : "Your signal flatlined in the yard. The towers are still standing. Try a different angle of attack.";

    dom.endScore.textContent = scoreText(G.score);

    dom.endWaves.textContent = padNumber(G.wave);

    dom.endTowers.textContent = `${towers.filter((tower) => !tower.alive).length} / 3`;

    dom.endTime.textContent = formatTime(G.time);

    dom.endBest.textContent = scoreText(G.best);

    dom.newBest.classList.toggle("is-visible", G.score > previousBest && G.score > 0);

    dom.againButton.focus({ preventScroll: true });

  }



  function updateEnding(dt) {

    G.end.timer -= dt;

    updateParticles(dt);

    updateFloatTexts(dt);

    if (player) {

      player.hurtFlash = Math.max(0, player.hurtFlash - dt);

      player.invulnerable = Math.max(player.invulnerable, 1);

    }

    if (G.end.timer <= 0) completeEnding();

  }



  function updateBestLabels() {


    dom.endBest.textContent = scoreText(G.best);

  }



  // =========================================================================

  // Input

  // =========================================================================



  const ATLAS_DETAILS = {
    foundry: ["Ashfall", "Switch lock", "Heat builds while you stay. After 4 seconds manual switching locks. You can still fire. Empty magazines switch to the default gun."],
    coast: ["Frostgrave", "Slow movement", "Deep snow reduces movement speed by 35% everywhere in the region."],
    greenworks: ["Dune", "Fog and unsteady aim", "Dense fog reduces visibility and sand increases shot spread throughout the region."],
    vault: ["Ironspine", "Dense obstacles", "Rock formations create narrow routes and frequent cover."],
    central: ["Ground Zero", "Heavy pressure", "The middle has no terrain penalty, but more enemies deploy faster. Keep moving."]
  };

  function setControlsOpen(open) {
    const button = document.getElementById("controls-toggle");
    document.getElementById("controls-panel").classList.toggle("is-hidden", !open);
    button.setAttribute("aria-expanded", String(open));
  }

  const BOT_GUIDE = {
    grunt: ["Grunt", "Line unit", "#ff7b62", "A balanced bot that advances with its squad and engages at medium range."],
    scout: ["Scout", "Flanker", "#72e4ff", "A fast, light bot that moves closer and helps the squad approach from different angles."],
    brute: ["Brute", "Heavy unit", "#ffb25e", "A slow, durable bot. In Sandbox, its marked rear weak point takes extra damage."],
    defender: ["Defender", "Standoff unit", "#ffce74", "A durable bot that prefers more distance and helps hold space for its squad."],
    support: ["Support", "Healer", "#8affaa", "A lighter bot that stays farther back and periodically restores health to nearby allies."],
    elite: ["Elite", "Veteran unit", "#dc9aff", "A powerful late-round bot that speeds up when its health falls low."]
  };

  function dismissBootScreen() {
    const screen = document.getElementById("boot-screen");
    if (screen) screen.hidden = true;
  }

  function bindBootScreen() {
    const screen = document.getElementById("boot-screen");
    if (!screen) return;
    Media.loadManifest();
    screen.addEventListener("click", () => { Media.playIntro(true); dismissBootScreen(); });
    window.addEventListener("keydown", event => {
      if (!screen.hidden) {
        if (["Enter", "Space", "Escape"].includes(event.code)) { event.preventDefault(); event.stopImmediatePropagation(); }
        Media.playIntro(true);
        dismissBootScreen();
      }
    }, true);
    document.querySelectorAll(".operation-card").forEach(button => button.addEventListener("click", () => { Media.playIntro(true); dismissBootScreen(); }));
  }

  function volumeControlPairs() {
    return [
      { input: document.getElementById("menu-volume"), output: document.getElementById("menu-volume-value") },
      { input: document.getElementById("pause-volume"), output: document.getElementById("pause-volume-value") },
    ];
  }

  function syncVolumeUI(value = Sound.getVolume()) {
    const percent = Math.round(clamp(Number(value), 0, 1) * 100);
    for (const { input, output } of volumeControlPairs()) {
      if (input) {
        input.value = String(percent);
        input.setAttribute("aria-valuetext", percent + "%");
      }
      if (output) output.textContent = percent + "%";
    }
  }

  function bindVolumeControls() {
    for (const { input } of volumeControlPairs()) {
      if (!input) continue;
      input.addEventListener("input", () => {
        const volume = Sound.setVolume(Number(input.value) / 100);
        syncVolumeUI(volume);
      });
      input.addEventListener("change", () => {
        Sound.init();
        Sound.click();
      });
    }
    syncVolumeUI();
  }

  function bindConsoleUI() {
    document.getElementById("menu-sound-toggle").addEventListener("click", toggleSound);
    bindVolumeControls();
    const botOptions = Array.from(document.querySelectorAll(".bot-options button"));
    function selectBot(id) {
      const bot = BOT_GUIDE[id];
      if (!bot) return;
      for (const option of botOptions) option.setAttribute("aria-pressed", String(option.dataset.bot === id));
      document.getElementById("bot-name").textContent = bot[0];
      document.getElementById("bot-role").textContent = bot[1];
      document.getElementById("bot-description").textContent = bot[3];
      document.querySelector(".bot-detail").style.setProperty("--bot-color", bot[2]);
    }
    botOptions.forEach(option => {
      option.style.setProperty("--bot-color", BOT_GUIDE[option.dataset.bot][2]);
      option.addEventListener("click", () => { playAssetSound("menu-select",()=>Sound.click()); selectBot(option.dataset.bot); });
    });
    selectBot("grunt");
    const options = Array.from(document.querySelectorAll(".region-options button"));
    function selectRegion(id) {
      const detail = ATLAS_DETAILS[id];
      if (!detail) return;
      for (const option of options) option.setAttribute("aria-pressed", String(option.dataset.region === id));
      for (const zone of document.querySelectorAll(".atlas-zone")) zone.classList.toggle("is-selected", zone.dataset.region === id);
      document.getElementById("region-name").textContent = detail[0];
      document.getElementById("region-tag").textContent = detail[1];
      document.getElementById("region-description").textContent = detail[2];
      window.AssaultTerrain?.drawAtlas(["foundry","coast","greenworks","vault","central"].indexOf(id));
    }
    options.forEach(option => option.addEventListener("click", () => { playAssetSound("menu-select",()=>Sound.click()); selectRegion(option.dataset.region); }));
    selectRegion("foundry");
    const controls = document.getElementById("controls-toggle");
    controls.addEventListener("click", () => setControlsOpen(controls.getAttribute("aria-expanded") !== "true"));
    dom.weaponSlots.forEach(slot => slot.addEventListener("click", () => selectWeapon(slot.dataset.weapon)));
  }

  function bindEvents() {
    bindBootScreen();
    bindConsoleUI();
    bindLoadout();
    refreshCareer();
    bindTouchControls();

    window.addEventListener("resize", resizeCanvas);



    window.addEventListener("keydown", (event) => {

      const code = event.code;
      if (G.state !== "playing" && event.target instanceof Element &&
          event.target.closest("button, select, input") &&
          ["Enter", "Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(code)) return;
      if (code === "KeyH" && G.state === "playing" && G.mode !== "arena") {
        if (!event.repeat) setControlsOpen(document.getElementById("controls-toggle").getAttribute("aria-expanded") !== "true");
        return;
      }

      if (code === "Tab" && G.mode === "sandbox" && (G.state === "playing" || G.state === "map")) {

        event.preventDefault();

        if (!event.repeat) toggleRunMap();

        return;

      }

      if (G.state === "map" && (code === "Escape" || code === "KeyP")) {

        event.preventDefault();

        toggleRunMap();

        return;

      }

      if ((G.state === "choice" || G.state === "gear") && /^Digit[1-3]$/.test(code)) {

        event.preventDefault();

        if (!event.repeat) {
          const index = Number(code.slice(-1)) - 1;
          if (weaponCacheChoiceOpen) chooseWeaponCache(index);
          else chooseRunUpgrade(index);
        }

        return;

      }

      if (G.state === "playing" && G.mode === "sandbox" && code === "KeyQ" && sandboxRun.extraction) {

        sandboxRun.trackExtraction = !sandboxRun.trackExtraction;

        return;

      }

      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {

        event.preventDefault();

      }



      keys.add(code);

      if (event.repeat) return;



      if (code === "KeyM") {

        toggleSound();

        return;

      }



      if (code === "Escape" || code === "KeyP") {

        if (G.state === "playing" || G.state === "paused") {

          event.preventDefault();

          togglePause();

        }

        return;

      }



      if (code === "Enter") {

        if (G.state === "menu") {

          event.preventDefault();

          startGame();

        } else if (G.state === "gameover" || G.state === "victory") {

          event.preventDefault();

          startGame();

        } else if (G.state === "arenaover") {

          event.preventDefault();

          startArena();

        } else if (G.state === "paused") {

          event.preventDefault();

          togglePause();

        }

        return;

      }



      if (G.state !== "playing" || G.end) return;

      if (G.mode === "arena") return;



      if (code === "KeyR") {

        startReload();

      } else if (/^(Digit|Numpad)[1-3]$/.test(code)) {
        selectWeapon(loadout[Number(code.slice(-1))-1]);
      } else if (code === "ShiftLeft" || code === "ShiftRight") {

        attemptDash();

      }

    });



    window.addEventListener("keyup", (event) => {

      keys.delete(event.code);

    });



    window.addEventListener("blur", () => {

      keys.clear();

      mouse.down = false;

      if (G.state === "playing" && !G.end) togglePause();

    });



    document.addEventListener("visibilitychange", () => {

      if (document.hidden && G.state === "playing" && !G.end) {

        togglePause();

      }

    });



    let touchPointer = null;
    function updatePointerPosition(event) {
      mouse.x = clamp(event.clientX, 0, view.w);
      mouse.y = clamp(event.clientY, 0, view.h);
      mouse.inside = true;
    }
    window.addEventListener("pointermove", event => {
      if (touchEnabled && event.pointerType === "touch") return;
      if (event.pointerType === "mouse") touchInput.aimAngle = null;
      if (touchPointer !== null && event.pointerId !== touchPointer) return;
      if (event.isPrimary) updatePointerPosition(event);
    }, { passive: true });
    document.addEventListener("mouseleave", () => { mouse.inside = false; });
    document.addEventListener("mouseenter", () => { mouse.inside = true; });
    canvas.addEventListener("mousedown", event => {
      if (event.button !== 0 || G.state !== "playing" || G.end || G.mode === "arena") return;
      updatePointerPosition(event);
      event.preventDefault();
      mouse.down = true;
      Sound.init();
      tryFire();
    });
    window.addEventListener("mouseup", event => {
      if (event.button === 0) mouse.down = false;
    });
    canvas.addEventListener("pointerdown", event => {
      if (event.pointerType === "mouse" || touchEnabled || event.button !== 0 ||
          G.state !== "playing" || G.end || G.mode === "arena" || touchPointer !== null) return;
      touchPointer = event.pointerId;
      updatePointerPosition(event);
      event.preventDefault();
      mouse.down = true;
      try { canvas.setPointerCapture(event.pointerId); } catch (error) { /* Window listeners remain active. */ }
      Sound.init();
      tryFire();
    });
    function releaseTouch(event) {
      if (event.pointerId !== touchPointer) return;
      touchPointer = null;
      mouse.down = false;
    }
    window.addEventListener("pointerup", releaseTouch);
    window.addEventListener("pointercancel", releaseTouch);
    canvas.addEventListener("lostpointercapture", releaseTouch);
    window.addEventListener("blur", () => { touchPointer = null; mouse.down = false; });
    canvas.addEventListener("contextmenu", event => event.preventDefault());
    canvas.addEventListener(

      "wheel",

      (event) => {

        if (G.state !== "playing" || G.end || G.mode === "arena") return;

        event.preventDefault();

        if (!event.deltaY) return;
        const currentIndex = loadout.indexOf(player.weapon);

        const direction = event.deltaY > 0 ? 1 : -1;

        const nextIndex = currentIndex < 0
          ? (direction > 0 ? 0 : loadout.length - 1)
          : (currentIndex + direction + loadout.length) % loadout.length;

        selectWeapon(loadout[nextIndex]);

      },

      { passive: false }

    );



    dom.startButton.addEventListener("click", () => {

      Sound.init();

      playAssetSound("menu-confirm",()=>Sound.click());

      startGame();

    });

    dom.resumeButton.addEventListener("click", () => {

      Sound.click();

      if (G.state === "paused") togglePause();

    });

    dom.restartButton.addEventListener("click", () => {

      Sound.click();

      if (G.mode === "sandbox") startSandbox();

      else startGame();

    });

    dom.quitButton.addEventListener("click", () => {

      Sound.click();

      returnToMenu();

    });

    dom.againButton.addEventListener("click", () => {

      Sound.click();

      startGame();

    });

    dom.endMenuButton.addEventListener("click", () => {

      Sound.click();

      returnToMenu();

    });

    const difficultySelect = document.getElementById("difficulty-select");

    const updateDifficultyDescription = () => {

      const profile = SANDBOX_DIFFICULTIES[difficultySelect.value] || SANDBOX_DIFFICULTIES.normal;

      const pressure = { easy: "slower towers", normal: "standard tower pressure", hard: "long-range towers", extreme: "maximum tower pressure" }[difficultySelect.value];

      document.getElementById("difficulty-description").textContent = profile.botLimit + " bots max · " + pressure;

    };

    difficultySelect.addEventListener("change", updateDifficultyDescription);

    updateDifficultyDescription();

    document.getElementById("sandbox-btn").addEventListener("click", () => {

      Sound.init();

      playAssetSound("menu-confirm",()=>Sound.click());

      startSandbox();

    });

    dom.arenaButton.addEventListener("click", () => {

      Sound.init();

      playAssetSound("menu-confirm",()=>Sound.click());

      startArena();

    });

    dom.arenaResumeButton.addEventListener("click", () => {

      Sound.click();

      if (G.state === "paused" && G.mode === "arena") toggleArenaPause();

    });

    dom.arenaRestartButton.addEventListener("click", () => {

      Sound.click();

      startArena();

    });

    dom.arenaQuitButton.addEventListener("click", () => {

      Sound.click();

      returnToMenu();

    });

    dom.arenaAgainButton.addEventListener("click", () => {

      Sound.click();

      startArena();

    });

    dom.arenaMenuButton.addEventListener("click", () => {

      Sound.click();

      returnToMenu();

    });

    dom.soundToggle.addEventListener("click", toggleSound);



    updateSoundButton();
    syncVolumeUI();

  }



  function toggleSound() {

    const muted = Sound.toggle();

    updateSoundButton();

    if (!muted) {

      Sound.init();

      Sound.click();

    }

  }



  function updateSoundButton() {

    const muted = Sound.isMuted();

    dom.soundState.textContent = muted ? "OFF" : "ON";

    dom.soundToggle.classList.toggle("is-muted", muted);

    dom.soundToggle.setAttribute("aria-pressed", String(!muted));
    document.getElementById("menu-sound-state").textContent = muted ? "OFF" : "ON";
    document.getElementById("menu-sound-toggle").setAttribute("aria-pressed", String(!muted));

  }



  // =========================================================================

  // Player

  // =========================================================================



  function getWeaponDef() {

    return WEAPONS[player.weapon];

  }



  function getWeaponState() {

    return player.weapons[player.weapon];

  }



  function screenToWorld(screenX, screenY) {

    return { x: screenX + camera.x, y: screenY + camera.y };

  }



  function movementInput() {

    const right = keys.has("KeyD") || keys.has("ArrowRight") ? 1 : 0;

    const left = keys.has("KeyA") || keys.has("ArrowLeft") ? 1 : 0;

    const down = keys.has("KeyS") || keys.has("ArrowDown") ? 1 : 0;

    const up = keys.has("KeyW") || keys.has("ArrowUp") ? 1 : 0;

    let x = right - left;

    let y = down - up;

    if (x !== 0 && y !== 0) {

      x *= Math.SQRT1_2;

      y *= Math.SQRT1_2;

    }

    if (touchEnabled && (touchInput.sticks.move.x || touchInput.sticks.move.y))
      return { ...touchInput.sticks.move };
    return { x, y };

  }



  function selectWeapon(key, heatFallback=false) {

    if (G.state !== "playing" || G.end || !player || !loadout.includes(key) || player.weapon === key || (regionJammed && !(heatFallback && key===loadout[0]))) return;

    player.weapon = key;
    if (bonusGun && key !== bonusGun.key) dropBonusGun();

    player.reloadTimer = 0;
    player.reloadTotal = 0;
    player.fireCooldown = Math.max(player.fireCooldown, 0.15);

    player.recoilVisual = 1;

    playAssetSound("weapon-switch",()=>Sound.click());

    updateHud(true);

  }



  function startReload() {

    if (!player || G.state !== "playing" || G.end) return;

    const def = getWeaponDef();

    const state = getWeaponState();

    if (player.reloadTimer > 0 || state.mag >= def.magSize) return;

    if (state.reserve !== Infinity && state.reserve <= 0) return;

    const reload = def.reload / (G.mode === "sandbox" ? Math.max(0.5, 1 + equippedStats().reload) : 1);

    player.reloadTimer = reload;

    player.reloadTotal = reload;

    playAssetSound("reload-start",()=>Sound.reload());

    updateHud(true);

  }



  function finishReload() {

    const def = getWeaponDef();

    const state = getWeaponState();

    const needed = def.magSize - state.mag;

    if (needed <= 0) {

      player.reloadTimer = 0;

      player.reloadTotal = 0;

      return;

    }

    if (state.reserve === Infinity) {

      state.mag = def.magSize;

    } else {

      const amount = Math.min(needed, state.reserve);

      state.mag += amount;

      state.reserve -= amount;

    }

    player.reloadTimer = 0;

    player.reloadTotal = 0;

    playAssetSound("reload-finish",()=>Sound.reloadDone());

    updateHud(true);

  }



  function handleEmptyMagazine() {
    const state=getWeaponState();
    if(state.mag>0) return;
    if(bonusGun && player.weapon===bonusGun.key){
      dropBonusGun();
      if(regionJammed && player.weapon!==loadout[0]) selectWeapon(loadout[0],true);
      const fallback=getWeaponState();
      if(fallback.mag===0 && (fallback.reserve===Infinity || fallback.reserve>0)) startReload();
      updateHud(true);
      return;
    }
    if(regionJammed && player.weapon!==loadout[0]){
      selectWeapon(loadout[0],true);
      if(getWeaponState().mag===0) startReload();
      return;
    }
    if(regionJammed){
      if(state.reserve===Infinity || state.reserve>0) startReload();
      else if(player.emptyTimer<=0){player.emptyTimer=.35;playAssetSound("empty-magazine",()=>Sound.empty());}
      return;
    }
    if(state.reserve===Infinity || state.reserve>0){
      startReload();
      return;
    }
    const current=loadout.indexOf(player.weapon);
    const next=Array.from({length:loadout.length-1},(_,i)=>
      loadout[(current+i+1)%loadout.length]
    ).find(key=>{
      const ammo=player.weapons[key];
      return ammo.mag>0 || ammo.reserve===Infinity || ammo.reserve>0;
    });
    if(next){
      selectWeapon(next);
      if(player.weapon===next && getWeaponState().mag===0) startReload();
    } else if(player.emptyTimer<=0){
      player.emptyTimer=.35;playAssetSound("empty-magazine",()=>Sound.empty());
    }
  }

  function tryFire() {

    if (G.state !== "playing" || G.end || !player || !player.alive) return;

    if (player.fireCooldown > 0 || player.reloadTimer > 0) return;

    const def = getWeaponDef();

    const state = getWeaponState();

    const cacheMod = G.mode === "sandbox" && sandboxRun?.weaponMod?.weapon === def.key
      ? sandboxRun.weaponMod : null;



    if(state.mag<=0){
      handleEmptyMagazine();
      return;
    }

    const movingPenalty = player.moving ? 1.32 : 1;

    const terrainSpread = currentTerrain()?.pattern === "D"
      ? (G.mode==="sandbox" && sandboxRun.regionEventTime>0 ? 4 : 2.6) : 1;
    const spread = def.spread * (cacheMod?.spreadScale || 1) * movingPenalty * terrainSpread;

    const muzzleDistance = 25;

    const muzzleX = player.x + Math.cos(player.aim) * muzzleDistance;

    const muzzleY = player.y + Math.sin(player.aim) * muzzleDistance;

    const sideX = Math.cos(player.aim + Math.PI / 2);

    const sideY = Math.sin(player.aim + Math.PI / 2);



    if (G.mode === "sandbox" && sandboxBuffs.laser > 0) {
      fireSandboxLaser(def.damage * (1 + (cacheMod?.damage || 0)));
    } else for (let i = 0; i < def.pellets; i += 1) {

      const triangle = Math.random() + Math.random() - 1;

      const pelletSpread = def.pellets > 1 ? rand(-1, 1) * spread : triangle * spread;

      const angle = player.aim + pelletSpread;

      const lateral = def.pellets > 1 ? (i - (def.pellets - 1) / 2) * 0.55 : rand(-1.5, 1.5);

      bullets.push({

        team: "player",

        x: muzzleX + sideX * lateral,

        y: muzzleY + sideY * lateral,

        vx: Math.cos(angle) * def.speed + rand(-20, 20),

        vy: Math.sin(angle) * def.speed + rand(-20, 20),

        radius: def.bulletRadius,

        damage: def.damage * (1 + (cacheMod?.damage || 0)) * (G.mode === "sandbox" && sandboxBuffs.overcharge > 0 ? 1.5 : 1) *

          (G.mode === "sandbox" ? 1 + equippedStats().damage : 1),

        life: 1.35,

        maxLife: 1.35,

        color: def.color,

        dead: false,

        heavy: def.key === "shotgun",

        splashRadius: def.splashRadius || 0,
        splashDamage: (def.splashDamage || 0) * (1 + (cacheMod?.damage || 0)) * (G.mode === "sandbox" && sandboxBuffs.overcharge > 0 ? 1.5 : 1) *
          (G.mode === "sandbox" ? 1 + equippedStats().damage : 1),
        pierce: def.pierce || 0,
        hitSet: def.pierce ? new Set() : null,
        bounces: def.bounces || 0,

      });

    }



    state.mag -= 1;

    player.fireCooldown = (60 / def.rpm) * (G.mode === "sandbox" && sandboxBuffs.rapid > 0 ? 0.65 : 1) /

      (1 + (cacheMod?.fire || 0)) /

      (G.mode === "sandbox" ? Math.max(0.5, 1 + equippedStats().fire) : 1);

    player.muzzle = 0.055;

    player.recoil = 1;

    player.recoilVisual = Math.min(1, player.recoilVisual + 0.28);

    // Recoil is visual; the aim follows the cursor without random snapping.

    G.shake = Math.min(24, G.shake + def.shake);

    addMuzzleFlash(muzzleX, muzzleY, player.aim, def);

    addCasing(player.x, player.y, player.aim);

    Sound.shot(def.sound);



    if(state.mag===0) handleEmptyMagazine();

    updateHud(true);

  }



  function attemptDash() {

    if (!player || G.state !== "playing" || G.end) return;

    if (player.dashCooldown > 0 || player.dashTime > 0) return;

    const input = movementInput();

    let angle;

    if (input.x !== 0 || input.y !== 0) {

      angle = Math.atan2(input.y, input.x);

    } else {

      angle = player.aim;

    }

    player.dashTime = 0.17;

    player.dashCooldown = (G.mode === "sandbox" && sandboxBuffs.dash > 0 ? 0.65 : 1.55) /

      (G.mode === "sandbox" ? Math.max(0.5, 1 + equippedStats().dash) : 1);

    player.dashAngle = angle;

    player.dashParticleTimer = 0;

    player.invulnerable = Math.max(player.invulnerable, 0.24);

    G.shake = Math.min(16, G.shake + 3);

    addRing(player.x, player.y, 12, 40, "rgba(242, 242, 242, 0.6)", 0.28);

    Sound.dash();

  }



  function updatePlayer(dt) {

    const def = getWeaponDef();

    const state = getWeaponState();

    const worldMouse = screenToWorld(mouse.x, mouse.y);



    if (player.fireCooldown > 0) player.fireCooldown -= dt;

    if (player.emptyTimer > 0) player.emptyTimer -= dt;

    if (player.dashCooldown > 0) player.dashCooldown -= dt;

    if (player.invulnerable > 0) player.invulnerable -= dt;

    if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 10);

    if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.8);



    if (touchEnabled && touchInput.aimAngle !== null) {
      mouse.x = player.x - camera.x + Math.cos(touchInput.aimAngle) * 120;
      mouse.y = player.y - camera.y + Math.sin(touchInput.aimAngle) * 120;
      mouse.inside = true;
    }
    const input = movementInput();
    const targetAim = touchEnabled && touchInput.aimAngle !== null
      ? touchInput.aimAngle : Math.atan2(worldMouse.y - player.y, worldMouse.x - player.x);
    if ((touchEnabled && touchInput.aimAngle !== null) ||
        Math.hypot(worldMouse.x - player.x, worldMouse.y - player.y) > 4) {
      player.aim += angleDiff(targetAim, player.aim) * (1 - Math.exp(-32 * dt));
    }
    if (player.reloadTimer > 0) {

      player.reloadTimer -= dt;

      if (player.reloadTimer <= 0) finishReload();

    }




    player.moving = input.x !== 0 || input.y !== 0;



    if (player.dashTime > 0) {

      player.dashTime -= dt;

      player.invulnerable = Math.max(player.invulnerable, 0.18);

      moveEntity(player, Math.cos(player.dashAngle) * 970 * dt, Math.sin(player.dashAngle) * 970 * dt);

      player.dashParticleTimer -= dt;

      if (player.dashParticleTimer <= 0) {

        player.dashParticleTimer = 0.025;

        addDashGhost(player.x, player.y, player.aim);

      }

      player.vx = Math.cos(player.dashAngle) * 700;

      player.vy = Math.sin(player.dashAngle) * 700;

      player.walkPhase += dt * 22;

    } else {

      const terrainSpeed = currentTerrain()?.pattern === "S" ? 0.65 : 1;
      const speed = player.speed * terrainSpeed * (G.mode === "sandbox" && sandboxBuffs.speed > 0 ? 1.4 : 1) *

        (G.mode === "sandbox" ? (1 + equippedStats().speed) * 1 : 1);

      const targetVx = input.x * speed;

      const targetVy = input.y * speed;

      const acceleration = 1 - Math.exp(-(player.moving ? 16 : 11) * dt);

      player.vx = lerp(player.vx, targetVx, acceleration);

      player.vy = lerp(player.vy, targetVy, acceleration);

      moveEntity(player, player.vx * dt, player.vy * dt);

      if (player.moving) {

        player.walkPhase += dt * 10.5;

        player.dustTimer -= dt;

        if (player.dustTimer <= 0) {

          player.dustTimer = 0.09;

          addDust(player.x - player.vx * 0.02, player.y + rand(-5, 5));

        }

      }

    }



    player.step = Math.sin(player.walkPhase);



    const touchFiring = touchEnabled && (touchInput.fires.size > 0 ||
      Math.hypot(touchInput.sticks.aim.x, touchInput.sticks.aim.y) > 0.12);
    if ((mouse.down || touchFiring) && !G.end) {
      tryFire();

    }



    updateHud();

  }



  // =========================================================================

  // Weapons / bullets

  // =========================================================================



  function spawnEnemyBullet(x, y, angle, speed, damage, radius, color) {

    bullets.push({

      team: "enemy",

      x,

      y,

      vx: Math.cos(angle) * speed,

      vy: Math.sin(angle) * speed,

      radius,

      damage,

      life: 2.4,

      maxLife: 2.4,

      color,

      dead: false,

      heavy: false,

    });

  }



  function updateBullets(dt) {

    for (const bullet of bullets) {

      if (bullet.dead) continue;

      bullet.life -= dt;

      if (bullet.life <= 0) {
        if (bullet.splashRadius) explodeRocket(bullet, bullet.x, bullet.y);
        bullet.dead = true;
        continue;
      }



      const nextX = bullet.x + bullet.vx * dt;

      const nextY = bullet.y + bullet.vy * dt;

      const hit = traceBullet(bullet, nextX, nextY);

      if (hit) {
        const fromX = bullet.x, fromY = bullet.y;
        bullet.x = hit.x;
        bullet.y = hit.y;
        handleBulletHit(bullet, hit);
        if (bullet.splashRadius) {
          // Step back from the surface so the wall that was hit does not swallow the blast.
          const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
          explodeRocket(bullet, hit.x - (bullet.vx / speed) * 8, hit.y - (bullet.vy / speed) * 8);
          bullet.dead = true;
        } else if (hit.type === "enemy" && bullet.pierce > 0) {
          bullet.pierce -= 1;
          bullet.hitSet.add(hit.object);
        } else if (hit.type === "wall" && bullet.bounces > 0) {
          bounceBullet(bullet, hit.object, fromX, fromY);
        } else {
          bullet.dead = true;
        }
      } else {

        bullet.x = nextX;

        bullet.y = nextY;

      }

    }

    bullets = bullets.filter((bullet) => !bullet.dead);

  }



  function bounceBullet(bullet, wall, fromX, fromY) {
    const pad = bullet.radius * 0.5 + 0.5;
    const fromSide = fromX <= wall.x - pad + 1 || fromX >= wall.x + wall.w + pad - 1;
    if (fromSide) bullet.vx = -bullet.vx;
    else bullet.vy = -bullet.vy;
    const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
    bullet.x += (bullet.vx / speed) * 2;
    bullet.y += (bullet.vy / speed) * 2;
    bullet.bounces -= 1;
  }

  function explodeRocket(bullet, x, y) {
    const radius = bullet.splashRadius;
    addExplosion(x, y, 1.2);
    addRing(x, y, 12, radius, "rgba(255,110,70,0.9)", 0.4);
    // Full damage at the centre, half at the edge. Walls give cover.
    const amount = d => bullet.splashDamage * (1 - 0.5 * Math.min(1, d / radius));
    for (const enemy of enemies) {
      if (enemy.dead || enemy.spawnTime > 0) continue;
      const d = distance(x, y, enemy.x, enemy.y);
      if (d < radius && lineOfSight(x, y, enemy.x, enemy.y)) damageEnemy(enemy, amount(d), x, y);
    }
    for (const tower of towers) {
      if (!tower.alive) continue;
      const d = Math.max(0, distance(x, y, tower.x, tower.y) - tower.radius);
      if (d < radius) damageTower(tower, amount(d) * 0.6);
    }
    for (const wall of walls) {
      if (wall.alive && wall.kind === "crate" && distance(x, y, wall.x + wall.w / 2, wall.y + wall.h / 2) < radius)
        damageCrate(wall, bullet.splashDamage);
    }
  }

  function traceBullet(bullet, nextX, nextY) {

    let bestT = 1.01;

    let hit = null;



    for (const wall of walls) {

      if (!wall.alive) continue;

      const t = segmentRectT(

        bullet.x,

        bullet.y,

        nextX,

        nextY,

        wall.x,

        wall.y,

        wall.w,

        wall.h,

        bullet.radius * 0.5

      );

      if (t !== null && t < bestT) {

        bestT = t;

        hit = { type: "wall", object: wall };

      }

    }



    for (const tower of towers) {

      if (!tower.alive) continue;

      const t = segmentCircleT(

        bullet.x,

        bullet.y,

        nextX,

        nextY,

        tower.x,

        tower.y,

        tower.radius + bullet.radius

      );

      if (t !== null && t < bestT) {

        bestT = t;

        hit = { type: "tower", object: tower };

      }

    }



    if (bullet.team === "player") {

      for (const enemy of enemies) {
        if (enemy.dead || enemy.spawnTime > 0 || bullet.hitSet?.has(enemy)) continue;

        const t = segmentCircleT(

          bullet.x,

          bullet.y,

          nextX,

          nextY,

          enemy.x,

          enemy.y,

          enemy.radius + bullet.radius

        );

        if (t !== null && t < bestT) {

          bestT = t;

          hit = { type: "enemy", object: enemy };

        }

      }

    } else if (player && player.alive) {

      const t = segmentCircleT(

        bullet.x,

        bullet.y,

        nextX,

        nextY,

        player.x,

        player.y,

        player.radius + bullet.radius

      );

      if (t !== null && t < bestT) {

        bestT = t;

        hit = { type: "player", object: player };

      }

    }



    if (!hit) return null;

    return {

      type: hit.type,

      object: hit.object,

      x: bullet.x + (nextX - bullet.x) * bestT,

      y: bullet.y + (nextY - bullet.y) * bestT,

    };

  }



  function handleBulletHit(bullet, hit) {

    if (hit.type === "wall") {

      const wall = hit.object;

      if (wall.kind === "crate" && bullet.team === "player") {

        damageCrate(wall, bullet.damage);

      }

      addSparks(hit.x, hit.y, "#c7c2a1", 3, 95);

      if (wall.kind === "crate") {

        addSmoke(hit.x, hit.y, 1, "rgba(174, 130, 82, 0.34)");

      }

      return;

    }



    if (hit.type === "tower") {

      const tower = hit.object;

      if (bullet.team === "player") {

        damageTower(tower, bullet.damage);

        addSparks(hit.x, hit.y, "#ffd39a", 5, 130);

        addSmoke(hit.x, hit.y, 1, "rgba(240, 167, 105, 0.25)");

        G.hitMarker = Math.max(G.hitMarker, 0.14);

        Sound.hit();

      } else {

        addSparks(hit.x, hit.y, "#ff7b5b", 3, 90);

      }

      return;

    }



    if (hit.type === "enemy") {

      const enemy = hit.object;

      damageEnemy(enemy, bullet.damage, hit.x, hit.y);

      addSparks(hit.x, hit.y, "#ffad78", 5, 135);

      addSparks(hit.x, hit.y, "#ff5b55", 3, 80);

      G.hitMarker = Math.max(G.hitMarker, 0.14);

      G.shake = Math.min(18, G.shake + 0.55);

      Sound.hit();

      return;

    }



    if (hit.type === "player") {

      if (player.invulnerable > 0) {

        addSparks(hit.x, hit.y, "#f4f4f4", 5, 95);

        return;

      }

      damagePlayer(bullet.damage, bullet.vx, bullet.vy);

      addSparks(hit.x, hit.y, "#ff6a5e", 4, 90);

    }

  }



  function damagePlayer(amount, vx, vy) {

    if (!player || !player.alive || G.end || G.state !== "playing") return;

    if (G.debugInvincible) return;

    if (player.invulnerable > 0) return;

    if (G.mode === "sandbox") {

      amount *= Math.max(0.4, 1 - equippedStats().armor);

    }

    if (G.mode === "sandbox" && sandboxBuffs.shield > 0 && shieldPoints > 0) {
      const absorbed = Math.min(shieldPoints, amount * 0.75);
      shieldPoints -= absorbed;
      amount -= absorbed;
      if(shieldPoints<=0) playAssetSound("shield-deplete");
      addRing(player.x, player.y, 18, 34, "rgba(168,156,255,0.7)", 0.25);
    }
    player.hp -= amount;
    player.hurtFlash = 0.9;

    player.invulnerable = 0.14;

    G.shake = Math.min(24, G.shake + 7 + amount * 0.15);

    const length = Math.hypot(vx, vy) || 1;

    addSparks(

      player.x - (vx / length) * 8,

      player.y - (vy / length) * 8,

      "#ff5b55",

      7,

      105

    );

    if (player.hp <= 0 && G.mode === "sandbox") {

      sandboxRun.lives--;

      if (sandboxRun.lives <= 0) { player.hp = 0; finishSandboxRun(false); return; }

      player.hp = player.maxHp;

      player.x = SPAWN.x;

      player.y = SPAWN.y;

      player.vx = 0;

      player.vy = 0;

      player.invulnerable = 3;

      bullets = bullets.filter(b => b.team !== "enemy" || distance(b.x, b.y, player.x, player.y) > 350);

      announce("OPERATOR REDEPLOYED", "SANDBOX SESSION CONTINUES", "teal");

      return;

    }

    if (player.hp <= 0) {

      player.hp = 0;

      player.alive = false;

      triggerEnd("defeat");

    } else {

      Sound.hurt();

    }

  }



  // =========================================================================

  // Destruction

  // =========================================================================



  function damageCrate(wall, amount) {

    if (!wall.alive || wall.kind !== "crate") return;

    wall.hp -= amount;

    if (wall.hp <= 0) {

      wall.alive = false;

      navGrid = null;

      addDebris(wall.x + wall.w / 2, wall.y + wall.h / 2, 12, "#8f663b", 210);

      addSmoke(wall.x + wall.w / 2, wall.y + wall.h / 2, 6, "rgba(115, 83, 51, 0.35)");

      addShake(2.2);

      G.score += 25;
      spawnPickup(wall.x+wall.w/2,wall.y+wall.h/2,"ammo");

      addDecal(wall.x + wall.w / 2, wall.y + wall.h / 2, rand(20, 30), "rgba(0, 0, 0, 0.22)");

    }

  }



  function damageTower(tower, amount) {

    if (!tower.alive) return;

    const vulnerability = G.mode === "sandbox" && tower.phase !== "exposed" ? 0.45 : 1;

    tower.hp -= amount * vulnerability;

    tower.flash = 0.09;

    if (tower.hp > 0) updateBossPhase(tower);

    if (tower.hp <= 0) {

      tower.hp = 0;

      tower.alive = false;

      destroyTower(tower);

    }

  }



  function destroyTower(tower) {

    if (G.mode === "sandbox") {

      tower.resetAt = tower.variant === "boss" ? Infinity : G.time + 12;
      if (tower.variant === "boss") {
        G.score += 2500;
        spawnPickup(tower.x,tower.y+110,"gear","legendary");
        announce("CITADEL OVERLORD DOWN", "LEGENDARY CACHE RELEASED", "amber");
      }

      G.score += 300;

      if (sandboxRun && sandboxRun.event === "surge" && sandboxRun.eventTime > 0) {

        G.score += 600;
        spawnPickup(tower.x, tower.y - 80, "overcharge");
        addFloatText(tower.x, tower.y - 105, "SURGE BREAK +600", "#ffd66b");

      }

      spawnPickup(tower.x + 85, tower.y, "cache");

      spawnPickup(tower.x - 85, tower.y, "medkit");

      spawnPickup(tower.x, tower.y + 85, SANDBOX_POWER_IDS[randInt(0, SANDBOX_POWER_IDS.length - 1)]);

      addRing(tower.x, tower.y, 16, 90, "rgba(242, 242, 242, 0.7)", 0.5);

      addFloatText(tower.x, tower.y - 60, "TOWER REBUILDING", "#f2f2f2");

      return;

    }

    navGrid = null;

    addExplosion(tower.x, tower.y, 1.6);

    addDebris(tower.x, tower.y, 20, "#6d7472", 280);

    addDecal(tower.x, tower.y, 90, "rgba(0, 0, 0, 0.35)");

    G.score += 1500;

    G.shake = Math.min(30, G.shake + 18);

    Sound.explosion();



    spawnPickup(tower.x - 54, tower.y + 28, "medkit");

    spawnPickup(tower.x + 54, tower.y + 28, "ammo");

    spawnPickup(tower.x, tower.y + 68, "ammo");



    const remaining = towers.filter((item) => item.alive).length;

    updateTowerPips();

    if (remaining > 0) {

      announce(`WATCHTOWER ${tower.id} OFFLINE`, `${remaining} WATCHTOWER${remaining === 1 ? "" : "S"} REMAIN`, "amber");

    } else if (G.mode !== "campaign") {
      triggerEnd("victory");
    }

  }



  function damageEnemy(enemy, amount, hitX, hitY) {

    if (enemy.dead) return;

    if (G.mode === "sandbox" && ["brute", "defender", "elite"].includes(enemy.type)) {

      const hitAngle = Math.atan2(hitY - enemy.y, hitX - enemy.x);

      if (Math.abs(angleDiff(hitAngle, enemy.aim + Math.PI)) < 0.9) {

        amount *= 1.8;

        enemy.weakHit = true;

        if (enemy.weakFlash <= 0 || enemy.weakFlash === undefined) {

          addFloatText(hitX, hitY - 14, "WEAK POINT", "#ffd66b");

          enemy.weakFlash = 0.5;

        }

      }

    }

    enemy.hp -= amount;

    enemy.flash = 0.08;

    const angle = Math.atan2(enemy.y - player.y, enemy.x - player.x);

    enemy.x += Math.cos(angle) * 1.2;

    enemy.y += Math.sin(angle) * 1.2;

    resolveEntityWorld(enemy);



    if (enemy.hp <= 0) {

      killEnemy(enemy, hitX, hitY);

    }

  }



  function killEnemy(enemy, hitX, hitY) {

    if (enemy.dead) return;

    enemy.dead = true;

    const def = ENEMY_DEFS[enemy.type];

    G.score += def.score;

    addSparks(enemy.x, enemy.y, "#ffc68c", 11, 170);

    addDebris(enemy.x, enemy.y, 6, "#5b4237", 140);

    addSmoke(enemy.x, enemy.y, 3, "rgba(58, 44, 39, 0.35)");

    addDecal(enemy.x, enemy.y, rand(13, 20), "rgba(47, 8, 6, 0.2)");

    addFloatText(enemy.x, enemy.y - enemy.radius - 7, `+${def.score}`, "#ffcf9d");

    Sound.kill();

    G.shake = Math.min(16, G.shake + 1.4);



    if (G.mode === "sandbox") {

      if (sandboxRun) {
        sandboxRun.kills += 1;
        const before=currentRank().level;
        career.kills++; saveCareer(); refreshCareer();
        const rank=currentRank();
        if(rank.level>before) {
          announce("RANK UP // "+rank.name.toUpperCase(), "Damn. You earned that one.", "amber");
          playAssetSound("rank-promotion");
        }
        else if(career.kills%10===0) announce(career.kills+" LIFETIME KILLS", "Keep moving, punk.", "amber");
      }

      if (enemy.weakHit) {

        G.score += 100;

        addFloatText(enemy.x, enemy.y - 30, "WEAK POINT +100", "#ffd66b");

      }

      if (enemy.type === "elite" && sandboxRun?.event === "elite" && sandboxRun.eventTime > 0) {

        G.score += 500;
        spawnPickup(enemy.x, enemy.y + 26, "gear", "rare");
        addFloatText(enemy.x, enemy.y - 46, "ELITE BOUNTY +500 // RARE GEAR", "#ffd66b");

      }

      if (Math.random() < sandboxProfile().loot || enemy.type === "brute" || enemy.type === "elite") {

        const type = SANDBOX_POWER_IDS[randInt(0, SANDBOX_POWER_IDS.length - 1)];

        spawnPickup(enemy.x, enemy.y, type);

        if (enemy.type === "brute" || enemy.type === "elite") spawnPickup(enemy.x + 24, enemy.y, "cache");

        else if (Math.random() < 0.35) spawnPickup(enemy.x + 20, enemy.y, "medkit");

      }

      return;

    }

    const lowHealth = player.hp < 48;

    const medChance = enemy.type === "brute" ? 0.36 : lowHealth ? 0.16 : 0.07;

    const ammoChance = enemy.type === "brute" ? 0.72 : 0.25;

    if (Math.random() < ammoChance) {

      spawnPickup(enemy.x + rand(-8, 8), enemy.y + rand(-6, 6), "ammo");

    } else if (Math.random() < medChance) {

      spawnPickup(enemy.x + rand(-8, 8), enemy.y + rand(-6, 6), "medkit");

    }

  }



  // =========================================================================

  // Enemies

  // =========================================================================



  function circleBlocked(x, y, radius) {

    if (x - radius < WORLD.pad || y - radius < WORLD.pad || x + radius > WORLD.w - WORLD.pad || y + radius > WORLD.h - WORLD.pad) {

      return true;

    }

    for (const wall of walls) {

      if (!wall.alive) continue;

      const nearestX = clamp(x, wall.x, wall.x + wall.w);

      const nearestY = clamp(y, wall.y, wall.y + wall.h);

      const dx = x - nearestX;

      const dy = y - nearestY;

      if (dx * dx + dy * dy < radius * radius) return true;

    }

    for (const tower of towers) {

      if (!tower.alive) continue;

      if (distance(x, y, tower.x, tower.y) < radius + tower.radius + 4) return true;

    }

    return false;

  }



  function lineOfSight(x1, y1, x2, y2) {

    for (const wall of walls) {

      if (!wall.alive) continue;

      if (segmentRectT(x1, y1, x2, y2, wall.x, wall.y, wall.w, wall.h, 0) !== null) return false;

    }

    return true;

  }



  function getNavGrid() {

    if (navGrid) return navGrid;

    const cols = Math.ceil(WORLD.w / NAV_CELL);

    const rows = Math.ceil(WORLD.h / NAV_CELL);

    const blocked = new Uint8Array(cols * rows);

    for (let row = 0; row < rows; row += 1) {

      for (let col = 0; col < cols; col += 1) {

        const x = (col + 0.5) * NAV_CELL;

        const y = (row + 0.5) * NAV_CELL;

        if (circleBlocked(x, y, NAV_RADIUS)) blocked[row * cols + col] = 1;

      }

    }

    navGrid = { cols, rows, blocked };

    return navGrid;

  }



  function nearestWalkableCell(grid, col, row) {

    const { cols, rows, blocked } = grid;

    const startCol = clamp(col, 0, cols - 1);

    const startRow = clamp(row, 0, rows - 1);

    for (let radius = 0; radius <= 7; radius += 1) {

      let best = -1;

      let bestDistance = Infinity;

      for (let dr = -radius; dr <= radius; dr += 1) {

        for (let dc = -radius; dc <= radius; dc += 1) {

          if (radius > 0 && Math.abs(dr) !== radius && Math.abs(dc) !== radius) continue;

          const c = startCol + dc;

          const r = startRow + dr;

          if (c < 0 || r < 0 || c >= cols || r >= rows) continue;

          if (blocked[r * cols + c]) continue;

          const dist = dc * dc + dr * dr;

          if (dist < bestDistance) {

            bestDistance = dist;

            best = r * cols + c;

          }

        }

      }

      if (best !== -1) return best;

    }

    return -1;

  }



  function heapPush(heap, index, priority) {

    heap.push({ index, priority });

    let child = heap.length - 1;

    while (child > 0) {

      const parent = (child - 1) >> 1;

      if (heap[parent].priority <= heap[child].priority) break;

      const temp = heap[parent];

      heap[parent] = heap[child];

      heap[child] = temp;

      child = parent;

    }

  }



  function heapPop(heap) {

    if (heap.length === 0) return null;

    const result = heap[0];

    const last = heap.pop();

    if (heap.length > 0) {

      heap[0] = last;

      let parent = 0;

      while (true) {

        const left = parent * 2 + 1;

        const right = left + 1;

        let smallest = parent;

        if (left < heap.length && heap[left].priority < heap[smallest].priority) smallest = left;

        if (right < heap.length && heap[right].priority < heap[smallest].priority) smallest = right;

        if (smallest === parent) break;

        const temp = heap[parent];

        heap[parent] = heap[smallest];

        heap[smallest] = temp;

        parent = smallest;

      }

    }

    return result;

  }



  function findPathToPlayer(entity, target = player) {

    const grid = getNavGrid();

    const { cols, rows, blocked } = grid;

    const startCol = clamp(Math.floor(entity.x / NAV_CELL), 0, cols - 1);

    const startRow = clamp(Math.floor(entity.y / NAV_CELL), 0, rows - 1);

    const goalCol = clamp(Math.floor(target.x / NAV_CELL), 0, cols - 1);

    const goalRow = clamp(Math.floor(target.y / NAV_CELL), 0, rows - 1);

    const start = nearestWalkableCell(grid, startCol, startRow);

    const goal = nearestWalkableCell(grid, goalCol, goalRow);

    if (start === -1 || goal === -1) return null;

    if (start === goal) return [];



    const total = cols * rows;

    const gScore = new Float32Array(total);

    gScore.fill(Infinity);

    const cameFrom = new Int32Array(total);

    cameFrom.fill(-1);

    const closed = new Uint8Array(total);

    const heap = [];

    const actualGoalCol = goal % cols;

    const actualGoalRow = (goal / cols) | 0;



    const heuristic = (index) => {

      const col = index % cols;

      const row = (index / cols) | 0;

      const dx = Math.abs(col - actualGoalCol);

      const dy = Math.abs(row - actualGoalRow);

      return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);

    };



    gScore[start] = 0;

    heapPush(heap, start, heuristic(start));



    const directions = [

      [1, 0, 1],

      [-1, 0, 1],

      [0, 1, 1],

      [0, -1, 1],

      [1, 1, Math.SQRT2],

      [1, -1, Math.SQRT2],

      [-1, 1, Math.SQRT2],

      [-1, -1, Math.SQRT2],

    ];



    while (heap.length > 0) {

      const current = heapPop(heap);

      if (!current) break;

      const index = current.index;

      if (closed[index]) continue;

      closed[index] = 1;



      if (index === goal) {

        const path = [];

        let cursor = goal;

        while (cursor !== start && cursor !== -1) {

          const col = cursor % cols;

          const row = (cursor / cols) | 0;

          path.push({ x: (col + 0.5) * NAV_CELL, y: (row + 0.5) * NAV_CELL });

          cursor = cameFrom[cursor];

        }

        path.reverse();

        return path;

      }



      const col = index % cols;

      const row = (index / cols) | 0;

      for (const [dc, dr, stepCost] of directions) {

        const nextCol = col + dc;

        const nextRow = row + dr;

        if (nextCol < 0 || nextRow < 0 || nextCol >= cols || nextRow >= rows) continue;

        if (blocked[nextRow * cols + nextCol]) continue;

        if (dc !== 0 && dr !== 0) {

          if (blocked[row * cols + nextCol] || blocked[nextRow * cols + col]) continue;

        }

        const nextIndex = nextRow * cols + nextCol;

        if (closed[nextIndex]) continue;

        const tentative = gScore[index] + stepCost;

        if (tentative < gScore[nextIndex]) {

          gScore[nextIndex] = tentative;

          cameFrom[nextIndex] = index;

          heapPush(heap, nextIndex, tentative + heuristic(nextIndex));

        }

      }

    }



    return null;

  }



  function steerEnemy(enemy, desiredAngle) {

    const lookAhead = 42;

    if (

      !circleBlocked(

        enemy.x + Math.cos(desiredAngle) * lookAhead,

        enemy.y + Math.sin(desiredAngle) * lookAhead,

        enemy.radius + 2

      )

    ) {

      return desiredAngle;

    }

    const offsets = [0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.9, -1.9, 2.5, -2.5];

    for (const offset of offsets) {

      const angle = desiredAngle + offset;

      if (

        !circleBlocked(

          enemy.x + Math.cos(angle) * lookAhead,

          enemy.y + Math.sin(angle) * lookAhead,

          enemy.radius + 2

        )

      ) {

        return angle;

      }

    }

    return desiredAngle;

  }



  function beginWave(number, silent = false) {

    G.wave = number;

    const total = Math.min(5 + number * 2, 22);

    const heavy = number >= 2;

    const types = [];

    for (let i = 0; i < total; i += 1) {

      if (heavy && i > 1 && i % 5 === 0) {

        types.push("brute");

      } else {

        types.push("grunt");

      }

    }

    G.toSpawn = types;

    G.spawnTimer = 0.9;

    G.breakTimer = null;

    G.maxActive = Math.min(7 + number, 15);

    if (!silent) {

      const tone = number >= 4 ? "danger" : "teal";

      const subtitle = number >= 4 ? `${total} HOSTILES // HEAVY CONTACT` : `${total} HOSTILES INBOUND`;

      announce(`WAVE ${padNumber(number)}`, subtitle, tone);

      Sound.wave();

    }

  }



  function updateWaves(dt) {

    if (G.toSpawn.length > 0) {

      G.spawnTimer -= dt;

      const active = enemies.filter((enemy) => !enemy.dead).length;

      if (G.spawnTimer <= 0 && active < G.maxActive) {

        const type = G.toSpawn.shift();

        spawnEnemy(type);

        G.spawnTimer = Math.max(0.28, 0.65 - G.wave * 0.025);

      }

    }



    if (G.toSpawn.length === 0 && enemies.every((enemy) => enemy.dead)) {

      if(G.mode==="campaign" && G.wave>=campaignStage+3) { G.breakTimer=null; return; }
      if (G.breakTimer === null) {

        G.breakTimer = 3.3;

        announce("WAVE CLEARED", "REGROUP // NEXT WAVE INBOUND", "teal");

      } else {

        G.breakTimer -= dt;

        if (G.breakTimer <= 0) {

          G.breakTimer = null;

          if(G.mode!=="campaign" || G.wave<campaignStage+3) beginWave(G.wave + 1);

        }

      }

    } else {

      G.breakTimer = null;

    }

  }



  function pickSpawnPoint(radius) {

    for (let attempt = 0; attempt < 80; attempt += 1) {

      const side = randInt(0, 3);

      let x;

      let y;

      if (side === 0) {

        x = rand(110, WORLD.w - 110);

        y = rand(90, 145);

      } else if (side === 1) {

        x = rand(WORLD.w - 145, WORLD.w - 90);

        y = rand(110, WORLD.h - 110);

      } else if (side === 2) {

        x = rand(110, WORLD.w - 110);

        y = rand(WORLD.h - 145, WORLD.h - 90);

      } else {

        x = rand(90, 145);

        y = rand(110, WORLD.h - 110);

      }

      if (distance(x, y, player.x, player.y) < 460) continue;

      if (circleBlocked(x, y, radius + 5)) continue;

      return { x, y };

    }

    const corners = [

      { x: 120, y: 120 },

      { x: WORLD.w - 120, y: 120 },

      { x: 120, y: WORLD.h - 120 },

      { x: WORLD.w - 120, y: WORLD.h - 120 },

    ];

    corners.sort((a, b) => distance(b.x, b.y, player.x, player.y) - distance(a.x, a.y, player.x, player.y));

    return corners[0];

  }



  function spawnEnemy(type, deployment = null) {

    const def = ENEMY_DEFS[type];

    let point = deployment;

    if (!point && G.mode === "sandbox") {

      for (let attempt = 0; attempt < 45; attempt += 1) {

        const angle = rand(0, TAU);

        const range = rand(380, 650);

        const x = player.x + Math.cos(angle) * range;

        const y = player.y + Math.sin(angle) * range;

        if (!circleBlocked(x, y, def.radius + 8)) { point = { x, y }; break; }

      }

    }

    if (!point) point = pickSpawnPoint(def.radius);

    const profile = G.mode === "sandbox" ? sandboxProfile() : null;

    const hp = profile ? Math.round((type === "brute" || type === "defender" ? profile.bruteHp :

      type === "elite" ? profile.bruteHp * 1.45 : type === "support" ? profile.gruntHp * 1.15 :

      type === "scout" ? profile.gruntHp * 0.8 : profile.gruntHp) * (1 + Math.min(0.6, (sandboxRun.round - 1) * 0.045))) :
      Math.round(def.hp*(1+campaignStage*.10)*({easy:.85,normal:1,hard:1.2}[campaignDifficulty]||1));

    const enemy = {

      type,

      x: point.x,

      y: point.y,

      radius: def.radius,

      hp,

      maxHp: hp,

      speed: def.speed * (profile ? profile.speed : 1),

      aim: Math.atan2(player.y - point.y, player.x - point.x),

      fireTimer: profile ? rand(0.45, 0.95) : rand(0.9, 1.8),

      anchorX: point.x, anchorY: point.y, supportTimer: 1.5,

      brainTimer: 0, stuckTimer: 1.2, stuckX: point.x, stuckY: point.y, detour: 0, detourSide: 1,

      strafe: Math.random() > 0.5 ? 1 : -1,

      strafeTimer: rand(1.2, 2.8),

      spawnTime: 0.55,

      muzzle: 0,

      flash: 0,

      step: rand(0, TAU),

      path: null,

      pathIndex: 0,

      pathTimer: rand(0, 0.3),

      dead: false,

    };

    enemies.push(enemy);

    addRing(point.x, point.y, 8, 34, "rgba(255, 110, 80, 0.45)", 0.42);

    addSparks(point.x, point.y, "#ff7b62", 6, 70);
    return enemy;

  }



  function updateEnemies(dt) {

    for (const enemy of enemies) {

      if (enemy.dead) continue;

      const def = ENEMY_DEFS[enemy.type];

      if (enemy.flash > 0) enemy.flash -= dt;

      if (enemy.muzzle > 0) enemy.muzzle -= dt;



      if (enemy.spawnTime > 0) {

        enemy.spawnTime -= dt;

        const angle = Math.atan2(player.y - enemy.y, player.x - enemy.x);

        enemy.aim = angle;

        continue;

      }



      const profile = G.mode === "sandbox" ? sandboxProfile() : null;

      const lead = profile ? profile.lead : 0;

      const toPlayer = Math.atan2(player.y + player.vy * lead - enemy.y, player.x + player.vx * lead - enemy.x);

      const playerDistance = distance(enemy.x, enemy.y, player.x, player.y);

      const hasLos = lineOfSight(enemy.x, enemy.y, player.x, player.y);

      enemy.aim = turnToward(enemy.aim, toPlayer, dt * (profile ? profile.turn : 3.5));



      if (profile && hasLos && playerDistance < profile.botRange && sandboxRun) {

        sandboxRun.lastContact = { x: player.x, y: player.y };

        sandboxRun.contactTime = 2;

      }

      if (profile && enemy.type === "support") {

        enemy.supportTimer -= dt;

        if (enemy.supportTimer <= 0) {

          enemy.supportTimer = 3.5;

          for (const ally of enemies) {

            if (ally !== enemy && !ally.dead && ally.hp < ally.maxHp && distance(ally.x, ally.y, enemy.x, enemy.y) < 180) {

              ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.14);

              addRing(ally.x, ally.y, 8, 27, "rgba(130,255,170,0.65)", 0.4);

            }

          }

        }

      }

      let desiredAngle;

      if (hasLos) {

        enemy.path = null;

        enemy.pathTimer = Math.min(enemy.pathTimer, 0.35);

        if (playerDistance > def.preferred + 65) {

          desiredAngle = toPlayer;

        } else if (playerDistance < def.preferred - 85) {

          desiredAngle = toPlayer + Math.PI;

        } else {

          desiredAngle = toPlayer + (Math.PI / 2) * enemy.strafe;

        }

      } else {

        const destination = profile ? (sandboxRun.contactTime > 0 && sandboxRun.lastContact ?

          sandboxRun.lastContact : { x: enemy.anchorX, y: enemy.anchorY }) : player;

        enemy.pathTimer -= dt;

        if (enemy.pathTimer <= 0 || !enemy.path) {

          enemy.path = findPathToPlayer(enemy, destination);

          enemy.pathIndex = 0;

          enemy.pathTimer = rand(0.65, 0.95);

        }



        desiredAngle = Math.atan2(destination.y - enemy.y, destination.x - enemy.x);

        if (enemy.path && enemy.path.length > 0) {

          while (enemy.pathIndex < enemy.path.length) {

            const waypoint = enemy.path[enemy.pathIndex];

            if (distance(enemy.x, enemy.y, waypoint.x, waypoint.y) < 25) {

              enemy.pathIndex += 1;

            } else {

              break;

            }

          }

          const waypoint = enemy.path[enemy.pathIndex];

          if (waypoint) {

            desiredAngle = Math.atan2(waypoint.y - enemy.y, waypoint.x - enemy.x);

          }

        }

      }



      enemy.strafeTimer -= dt;

      if (enemy.strafeTimer <= 0) {

        enemy.strafe *= -1;

        enemy.strafeTimer = rand(1.2, 3.1);

      }



      if (profile && enemy.type === "scout" && hasLos) desiredAngle = toPlayer + enemy.strafe * 1.25;

      if (profile && enemy.type === "defender" && distance(enemy.x, enemy.y, enemy.anchorX, enemy.anchorY) > 140) {

        desiredAngle = Math.atan2(enemy.anchorY - enemy.y, enemy.anchorX - enemy.x);

      }

      // Relay squads approach from opposite sides before engaging nearby.
      if(G.mode==="campaign" && campaignStage===0 && enemy.campaignRole && campaignMission){
        const relay=campaignPoint(0);
        if(playerDistance>260 && relay){
          const side=enemy.campaignRole==="east"?1:enemy.campaignRole==="west"?-1:0;
          const goal={x:relay.x+side*140,y:relay.y+(side?0:-120)};
          if(distance(enemy.x,enemy.y,goal.x,goal.y)>65){
            enemy.pathTimer-=dt;
            if(enemy.pathTimer<=0 || !enemy.path){
              enemy.path=findPathToPlayer(enemy,goal);enemy.pathIndex=0;enemy.pathTimer=.8;
            }
            while(enemy.path && enemy.pathIndex<enemy.path.length &&
              distance(enemy.x,enemy.y,enemy.path[enemy.pathIndex].x,enemy.path[enemy.pathIndex].y)<25) enemy.pathIndex++;
            const waypoint=enemy.path?.[enemy.pathIndex]||goal;
            desiredAngle=Math.atan2(waypoint.y-enemy.y,waypoint.x-enemy.x);
          }
        }
      }
      const steerAngle = steerEnemy(enemy, desiredAngle);

      const roleSpeed = profile && enemy.type === "scout" ? 1.15 : 1;

      let moveX = Math.cos(steerAngle) * enemy.speed * roleSpeed;

      let moveY = Math.sin(steerAngle) * enemy.speed * roleSpeed;



      // Gentle local separation keeps the squad from stacking into one sprite.

      for (const other of enemies) {

        if (other === enemy || other.dead || other.spawnTime > 0) continue;

        const dx = enemy.x - other.x;

        const dy = enemy.y - other.y;

        const dist = Math.hypot(dx, dy);

        const minDist = enemy.radius + other.radius + 4;

        if (dist > 0.001 && dist < minDist) {

          const push = (minDist - dist) / minDist;

          moveX += (dx / dist) * enemy.speed * push * 1.8;

          moveY += (dy / dist) * enemy.speed * push * 1.8;

        }

      }



      const moveLength = Math.hypot(moveX, moveY);

      const speedLimit = enemy.speed * 1.45;

      if (moveLength > speedLimit) {

        moveX = (moveX / moveLength) * speedLimit;

        moveY = (moveY / moveLength) * speedLimit;

      }

      moveEntity(enemy, moveX * dt, moveY * dt);

      enemy.step += dt * 6;



      if (playerDistance < enemy.radius + player.radius + 7) {

        const pushAngle = Math.atan2(enemy.y - player.y, enemy.x - player.x);

        enemy.x += Math.cos(pushAngle) * 1.4;

        enemy.y += Math.sin(pushAngle) * 1.4;

        resolveEntityWorld(enemy);

      }



      if (hasLos && playerDistance < (profile ? profile.botRange : 760)) {

        enemy.fireTimer -= dt;

        if (enemy.fireTimer <= 0 && Math.abs(angleDiff(toPlayer, enemy.aim)) < (profile ? 0.12 : 0.22)) {

          enemyFire(enemy, def);

          enemy.fireTimer = def.fireRate * (G.mode === "sandbox" ? sandboxProfile().rate : 1) * rand(0.82, 1.22);

        }

      } else {

        enemy.fireTimer = Math.max(enemy.fireTimer, 0.35);

      }

    }



    enemies = enemies.filter((enemy) => !enemy.dead);

  }



  function enemyFire(enemy, def) {

    if (G.mode === "sandbox") sandboxFireCounts.bots += 1;

    const count = enemy.type === "brute" || enemy.type === "elite" ? 3 : 1;

    const startX = enemy.x + Math.cos(enemy.aim) * (enemy.radius + 9);

    const startY = enemy.y + Math.sin(enemy.aim) * (enemy.radius + 9);

    for (let i = 0; i < count; i += 1) {

      const profile = G.mode === "sandbox" ? sandboxProfile() : null;

      const error = profile ? profile.aimError : def.spread;

      const spread = count > 1 ? (i - 1) * 0.11 : rand(-error, error);

      spawnEnemyBullet(

        startX,

        startY,

        enemy.aim + spread,

        def.bulletSpeed,

        profile ? (enemy.type === "brute" || enemy.type === "elite" || enemy.type === "defender" ? profile.bruteDamage : profile.botDamage) : def.damage,

        enemy.type === "brute" ? 5.5 : 4,

        enemy.type === "brute" ? "#ff8b4f" : "#ff6b5b"

      );

    }

    enemy.muzzle = 0.06;

    addMuzzleFlash(startX, startY, enemy.aim, {

      color: def.color,

      key: enemy.type,

      pellets: count,

    });

    if (distance(enemy.x, enemy.y, player.x, player.y) < 1100) {

      Sound.enemyShot();

    }

  }



  // =========================================================================

  // Moving Guns — local 2-player duel

  // =========================================================================



  function buildArenaWalls() {

    arenaWalls = ARENA_WALL_DEFS.map((definition) => ({

      ...definition,

      kind: "concrete",

      alive: true,

      hp: Infinity,

      maxHp: Infinity,

      cracks: [],

    }));

  }



  function createArenaPlayer(index) {

    const spawn = ARENA_SPAWNS[index];

    return {

      id: index,

      def: ARENA_PLAYER_DEFS[index],

      x: spawn.x,

      y: spawn.y,

      spawnX: spawn.x,

      spawnY: spawn.y,

      spawnAngle: spawn.angle,

      radius: 21,

      angle: spawn.angle,

      hp: 100,

      maxHp: 100,

      alive: true,

      score: 0,

      respawnTimer: 0,

      invulnerable: 0.9,

      hurtLock: 0,

      fireCooldown: 0.3,

      vx: 0,

      vy: 0,

      speed: 238,

      recoil: 0,

      muzzle: 0,

      hurtFlash: 0,

      walkPhase: 0,

      moving: false,

      dustTimer: 0,

      // Power-up state.

      weaponMode: "stock",

      weaponTimer: 0,

      speedTimer: 0,

      shieldTimer: 0,

      extraLives: 0,

      laserCooldown: 0,

      laserBeam: null,

      trailTimer: 0,

    };

  }



  function startArena() {
    dismissBootScreen();

    Sound.init();

    G.mode = "arena";

    G.state = "playing";

    G.end = null;

    G.shake = 0;

    G.hitMarker = 0;

    buildArenaWalls();

    arenaPlayers = [createArenaPlayer(0), createArenaPlayer(1)];

    arenaBullets = [];

    arenaPickups = [];

    particles = [];

    floatTexts = [];

    decals = [];

    arena = {

      countdown: 3,

      time: 0,

      winner: -1,

      endTimer: 0,

      nextPickupIn: ARENA_POWERUP_FIRST_DELAY,

      lastPickupType: "",

    };

    backgroundCanvas = arenaBackground;

    camera.shakeX = 0;

    camera.shakeY = 0;

    keys.clear();

    mouse.down = false;

    lastArenaHudState = {};



    document.body.classList.add("is-playing", "is-arena");

    document.body.classList.remove("danger-state");

    dom.menuScreen.classList.add("is-hidden");

    dom.hud.classList.add("is-hidden");

    dom.pauseScreen.classList.add("is-hidden");

    dom.endScreen.classList.add("is-hidden");

    dom.arenaPauseScreen.classList.add("is-hidden");

    dom.arenaEndScreen.classList.add("is-hidden");

    dom.arenaEndScreen.classList.remove("is-p1", "is-p2");

    dom.arenaHud.classList.remove("is-hidden");

    dom.lowHealth.style.opacity = "0";

    dom.damageFlash.style.opacity = "0";

    dom.announce.classList.remove("show");

    window.clearTimeout(announceTimeout);

    if (document.activeElement && typeof document.activeElement.blur === "function") {

      document.activeElement.blur();

    }



    updateArenaHud(true);

    lastFrame = performance.now();

  }



  function toggleArenaPause() {

    if (G.state === "playing" && G.mode === "arena" && arena) {

      G.state = "paused";

      keys.clear();

      mouse.down = false;

      dom.arenaPauseP1.textContent = String(arenaPlayers[0].score);

      dom.arenaPauseP2.textContent = String(arenaPlayers[1].score);

      dom.arenaPauseScreen.classList.remove("is-hidden");

      document.body.classList.remove("is-playing");

    } else if (G.state === "paused" && G.mode === "arena") {

      G.state = "playing";

      dom.arenaPauseScreen.classList.add("is-hidden");

      document.body.classList.add("is-playing");

      keys.clear();

      mouse.down = false;

      lastFrame = performance.now();

    }

  }



  function arenaInput(player) {

    const cfg = player.def.keys;

    const right = keys.has(cfg.right) ? 1 : 0;

    const left = keys.has(cfg.left) ? 1 : 0;

    const down = keys.has(cfg.down) ? 1 : 0;

    const up = keys.has(cfg.up) ? 1 : 0;

    let x = right - left;

    let y = down - up;

    if (x !== 0 && y !== 0) {

      x *= Math.SQRT1_2;

      y *= Math.SQRT1_2;

    }

    const stick = touchInput.sticks["duel" + player.id];
    if (touchEnabled && (stick.x || stick.y)) return { ...stick };
    return { x, y };

  }



  function resolveArenaWalls(entity) {

    entity.x = clamp(entity.x, ARENA.pad + entity.radius, ARENA.w - ARENA.pad - entity.radius);

    entity.y = clamp(entity.y, ARENA.pad + entity.radius, ARENA.h - ARENA.pad - entity.radius);

    for (const wall of arenaWalls) {

      resolveCircleRect(entity, wall);

    }

  }



  function resolveArenaEntity(entity) {

    resolveArenaWalls(entity);

    const other = arenaPlayers[1 - entity.id];

    if (!other || other === entity || !other.alive) return;

    const dx = entity.x - other.x;

    const dy = entity.y - other.y;

    const minDist = entity.radius + other.radius + 2;

    const dist = Math.hypot(dx, dy);

    if (dist > 0.001 && dist < minDist) {

      const push = (minDist - dist) * 0.5;

      const nx = dx / dist;

      const ny = dy / dist;

      entity.x += nx * push;

      entity.y += ny * push;

      other.x -= nx * push;

      other.y -= ny * push;

      resolveArenaWalls(entity);

      resolveArenaWalls(other);

    }

  }



  function moveArenaEntity(entity, dx, dy) {

    entity.x += dx;

    resolveArenaEntity(entity);

    entity.y += dy;

    resolveArenaEntity(entity);

  }



  function clearArenaBuffs(player) {

    player.weaponMode = "stock";

    player.weaponTimer = 0;

    player.speedTimer = 0;

    player.shieldTimer = 0;

    player.extraLives = 0;

    player.laserCooldown = 0;

    player.laserBeam = null;

  }



  function respawnArenaPlayer(player) {

    clearArenaBuffs(player);

    player.x = player.spawnX;

    player.y = player.spawnY;

    player.angle = player.spawnAngle;

    player.vx = 0;

    player.vy = 0;

    player.hp = player.maxHp;

    player.alive = true;

    player.respawnTimer = 0;

    player.invulnerable = 1.8;

    player.fireCooldown = 0.25;

    player.recoil = 0;

    player.muzzle = 0;

    player.hurtFlash = 0;

    player.dustTimer = 0;

    resolveArenaEntity(player);

    addRing(player.x, player.y, 10, 56, player.def.color, 0.45);

    addSparks(player.x, player.y, player.def.bright, 9, 120);

    Sound.pickup();

  }



  function arenaPointClear(x, y, radius) {

    if (x < ARENA.pad + radius || x > ARENA.w - ARENA.pad - radius) return false;

    if (y < ARENA.pad + radius || y > ARENA.h - ARENA.pad - radius) return false;

    for (const wall of arenaWalls) {

      const nx = clamp(x, wall.x, wall.x + wall.w);

      const ny = clamp(y, wall.y, wall.y + wall.h);

      const dx = x - nx;

      const dy = y - ny;

      if (dx * dx + dy * dy < radius * radius) return false;

    }

    return true;

  }



  function findArenaPickupSpot(preferCenter = false) {

    const margin = ARENA.pad + ARENA_POWERUP_RADIUS + 46;

    for (let attempt = 0; attempt < 80; attempt += 1) {

      let x;

      let y;

      if (preferCenter && attempt < 26) {

        // Bias part of the search toward the contested middle of the grid.

        x = ARENA.w / 2 + rand(-420, 420);

        y = ARENA.h / 2 + rand(-270, 270);

      } else {

        x = rand(margin, ARENA.w - margin);

        y = rand(margin, ARENA.h - margin);

      }

      if (!arenaPointClear(x, y, ARENA_POWERUP_RADIUS + 28)) continue;

      let ok = true;

      for (const player of arenaPlayers) {

        if (Math.hypot(player.x - x, player.y - y) < 165) {

          ok = false;

          break;

        }

      }

      if (!ok) continue;

      for (const pickup of arenaPickups) {

        if (Math.hypot(pickup.x - x, pickup.y - y) < 110) {

          ok = false;

          break;

        }

      }

      if (!ok) continue;

      return { x, y };

    }

    return null;

  }



  function pickArenaPowerupType(exclude) {

    const candidates = ARENA_POWERUP_IDS.filter((id) => id !== exclude);

    let total = 0;

    for (const id of candidates) total += ARENA_POWERUPS[id].weight;

    let roll = Math.random() * total;

    for (const id of candidates) {

      roll -= ARENA_POWERUPS[id].weight;

      if (roll <= 0) return id;

    }

    return candidates[candidates.length - 1] || "bigcanon";

  }



  function spawnArenaPickup(type, x, y, ttl) {

    if (!arena) return null;

    const chosen = type && ARENA_POWERUPS[type] ? type : pickArenaPowerupType(arena.lastPickupType);

    const def = ARENA_POWERUPS[chosen];

    if (!def) return null;

    let px = x;

    let py = y;

    if (typeof px !== "number" || typeof py !== "number") {

      const spot = findArenaPickupSpot(Math.random() < 0.55);

      if (!spot) return null;

      px = spot.x;

      py = spot.y;

    }

    const pickup = {

      type: chosen,

      def,

      x: px,

      y: py,

      radius: ARENA_POWERUP_RADIUS,

      age: 0,

      ttl: typeof ttl === "number" ? ttl : ARENA_POWERUP_TTL,

      phase: rand(0, TAU),

    };

    arenaPickups.push(pickup);

    arena.lastPickupType = chosen;

    addRing(px, py, 8, 54, def.color, 0.45);

    return pickup;

  }



  function applyArenaPowerup(player, type) {

    const def = ARENA_POWERUPS[type];

    if (!def || !player.alive) return;

    if (type === "extralife") {

      if (player.extraLives < ARENA_EXTRA_LIFE_MAX) {

        player.extraLives += 1;

      } else {

        player.hp = Math.min(player.maxHp, player.hp + 25);

      }

    } else if (def.kind === "weapon") {

      player.weaponMode = type;

      player.weaponTimer = def.duration;

      player.fireCooldown = Math.min(player.fireCooldown, 0.12);

      player.laserCooldown = 0;

      player.laserBeam = null;

      player.recoil = 0;

    } else if (type === "speed") {

      player.speedTimer = def.duration;

    } else if (type === "shield") {

      player.shieldTimer = def.duration;

    }

    addFloatText(player.x, player.y - 38, def.label, def.color);

    addRing(player.x, player.y, 12, 64, def.color, 0.45);

    addSparks(player.x, player.y, def.color, 12, 160);

    addSparks(player.x, player.y, "#ffffff", 5, 100);

    Sound.pickup();

  }



  function updateArenaPickups(dt) {

    arena.nextPickupIn -= dt;

    if (arena.nextPickupIn <= 0) {

      if (arenaPickups.length < ARENA_POWERUP_MAX_ACTIVE && spawnArenaPickup()) {

        arena.nextPickupIn = rand(ARENA_POWERUP_INTERVAL_MIN, ARENA_POWERUP_INTERVAL_MAX);

      } else {

        arena.nextPickupIn = 1;

      }

    }



    let expired = false;

    for (const pickup of arenaPickups) {

      pickup.age += dt;

      pickup.ttl -= dt;

      if (pickup.ttl <= 0) expired = true;

    }

    if (expired) {

      arenaPickups = arenaPickups.filter((pickup) => {

        if (pickup.ttl > 0) return true;

        addRing(pickup.x, pickup.y, 6, 28, hexToRgba(pickup.def.color, 0.55), 0.28);

        return false;

      });

    }



    for (let i = arenaPickups.length - 1; i >= 0; i -= 1) {

      const pickup = arenaPickups[i];

      if (pickup.age < 0.28) continue;

      for (const player of arenaPlayers) {

        if (!player.alive) continue;

        if (Math.hypot(player.x - pickup.x, player.y - pickup.y) < player.radius + pickup.radius) {

          arenaPickups.splice(i, 1);

          applyArenaPowerup(player, pickup.type);

          break;

        }

      }

    }

  }



  function arenaLaserTick(player) {

    const color = ARENA_POWERUPS.laser.color;

    const startX = player.x + Math.cos(player.angle) * 46;

    const startY = player.y + Math.sin(player.angle) * 46;

    const range = 1180;

    const endX = startX + Math.cos(player.angle) * range;

    const endY = startY + Math.sin(player.angle) * range;

    let bestT = 1;

    for (const wall of arenaWalls) {

      const t = segmentRectT(startX, startY, endX, endY, wall.x, wall.y, wall.w, wall.h, 0);

      if (t !== null && t < bestT) bestT = t;

    }

    const wallX = startX + (endX - startX) * bestT;

    const wallY = startY + (endY - startY) * bestT;

    let beamX = wallX;

    let beamY = wallY;

    let hitTarget = null;

    const target = arenaPlayers[1 - player.id];

    if (target && target.alive) {

      const t = segmentCircleT(startX, startY, wallX, wallY, target.x, target.y, target.radius);

      if (t !== null) {

        hitTarget = target;

        beamX = startX + (wallX - startX) * t;

        beamY = startY + (wallY - startY) * t;

      }

    }

    player.laserBeam = { x1: startX, y1: startY, x2: beamX, y2: beamY, life: 0.11, maxLife: 0.11 };

    player.laserCooldown = 0.09;

    player.recoil = Math.min(1.4, player.recoil + 0.35);

    G.shake = Math.min(10, G.shake + 0.6);

    addSparks(startX, startY, color, 1, 90);



    if (hitTarget) {

      if (hitTarget.invulnerable <= 0) {

        damageArenaPlayer(

          hitTarget,

          7,

          player,

          beamX,

          beamY,

          Math.cos(player.angle) * 16,

          Math.sin(player.angle) * 16,

          true

        );

      } else {

        addSparks(beamX, beamY, hitTarget.def.bright, 2, 100);

      }

    } else if (bestT < 1) {

      addSparks(wallX, wallY, color, 3, 110);

      if (Math.random() < 0.4) addDecal(wallX, wallY, rand(3, 6), "rgba(0, 0, 0, 0.2)");

    }

  }



  function arenaFire(player) {

    if (player.weaponMode === "bigcanon") {

      const col = ARENA_POWERUPS.bigcanon.color;

      const sx = player.x + Math.cos(player.angle) * 60;

      const sy = player.y + Math.sin(player.angle) * 60;

      const aim = player.angle + rand(-0.012, 0.012);

      arenaBullets.push({

        owner: player.id,

        x: sx,

        y: sy,

        vx: Math.cos(aim) * 640,

        vy: Math.sin(aim) * 640,

        radius: 10.5,

        damage: 50,

        life: 2.1,

        color: col,

        big: true,

        dead: false,

      });

      player.fireCooldown = 0.92;

      player.muzzle = 0.09;

      player.recoil = 1.7;

      G.shake = Math.min(15, G.shake + 4.2);

      addMuzzleFlash(sx, sy, player.angle, { key: "shotgun", color: col, pellets: 1 });

      addCasing(player.x, player.y, player.angle);

      Sound.shot("shotgun");

      return;

    }



    if (player.weaponMode === "moreguns") {

      const col = ARENA_POWERUPS.moreguns.color;

      const sx = player.x + Math.cos(player.angle) * 47;

      const sy = player.y + Math.sin(player.angle) * 47;

      for (const offset of [-0.14, 0, 0.14]) {

        const aim = player.angle + offset + rand(-0.015, 0.015);

        arenaBullets.push({

          owner: player.id,

          x: sx,

          y: sy,

          vx: Math.cos(aim) * 980,

          vy: Math.sin(aim) * 980,

          radius: 3.8,

          damage: 13,

          life: 1.5,

          color: col,

          multi: true,

          dead: false,

        });

      }

      player.fireCooldown = 0.4;

      player.muzzle = 0.06;

      player.recoil = 1;

      G.shake = Math.min(10, G.shake + 1.6);

      for (const offset of [-0.14, 0, 0.14]) {

        addMuzzleFlash(sx, sy, player.angle + offset, { key: "smg", color: col, pellets: 1 });

      }

      addCasing(player.x, player.y, player.angle);

      Sound.shot("smg");

      return;

    }



    const muzzleDistance = 47;

    const spread = rand(-0.022, 0.022);

    const sx = player.x + Math.cos(player.angle) * muzzleDistance;

    const sy = player.y + Math.sin(player.angle) * muzzleDistance;

    arenaBullets.push({

      owner: player.id,

      x: sx,

      y: sy,

      vx: Math.cos(player.angle + spread) * 1020,

      vy: Math.sin(player.angle + spread) * 1020,

      radius: 4.5,

      damage: 20,

      life: 1.5,

      color: player.def.color,

      dead: false,

    });

    player.fireCooldown = 0.34;

    player.muzzle = 0.06;

    player.recoil = 1;

    G.shake = Math.min(9, G.shake + 1.3);

    addMuzzleFlash(sx, sy, player.angle, { key: "smg", color: player.def.color, pellets: 1 });

    addCasing(player.x, player.y, player.angle);

    Sound.shot("smg");

  }



  function damageArenaPlayer(target, amount, shooter, hitX, hitY, knockX, knockY, beam = false, multi = false) {

    if (!target || !target.alive) return false;

    if (target.invulnerable > 0) {

      if (!beam) {

        addSparks(hitX, hitY, target.def.bright, 5, 105);

        addRing(hitX, hitY, 4, 18, target.def.color, 0.2);

      }

      return false;

    }

    // Short per-hit grace stops a single shot from double-dipping, but spread

    // pellets (multi) land together on purpose.

    if (!multi && target.hurtLock > 0) {

      addSparks(hitX, hitY, target.def.bright, 3, 80);

      return false;

    }

    const shielded = target.shieldTimer > 0;

    const damage = shielded ? amount * 0.4 : amount;

    target.hp -= damage;

    target.hurtFlash = 0.95;

    target.hurtLock = 0.06;

    target.vx += knockX;

    target.vy += knockY;

    G.shake = Math.min(16, G.shake + (amount >= 40 ? 6 : beam ? 1 : 2.6));

    if (shielded) {

      addRing(hitX, hitY, 6, 34, ARENA_POWERUPS.shield.color, 0.25);

      addSparks(hitX, hitY, ARENA_POWERUPS.shield.color, 6, 120);

    }

    addSparks(hitX, hitY, target.def.bright, beam ? 3 : 6, 140);

    addSparks(hitX, hitY, shooter.def.color, beam ? 2 : 4, 95);

    Sound.hit();



    if (target.hp <= 0) {

      if (target.extraLives > 0) {

        target.extraLives -= 1;

        target.hp = 35;

        target.invulnerable = 1.25;

        target.hurtFlash = 1;

        addFloatText(target.x, target.y - 36, "EXTRA LIFE!", ARENA_POWERUPS.extralife.color);

        addRing(target.x, target.y, 14, 74, ARENA_POWERUPS.extralife.color, 0.5);

        addSparks(target.x, target.y, ARENA_POWERUPS.extralife.color, 16, 200);

        addShake(6);

        Sound.pickup();

        return true;

      }

      target.hp = 0;

      target.alive = false;

      target.respawnTimer = 1.6;

      target.moving = false;

      target.vx = 0;

      target.vy = 0;

      clearArenaBuffs(target);

      shooter.score += 1;

      addFloatText(target.x, target.y - 34, `${shooter.def.short} +1`, shooter.def.color);

      addDecal(target.x, target.y, rand(22, 34), "rgba(0, 0, 0, 0.28)");

      addExplosion(target.x, target.y, 0.9);

      addShake(9);

      if (shooter.score >= ARENA_KILL_TARGET) {

        arenaWin(shooter.id);

      } else {

        announce(`${shooter.def.label} SCORES`, `${shooter.score} / ${ARENA_KILL_TARGET} KILLS`, shooter.id === 0 ? "teal" : "amber");

      }

    }

    return true;

  }



  function updateArenaPlayer(player, dt) {

    if (player.fireCooldown > 0) player.fireCooldown = Math.max(0, player.fireCooldown - dt);

    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    if (player.hurtLock > 0) player.hurtLock = Math.max(0, player.hurtLock - dt);

    if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 7);

    if (player.muzzle > 0) player.muzzle = Math.max(0, player.muzzle - dt);

    if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.6);

    if (player.laserBeam) {

      player.laserBeam.life -= dt;

      if (player.laserBeam.life <= 0) player.laserBeam = null;

    }



    if (!player.alive) {

      player.moving = false;

      player.respawnTimer -= dt;

      if (player.respawnTimer <= 0) respawnArenaPlayer(player);

      return;

    }



    // Power-up timers.

    if (player.weaponMode !== "stock") {

      player.weaponTimer -= dt;

      if (player.weaponTimer <= 0) {

        const expired = ARENA_POWERUPS[player.weaponMode];

        player.weaponMode = "stock";

        player.weaponTimer = 0;

        player.laserBeam = null;

        player.laserCooldown = 0;

        if (expired) addFloatText(player.x, player.y - 36, `${expired.label} OFFLINE`, "#93aaa4");

        addRing(player.x, player.y, 10, 38, "rgba(147, 170, 164, 0.6)", 0.25);

      }

    }

    if (player.speedTimer > 0) player.speedTimer = Math.max(0, player.speedTimer - dt);

    if (player.shieldTimer > 0) player.shieldTimer = Math.max(0, player.shieldTimer - dt);



    if (arena.countdown > 0) {

      player.moving = false;

      player.vx = 0;

      player.vy = 0;

      return;

    }



    const input = arenaInput(player);

    player.moving = input.x !== 0 || input.y !== 0;



    if (player.moving) {

      const targetAngle = Math.atan2(input.y, input.x);

      const delta = angleDiff(targetAngle, player.angle);

      const step = clamp(delta * (1 - Math.exp(-22 * dt)), -18 * dt, 18 * dt);

      player.angle += step;

    }



    const boost = player.speedTimer > 0 ? 1.5 : 1;

    const targetVx = input.x * player.speed * boost;

    const targetVy = input.y * player.speed * boost;

    const acceleration = 1 - Math.exp(-(player.moving ? 15 : 11) * dt);

    player.vx = lerp(player.vx, targetVx, acceleration);

    player.vy = lerp(player.vy, targetVy, acceleration);

    moveArenaEntity(player, player.vx * dt, player.vy * dt);



    if (player.moving) {

      const speed = Math.hypot(player.vx, player.vy);

      player.walkPhase += dt * (5 + speed * 0.035);

      player.dustTimer -= dt;

      if (player.dustTimer <= 0) {

        const boosted = player.speedTimer > 0;

        player.dustTimer = boosted ? 0.048 : 0.075;

        addDust(player.x - Math.cos(player.angle) * 18 + rand(-5, 5), player.y - Math.sin(player.angle) * 18 + rand(-5, 5));

        if (boosted) {

          addRing(

            player.x - Math.cos(player.angle) * 16 + rand(-4, 4),

            player.y - Math.sin(player.angle) * 16 + rand(-4, 4),

            3,

            15,

            hexToRgba(ARENA_POWERUPS.speed.color, 0.5),

            0.22

          );

        }

      }

    }



    const firing = player.def.keys.fire.some((code) => keys.has(code)) ||
      (touchEnabled && [...touchInput.fires.values()].includes(String(player.id)));

    if (player.weaponMode === "laser") {

      if (player.laserCooldown > 0) player.laserCooldown -= dt;

      if (firing && player.laserCooldown <= 0) arenaLaserTick(player);

    } else if (firing && player.fireCooldown <= 0) {

      arenaFire(player);

    }

  }



  function updateArena(dt) {

    if (!arena) return;



    if (arena.countdown > 0) {

      const beforeTick = Math.ceil(arena.countdown);

      arena.countdown -= dt;

      for (const player of arenaPlayers) updateArenaPlayer(player, dt);

      updateParticles(dt);

      updateFloatTexts(dt);

      if (arena.countdown <= 0) {

        arena.countdown = 0;

        announce("FIGHT", `FIRST TO ${ARENA_KILL_TARGET} KILLS`, "teal");

        Sound.wave();

        addRing(ARENA.w / 2, ARENA.h / 2, 24, 210, "rgba(242, 242, 242, 0.42)", 0.5);

      } else if (Math.ceil(arena.countdown) !== beforeTick) {

        Sound.click();

      }

      updateArenaHud();

      return;

    }



    arena.time += dt;

    for (const player of arenaPlayers) updateArenaPlayer(player, dt);

    updateArenaBullets(dt);

    updateArenaPickups(dt);

    updateParticles(dt);

    updateFloatTexts(dt);

    updateArenaHud();

  }



  function updateArenaEnding(dt) {

    if (!arena) return;

    for (const player of arenaPlayers) {

      if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 7);

      if (player.muzzle > 0) player.muzzle = Math.max(0, player.muzzle - dt);

      if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.6);

    }

    updateParticles(dt);

    updateFloatTexts(dt);

    updateArenaHud();

    arena.endTimer -= dt;

    if (arena.endTimer <= 0) completeArenaEnding();

  }



  function traceArenaBullet(bullet, nextX, nextY) {

    let bestT = 1.01;

    let hit = null;

    for (const wall of arenaWalls) {

      const t = segmentRectT(bullet.x, bullet.y, nextX, nextY, wall.x, wall.y, wall.w, wall.h, bullet.radius * 0.5);

      if (t !== null && t < bestT) {

        bestT = t;

        hit = { type: "wall", object: wall };

      }

    }

    const target = arenaPlayers[1 - bullet.owner];

    if (target && target.alive) {

      const t = segmentCircleT(bullet.x, bullet.y, nextX, nextY, target.x, target.y, target.radius + bullet.radius);

      if (t !== null && t < bestT) {

        bestT = t;

        hit = { type: "player", object: target };

      }

    }

    if (!hit) return null;

    return {

      type: hit.type,

      object: hit.object,

      x: bullet.x + (nextX - bullet.x) * bestT,

      y: bullet.y + (nextY - bullet.y) * bestT,

    };

  }



  function updateArenaBullets(dt) {

    for (const bullet of arenaBullets) {

      if (bullet.dead) continue;

      bullet.life -= dt;

      if (bullet.life <= 0) {

        bullet.dead = true;

        continue;

      }

      const nextX = bullet.x + bullet.vx * dt;

      const nextY = bullet.y + bullet.vy * dt;

      const hit = traceArenaBullet(bullet, nextX, nextY);

      if (hit) {

        bullet.x = hit.x;

        bullet.y = hit.y;

        handleArenaBulletHit(bullet, hit);

        bullet.dead = true;

      } else {

        bullet.x = nextX;

        bullet.y = nextY;

      }

    }

    arenaBullets = arenaBullets.filter((bullet) => !bullet.dead);

  }



  function handleArenaBulletHit(bullet, hit) {

    if (hit.type === "wall") {

      if (bullet.big) {

        addSparks(hit.x, hit.y, "#d8d2ad", 9, 155);

        addSparks(hit.x, hit.y, bullet.color, 6, 115);

        addRing(hit.x, hit.y, 6, 36, bullet.color, 0.28);

        addDecal(hit.x, hit.y, rand(10, 15), "rgba(0, 0, 0, 0.26)");

        G.shake = Math.min(16, G.shake + 3);

      } else {

        addSparks(hit.x, hit.y, "#d8d2ad", 4, 105);

        addSparks(hit.x, hit.y, bullet.color, 2, 70);

        addDecal(hit.x, hit.y, rand(5, 9), "rgba(0, 0, 0, 0.22)");

      }

      return;

    }

    const target = hit.object;

    const shooter = arenaPlayers[bullet.owner];

    if (!shooter) return;

    const knock = bullet.big ? 1.9 : 1;

    damageArenaPlayer(target, bullet.damage, shooter, hit.x, hit.y, bullet.vx * 0.035 * knock, bullet.vy * 0.035 * knock, false, Boolean(bullet.multi));

  }



  function arenaWin(index) {

    if (!arena || arena.winner !== -1) return;

    arena.winner = index;

    arena.endTimer = 1.15;

    G.state = "arenaending";

    keys.clear();

    mouse.down = false;

    const winner = arenaPlayers[index];

    announce(`${winner.def.label} WINS`, `${winner.score} KILLS // DUEL COMPLETE`, index === 0 ? "teal" : "amber");

    addShake(12);

    playAssetSound("victory",()=>Sound.victory());

  }



  function completeArenaEnding() {

    if (!arena) return;

    G.state = "arenaover";

    document.body.classList.remove("is-playing");

    dom.announce.classList.remove("show");

    dom.arenaHud.classList.add("is-hidden");

    const winnerIndex = arena.winner;

    const winner = arenaPlayers[winnerIndex];

    const loser = arenaPlayers[1 - winnerIndex];

    dom.arenaEndScreen.classList.remove("is-p1", "is-p2");

    dom.arenaEndScreen.classList.add(winnerIndex === 0 ? "is-p1" : "is-p2");

    dom.arenaEndTitle.innerHTML = `${winner.def.label}<br><em>WINS</em>`;

    dom.arenaEndDesc.textContent = `${loser.def.label} put up a fight, but ${winner.def.label.toLowerCase()} owned the grid ${winner.score}–${loser.score}. Run it back?`;

    dom.arenaEndP1.textContent = String(arenaPlayers[0].score);

    dom.arenaEndP2.textContent = String(arenaPlayers[1].score);

    dom.arenaEndTime.textContent = formatTime(arena.time);

    dom.arenaEndScreen.classList.remove("is-hidden");

    dom.arenaAgainButton.focus({ preventScroll: true });

  }



  function updateArenaHud(force = false) {

    if (!arena || !arenaPlayers[0]) return;

    for (let i = 0; i < 2; i += 1) {

      const player = arenaPlayers[i];

      const hp = Math.max(0, Math.ceil(player.hp));

      const card = i === 0 ? dom.arenaP1Card : dom.arenaP2Card;

      const scoreEl = i === 0 ? dom.arenaP1Score : dom.arenaP2Score;

      const hpEl = i === 0 ? dom.arenaP1Hp : dom.arenaP2Hp;

      const statusEl = i === 0 ? dom.arenaP1Status : dom.arenaP2Status;

      let status = "";

      if (G.state === "arenaending" || G.state === "arenaover") {

        status = arena.winner === i ? "WINNER" : "OFFLINE";

      } else if (!player.alive) {

        status = `REBOOTING ${Math.max(0, player.respawnTimer).toFixed(1)}S`;

      } else if (arena.countdown > 0) {

        status = "STAND BY";

      } else if (player.invulnerable > 0.15) {

        status = "SPAWN SHIELD";

      }



      if (force || lastArenaHudState[`hp${i}`] !== hp) {

        hpEl.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;

        card.classList.toggle("is-low", player.hp > 0 && player.hp <= player.maxHp * 0.35);

        lastArenaHudState[`hp${i}`] = hp;

      }

      if (force || lastArenaHudState[`score${i}`] !== player.score) {

        scoreEl.textContent = String(player.score);

        lastArenaHudState[`score${i}`] = player.score;

      }

      const statusWarn = !player.alive || status === "OFFLINE";

      if (force || lastArenaHudState[`status${i}`] !== status) {

        statusEl.textContent = status;

        statusEl.classList.toggle("is-warn", statusWarn);

        lastArenaHudState[`status${i}`] = status;

      }



      const powerItems = [];

      if (player.extraLives > 0) {

        powerItems.push({ type: "extralife", text: `EXTRA LIFE \u00d7${player.extraLives}` });

      }

      if (player.weaponMode !== "stock" && player.weaponTimer > 0) {

        powerItems.push({

          type: player.weaponMode,

          text: `${ARENA_POWERUPS[player.weaponMode].label} ${Math.ceil(player.weaponTimer)}S`,

        });

      }

      if (player.speedTimer > 0) {

        powerItems.push({ type: "speed", text: `SPEED ${Math.ceil(player.speedTimer)}S` });

      }

      if (player.shieldTimer > 0) {

        powerItems.push({ type: "shield", text: `SHIELD ${Math.ceil(player.shieldTimer)}S` });

      }

      const powersEl = i === 0 ? dom.arenaP1Powers : dom.arenaP2Powers;

      const powerSignature = powerItems.map((item) => item.type).join("|");

      if (force || lastArenaHudState[`powers${i}`] !== powerSignature) {

        powersEl.textContent = "";

        for (const item of powerItems) {

          const pdef = ARENA_POWERUPS[item.type];

          const chip = document.createElement("span");

          chip.className = `power-chip power-${item.type}`;

          chip.style.color = pdef.color;

          chip.style.borderColor = `${pdef.color}88`;

          chip.style.background = `${pdef.color}1f`;

          const dot = document.createElement("i");

          dot.style.background = pdef.color;

          chip.appendChild(dot);

          chip.appendChild(document.createTextNode(item.text));

          powersEl.appendChild(chip);

        }

        lastArenaHudState[`powers${i}`] = powerSignature;

        lastArenaHudState[`powerTexts${i}`] = "";

      }

      const powerTexts = powerItems.map((item) => item.text).join("|");

      if (lastArenaHudState[`powerTexts${i}`] !== powerTexts) {

        let chipEl = powersEl.firstElementChild;

        for (const item of powerItems) {

          if (chipEl && chipEl.lastChild) chipEl.lastChild.nodeValue = item.text;

          chipEl = chipEl ? chipEl.nextElementSibling : null;

        }

        lastArenaHudState[`powerTexts${i}`] = powerTexts;

      }

    }



    const timeLabel = formatTime(arena.countdown > 0 ? 0 : arena.time);

    if (force || lastArenaHudState.time !== timeLabel) {

      dom.arenaTime.textContent = timeLabel;

      lastArenaHudState.time = timeLabel;

    }

  }



  // =========================================================================

  // Towers

  // =========================================================================



  function updateTowers(dt) {

    for (const tower of towers) {

      if (tower.flash > 0) tower.flash -= dt;

      if (tower.recoil > 0) tower.recoil = Math.max(0, tower.recoil - dt * 6);

      if (!tower.alive) continue;



      const targetAngle = Math.atan2(player.y - tower.y, player.x - tower.x);

      const distToPlayer = distance(tower.x, tower.y, player.x, player.y);

      const profile = G.mode === "sandbox" ? sandboxProfile() : null;

      tower.angle = turnToward(tower.angle, targetAngle, dt * (profile ? 2.15 / profile.towerRate : 2.15));

      const hasLos = distToPlayer < (profile ? profile.towerRange : 900) && lineOfSight(tower.x, tower.y, player.x, player.y);

      tower.hasLos = hasLos;



      if (hasLos && player.alive) {

        tower.fireTimer -= dt;

        if (tower.fireTimer <= 0 && Math.abs(angleDiff(targetAngle, tower.angle)) < 0.3) {

          towerFire(tower);

          tower.fireTimer = rand(1.9, 2.6) * (profile ? profile.towerRate : 1);

        }

      } else {

        tower.fireTimer = Math.min(1.4, tower.fireTimer + dt * 0.35);

      }



      if (tower.hp < tower.maxHp * 0.5 && Math.random() < dt * 7) {

        addSmoke(

          tower.x + rand(-28, 28),

          tower.y + rand(-24, 20),

          1,

          "rgba(58, 57, 52, 0.35)"

        );

      }

    }

  }



  function towerFire(tower) {

    if (G.mode === "sandbox") sandboxFireCounts.towers += 1;

    tower.recoil = 1;

    const tipDistance = tower.radius + 26;

    const startX = tower.x + Math.cos(tower.angle) * tipDistance;

    const startY = tower.y + Math.sin(tower.angle) * tipDistance;

    const scale = G.mode === "sandbox" ? sandboxProfile().damage : 1;

    spawnEnemyBullet(startX, startY, tower.angle, 505, 11 * scale, 5, "#ff613f");

    addMuzzleFlash(startX, startY, tower.angle, {

      color: "#ff8a52",

      key: "tower",

      pellets: 1,

    });

    G.shake = Math.min(22, G.shake + 2.5);

    if (distance(tower.x, tower.y, player.x, player.y) < 1200) {

      playAssetSound("tower-attack",()=>Sound.towerShot());

    }

  }



  // =========================================================================

  // Pickups

  // =========================================================================



  function spawnPickup(x, y, type, rarity) {

    const roll = Math.random();

    const tier = G.mode === "sandbox" ? (rarity || (roll < 0.36 ? "common" : roll < 0.60 ? "uncommon" : roll < 0.82 ? "rare" : roll < 0.96 ? "epic" : "legendary")) : "common";

    pickups.push({

      rarity: tier,

      x: clamp(x, 70, WORLD.w - 70),

      y: clamp(y, 70, WORLD.h - 70),

      type,

      radius: 12,

      life: 34,

      maxLife: 34,

      phase: rand(0, TAU),

      collected: false,

    });

  }



  function updatePickups(dt) {

    for (const pickup of pickups) {

      pickup.life -= dt;

      pickup.phase += dt * 2.6;

      if (pickup.life <= 0 || pickup.collected) continue;

      if (distance(player.x, player.y, pickup.x, pickup.y) < player.radius + pickup.radius + 12) {

        collectPickup(pickup);

        if (G.state !== "playing") break;

      }

    }

    pickups = pickups.filter((pickup) => pickup.life > 0 && !pickup.collected);

  }

  function reservePickupScale(key) {
    return G.mode === "sandbox" && sandboxRun?.weaponMod?.weapon === key
      ? sandboxRun.weaponMod.reserveScale || 1 : 1;
  }



  function collectPickup(pickup) {

    pickup.collected = true;

    if(pickup.type==="ammo") playAssetSound("ammo-pickup",()=>Sound.pickup());
    else Sound.pickup();

    addRing(pickup.x, pickup.y, 10, 42, "rgba(255, 216, 130, 0.65)", 0.35);

    const power = G.mode === "sandbox" && SANDBOX_POWERS[pickup.type];

    if (power) {

      const rarity = LOOT_RARITIES[pickup.rarity] || LOOT_RARITIES.common;

      if (power.gun) {

        equipBonusGun(power.gun);

      } else if (pickup.type === "gear") {

        offerWeaponCache(pickup.rarity);

      } else if (pickup.type === "cache") {

        player.hp = Math.min(player.maxHp, player.hp + 45 * rarity.power * (1 + equippedStats().pickup));

        sandboxBuffs.overcharge = Math.max(sandboxBuffs.overcharge, 8);

        sandboxBuffs.speed = Math.max(sandboxBuffs.speed, 8);

        for (const key of loadout) {

          if (player.weapons[key].reserve !== Infinity) player.weapons[key].reserve += Math.ceil(WEAPONS[key].magSize * 2 * rarity.power * reservePickupScale(key));

        }

      } else if (pickup.type === "ammo") {

        for (const key of loadout) {

          if (player.weapons[key].reserve !== Infinity) player.weapons[key].reserve += Math.ceil(WEAPONS[key].magSize * reservePickupScale(key));

        }

      } else if (!activateSandboxSpecial(pickup.type, rarity.power * (1 + equippedStats().pickup))) {
        sandboxBuffs[pickup.type] = power.duration * rarity.power * (1 + equippedStats().pickup);
      }

      addFloatText(pickup.x, pickup.y - 8, (power.gun ? "" : rarity.label.toUpperCase() + " ") + power.label, power.gun ? power.color : rarity.color);

      addSparks(pickup.x, pickup.y, power.color, 9, 100);

      updateSandboxStatus();

    } else if (pickup.type === "ammo") {
      for(const key of loadout) if(player.weapons[key].reserve!==Infinity)
        player.weapons[key].reserve+=Math.ceil(WEAPONS[key].magSize*2*reservePickupScale(key));
      addFloatText(pickup.x,pickup.y-8,"+ AMMO","#ffd483");
    } else if (pickup.type === "medkit") {

      const amount = 32 * (G.mode === "sandbox" ? 1 + equippedStats().pickup : 1);

      const healed = Math.min(amount, player.maxHp - player.hp);

      player.hp = Math.min(player.maxHp, player.hp + amount);

      addFloatText(pickup.x, pickup.y - 8, `+${Math.round(healed)} HP`, "#8fffcf");

      addSparks(pickup.x, pickup.y, "#8fffcf", 7, 90);

    } else {

      for(const key of loadout) if(player.weapons[key].reserve!==Infinity)
        player.weapons[key].reserve+=Math.ceil(WEAPONS[key].magSize*.8*reservePickupScale(key));

      addFloatText(pickup.x, pickup.y - 8, "+ AMMO", "#ffd483");

      addSparks(pickup.x, pickup.y, "#ffd483", 7, 90);

    }

    updateHud(true);

  }



  // =========================================================================

  // Collision

  // =========================================================================



  function resolveCircleRect(entity, wall) {

    const nearestX = clamp(entity.x, wall.x, wall.x + wall.w);

    const nearestY = clamp(entity.y, wall.y, wall.y + wall.h);

    let dx = entity.x - nearestX;

    let dy = entity.y - nearestY;

    const distanceSq = dx * dx + dy * dy;

    const radius = entity.radius;

    if (distanceSq >= radius * radius) return false;



    if (distanceSq > 0.0001) {

      const dist = Math.sqrt(distanceSq);

      const push = radius - dist;

      entity.x += (dx / dist) * push;

      entity.y += (dy / dist) * push;

      return true;

    }



    const left = entity.x - wall.x;

    const right = wall.x + wall.w - entity.x;

    const top = entity.y - wall.y;

    const bottom = wall.y + wall.h - entity.y;

    const min = Math.min(left, right, top, bottom);

    if (min === left) entity.x = wall.x - radius;

    else if (min === right) entity.x = wall.x + wall.w + radius;

    else if (min === top) entity.y = wall.y - radius;

    else entity.y = wall.y + wall.h + radius;

    return true;

  }



  function resolveEntityWorld(entity) {

    entity.x = clamp(entity.x, WORLD.pad + entity.radius, WORLD.w - WORLD.pad - entity.radius);

    entity.y = clamp(entity.y, WORLD.pad + entity.radius, WORLD.h - WORLD.pad - entity.radius);



    for (const wall of walls) {

      if (!wall.alive) continue;

      resolveCircleRect(entity, wall);

    }



    for (const tower of towers) {

      if (!tower.alive) continue;

      const dx = entity.x - tower.x;

      const dy = entity.y - tower.y;

      const minDist = entity.radius + tower.radius;

      const dist = Math.hypot(dx, dy);

      if (dist > 0.0001 && dist < minDist) {

        const push = minDist - dist;

        entity.x += (dx / dist) * push;

        entity.y += (dy / dist) * push;

      }

    }

  }



  function moveEntity(entity, dx, dy) {

    entity.x += dx;

    resolveEntityWorld(entity);

    entity.y += dy;

    resolveEntityWorld(entity);

  }



  // =========================================================================

  // Geometry

  // =========================================================================



  function segmentRectT(x1, y1, x2, y2, rx, ry, rw, rh, padding = 0) {

    const minX = rx - padding;

    const maxX = rx + rw + padding;

    const minY = ry - padding;

    const maxY = ry + rh + padding;

    const dx = x2 - x1;

    const dy = y2 - y1;

    let tMin = 0;

    let tMax = 1;



    if (Math.abs(dx) < 0.00001) {

      if (x1 < minX || x1 > maxX) return null;

    } else {

      let t1 = (minX - x1) / dx;

      let t2 = (maxX - x1) / dx;

      if (t1 > t2) [t1, t2] = [t2, t1];

      tMin = Math.max(tMin, t1);

      tMax = Math.min(tMax, t2);

      if (tMin > tMax) return null;

    }



    if (Math.abs(dy) < 0.00001) {

      if (y1 < minY || y1 > maxY) return null;

    } else {

      let t1 = (minY - y1) / dy;

      let t2 = (maxY - y1) / dy;

      if (t1 > t2) [t1, t2] = [t2, t1];

      tMin = Math.max(tMin, t1);

      tMax = Math.min(tMax, t2);

      if (tMin > tMax) return null;

    }



    return tMin >= 0 && tMin <= 1 ? tMin : null;

  }



  function segmentCircleT(x1, y1, x2, y2, cx, cy, radius) {

    const dx = x2 - x1;

    const dy = y2 - y1;

    const fx = x1 - cx;

    const fy = y1 - cy;

    const a = dx * dx + dy * dy;

    if (a < 0.000001) {

      return fx * fx + fy * fy <= radius * radius ? 0 : null;

    }

    const b = 2 * (fx * dx + fy * dy);

    const c = fx * fx + fy * fy - radius * radius;

    const discriminant = b * b - 4 * a * c;

    if (discriminant < 0) return null;

    const sqrtDisc = Math.sqrt(discriminant);

    const t1 = (-b - sqrtDisc) / (2 * a);

    const t2 = (-b + sqrtDisc) / (2 * a);

    if (t1 >= 0 && t1 <= 1) return t1;

    if (t2 >= 0 && t2 <= 1) return 0;

    return null;

  }



  function rotatePoint(x, y, angle) {

    const cos = Math.cos(angle);

    const sin = Math.sin(angle);

    return { x: x * cos - y * sin, y: x * sin + y * cos };

  }



  // =========================================================================

  // Camera

  // =========================================================================



  function updateCamera(dt, snap = false) {

    let targetX;

    let targetY;



    if (G.state === "menu") {

      const t = G.clock;

      targetX = WORLD.w * 0.5 - view.w * 0.5 + Math.sin(t * 0.055) * 190;

      targetY = WORLD.h * 0.5 - view.h * 0.5 + Math.cos(t * 0.042) * 95;

    } else if (player) {

      const aimWorld = screenToWorld(mouse.x, mouse.y);

      const dx = aimWorld.x - player.x;

      const dy = aimWorld.y - player.y;

      const dist = Math.hypot(dx, dy);

      const look = Math.min(92, dist * 0.075);

      const nx = dist > 0.001 ? dx / dist : 0;

      const ny = dist > 0.001 ? dy / dist : 0;

      targetX = player.x + nx * look - view.w / 2;

      targetY = player.y + ny * look - view.h / 2;

    } else {

      targetX = WORLD.w / 2 - view.w / 2;

      targetY = WORLD.h / 2 - view.h / 2;

    }



    targetX = clampCamera(targetX, view.w, WORLD.w);

    targetY = clampCamera(targetY, view.h, WORLD.h);



    if (snap) {

      camera.x = targetX;

      camera.y = targetY;

    } else {

      const easing = 1 - Math.exp(-7 * dt);

      camera.x = lerp(camera.x, targetX, easing);

      camera.y = lerp(camera.y, targetY, easing);

    }

  }



  function clampCamera(value, screenSize, worldSize) {

    if (screenSize >= worldSize) return (worldSize - screenSize) / 2;

    return clamp(value, 0, worldSize - screenSize);

  }



  function updateVisuals(dt) {

    G.shake *= Math.exp(-8 * dt);

    if (G.shake < 0.06) G.shake = 0;

    camera.shakeX = (Math.random() * 2 - 1) * G.shake;

    camera.shakeY = (Math.random() * 2 - 1) * G.shake;

    if (G.hitMarker > 0) G.hitMarker = Math.max(0, G.hitMarker - dt);

    if (player) {

      if (player.muzzle > 0) player.muzzle = Math.max(0, player.muzzle - dt);

      if (player.hurtFlash > 0) player.hurtFlash = Math.max(0, player.hurtFlash - dt);

      player.recoilVisual = Math.max(0, player.recoilVisual - dt * 4.8);

    }



    if (G.mode === "arena") {

      dom.damageFlash.style.opacity = "0";

      dom.lowHealth.style.opacity = "0";

      return;

    }



    const flashing = player && (G.state === "playing" || (G.end && G.state === "playing"));

    dom.damageFlash.style.opacity = flashing && player.hurtFlash > 0 ? String(clamp(player.hurtFlash * 0.8, 0, 0.85)) : "0";

    const low = player && G.state === "playing" && player.hp > 0 && player.hp < 36;

    dom.lowHealth.style.opacity = low ? String(clamp((1 - player.hp / 36) * 0.75, 0.12, 0.75)) : "0";

  }



  // =========================================================================

  // Waves / game update

  // =========================================================================



  function updateGame(dt) {

    G.time += dt;

    G.elapsed += dt;

    if (player) {

      player.hurtFlash = Math.max(0, player.hurtFlash - dt * 2.8);

    }



    updateTerrainEffects(dt);
    updatePlayer(dt);

    if (G.end) return;



    if (G.mode === "sandbox") {

      updateSandbox(dt);

      if (G.state !== "playing") return;

      updateBullets(dt);

      updatePickups(dt);

      updateParticles(dt);

      updateFloatTexts(dt);

      updateHud();

      return;

    }



    updateWaves(dt);

    updateEnemies(dt);

    if (G.end) return;



    updateCampaignTowers(dt);

    updateBullets(dt);

    if (G.end) {

      updateParticles(dt);

      updateFloatTexts(dt);

      return;

    }



    updatePickups(dt);

    updateParticles(dt);

    updateFloatTexts(dt);



    if (player.hp <= 0) triggerEnd("defeat");
    updateCampaignMission(dt);
    updateCampaignHud();
    updateHud();

  }



  // =========================================================================

  // Particles and effects

  // =========================================================================



  function pushParticle(particle) {

    if (particles.length > 650) particles.shift();

    particles.push(particle);

  }



  function addShake(amount) {

    G.shake = Math.min(32, G.shake + amount);

  }



  function addSparks(x, y, color, count, speed) {

    for (let i = 0; i < count; i += 1) {

      const angle = rand(0, TAU);

      const velocity = rand(speed * 0.35, speed);

      pushParticle({

        type: "spark",

        x,

        y,

        vx: Math.cos(angle) * velocity,

        vy: Math.sin(angle) * velocity,

        life: rand(0.16, 0.38),

        maxLife: 0.38,

        size: rand(1.1, 2.4),

        color,

      });

    }

  }



  function addDebris(x, y, count, color, speed) {

    for (let i = 0; i < count; i += 1) {

      const angle = rand(0, TAU);

      const velocity = rand(speed * 0.25, speed);

      pushParticle({

        type: "debris",

        x,

        y,

        vx: Math.cos(angle) * velocity,

        vy: Math.sin(angle) * velocity,

        life: rand(0.45, 0.9),

        maxLife: 0.9,

        size: rand(1.5, 4.2),

        color,

        rotation: rand(0, TAU),

        spin: rand(-12, 12),

      });

    }

  }



  function addSmoke(x, y, count, color) {

    for (let i = 0; i < count; i += 1) {

      pushParticle({

        type: "smoke",

        x: x + rand(-6, 6),

        y: y + rand(-6, 6),

        vx: rand(-16, 16),

        vy: rand(-36, -12),

        life: rand(0.5, 1.2),

        maxLife: 1.2,

        size: rand(5, 13),

        growth: rand(15, 28),

        color,

      });

    }

  }



  function addRing(x, y, startRadius, endRadius, color, life) {

    pushParticle({

      type: "ring",

      x,

      y,

      vx: 0,

      vy: 0,

      radius: startRadius,

      endRadius,

      life,

      maxLife: life,

      color,

    });

  }



  function addExplosion(x, y, scale = 1) {

    const count = Math.round(28 * scale);

    for (let i = 0; i < count; i += 1) {

      const angle = rand(0, TAU);

      const speed = rand(60, 350) * scale;

      pushParticle({

        type: "spark",

        x,

        y,

        vx: Math.cos(angle) * speed,

        vy: Math.sin(angle) * speed,

        life: rand(0.2, 0.72),

        maxLife: 0.72,

        size: rand(1.5, 4.3),

        color: Math.random() > 0.4 ? "#ffbb69" : "#ff5b3f",

      });

    }

    for (let i = 0; i < Math.round(13 * scale); i += 1) {

      pushParticle({

        type: "smoke",

        x: x + rand(-16, 16),

        y: y + rand(-16, 16),

        vx: rand(-50, 50),

        vy: rand(-80, -20),

        life: rand(0.7, 1.8),

        maxLife: 1.8,

        size: rand(8, 22),

        growth: rand(22, 45),

        color: "rgba(62, 55, 47, 0.42)",

      });

    }

    addDebris(x, y, Math.round(15 * scale), "#777a70", 230 * scale);

    addRing(x, y, 14, 150 * scale, "rgba(255, 160, 90, 0.72)", 0.48);

    addRing(x, y, 4, 76 * scale, "rgba(255, 245, 210, 0.75)", 0.28);

    Sound.explosion();

  }



  function addMuzzleFlash(x, y, angle, weapon) {

    const count = weapon.key === "shotgun" ? 9 : weapon.key === "tower" ? 6 : 4;

    const color = weapon.color || "#ffcf80";

    for (let i = 0; i < count; i += 1) {

      const spread = rand(-0.42, 0.42) * (weapon.key === "shotgun" ? 1.3 : 1);

      const velocity = rand(90, 320) * (weapon.key === "shotgun" ? 1.2 : 1);

      pushParticle({

        type: "spark",

        x,

        y,

        vx: Math.cos(angle + spread) * velocity,

        vy: Math.sin(angle + spread) * velocity,

        life: rand(0.05, 0.16),

        maxLife: 0.16,

        size: rand(1.2, 2.8),

        color,

      });

    }

    pushParticle({

      type: "flash",

      x,

      y,

      vx: Math.cos(angle) * 20,

      vy: Math.sin(angle) * 20,

      angle,

      life: 0.075,

      maxLife: 0.075,

      size: weapon.key === "shotgun" ? 23 : 15,

      color,

    });

  }



  function addCasing(x, y, angle) {

    if (Math.random() > 0.6) return;

    const side = angle + Math.PI / 2;

    pushParticle({

      type: "casing",

      x: x + Math.cos(angle) * 18,

      y: y + Math.sin(angle) * 18,

      vx: Math.cos(side) * rand(80, 170) + Math.cos(angle) * 30,

      vy: Math.sin(side) * rand(80, 170) + Math.sin(angle) * 30,

      life: 0.6,

      maxLife: 0.6,

      size: 2.2,

      rotation: rand(0, TAU),

      spin: rand(-18, 18),

      color: "#d5b975",

    });

  }



  function addDust(x, y) {

    pushParticle({

      type: "dust",

      x,

      y,

      vx: rand(-12, 12),

      vy: rand(-12, 12),

      life: rand(0.2, 0.48),

      maxLife: 0.48,

      size: rand(2, 5),

      growth: rand(4, 10),

      color: "rgba(138, 154, 143, 0.16)",

    });

  }



  function addDashGhost(x, y, angle) {

    pushParticle({

      type: "ghost",

      x,

      y,

      vx: 0,

      vy: 0,

      angle,

      life: 0.26,

      maxLife: 0.26,

      color: "#f2f2f2",

    });

  }



  function addDecal(x, y, radius, color) {

    decals.push({ x, y, radius, color });

    if (decals.length > 90) decals.shift();

  }



  function addFloatText(x, y, text, color) {

    floatTexts.push({

      x,

      y,

      text,

      color,

      life: 0.9,

      maxLife: 0.9,

    });

  }



  function updateParticles(dt) {

    for (const particle of particles) {

      particle.life -= dt;

      if (particle.type === "ring") {

        particle.radius += (particle.endRadius - particle.radius) * Math.min(1, dt * 8);

        continue;

      }

      if (particle.type === "ghost" || particle.type === "flash") {

        particle.x += particle.vx * dt;

        particle.y += particle.vy * dt;

        continue;

      }

      particle.x += particle.vx * dt;

      particle.y += particle.vy * dt;

      if (particle.type === "spark") {

        particle.vx *= Math.exp(-7 * dt);

        particle.vy *= Math.exp(-7 * dt);

      } else if (particle.type === "debris" || particle.type === "casing") {

        particle.vx *= Math.exp(-5 * dt);

        particle.vy *= Math.exp(-5 * dt);

        particle.rotation += particle.spin * dt;

      } else if (particle.type === "smoke" || particle.type === "dust") {

        particle.vx *= Math.exp(-2.8 * dt);

        particle.vy *= Math.exp(-1.6 * dt);

        particle.size += particle.growth * dt;

      }

    }

    particles = particles.filter((particle) => particle.life > 0);

  }



  function updateFloatTexts(dt) {

    for (const text of floatTexts) {

      text.y -= 30 * dt;

      text.life -= dt;

    }

    floatTexts = floatTexts.filter((text) => text.life > 0);

  }



  // =========================================================================

  // HUD

  // =========================================================================



  function updateTowerPips() {

    const remaining = towers.filter((tower) => tower.alive).length;

    dom.towerCounter.textContent = `${remaining} / 3`;

    dom.towerPips.forEach((pip, index) => {

      const tower = towers[index];

      pip.classList.toggle("is-down", !tower || !tower.alive);

    });

  }



  function updateHud(force = false) {

    if (!player) return;

    const hp = Math.max(0, Math.ceil(player.hp));

    if (force || lastHudState.hp !== hp) {

      dom.hpValue.textContent = String(hp);

      dom.hpFill.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;

      dom.hpBar.classList.toggle("is-low", player.hp <= player.maxHp * 0.35);

      lastHudState.hp = hp;

    }



    const dashReady = 1 - clamp(player.dashCooldown / 1.55, 0, 1);

    const dashPercent = Math.round(dashReady * 100);

    if (force || lastHudState.dash !== dashPercent) {

      dom.dashFill.style.width = `${dashPercent}%`;

      lastHudState.dash = dashPercent;

    }



    const score = Math.floor(G.score);

    if (force || lastHudState.score !== score) {

      dom.score.textContent = scoreText(score);

      lastHudState.score = score;

    }



    if (force || lastHudState.wave !== G.wave) {

      dom.wave.textContent = padNumber(G.wave);

      lastHudState.wave = G.wave;

    }



    const hostiles = enemies.filter((enemy) => !enemy.dead).length;

    if (force || lastHudState.hostiles !== hostiles) {

      dom.hostiles.textContent = padNumber(hostiles);

      lastHudState.hostiles = hostiles;

    }



    const def = getWeaponDef();

    const state = getWeaponState();

    const tempKey = bonusGun?.key || null;

    if (force || lastHudState.weapon !== player.weapon || lastHudState.tempKey !== tempKey) {

      dom.weaponName.textContent = def.name;

      dom.weaponTag.textContent = tempKey ? "TEMP · ONE MAG" : def.tag;

      dom.weaponSlots.forEach((slot) => {

        const active = slot.dataset.weapon === player.weapon;
        slot.classList.toggle("is-active", active);
        slot.setAttribute("aria-pressed", String(active));

      });

      if (dom.bonusWeapon) {
        const isTemp = Boolean(tempKey);
        dom.bonusWeapon.classList.toggle("is-hidden", !isTemp);
        dom.bonusWeapon.textContent = isTemp
          ? `TEMP WEAPON · ${state.mag}/${def.magSize} ROUNDS · NO RESERVE · SWITCHING DISCARDS IT`
          : "";
        dom.bonusWeapon.closest(".weapon-panel")?.classList.toggle("is-temp", isTemp);
      }

      lastHudState.weapon = player.weapon;

      lastHudState.tempKey = tempKey;

    }



    if (force || lastHudState.mag !== state.mag || lastHudState.reserve !== state.reserve || lastHudState.tempKey !== tempKey) {

      dom.ammoValue.textContent = String(state.mag);

      dom.ammoReserve.textContent = tempKey ? "TEMP" : state.reserve === Infinity ? "∞" : String(state.reserve);

      lastHudState.mag = state.mag;

      lastHudState.reserve = state.reserve;

      if (dom.bonusWeapon && tempKey) {
        dom.bonusWeapon.textContent = `TEMP WEAPON · ${state.mag}/${def.magSize} ROUNDS · NO RESERVE · SWITCHING DISCARDS IT`;
      }

    }



    const reloadProgress = player.reloadTimer > 0 ? 1 - player.reloadTimer / player.reloadTotal : 0;

    const reloadWidth = Math.round(clamp(reloadProgress, 0, 1) * 100);

    if (force || lastHudState.reload !== reloadWidth) {

      dom.reloadFill.style.width = `${reloadWidth}%`;

      lastHudState.reload = reloadWidth;

    }



    const slotSignature = dom.weaponSlots.map((slot) => {
      const weaponState = player.weapons[slot.dataset.weapon];
      return weaponState ? `${weaponState.mag}/${weaponState.reserve}` : "none";
    }).join("|");

    if (force || lastHudState.slotAmmo !== slotSignature) {

      dom.weaponSlots.forEach((slot) => {

        const weaponState = player.weapons[slot.dataset.weapon];
        if(!weaponState) return;

        const label = slot.querySelector("small");

        if (label) {

          label.textContent = `${weaponState.mag}/${weaponState.reserve === Infinity ? "∞" : weaponState.reserve}`;

        }

        slot.classList.toggle(

          "is-empty",

          weaponState.mag <= 0 && weaponState.reserve !== Infinity && weaponState.reserve <= 0

        );

      });

      lastHudState.slotAmmo = slotSignature;

    }



    const hpWarning = player.hp <= player.maxHp * 0.35;

    document.body.classList.toggle("danger-state", hpWarning && G.state === "playing");

  }



  function announce(title, subtitle, tone = "teal") {

    window.clearTimeout(announceTimeout);

    dom.announceTitle.textContent = title;

    dom.announceSub.textContent = subtitle || "";

    dom.announce.dataset.tone = tone;

    dom.announce.classList.add("show");

    announceTimeout = window.setTimeout(() => {

      dom.announce.classList.remove("show");

    }, 2450);

  }



  // =========================================================================

  // Drawing helpers

  // =========================================================================



  function isVisible(x, y, margin = 140) {

    return (

      x > camera.x - margin &&

      x < camera.x + view.w + margin &&

      y > camera.y - margin &&

      y < camera.y + view.h + margin

    );

  }



  function drawGround() {

    if (!backgroundCanvas) return;

    const margin = 120;

    const sx = clamp(Math.floor(camera.x) - margin, 0, WORLD.w);

    const sy = clamp(Math.floor(camera.y) - margin, 0, WORLD.h);

    const sw = Math.min(WORLD.w - sx, Math.ceil(view.w) + margin * 2);

    const sh = Math.min(WORLD.h - sy, Math.ceil(view.h) + margin * 2);

    if (sw > 0 && sh > 0) {

      context.drawImage(backgroundCanvas, sx, sy, sw, sh, sx, sy, sw, sh);

    }



    if (player && G.state !== "menu") {

      const glow = context.createRadialGradient(player.x, player.y, 20, player.x, player.y, 310);

      glow.addColorStop(0, "rgba(242, 242, 242, 0.045)");

      glow.addColorStop(1, "rgba(242, 242, 242, 0)");

      context.fillStyle = glow;

      context.fillRect(player.x - 310, player.y - 310, 620, 620);

    }

  }



  function drawDecals() {

    for (const decal of decals) {

      if (!isVisible(decal.x, decal.y, decal.radius + 40)) continue;

      context.fillStyle = decal.color;

      context.beginPath();

      context.ellipse(decal.x, decal.y, decal.radius, decal.radius * 0.55, 0, 0, TAU);

      context.fill();

    }

  }



  function drawPickups(time) {

    for (const pickup of pickups) {

      if (!isVisible(pickup.x, pickup.y, 40)) continue;

      const bob = Math.sin(pickup.phase) * 2.5;

      const y = pickup.y + bob;

      const alpha = pickup.life < 6 ? 0.45 + Math.sin(time * 9) * 0.2 : 1;



      context.save();

      context.globalAlpha = alpha;

      context.translate(pickup.x, y);



      const power = G.mode === "sandbox" && SANDBOX_POWERS[pickup.type];

      const glowColor = power ? hexToRgba(power.color, 0.48) : pickup.type === "medkit" ? "rgba(242, 242, 242, 0.45)" : "rgba(255, 190, 94, 0.42)";

      const glow = context.createRadialGradient(0, 0, 2, 0, 0, 30);

      glow.addColorStop(0, glowColor);

      glow.addColorStop(1, "rgba(0, 0, 0, 0)");

      context.fillStyle = glow;

      context.beginPath();

      context.arc(0, 0, 30, 0, TAU);

      context.fill();



      context.fillStyle = pickup.type === "medkit" ? "#123029" : "#332510";

      context.strokeStyle = power ? power.color : pickup.type === "medkit" ? "#65f3ce" : "#ffbd69";

      context.lineWidth = 1.4;

      roundRectPath(context, -10, -8, 20, 16, 3);

      context.fill();

      context.stroke();



      if (power) {

        context.fillStyle = power.color;

        context.font = "bold 11px monospace";

        context.textAlign = "center";

        context.textBaseline = "middle";

        context.fillText(power.symbol, 0, 0);

      } else if (pickup.type === "medkit") {

        context.fillStyle = "#f4f4f4";

        context.fillRect(-2, -5, 4, 10);

        context.fillRect(-6, -1.5, 12, 3);

      } else {

        context.fillStyle = "#ffd38c";

        context.fillRect(-6, -5, 3, 9);

        context.fillRect(-1, -5, 3, 9);

        context.fillRect(4, -5, 3, 9);

        context.fillStyle = "rgba(0, 0, 0, 0.3)";

        context.fillRect(-7, -7, 14, 2);

      }

      if (power) {
        context.font = "700 10px monospace"; context.textAlign = "center"; context.textBaseline = "middle";
        context.lineWidth = 3; context.strokeStyle = "rgba(0,0,0,0.85)";
        context.strokeText(power.label, 0, 25);
        context.fillStyle = power.color; context.fillText(power.label, 0, 25);
        if (power.gun) {
          context.font = "700 8px monospace";
          context.strokeText("TEMP · 1 MAG", 0, 37);
          context.fillStyle = "#ffd66b"; context.fillText("TEMP · 1 MAG", 0, 37);
        }
      }
      if (G.mode === "sandbox" && LOOT_RARITIES[pickup.rarity] && !power?.gun) {

        const tier = LOOT_RARITIES[pickup.rarity];

        context.strokeStyle = tier.color; context.lineWidth = 2;

        context.beginPath(); context.arc(0, 0, 15, 0, TAU); context.stroke();

        context.fillStyle = tier.color; context.font = "700 8px monospace"; context.textAlign = "center";

        context.fillText(tier.label.toUpperCase(), 0, -20);

      }

      context.restore();

    }

  }



  function drawWalls() {

    for (const wall of walls) {

      if (!wall.alive) continue;

      if (!isVisible(wall.x + wall.w / 2, wall.y + wall.h / 2, 120)) continue;

      drawWall(wall);

    }

  }



  function drawWall(wall) {

    const crate = wall.kind === "crate";

    const x = wall.x;

    const y = wall.y;

    const w = wall.w;

    const h = wall.h;



    context.fillStyle = "rgba(0, 0, 0, 0.42)";

    roundRectPath(context, x + 6, y + 8, w, h, 2);

    context.fill();



    if (wall.kind === "rock") {
      context.save(); context.translate(x, y);
      context.beginPath(); context.moveTo(w*.18,0); context.lineTo(w*.75,0);
      context.lineTo(w,h*.25); context.lineTo(w*.92,h*.82);
      context.lineTo(w*.62,h); context.lineTo(w*.12,h*.89); context.lineTo(0,h*.32); context.closePath();
      context.fillStyle = "#555363"; context.fill(); context.strokeStyle = "#24232e"; context.lineWidth = 2; context.stroke();
      context.beginPath(); context.moveTo(w*.18,0); context.lineTo(w*.52,h*.37); context.lineTo(w*.75,0);
      context.lineTo(w,h*.25); context.lineTo(w*.52,h*.37); context.closePath();
      context.fillStyle = "#777587"; context.fill();
      context.beginPath(); context.moveTo(w*.52,h*.37); context.lineTo(w*.62,h); context.lineTo(w*.92,h*.82); context.closePath();
      context.fillStyle = "#393846"; context.fill(); context.restore(); return;
    }

    if (crate) {

      const grd = context.createLinearGradient(x, y, x, y + h);

      grd.addColorStop(0, "#624829");

      grd.addColorStop(0.55, "#4d371f");

      grd.addColorStop(1, "#382714");

      context.fillStyle = grd;

      roundRectPath(context, x, y, w, h, 2);

      context.fill();

      context.strokeStyle = "#1e150d";

      context.lineWidth = 2;

      context.stroke();



      context.strokeStyle = "rgba(222, 177, 111, 0.24)";

      context.lineWidth = 1;

      for (let sx = x + 12; sx < x + w - 6; sx += 15) {

        context.beginPath();

        context.moveTo(sx, y + 3);

        context.lineTo(sx, y + h - 3);

        context.stroke();

      }

      context.strokeStyle = "rgba(35, 22, 12, 0.65)";

      context.lineWidth = 3;

      context.beginPath();

      context.moveTo(x + 5, y + 5);

      context.lineTo(x + w - 5, y + h - 5);

      context.moveTo(x + w - 5, y + 5);

      context.lineTo(x + 5, y + h - 5);

      context.stroke();



      const damage = 1 - wall.hp / wall.maxHp;

      if (damage > 0.15) {

        context.strokeStyle = "rgba(10, 7, 5, 0.75)";

        context.lineWidth = 1.4;

        const cracks = Math.ceil(damage * 5);

        for (let i = 0; i < cracks && i < wall.cracks.length; i += 1) {

          const crack = wall.cracks[i];

          context.beginPath();

          context.moveTo(x + crack.x1, y + crack.y1);

          context.lineTo(x + crack.x2, y + crack.y2);

          context.stroke();

        }

      }



      context.fillStyle = "rgba(255, 196, 115, 0.55)";

      context.fillRect(x + 4, y + 4, 12, 2);

      context.fillStyle = "rgba(255, 196, 115, 0.28)";

      context.fillRect(x + w - 16, y + h - 6, 12, 2);



      if (wall.hp < wall.maxHp) {

        const pct = clamp(wall.hp / wall.maxHp, 0, 1);

        context.fillStyle = "rgba(0, 0, 0, 0.55)";

        context.fillRect(x + 5, y - 7, w - 10, 3);

        context.fillStyle = pct > 0.45 ? "#ffbd69" : "#ff6b55";

        context.fillRect(x + 5, y - 7, (w - 10) * pct, 3);

      }

    } else {

      const grd = context.createLinearGradient(x, y, x, y + h);

      grd.addColorStop(0, "#414e50");

      grd.addColorStop(0.15, "#354145");

      grd.addColorStop(0.7, "#252f33");

      grd.addColorStop(1, "#1a2225");

      context.fillStyle = grd;

      context.fillRect(x, y, w, h);

      context.strokeStyle = "#0c1214";

      context.lineWidth = 2;

      context.strokeRect(x + 1, y + 1, w - 2, h - 2);



      context.fillStyle = "rgba(194, 223, 211, 0.13)";

      context.fillRect(x + 2, y + 2, w - 4, 2);

      context.fillStyle = "rgba(0, 0, 0, 0.28)";

      context.fillRect(x + 2, y + h - 6, w - 4, 4);



      context.strokeStyle = "rgba(0, 0, 0, 0.35)";

      context.lineWidth = 1;

      if (w >= h) {

        for (let sx = x + 58; sx < x + w - 8; sx += 58) {

          context.beginPath();

          context.moveTo(sx, y + 4);

          context.lineTo(sx, y + h - 4);

          context.stroke();

        }

      } else {

        for (let sy = y + 58; sy < y + h - 8; sy += 58) {

          context.beginPath();

          context.moveTo(x + 4, sy);

          context.lineTo(x + w - 4, sy);

          context.stroke();

        }

      }



      // Small hazard flashes on the ends of larger barriers.

      if (w >= 160 || h >= 160) {

        context.fillStyle = "rgba(255, 180, 94, 0.52)";

        if (w >= h) {

          context.fillRect(x + 5, y + 5, 18, 2);

          context.fillStyle = "rgba(255, 180, 94, 0.18)";

          context.fillRect(x + w - 26, y + h - 6, 18, 2);

        } else {

          context.fillRect(x + 5, y + 5, 2, 18);

          context.fillStyle = "rgba(255, 180, 94, 0.18)";

          context.fillRect(x + w - 6, y + h - 26, 2, 18);

        }

      }



      // Bolts.

      context.fillStyle = "rgba(185, 207, 200, 0.18)";

      const bolts = [

        [x + 8, y + 8],

        [x + w - 8, y + 8],

        [x + 8, y + h - 8],

        [x + w - 8, y + h - 8],

      ];

      for (const [bx, by] of bolts) {

        context.beginPath();

        context.arc(bx, by, 1.7, 0, TAU);

        context.fill();

      }

    }

  }



  function drawTowers(time) {

    for (const tower of towers) {

      if (!isVisible(tower.x, tower.y, tower.radius + 100)) continue;

      if (!tower.alive) {

        drawTowerWreck(tower);

        continue;

      }

      const pulse = 0.5 + Math.sin(time * 2.4 + tower.pulse) * 0.5;

      const variantKey = tower.variant && TOWER_VARIANTS[tower.variant] ? tower.variant : "burst";

      const vdef = TOWER_VARIANTS[variantKey];

      const accent = vdef.color;

      const x = tower.x;

      const y = tower.y;



      context.save();

      context.translate(x, y);



      context.fillStyle = "rgba(0, 0, 0, 0.42)";

      context.beginPath();

      context.ellipse(8, 12, tower.radius + 18, tower.radius + 8, 0, 0, TAU);

      context.fill();



      context.fillStyle = "#101619";

      context.beginPath();

      context.arc(0, 0, tower.radius + 18, 0, TAU);

      context.fill();



      const baseGradient = context.createRadialGradient(-14, -18, 4, 0, 0, tower.radius + 10);

      baseGradient.addColorStop(0, "#576563");

      baseGradient.addColorStop(0.55, "#313d3e");

      baseGradient.addColorStop(1, "#161f21");

      context.fillStyle = baseGradient;

      context.beginPath();

      context.arc(0, 0, tower.radius + 10, 0, TAU);

      context.fill();



      context.strokeStyle = hexToRgba(accent, 0.42);

      context.lineWidth = 3;

      for (let i = 0; i < 16; i += 1) {

        const angle = i * (TAU / 16);

        if (i % 2 === 0) {

          context.beginPath();

          context.arc(0, 0, tower.radius + 14, angle, angle + TAU / 16 - 0.03);

          context.stroke();

        }

      }



      context.strokeStyle = "#65736f";

      context.lineWidth = 2;

      context.beginPath();

      context.arc(0, 0, tower.radius - 3, 0, TAU);

      context.stroke();



      // Rotating sensor ring.

      context.save();

      context.rotate(-time * 0.22 + tower.pulse * 0.1);

      context.strokeStyle = "rgba(242, 242, 242, 0.2)";

      context.lineWidth = 1;

      context.setLineDash([6, 12]);

      context.beginPath();

      context.arc(0, 0, tower.radius - 14, 0, TAU);

      context.stroke();

      context.setLineDash([]);

      context.restore();



      // Inner machinery.

      const coreGradient = context.createRadialGradient(0, 0, 1, 0, 0, 32);

      coreGradient.addColorStop(0, hexToRgba(accent, 0.92));

      coreGradient.addColorStop(0.35, hexToRgba(accent, 0.3));

      coreGradient.addColorStop(1, hexToRgba(accent, 0));

      context.fillStyle = coreGradient;

      context.beginPath();

      context.arc(0, 0, 34, 0, TAU);

      context.fill();



      context.fillStyle = "#192124";

      context.beginPath();

      context.arc(0, 0, 27, 0, TAU);

      context.fill();

      context.strokeStyle = "rgba(255, 180, 94, 0.3)";

      context.lineWidth = 1.5;

      context.stroke();



      // Variant-specific silhouette cues around the chassis.

      context.save();

      if (variantKey === "boss") {

        context.rotate(time * 0.35);

        context.strokeStyle = hexToRgba(accent, 0.65);

        context.lineWidth = 3;

        context.setLineDash([18, 9]);

        context.beginPath(); context.arc(0, 0, tower.radius + 17, 0, TAU); context.stroke();

        context.setLineDash([]);

        const phaseCount = tower.bossPhase || 1;

        for (let k = 0; k < phaseCount; k += 1) {

          const a = k * (TAU / 3) - Math.PI / 2;

          context.fillStyle = accent;

          context.beginPath(); context.arc(Math.cos(a) * (tower.radius + 32), Math.sin(a) * (tower.radius + 32), 4.5, 0, TAU); context.fill();

        }

      } else if (variantKey === "swarm") {

        const pods = 6;

        for (let k = 0; k < pods; k += 1) {

          const a = k * TAU / pods + time * 0.25;

          const px = Math.cos(a) * (tower.radius - 8), py = Math.sin(a) * (tower.radius - 8);

          context.fillStyle = "#241a30"; context.strokeStyle = accent; context.lineWidth = 1.5;

          context.beginPath();

          for (let s = 0; s < 6; s += 1) { const ha = s * TAU / 6; const hx = px + Math.cos(ha) * 7, hy = py + Math.sin(ha) * 7; if (s === 0) context.moveTo(hx, hy); else context.lineTo(hx, hy); }

          context.closePath(); context.fill(); context.stroke();

        }

      } else if (variantKey === "field") {

        context.strokeStyle = hexToRgba(accent, 0.7); context.lineWidth = 2;

        for (const r of [tower.radius - 12, tower.radius - 22]) { context.beginPath(); context.arc(0, 0, r, 0, TAU); context.stroke(); }

        for (let k = 0; k < 4; k += 1) { const a = k * TAU / 4 + Math.PI / 4; context.fillStyle = accent; context.fillRect(Math.cos(a) * (tower.radius - 6) - 3, Math.sin(a) * (tower.radius - 6) - 3, 6, 6); }

      } else if (variantKey === "air") {

        context.save(); context.rotate(time * 0.7);

        context.strokeStyle = hexToRgba(accent, 0.65); context.lineWidth = 2;

        for (let k = 0; k < 3; k += 1) { const a = k * TAU / 3; context.beginPath(); context.arc(Math.cos(a) * (tower.radius - 15), Math.sin(a) * (tower.radius - 15), 5, 0, TAU); context.stroke(); }

        context.restore();

      } else if (variantKey === "pulse") {

        context.save(); context.rotate(-time * 0.9);

        context.strokeStyle = hexToRgba(accent, 0.55); context.lineWidth = 3;

        for (let k = 0; k < 4; k += 1) { const a = k * TAU / 4; context.beginPath(); context.arc(0, 0, tower.radius - 14, a, a + 0.6); context.stroke(); }

        context.restore();

      } else if (variantKey === "long") {

        context.fillStyle = hexToRgba(accent, 0.5);

        context.beginPath(); context.moveTo(0, -tower.radius + 2); context.lineTo(tower.radius - 6, -tower.radius + 16); context.lineTo(0, -tower.radius + 18); context.closePath(); context.fill();

        context.beginPath(); context.moveTo(0, tower.radius - 2); context.lineTo(tower.radius - 6, tower.radius - 16); context.lineTo(0, tower.radius - 18); context.closePath(); context.fill();

      } else if (variantKey === "fire") {

        for (let k = -1; k <= 1; k += 2) { context.fillStyle = hexToRgba("#ff6948", 0.5 + pulse * 0.25); context.beginPath(); context.ellipse(k * 20, tower.radius - 10, 8, 4, 0, 0, TAU); context.fill(); }

      }

      context.restore();



      if (tower.phase === "charge") {

        const chargeProgress = clamp(1 - tower.phaseTimer / Math.max(0.01, tower.chargeMax || 1), 0, 1);

        context.strokeStyle = hexToRgba(accent, 0.9); context.lineWidth = 4;

        context.beginPath(); context.arc(0, 0, tower.radius + 31, -Math.PI / 2, -Math.PI / 2 + TAU * chargeProgress); context.stroke();

      } else if (tower.phase === "exposed") {

        context.strokeStyle = "rgba(138, 255, 170, 0.85)"; context.lineWidth = 3; context.setLineDash([7, 6]);

        context.beginPath(); context.arc(0, 0, tower.radius + 31, 0, TAU); context.stroke(); context.setLineDash([]);

      }



      // Turret.

      context.save();

      context.rotate(tower.angle);

      context.translate(-tower.recoil * 8, 0);

      const barrelColor = variantKey === "fire" ? "#ff8053" : variantKey === "air" ? "#ffb875" : variantKey === "swarm" ? "#d9a0ff" :
        variantKey === "burst" ? "#ff986a" : variantKey === "pulse" ? "#70dfff" : variantKey === "long" ? "#ffd578" :
        variantKey === "field" ? "#a995ff" : "#ff4058";

      context.fillStyle = "#0d1315";

      if (variantKey === "long") {

        context.fillRect(8, -6, 64, 12);

        context.fillStyle = "#596766"; context.fillRect(12, -3, 58, 2); context.fillRect(12, 2, 58, 2);

        context.fillStyle = barrelColor; context.fillRect(68, -4, 5, 8);

      } else if (variantKey === "burst") {

        for (const by of [-10, 0, 10]) { context.fillRect(8, by - 4, 42, 8); }

        context.fillStyle = "#596766";

        for (const by of [-8, 2, 12]) context.fillRect(13, by - 1, 34, 2);

        context.fillStyle = barrelColor; context.fillRect(47, -11, 4, 6); context.fillRect(47, -3, 4, 6); context.fillRect(47, 5, 4, 6);

      } else if (variantKey === "field") {

        context.fillRect(8, -7, 22, 14);

        context.fillStyle = barrelColor; context.beginPath(); context.arc(34, 0, 6, 0, TAU); context.fill();

        context.strokeStyle = hexToRgba(accent, 0.8); context.lineWidth = 2;

        context.beginPath(); context.arc(0, 0, 42, 0, TAU); context.stroke();

      } else if (variantKey === "air") {

        context.fillRect(8, -7, 26, 14);

        context.strokeStyle = barrelColor; context.lineWidth = 2.5;

        context.beginPath(); context.arc(0, 0, 38, -0.8, 0.8); context.stroke();

        context.beginPath(); context.moveTo(38, -14); context.lineTo(38, 14); context.stroke();

      } else if (variantKey === "swarm") {

        context.fillRect(8, -6, 36, 5); context.fillRect(8, 1, 36, 5);

        context.fillStyle = barrelColor; context.fillRect(42, -7, 5, 5); context.fillRect(42, 2, 5, 5);

        context.fillStyle = "#2a1d36"; context.beginPath(); context.arc(0, 0, 33, 0, TAU); context.fill();

        context.strokeStyle = barrelColor; context.lineWidth = 2; context.stroke();

      } else if (variantKey === "boss") {

        context.fillRect(8, -11, 58, 9); context.fillRect(8, 2, 58, 9);

        context.fillStyle = "#596766"; context.fillRect(13, -8, 48, 3); context.fillRect(13, 5, 48, 3);

        context.fillStyle = barrelColor; context.fillRect(64, -12, 6, 11); context.fillRect(64, 1, 6, 11);

      } else {

        context.fillRect(8, -8, 45, 16);

        context.fillStyle = "#596766";

        context.fillRect(13, -6, 38, 4);

        context.fillRect(13, 2, 38, 4);

        context.fillStyle = "#1b2426";

        context.fillRect(49, -7, 10, 14);

        context.fillStyle = hexToRgba(barrelColor, 0.85);

        context.fillRect(57, -3, 4, 6);

        if (variantKey === "fire") {

          context.fillStyle = hexToRgba("#ff6948", 0.55 + pulse * 0.3);

          context.beginPath(); context.ellipse(60, 0, 5 + pulse * 3, 3.5, 0, 0, TAU); context.fill();

        }

      }

      context.fillStyle = "#2e3b3c";

      context.beginPath();

      context.arc(0, 0, 24, 0, TAU);

      context.fill();

      context.strokeStyle = "#0d1416";

      context.lineWidth = 3;

      context.stroke();

      context.fillStyle = hexToRgba(accent, 0.95);

      context.beginPath();

      context.arc(9, 0, 3.6, 0, TAU);

      context.fill();

      context.restore();



      // Health ring around the base.

      const healthRatio = clamp(tower.hp / tower.maxHp, 0, 1);

      context.lineWidth = 4;

      context.strokeStyle = "rgba(0, 0, 0, 0.55)";

      context.beginPath();

      context.arc(0, 0, tower.radius + 25, -Math.PI / 2, -Math.PI / 2 + TAU);

      context.stroke();

      context.strokeStyle = healthRatio > 0.45 ? "#f2f2f2" : "#ff7a55";

      context.shadowColor = context.strokeStyle;

      context.shadowBlur = 8;

      context.beginPath();

      context.arc(0, 0, tower.radius + 25, -Math.PI / 2, -Math.PI / 2 + TAU * healthRatio);

      context.stroke();

      context.shadowBlur = 0;



      if (tower.flash > 0) {

        context.fillStyle = `rgba(255, 255, 255, ${clamp(tower.flash * 8, 0, 0.34)})`;

        context.beginPath();

        context.arc(0, 0, tower.radius + 6, 0, TAU);

        context.fill();

      }



      // Target laser telegraph.

      if (G.mode !== "sandbox" && tower.hasLos && player.alive && tower.fireTimer < 0.38) {

        const aim = tower.angle;

        const sx = Math.cos(aim) * (tower.radius + 20);

        const sy = Math.sin(aim) * (tower.radius + 20);

        const ex = player.x - tower.x;

        const ey = player.y - tower.y;

        context.save();

        context.strokeStyle = `rgba(255, 74, 52, ${0.18 + pulse * 0.32})`;

        context.lineWidth = 1;

        context.setLineDash([5, 9]);

        context.beginPath();

        context.moveTo(sx, sy);

        context.lineTo(ex, ey);

        context.stroke();

        context.setLineDash([]);

        context.fillStyle = "rgba(255, 80, 56, 0.38)";

        context.beginPath();

        context.arc(ex, ey, 11, 0, TAU);

        context.fill();

        context.restore();

      }



      // Variant label, phase readout and boss health pips are readable in every mode.

      if (tower.variant) {

        const variant = TOWER_VARIANTS[tower.variant] || vdef;

        const isBoss = tower.variant === "boss";

        const phase = tower.phase || "ready";

        const seconds = Math.max(0, tower.phaseTimer || 0).toFixed(1);

        const phaseText = phase === "charge"
          ? `CHARGING ${seconds}s`
          : phase === "exposed"
            ? (G.mode === "sandbox" ? `CORE EXPOSED ${seconds}s` : `RECOVERING ${seconds}s`)
            : isBoss
              ? `PHASE ${tower.bossPhase || 1}${(tower.bossPhase || 1) >= 3 ? " · ENRAGED" : ""}`
              : `COOLDOWN ${seconds}s`;

        const statusColor = phase === "exposed" ? "#8affaa" : phase === "charge" ? "#ffd27a" : variant.color;

        context.textAlign = "center";

        if (isBoss) window.AssaultTerrain?.drawSymbol(context, 4, 0, 0, 46);

        context.fillStyle = variant.color;

        context.font = "700 12px monospace";

        context.fillText(variant.label.toUpperCase(), 0, -tower.radius - 38);

        context.fillStyle = statusColor;

        context.font = "600 10px monospace";

        context.fillText(phaseText, 0, -tower.radius - 25);

        if (isBoss) {

          const pips = 3, filled = tower.bossPhase || 1;

          for (let k = 0; k < pips; k += 1) {

            context.fillStyle = k < filled ? "#ff4058" : "rgba(255,255,255,0.2)";

            context.fillRect(-19 + k * 14, -tower.radius - 18, 11, 3);

          }

        }

      }



      // Status LED.

      context.fillStyle = tower.fireTimer < 0.5 ? "#ff5b43" : "#f2f2f2";

      context.shadowColor = tower.fireTimer < 0.5 ? "#ff5b43" : "#f2f2f2";

      context.shadowBlur = 7;

      context.beginPath();

      context.arc(-28, -30, 2.2, 0, TAU);

      context.fill();

      context.shadowBlur = 0;



      context.restore();

    }

  }



  function drawTowerWreck(tower) {

    const x = tower.x;

    const y = tower.y;

    context.save();

    context.translate(x, y);



    context.fillStyle = "rgba(0, 0, 0, 0.32)";

    context.beginPath();

    context.ellipse(8, 10, tower.radius + 26, tower.radius + 10, 0, 0, TAU);

    context.fill();



    context.fillStyle = "#0b0f10";

    context.beginPath();

    context.arc(0, 0, tower.radius + 12, 0, TAU);

    context.fill();



    context.strokeStyle = "rgba(255, 130, 75, 0.26)";

    context.lineWidth = 2;

    for (let i = 0; i < 6; i += 1) {

      const angle = i * (TAU / 6) + 0.4;

      context.beginPath();

      context.moveTo(Math.cos(angle) * 18, Math.sin(angle) * 18);

      context.lineTo(Math.cos(angle + 0.2) * (tower.radius + 8), Math.sin(angle + 0.2) * (tower.radius + 8));

      context.stroke();

    }



    context.strokeStyle = "#3c403c";

    context.lineWidth = 7;

    context.beginPath();

    context.moveTo(-tower.radius + 12, -8);

    context.lineTo(tower.radius - 4, 18);

    context.stroke();

    context.strokeStyle = "#161b1b";

    context.lineWidth = 2;

    context.beginPath();

    context.moveTo(-tower.radius, 25);

    context.lineTo(tower.radius + 5, -20);

    context.stroke();



    context.fillStyle = "rgba(255, 102, 57, 0.22)";

    context.beginPath();

    context.arc(0, 0, 21, 0, TAU);

    context.fill();



    context.restore();

  }



  function drawEnemies(time) {

    for (const enemy of enemies) {

      if (enemy.dead || !isVisible(enemy.x, enemy.y, 90)) continue;

      const def = ENEMY_DEFS[enemy.type];

      const spawnAlpha = enemy.spawnTime > 0 ? clamp(1 - enemy.spawnTime / (enemy.spawnDuration || 0.55), 0.15, 1) : 1;



      context.save();

      context.globalAlpha = spawnAlpha;



      if (enemy.spawnTime > 0) {

        const progress = clamp(1 - enemy.spawnTime / (enemy.spawnDuration || 0.55), 0, 1);

        context.strokeStyle = `rgba(255, 99, 74, ${0.55 * (1 - progress) + 0.2})`;

        context.lineWidth = 2;

        context.beginPath();

        context.arc(enemy.x, enemy.y, 12 + progress * 26, 0, TAU);

        context.stroke();

        context.fillStyle = `rgba(255, 90, 65, ${0.12 * (1 - progress)})`;

        context.beginPath();

        context.arc(enemy.x, enemy.y, 20 + progress * 18, 0, TAU);

        context.fill();

      }



      context.translate(enemy.x, enemy.y);



      context.fillStyle = "rgba(0, 0, 0, 0.38)";

      context.beginPath();

      context.ellipse(4, 6, enemy.radius + 7, enemy.radius + 2, 0, 0, TAU);

      context.fill();



      context.fillStyle = "rgba(255, 90, 65, 0.07)";

      context.beginPath();

      context.arc(0, 0, enemy.radius + 11, 0, TAU);

      context.fill();



      context.save();

      context.rotate(enemy.aim);

      const step = Math.sin(enemy.step) * enemy.radius * 0.35;

      context.fillStyle = enemy.flash > 0 ? "#fff5ec" : "#191313";

      context.fillRect(-enemy.radius * 0.4, -enemy.radius * 0.72 + step, enemy.radius * 0.9, enemy.radius * 0.42);

      context.fillRect(-enemy.radius * 0.4, enemy.radius * 0.3 - step, enemy.radius * 0.9, enemy.radius * 0.42);



      context.fillStyle = enemy.flash > 0 ? "#ffffff" : def.dark;

      context.shadowColor = def.color;

      context.shadowBlur = enemy.flash > 0 ? 0 : 9;

      context.beginPath();

      context.arc(0, 0, enemy.radius, 0, TAU);

      context.fill();

      context.shadowBlur = 0;

      context.strokeStyle = enemy.flash > 0 ? "#ffffff" : def.color;

      context.lineWidth = 1.7;

      context.stroke();



      context.fillStyle = enemy.flash > 0 ? "#ffffff" : "#2d2523";

      context.fillRect(enemy.radius * 0.2, -4.2, def.barrel, 8.4);

      context.fillStyle = enemy.flash > 0 ? "#ffffff" : "#56605d";

      context.fillRect(enemy.radius * 0.2 + 3, -2.6, def.barrel - 6, 5.2);

      context.fillStyle = def.color;

      context.fillRect(enemy.radius * 0.2 + def.barrel - 4, -2, 4, 4);



      context.fillStyle = enemy.flash > 0 ? "#ffffff" : "#211b1b";

      context.beginPath();

      context.arc(-1, 0, enemy.radius * 0.48, 0, TAU);

      context.fill();

      context.fillStyle = def.color;

      context.shadowColor = def.color;

      context.shadowBlur = 8;

      context.beginPath();

      context.arc(enemy.radius * 0.29, 0, 2.4, 0, TAU);

      context.fill();

      context.shadowBlur = 0;

      context.restore();



      if (enemy.muzzle > 0) {

        const mx = Math.cos(enemy.aim) * (enemy.radius + def.barrel);

        const my = Math.sin(enemy.aim) * (enemy.radius + def.barrel);

        context.fillStyle = "rgba(255, 211, 139, 0.9)";

        context.beginPath();

        context.arc(mx, my, 4.5, 0, TAU);

        context.fill();

      }



      if (G.mode === "sandbox" && enemy.spawnTime <= 0 && ["brute", "defender", "elite"].includes(enemy.type)) {

        context.strokeStyle = "#ffd66b"; context.lineWidth = 3;

        context.beginPath(); context.arc(0, 0, enemy.radius + 5, enemy.aim + Math.PI - 0.9, enemy.aim + Math.PI + 0.9); context.stroke();

      }

      if (G.mode === "sandbox" && enemy.type === "elite" && enemy.hp < enemy.maxHp * 0.4) {

        context.strokeStyle = "#ef83ff"; context.lineWidth = 2;

        context.beginPath(); context.arc(0, 0, enemy.radius + 9 + Math.sin(time * 8) * 2, 0, TAU); context.stroke();

      }

      if (G.mode === "sandbox" && enemy.spawnTime <= 0) {

        context.fillStyle = def.color;

        context.font = "700 9px monospace"; context.textAlign = "center";

        context.fillText(enemy.type.toUpperCase(), 0, -enemy.radius - 20);

      }

      if (enemy.hp < enemy.maxHp && enemy.spawnTime <= 0) {

        const width = enemy.radius * 2.2;

        const pct = clamp(enemy.hp / enemy.maxHp, 0, 1);

        context.fillStyle = "rgba(0, 0, 0, 0.55)";

        context.fillRect(-width / 2, -enemy.radius - 14, width, 3);

        context.fillStyle = pct > 0.4 ? def.color : "#ff4f48";

        context.fillRect(-width / 2, -enemy.radius - 14, width * pct, 3);

      }



      context.restore();

    }

  }



  function drawPlayer(time) {

    if (!player) return;

    if (!player.alive) return;



    const alpha = player.invulnerable > 0 && player.dashTime <= 0 ? 0.82 : 1;

    const bob = player.moving ? Math.sin(player.walkPhase) * 1.2 : Math.sin(time * 2) * 0.3;



    context.save();

    context.globalAlpha = alpha;

    context.translate(player.x, player.y + bob);



    context.fillStyle = "rgba(0, 0, 0, 0.42)";

    context.beginPath();

    context.ellipse(5, 8, 20, 9, 0, 0, TAU);

    context.fill();



    context.strokeStyle = "rgba(242, 242, 242, 0.16)";

    context.lineWidth = 1;

    context.beginPath();

    context.arc(0, 0, 22, 0, TAU);

    context.stroke();



    context.save();

    context.rotate(player.aim);

    const stepOffset = player.moving ? Math.sin(player.walkPhase) * 4.4 : 0;



    context.fillStyle = "#121b1e";

    context.fillRect(-5, -11 + stepOffset, 9, 6);

    context.fillRect(-5, 5 - stepOffset, 9, 6);



    const bodyGradient = context.createRadialGradient(-4, -5, 2, 0, 0, 17);

    bodyGradient.addColorStop(0, "#3d5c58");

    bodyGradient.addColorStop(0.55, "#203331");

    bodyGradient.addColorStop(1, "#0f1919");

    context.fillStyle = bodyGradient;

    context.beginPath();

    context.arc(0, 0, 14.5, 0, TAU);

    context.fill();

    context.strokeStyle = "rgba(242, 242, 242, 0.7)";

    context.lineWidth = 1.3;

    context.stroke();



    // Weapon, with a little feedback kick.

    const gunKick = player.recoil * 2.6;

    context.fillStyle = "#0b1012";

    context.fillRect(11 - gunKick, -4, 27, 8);

    context.fillStyle = "#5c6d69";

    context.fillRect(15 - gunKick, -2.4, 22, 4.8);

    context.fillStyle = "#94aaa1";

    context.fillRect(36 - gunKick, -1.2, 5, 2.4);



    // Arms and shoulders.

    context.fillStyle = "#2c4541";

    context.beginPath();

    context.arc(6, -8, 4.6, 0, TAU);

    context.arc(11, 5, 4, 0, TAU);

    context.fill();

    context.fillStyle = "#f2f2f2";

    context.fillRect(12, -15, 8, 2);



    // Helmet and visor.

    context.fillStyle = "#1a292a";

    context.beginPath();

    context.arc(-1, 0, 7.3, 0, TAU);

    context.fill();

    context.fillStyle = "#b6fff0";

    context.shadowColor = "#f2f2f2";

    context.shadowBlur = 7;

    context.beginPath();

    context.arc(3.2, 0, 2.2, 0, TAU);

    context.fill();

    context.shadowBlur = 0;



    if (player.muzzle > 0) {

      context.save();

      context.translate(42, 0);

      context.rotate(rand(-0.3, 0.3));

      const size = player.weapon === "shotgun" ? 16 : player.weapon === "smg" ? 10 : 9;

      context.fillStyle = "rgba(255, 244, 197, 0.92)";

      context.shadowColor = getWeaponDef().color;

      context.shadowBlur = 14;

      context.beginPath();

      context.moveTo(0, 0);

      context.lineTo(size, -size * 0.4);

      context.lineTo(size * 0.7, 0);

      context.lineTo(size, size * 0.4);

      context.closePath();

      context.fill();

      context.shadowBlur = 0;

      context.restore();

    }



    context.restore();



    if (player.hurtFlash > 0.22) {

      context.fillStyle = `rgba(255, 255, 255, ${clamp((player.hurtFlash - 0.22) * 1.2, 0, 0.5)})`;

      context.beginPath();

      context.arc(0, 0, 17, 0, TAU);

      context.fill();

    }



    if (player.invulnerable > 0) {

      context.strokeStyle = `rgba(242, 242, 242, ${0.2 + Math.sin(time * 16) * 0.12})`;

      context.lineWidth = 1.5;

      context.beginPath();

      context.arc(0, 0, 20 + Math.sin(time * 9) * 1.5, 0, TAU);

      context.stroke();

    }



    context.restore();

  }



  function drawBullets() {

    for (const bullet of bullets) {

      if (!isVisible(bullet.x, bullet.y, 40)) continue;

      context.save();

      context.strokeStyle = bullet.color;

      context.fillStyle = bullet.color;

      context.shadowColor = bullet.color;

      context.shadowBlur = bullet.team === "player" ? 10 : 8;

      context.lineWidth = bullet.team === "player" ? 2.1 : 2.7;

      const trailX = bullet.x - bullet.vx * 0.018;

      const trailY = bullet.y - bullet.vy * 0.018;

      context.beginPath();

      context.moveTo(trailX, trailY);

      context.lineTo(bullet.x, bullet.y);

      context.stroke();

      context.fillStyle = "#fffdf5";

      context.beginPath();

      context.arc(bullet.x, bullet.y, bullet.radius * 0.55, 0, TAU);

      context.fill();

      context.restore();

    }

  }



  function drawParticles(time) {

    for (const particle of particles) {

      const alpha = clamp(particle.life / particle.maxLife, 0, 1);

      if (particle.type === "spark") {

        context.save();

        context.globalAlpha = alpha;

        context.strokeStyle = particle.color;

        context.lineWidth = particle.size;

        context.lineCap = "round";

        context.beginPath();

        context.moveTo(particle.x, particle.y);

        context.lineTo(particle.x - particle.vx * 0.014, particle.y - particle.vy * 0.014);

        context.stroke();

        context.restore();

      } else if (particle.type === "smoke" || particle.type === "dust") {

        context.save();

        context.globalAlpha = alpha * (particle.type === "smoke" ? 0.72 : 0.9);

        context.fillStyle = particle.color;

        context.beginPath();

        context.arc(particle.x, particle.y, particle.size, 0, TAU);

        context.fill();

        context.restore();

      } else if (particle.type === "debris" || particle.type === "casing") {

        context.save();

        context.globalAlpha = alpha;

        context.translate(particle.x, particle.y);

        context.rotate(particle.rotation);

        context.fillStyle = particle.color;

        context.fillRect(-particle.size / 2, -particle.size / 4, particle.size, particle.size / 2);

        context.restore();

      } else if (particle.type === "ring") {

        context.save();

        context.globalAlpha = alpha * 0.8;

        context.strokeStyle = particle.color;

        context.lineWidth = 2;

        context.beginPath();

        context.arc(particle.x, particle.y, particle.radius, 0, TAU);

        context.stroke();

        context.restore();

      } else if (particle.type === "flash") {

        context.save();

        context.globalAlpha = alpha;

        context.translate(particle.x, particle.y);

        context.rotate(particle.angle);

        context.fillStyle = particle.color;

        context.shadowColor = particle.color;

        context.shadowBlur = 18;

        context.beginPath();

        context.moveTo(0, 0);

        context.lineTo(particle.size, -particle.size * 0.42);

        context.lineTo(particle.size * 0.6, 0);

        context.lineTo(particle.size, particle.size * 0.42);

        context.closePath();

        context.fill();

        context.restore();

      } else if (particle.type === "ghost") {

        context.save();

        context.globalAlpha = alpha * 0.35;

        context.strokeStyle = particle.color;

        context.lineWidth = 1.5;

        context.beginPath();

        context.arc(particle.x, particle.y, 13, 0, TAU);

        context.stroke();

        context.beginPath();

        context.moveTo(particle.x, particle.y);

        context.lineTo(particle.x + Math.cos(particle.angle) * 34, particle.y + Math.sin(particle.angle) * 34);

        context.stroke();

        context.restore();

      }

    }

  }



  function drawFloatTexts() {

    for (const text of floatTexts) {

      const alpha = clamp(text.life / text.maxLife, 0, 1);

      context.save();

      context.globalAlpha = alpha;

      context.fillStyle = text.color;

      context.font = "600 12px Consolas, monospace";

      context.textAlign = "center";

      context.textBaseline = "middle";

      context.shadowColor = "rgba(0, 0, 0, 0.7)";

      context.shadowBlur = 4;

      context.fillText(text.text, text.x, text.y);

      context.restore();

    }

  }



  function drawTowerMarkers() {

    if (G.state !== "playing" || G.end) return;

    const box = {

      left: 92,

      right: view.w - 92,

      top: 158,

      bottom: view.h - 156,

    };

    if (box.right <= box.left || box.bottom <= box.top) return;

    const centerX = (box.left + box.right) / 2;

    const centerY = (box.top + box.bottom) / 2;

    const halfW = (box.right - box.left) / 2;

    const halfH = (box.bottom - box.top) / 2;



    for (const tower of towers) {

      if (!tower.alive) continue;

      const sx = tower.x - camera.x;

      const sy = tower.y - camera.y;

      const onScreen = sx > 40 && sx < view.w - 40 && sy > 130 && sy < view.h - 120;



      if (onScreen) {

        context.save();

        context.globalAlpha = 0.8;

        context.fillStyle = "rgba(242, 242, 242, 0.28)";

        context.fillRect(sx - 1, sy - tower.radius - 56, 2, 11);

        context.fillStyle = "#9dffe8";

        context.font = "600 9px Consolas, monospace";

        context.textAlign = "center";

        context.fillText(`${tower.id}`, sx, sy - tower.radius - 63);

        context.restore();

        continue;

      }



      const dx = sx - view.w / 2;

      const dy = sy - view.h / 2;

      const scale = Math.min(

        halfW / Math.max(1, Math.abs(dx)),

        halfH / Math.max(1, Math.abs(dy))

      );

      const mx = centerX + dx * scale;

      const my = centerY + dy * scale;

      const angle = Math.atan2(dy, dx);

      const distanceMeters = Math.round(distance(tower.x, tower.y, player.x, player.y) / 10);



      context.save();

      context.translate(mx, my);

      context.strokeStyle = "rgba(242, 242, 242, 0.3)";

      context.lineWidth = 1;

      context.beginPath();

      context.arc(0, 0, 12, 0, TAU);

      context.stroke();

      context.rotate(angle);

      context.fillStyle = "#f2f2f2";

      context.shadowColor = "#f2f2f2";

      context.shadowBlur = 8;

      context.beginPath();

      context.moveTo(12, 0);

      context.lineTo(-3, -6);

      context.lineTo(-1, 0);

      context.lineTo(-3, 6);

      context.closePath();

      context.fill();

      context.restore();



      context.save();

      context.fillStyle = "rgba(223, 250, 243, 0.88)";

      context.font = "600 9px Consolas, monospace";

      context.textAlign = "center";

      context.textBaseline = "middle";

      context.fillText(`${tower.id}  ${distanceMeters}m`, mx, my + 24);

      context.restore();

    }

  }



  function drawCrosshair() {

    if (!player || G.state !== "playing" || G.end || !mouse.inside) return;

    const x = mouse.x;
    const y = mouse.y;

    const def = getWeaponDef();

    const state = getWeaponState();



    let spread = 8 + def.spread * 90 + player.recoilVisual * 8;

    if (player.moving) spread += 2.4;

    if (player.weapon === "shotgun") spread += 3.5;

    if (state.mag <= 0) spread += 2;

    const reloading = player.reloadTimer > 0;

    const color = state.mag <= 0 ? "#ff6b55" : reloading ? "#ffb45e" : "#ffffff";



    context.save();

    context.strokeStyle = color;

    context.fillStyle = color;

    context.lineWidth = 1.5;

    context.shadowColor = color;

    context.shadowBlur = 7;

    context.globalAlpha = 0.92;



    const tick = 7;

    for (let i = 0; i < 4; i += 1) {

      const angle = (Math.PI / 2) * i;

      const dx = Math.cos(angle);

      const dy = Math.sin(angle);

      context.beginPath();

      context.moveTo(x + dx * spread, y + dy * spread);

      context.lineTo(x + dx * (spread + tick), y + dy * (spread + tick));

      context.stroke();

    }

    context.beginPath();

    context.arc(x, y, 1.35, 0, TAU);

    context.fill();



    if (reloading) {

      const progress = 1 - player.reloadTimer / player.reloadTotal;

      context.strokeStyle = "rgba(255, 180, 94, 0.85)";

      context.lineWidth = 2;

      context.beginPath();

      context.arc(x, y, 20, -Math.PI / 2, -Math.PI / 2 + TAU * progress);

      context.stroke();

    }



    if (G.hitMarker > 0) {

      context.globalAlpha = clamp(G.hitMarker / 0.14, 0, 1);

      context.strokeStyle = "#fff8e8";

      context.lineWidth = 2;

      for (let i = 0; i < 4; i += 1) {

        const angle = Math.PI / 4 + (Math.PI / 2) * i;

        const inner = 6;

        const outer = 12;

        context.beginPath();

        context.moveTo(x + Math.cos(angle) * inner, y + Math.sin(angle) * inner);

        context.lineTo(x + Math.cos(angle) * outer, y + Math.sin(angle) * outer);

        context.stroke();

      }

    }

    context.restore();

  }



  function getArenaView() {

    const scale = Math.min(view.w / ARENA.w, view.h / ARENA.h);

    return {

      scale,

      ox: (view.w - ARENA.w * scale) / 2,

      oy: (view.h - ARENA.h * scale) / 2,

    };

  }



  function drawArenaFloorFx(time) {

    for (let i = 0; i < 2; i += 1) {

      const player = arenaPlayers[i];

      if (!player) continue;

      const pulse = 0.5 + Math.sin(time * 2.2 + i * Math.PI) * 0.5;

      const glow = context.createRadialGradient(player.spawnX, player.spawnY, 8, player.spawnX, player.spawnY, 82);

      glow.addColorStop(0, hexToRgba(player.def.color, 0.1 + pulse * 0.05));

      glow.addColorStop(1, hexToRgba(player.def.color, 0));

      context.fillStyle = glow;

      context.beginPath();

      context.arc(player.spawnX, player.spawnY, 82, 0, TAU);

      context.fill();

    }

  }



  function drawPowerupGlyph(ctx, type, color) {

    ctx.save();

    ctx.fillStyle = color;

    ctx.strokeStyle = color;

    ctx.lineCap = "round";

    ctx.lineJoin = "round";

    if (type === "bigcanon") {

      // Heavy shell.

      ctx.beginPath();

      ctx.moveTo(0, -11);

      ctx.quadraticCurveTo(7.5, -4, 7.5, 3);

      ctx.lineTo(7.5, 7);

      ctx.lineTo(-7.5, 7);

      ctx.lineTo(-7.5, 3);

      ctx.quadraticCurveTo(-7.5, -4, 0, -11);

      ctx.closePath();

      ctx.fill();

      ctx.fillStyle = "rgba(0, 0, 0, 0.4)";

      ctx.fillRect(-7.5, 2.2, 15, 2.2);

    } else if (type === "extralife") {

      // Heart.

      ctx.beginPath();

      ctx.moveTo(0, 9.5);

      ctx.bezierCurveTo(-13, 0.5, -9.5, -10.5, 0, -3.5);

      ctx.bezierCurveTo(9.5, -10.5, 13, 0.5, 0, 9.5);

      ctx.closePath();

      ctx.fill();

    } else if (type === "moreguns") {

      // Three fanned barrels.

      for (const angle of [-0.52, 0, 0.52]) {

        ctx.save();

        ctx.rotate(angle);

        roundRectPath(ctx, -2.3, -9, 4.6, 17, 2);

        ctx.fill();

        ctx.beginPath();

        ctx.arc(0, -9, 2.8, 0, TAU);

        ctx.fill();

        ctx.restore();

      }

    } else if (type === "laser") {

      ctx.lineWidth = 3.4;

      ctx.beginPath();

      ctx.moveTo(-8.5, 8.5);

      ctx.lineTo(8.5, -8.5);

      ctx.stroke();

      ctx.lineWidth = 2.4;

      ctx.beginPath();

      ctx.moveTo(-9.5, -2.5);

      ctx.lineTo(-2.5, -2.5);

      ctx.moveTo(2.5, 2.5);

      ctx.lineTo(9.5, 2.5);

      ctx.stroke();

      ctx.beginPath();

      ctx.arc(8.5, -8.5, 2.5, 0, TAU);

      ctx.fill();

      ctx.beginPath();

      ctx.arc(-8.5, 8.5, 2.5, 0, TAU);

      ctx.fill();

    } else if (type === "speed") {

      // Double chevron.

      ctx.lineWidth = 3.4;

      for (const ox of [-6.5, 3]) {

        ctx.beginPath();

        ctx.moveTo(ox, -7.5);

        ctx.lineTo(ox + 6.5, 0);

        ctx.lineTo(ox, 7.5);

        ctx.stroke();

      }

    } else if (type === "shield") {

      ctx.beginPath();

      ctx.moveTo(0, -11.5);

      ctx.lineTo(9, -7.5);

      ctx.lineTo(9, 1);

      ctx.quadraticCurveTo(8.5, 8, 0, 11.5);

      ctx.quadraticCurveTo(-8.5, 8, -9, 1);

      ctx.lineTo(-9, -7.5);

      ctx.closePath();

      ctx.fill();

      ctx.fillStyle = "rgba(0, 0, 0, 0.38)";

      ctx.beginPath();

      ctx.moveTo(0, -7.2);

      ctx.lineTo(5.4, -5);

      ctx.lineTo(5.4, 0.4);

      ctx.quadraticCurveTo(5, 5, 0, 7.6);

      ctx.quadraticCurveTo(-5, 5, -5.4, 0.4);

      ctx.lineTo(-5.4, -5);

      ctx.closePath();

      ctx.fill();

    }

    ctx.restore();

  }



  function drawMiniHeart(ctx, x, y, size, color) {

    ctx.save();

    ctx.translate(x, y);

    ctx.fillStyle = color;

    ctx.shadowColor = color;

    ctx.shadowBlur = 6;

    ctx.beginPath();

    ctx.moveTo(0, size);

    ctx.bezierCurveTo(-size * 1.4, 0, -size, -size * 1.25, 0, -size * 0.35);

    ctx.bezierCurveTo(size, -size * 1.25, size * 1.4, 0, 0, size);

    ctx.closePath();

    ctx.fill();

    ctx.restore();

  }



  function drawArenaPickups(time) {

    for (const pickup of arenaPickups) {

      const def = pickup.def;

      const ttlFrac = clamp(pickup.ttl / ARENA_POWERUP_TTL, 0, 1);

      const blink = pickup.ttl < 3.2 ? (Math.sin(time * 16 + pickup.phase) > 0 ? 1 : 0.35) : 1;

      const ageFrac = clamp(pickup.age / 0.32, 0, 1);

      const appear = 1 - Math.pow(1 - ageFrac, 3);

      const bob = Math.sin(time * 2.6 + pickup.phase) * 3.2;

      const pulse = 0.5 + Math.sin(time * 4 + pickup.phase) * 0.5;



      context.save();

      context.globalAlpha = blink * appear;

      context.translate(pickup.x, pickup.y);



      // Ground shadow and glow pool.

      context.fillStyle = "rgba(0, 0, 0, 0.42)";

      context.beginPath();

      context.ellipse(0, 14, 22, 10, 0, 0, TAU);

      context.fill();



      const glow = context.createRadialGradient(0, 0, 4, 0, 0, 58);

      glow.addColorStop(0, hexToRgba(def.color, 0.24 + pulse * 0.1));

      glow.addColorStop(1, hexToRgba(def.color, 0));

      context.fillStyle = glow;

      context.beginPath();

      context.arc(0, 0, 58, 0, TAU);

      context.fill();



      // Time-left ring on the floor.

      context.strokeStyle = "rgba(0, 0, 0, 0.45)";

      context.lineWidth = 3.5;

      context.beginPath();

      context.arc(0, 14, 30, 0, TAU);

      context.stroke();

      context.strokeStyle = hexToRgba(def.color, 0.85);

      context.lineWidth = 2.5;

      context.beginPath();

      context.arc(0, 14, 30, -Math.PI / 2, -Math.PI / 2 + TAU * ttlFrac);

      context.stroke();



      context.translate(0, bob);



      // Diamond crate frame.

      context.save();

      context.rotate(Math.PI / 4 + Math.sin(time * 1.6 + pickup.phase) * 0.08);

      const size = 21 * (0.6 + 0.4 * appear);

      roundRectPath(context, -size, -size, size * 2, size * 2, 7);

      const plate = context.createLinearGradient(-size, -size, size, size);

      plate.addColorStop(0, "#172326");

      plate.addColorStop(1, "#080d0f");

      context.fillStyle = plate;

      context.shadowColor = def.color;

      context.shadowBlur = 14 + pulse * 10;

      context.fill();

      context.shadowBlur = 0;

      context.strokeStyle = def.color;

      context.lineWidth = 2.2;

      context.stroke();

      roundRectPath(context, -size + 5, -size + 5, (size - 5) * 2, (size - 5) * 2, 4);

      context.strokeStyle = hexToRgba(def.color, 0.35);

      context.lineWidth = 1;

      context.stroke();

      context.restore();



      // Icon (kept upright).

      drawPowerupGlyph(context, pickup.type, def.color);



      context.restore();



      // Upright label plate beneath the crate.

      context.save();

      context.globalAlpha = appear * (pickup.ttl < 1.2 ? 0.45 + 0.55 * Math.abs(Math.sin(time * 14)) : 1);

      context.font = "700 12px Bahnschrift, Arial Narrow, sans-serif";

      context.textAlign = "center";

      context.textBaseline = "middle";

      const label = def.label;

      const textWidth = context.measureText(label).width;

      const labelY = pickup.y + 48 - bob * 0.4;

      roundRectPath(context, pickup.x - textWidth / 2 - 8, labelY - 9, textWidth + 16, 18, 4);

      context.fillStyle = "rgba(5, 10, 12, 0.82)";

      context.fill();

      context.strokeStyle = hexToRgba(def.color, 0.55);

      context.lineWidth = 1;

      context.stroke();

      context.fillStyle = def.color;

      context.shadowColor = "rgba(0, 0, 0, 0.8)";

      context.shadowBlur = 4;

      context.fillText(label, pickup.x, labelY + 0.5);

      context.restore();

    }

  }



  function drawArenaLasers(time) {

    for (const player of arenaPlayers) {

      const beam = player.laserBeam;

      if (!beam) continue;

      const col = ARENA_POWERUPS.laser.color;

      const alpha = clamp(beam.life / beam.maxLife, 0, 1);

      const flicker = 0.85 + Math.sin(time * 70 + player.id) * 0.15;

      context.save();

      context.globalCompositeOperation = "lighter";

      context.lineCap = "round";

      context.strokeStyle = col;

      context.shadowColor = col;

      context.shadowBlur = 24;

      context.globalAlpha = alpha * 0.42 * flicker;

      context.lineWidth = 18;

      context.beginPath();

      context.moveTo(beam.x1, beam.y1);

      context.lineTo(beam.x2, beam.y2);

      context.stroke();

      context.globalAlpha = alpha * 0.9;

      context.lineWidth = 7;

      context.beginPath();

      context.moveTo(beam.x1, beam.y1);

      context.lineTo(beam.x2, beam.y2);

      context.stroke();

      context.shadowBlur = 0;

      context.globalAlpha = alpha;

      context.strokeStyle = "#fff0fc";

      context.lineWidth = 2.6;

      context.beginPath();

      context.moveTo(beam.x1, beam.y1);

      context.lineTo(beam.x2, beam.y2);

      context.stroke();

      // Impact flare.

      context.fillStyle = "#ffffff";

      context.shadowColor = col;

      context.shadowBlur = 18;

      context.beginPath();

      context.arc(beam.x2, beam.y2, 4 + alpha * 2.5, 0, TAU);

      context.fill();

      context.restore();

    }

  }



  function drawArenaBullets() {

    for (const bullet of arenaBullets) {

      if (bullet.dead) continue;

      const big = Boolean(bullet.big);

      const trail = big ? 0.05 : 0.024;

      context.save();

      context.strokeStyle = bullet.color;

      context.shadowColor = bullet.color;

      context.shadowBlur = big ? 20 : 13;

      context.lineWidth = big ? 6 : 3.2;

      context.lineCap = "round";

      context.beginPath();

      context.moveTo(bullet.x - bullet.vx * trail, bullet.y - bullet.vy * trail);

      context.lineTo(bullet.x, bullet.y);

      context.stroke();

      context.shadowBlur = 0;

      context.fillStyle = big ? bullet.color : "#fffdf5";

      context.beginPath();

      context.arc(bullet.x, bullet.y, big ? bullet.radius * 0.64 : 2.1, 0, TAU);

      context.fill();

      if (big) {

        context.fillStyle = "#fff6e8";

        context.beginPath();

        context.arc(bullet.x, bullet.y, bullet.radius * 0.28, 0, TAU);

        context.fill();

      }

      context.restore();

    }

  }



  function drawArenaRespawn(player, time) {

    const def = player.def;

    const remaining = Math.max(0, player.respawnTimer);

    const progress = clamp(1 - remaining / 1.6, 0, 1);

    const pulse = 0.5 + Math.sin(time * 9 + player.id) * 0.5;



    context.save();

    context.translate(player.spawnX, player.spawnY);



    context.globalAlpha = 0.32 + pulse * 0.3;

    context.strokeStyle = def.color;

    context.lineWidth = 2;

    context.setLineDash([7, 8]);

    context.beginPath();

    context.arc(0, 0, 30 + pulse * 5, time * 1.4, time * 1.4 + TAU);

    context.stroke();

    context.setLineDash([]);



    context.globalAlpha = 1;

    context.lineWidth = 4;

    context.strokeStyle = "rgba(0, 0, 0, 0.5)";

    context.beginPath();

    context.arc(0, 0, 42, 0, TAU);

    context.stroke();

    context.strokeStyle = def.color;

    context.shadowColor = def.color;

    context.shadowBlur = 10;

    context.beginPath();

    context.arc(0, 0, 42, -Math.PI / 2, -Math.PI / 2 + TAU * progress);

    context.stroke();

    context.shadowBlur = 0;



    context.save();

    context.rotate(player.spawnAngle);

    context.globalAlpha = 0.24 + pulse * 0.12;

    context.fillStyle = def.dark;

    context.strokeStyle = def.color;

    context.lineWidth = 1.5;

    context.beginPath();

    context.moveTo(-21, -13);

    context.lineTo(12, -14);

    context.lineTo(22, -8);

    context.lineTo(22, 8);

    context.lineTo(12, 14);

    context.lineTo(-21, 13);

    context.closePath();

    context.fill();

    context.stroke();

    context.fillStyle = def.mid;

    context.fillRect(6, -3.5, 38, 7);

    context.restore();



    context.globalAlpha = 1;

    context.fillStyle = def.bright;

    context.font = "700 11px Consolas, monospace";

    context.textAlign = "center";

    context.textBaseline = "middle";

    context.shadowColor = "rgba(0, 0, 0, 0.8)";

    context.shadowBlur = 5;

    context.fillText(`${def.short} REBOOT ${remaining.toFixed(1)}S`, 0, -62);

    context.restore();

  }



  function drawArenaPlayer(player, time) {

    if (!player.alive) {

      drawArenaRespawn(player, time);

      return;

    }



    const def = player.def;

    const r = player.radius;

    const bob = player.moving ? Math.sin(player.walkPhase * 2) * 0.7 : Math.sin(time * 2 + player.id * 2) * 0.45;

    const shieldPulse = 0.5 + Math.sin(time * 16 + player.id) * 0.5;

    const movingOffset = ((player.walkPhase * 6) % 8 + 8) % 8;



    context.save();

    context.translate(player.x, player.y + bob);



    // Ground shadow and hover marker.

    context.fillStyle = "rgba(0, 0, 0, 0.46)";

    context.beginPath();

    context.ellipse(4, 10, r + 10, r * 0.62, 0, 0, TAU);

    context.fill();

    context.strokeStyle = hexToRgba(def.color, 0.15);

    context.lineWidth = 1;

    context.beginPath();

    context.arc(0, 0, r + 10, 0, TAU);

    context.stroke();



    if (player.invulnerable > 0) {

      context.save();

      context.strokeStyle = hexToRgba(def.color, 0.28 + shieldPulse * 0.34);

      context.lineWidth = 2;

      context.setLineDash([9, 7]);

      context.beginPath();

      context.arc(0, 0, r + 13 + shieldPulse * 1.2, time * 2.4, time * 2.4 + TAU);

      context.stroke();

      context.restore();

    }



    if (player.shieldTimer > 0) {

      const shieldColor = ARENA_POWERUPS.shield.color;

      const bubble = 0.5 + Math.sin(time * 5 + player.id) * 0.5;

      context.save();

      const fill = context.createRadialGradient(0, 0, r * 0.5, 0, 0, r + 17);

      fill.addColorStop(0, hexToRgba(shieldColor, 0.02));

      fill.addColorStop(0.75, hexToRgba(shieldColor, 0.1 + bubble * 0.06));

      fill.addColorStop(1, hexToRgba(shieldColor, 0.3 + bubble * 0.12));

      context.fillStyle = fill;

      context.beginPath();

      context.arc(0, 0, r + 17, 0, TAU);

      context.fill();

      context.strokeStyle = hexToRgba(shieldColor, 0.62 + bubble * 0.3);

      context.lineWidth = 2;

      context.shadowColor = shieldColor;

      context.shadowBlur = 10;

      context.beginPath();

      context.arc(0, 0, r + 17, 0, TAU);

      context.stroke();

      context.shadowBlur = 0;

      context.setLineDash([10, 8]);

      context.lineWidth = 1.4;

      context.strokeStyle = hexToRgba(shieldColor, 0.5);

      context.beginPath();

      context.arc(0, 0, r + 21, -time * 1.2, -time * 1.2 + TAU);

      context.stroke();

      context.restore();

    }



    context.save();

    context.rotate(player.angle);



    if (player.speedTimer > 0) {

      // Speed streaks trailing behind the gun.

      const streakColor = ARENA_POWERUPS.speed.color;

      const flick = 0.55 + Math.sin(time * 22 + player.id) * 0.3;

      context.save();

      context.strokeStyle = hexToRgba(streakColor, flick);

      context.lineWidth = 2.6;

      context.lineCap = "round";

      context.lineJoin = "round";

      context.shadowColor = streakColor;

      context.shadowBlur = 8;

      for (let i = 0; i < 2; i += 1) {

        const tx = -r * 1.42 - i * 9 - (1 - flick) * 6;

        context.beginPath();

        context.moveTo(tx - 6, -8);

        context.lineTo(tx + 1, 0);

        context.lineTo(tx - 6, 8);

        context.stroke();

      }

      context.restore();

    }



    // Twin tank treads with moving links.

    const trackW = r * 2.14;

    const trackH = 9;

    const trackTop = -r * 0.92;

    const trackBottom = r * 0.92 - trackH;

    for (const trackY of [trackTop, trackBottom]) {

      roundRectPath(context, -trackW / 2, trackY, trackW, trackH, 4);

      context.fillStyle = "#070c0e";

      context.fill();

      context.strokeStyle = "rgba(150, 185, 175, 0.2)";

      context.lineWidth = 1;

      context.stroke();



      context.save();

      roundRectPath(context, -trackW / 2 + 1, trackY + 1, trackW - 2, trackH - 2, 3);

      context.clip();

      context.strokeStyle = hexToRgba(def.mid, 0.75);

      context.lineWidth = 1.5;

      for (let i = -1; i < 7; i += 1) {

        const linkX = -trackW / 2 + i * 8 + movingOffset;

        context.beginPath();

        context.moveTo(linkX, trackY + 1);

        context.lineTo(linkX + 2, trackY + trackH - 1);

        context.stroke();

      }

      context.restore();

    }



    // Armoured gun chassis.

    const hull = context.createLinearGradient(-r, -r, r, r);

    hull.addColorStop(0, def.dark);

    hull.addColorStop(0.5, "#10191b");

    hull.addColorStop(1, "#080d0f");

    context.fillStyle = hull;

    context.beginPath();

    context.moveTo(-r * 1.02, -r * 0.68);

    context.lineTo(r * 0.5, -r * 0.72);

    context.lineTo(r * 1.03, -r * 0.45);

    context.lineTo(r * 1.03, r * 0.45);

    context.lineTo(r * 0.5, r * 0.72);

    context.lineTo(-r * 1.02, r * 0.68);

    context.closePath();

    context.fill();

    context.strokeStyle = def.color;

    context.lineWidth = 1.7;

    context.stroke();



    // Rear vents and armour plate.

    context.fillStyle = def.mid;

    context.fillRect(-r * 0.94, -r * 0.4, 3, r * 0.24);

    context.fillRect(-r * 0.94, r * 0.16, 3, r * 0.24);

    roundRectPath(context, -r * 0.68, -r * 0.42, r * 1.28, r * 0.84, 5);

    context.fillStyle = "rgba(0, 0, 0, 0.28)";

    context.fill();

    context.strokeStyle = hexToRgba(def.color, 0.36);

    context.lineWidth = 1;

    context.stroke();



    // Corner marker lights.

    context.fillStyle = def.bright;

    context.shadowColor = def.color;

    context.shadowBlur = 6;

    context.beginPath();

    context.arc(r * 0.68, -r * 0.58, 1.8, 0, TAU);

    context.arc(r * 0.68, r * 0.58, 1.8, 0, TAU);

    context.fill();

    context.shadowBlur = 0;



    // Turret ring.

    const turret = context.createRadialGradient(-4, -5, 2, 0, 0, r * 0.64);

    turret.addColorStop(0, def.mid);

    turret.addColorStop(0.55, "#162326");

    turret.addColorStop(1, "#080e10");

    context.fillStyle = turret;

    context.beginPath();

    context.arc(0, 0, r * 0.62, 0, TAU);

    context.fill();

    context.strokeStyle = def.color;

    context.lineWidth = 2;

    context.stroke();

    context.fillStyle = "#091012";

    context.beginPath();

    context.arc(0, 0, r * 0.4, 0, TAU);

    context.fill();

    context.fillStyle = def.bright;

    context.shadowColor = def.color;

    context.shadowBlur = 9;

    context.beginPath();

    context.arc(0, 0, 2.5, 0, TAU);

    context.fill();

    context.shadowBlur = 0;



    // Weapon assembly with recoil kick; the silhouette reflects the active power-up.

    const mode = player.weaponMode;

    const recoil = player.recoil * (mode === "bigcanon" ? 9 : 5);

    let muzzleTipX = 0;



    if (mode === "bigcanon") {

      const barrelStart = r * 0.3 - recoil;

      const barrelLength = r * 2.02;

      context.fillStyle = "#070b0d";

      roundRectPath(context, barrelStart, -10, barrelLength, 20, 3);

      context.fill();

      context.fillStyle = "#55635f";

      roundRectPath(context, barrelStart + 4, -6.5, barrelLength - 8, 13, 2);

      context.fill();

      roundRectPath(context, barrelStart + barrelLength - 12, -12.5, 14, 25, 3);

      context.fillStyle = "#070b0d";

      context.fill();

      context.fillStyle = ARENA_POWERUPS.bigcanon.color;

      context.fillRect(barrelStart + barrelLength - 9, -11, 4, 22);

      context.fillRect(barrelStart + barrelLength - 2, -11, 4, 22);

      context.fillStyle = "rgba(255, 255, 255, 0.25)";

      context.fillRect(barrelStart + 7, -6.5, barrelLength - 23, 1.6);

      context.strokeStyle = hexToRgba(ARENA_POWERUPS.bigcanon.color, 0.85);

      context.lineWidth = 2;

      context.beginPath();

      context.arc(0, 0, r * 0.52, 0, TAU);

      context.stroke();

      muzzleTipX = barrelStart + barrelLength + 4;

    } else if (mode === "moreguns") {

      const barrelStart = r * 0.3 - recoil;

      const barrelLength = r * 1.52;

      for (const offset of [-0.34, 0, 0.34]) {

        context.save();

        context.rotate(offset);

        context.fillStyle = "#070b0d";

        context.fillRect(barrelStart, -4.6, barrelLength, 9.2);

        context.fillStyle = "#4f5f5c";

        context.fillRect(barrelStart + 3, -2.6, barrelLength - 6, 5.2);

        context.fillStyle = ARENA_POWERUPS.moreguns.color;

        context.fillRect(barrelStart + barrelLength - 5, -3.4, 5, 6.8);

        context.restore();

      }

      muzzleTipX = barrelStart + barrelLength + 3;

    } else if (mode === "laser") {

      const lc = ARENA_POWERUPS.laser.color;

      const barrelStart = r * 0.3 - recoil;

      const barrelLength = r * 1.72;

      context.fillStyle = "#070b0d";

      roundRectPath(context, barrelStart, -5.5, barrelLength, 11, 3);

      context.fill();

      context.fillStyle = "#2d3a3c";

      context.fillRect(barrelStart + 3, -3, barrelLength - 8, 6);

      context.fillStyle = "#070b0d";

      context.fillRect(barrelStart + barrelLength - 4, -8.5, 10, 3.4);

      context.fillRect(barrelStart + barrelLength - 4, 5.1, 10, 3.4);

      const excite = player.laserBeam ? 1 : 0.55 + Math.sin(time * 10 + player.id) * 0.25;

      context.fillStyle = lc;

      context.shadowColor = lc;

      context.shadowBlur = 12;

      context.beginPath();

      context.arc(barrelStart + barrelLength + 2, 0, 3.2 + excite * 1.8, 0, TAU);

      context.fill();

      context.shadowBlur = 0;

      context.strokeStyle = hexToRgba(lc, 0.85);

      context.lineWidth = 1.6;

      context.beginPath();

      context.moveTo(barrelStart + 4, 0);

      context.lineTo(barrelStart + barrelLength - 6, 0);

      context.stroke();

    } else {

      const barrelStart = r * 0.34 - recoil;

      const barrelLength = r * 1.82;

      context.fillStyle = "#070b0d";

      context.fillRect(barrelStart, -6.5, barrelLength, 13);

      context.fillStyle = "#4f5f5c";

      context.fillRect(barrelStart + 3, -3.7, barrelLength - 6, 7.4);

      context.fillStyle = def.color;

      context.fillRect(barrelStart + barrelLength - 5, -4.8, 5, 9.6);

      context.fillStyle = "rgba(255, 255, 255, 0.28)";

      context.fillRect(barrelStart + 5, -3.7, barrelLength - 12, 1.2);

      muzzleTipX = barrelStart + barrelLength + 3;

    }



    if (player.muzzle > 0 && mode !== "laser") {

      if (mode === "bigcanon") {

        context.save();

        context.translate(muzzleTipX, 0);

        context.globalAlpha = clamp(player.muzzle / 0.09, 0, 1);

        context.fillStyle = "#fff1d6";

        context.shadowColor = ARENA_POWERUPS.bigcanon.color;

        context.shadowBlur = 26;

        context.beginPath();

        context.moveTo(0, 0);

        context.lineTo(34, -15);

        context.lineTo(22, 0);

        context.lineTo(34, 15);

        context.closePath();

        context.fill();

        context.beginPath();

        context.arc(6, 0, 8, 0, TAU);

        context.fill();

        context.restore();

      } else {

        context.save();

        context.translate(muzzleTipX, 0);

        context.rotate(rand(-0.25, 0.25));

        context.globalAlpha = clamp(player.muzzle / 0.06, 0, 1);

        context.fillStyle = "#fff4c7";

        context.shadowColor = mode === "moreguns" ? ARENA_POWERUPS.moreguns.color : def.color;

        context.shadowBlur = 16;

        context.beginPath();

        context.moveTo(0, 0);

        context.lineTo(19, -7);

        context.lineTo(13, 0);

        context.lineTo(19, 7);

        context.closePath();

        context.fill();

        context.restore();

      }

    }



    context.restore();



    if (player.hurtFlash > 0.25) {

      context.fillStyle = `rgba(255, 255, 255, ${clamp((player.hurtFlash - 0.25) * 0.8, 0, 0.46)})`;

      context.beginPath();

      context.arc(0, 0, r + 2, 0, TAU);

      context.fill();

    }



    // Floating health bar and player tag.

    const barWidth = r * 2.4;

    const barY = -r - 18;

    context.fillStyle = "rgba(0, 0, 0, 0.62)";

    context.fillRect(-barWidth / 2, barY, barWidth, 4);

    context.fillStyle = player.hp > player.maxHp * 0.35 ? def.color : "#ff5b55";

    context.shadowColor = context.fillStyle;

    context.shadowBlur = 6;

    context.fillRect(-barWidth / 2, barY, barWidth * clamp(player.hp / player.maxHp, 0, 1), 4);

    context.shadowBlur = 0;

    context.fillStyle = def.bright;

    context.font = "700 10px Consolas, monospace";

    context.textAlign = "center";

    context.textBaseline = "middle";

    context.shadowColor = "rgba(0, 0, 0, 0.85)";

    context.shadowBlur = 4;

    context.fillText(def.short, 0, barY - 9);

    context.shadowBlur = 0;

    // Extra-life tokens, shown as small hearts to the left of the health bar.

    for (let i = 0; i < player.extraLives; i += 1) {

      drawMiniHeart(context, -barWidth / 2 - 8 - i * 10, barY + 1, 4.2, ARENA_POWERUPS.extralife.color);

    }

    context.restore();

  }



  function drawArenaOverlay(time) {

    if (!arena || arena.countdown <= 0) return;

    const remaining = arena.countdown;

    const number = Math.ceil(remaining);

    const fraction = remaining - Math.floor(remaining);

    const alpha = clamp(fraction * 2.4, 0.2, 1);

    const scale = 0.9 + fraction * 0.16;



    context.save();

    context.translate(ARENA.w / 2, ARENA.h / 2);



    context.fillStyle = "rgba(4, 9, 11, 0.56)";

    context.beginPath();

    context.arc(0, 0, 92, 0, TAU);

    context.fill();



    context.globalAlpha = alpha;

    context.save();

    context.scale(scale, scale);

    context.fillStyle = "#f2f2f2";

    context.shadowColor = "#f2f2f2";

    context.shadowBlur = 28;

    context.font = "800 150px Bahnschrift, Arial Narrow, sans-serif";

    context.textAlign = "center";

    context.textBaseline = "middle";

    context.fillText(String(number), 0, 8);

    context.restore();



    context.globalAlpha = 1;

    context.shadowBlur = 0;

    context.fillStyle = "rgba(240, 250, 247, 0.9)";

    context.font = "700 17px Bahnschrift, Arial Narrow, sans-serif";

    context.textAlign = "center";

    context.textBaseline = "middle";

    context.fillText("GET READY", 0, 120);

    context.fillStyle = "rgba(141, 163, 157, 0.92)";

    context.font = "600 11px Consolas, monospace";

    context.fillText("P1  W A S D + SPACE OR F     //     P2  ARROWS + ENTER OR /", 0, 146);

    context.restore();

  }



  function renderArena(time) {

    context.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    context.fillStyle = "#05090b";

    context.fillRect(0, 0, view.w, view.h);



    const arenaView = getArenaView();

    const shakeX = camera.shakeX * arenaView.scale;

    const shakeY = camera.shakeY * arenaView.scale;



    context.save();

    context.translate(arenaView.ox + shakeX, arenaView.oy + shakeY);

    context.scale(arenaView.scale, arenaView.scale);



    context.drawImage(arenaBackground, 0, 0);

    drawArenaFloorFx(time);

    for (const decal of decals) {

      context.fillStyle = decal.color;

      context.beginPath();

      context.ellipse(decal.x, decal.y, decal.radius, decal.radius * 0.55, 0, 0, TAU);

      context.fill();

    }

    for (const wall of arenaWalls) drawWall(wall);

    drawArenaPickups(time);

    drawArenaBullets();

    for (const player of arenaPlayers) {

      if (!player.alive) drawArenaRespawn(player, time);

    }

    for (const player of arenaPlayers) {

      if (player.alive) drawArenaPlayer(player, time);

    }

    drawArenaLasers(time);

    drawParticles(time);

    drawFloatTexts();

    drawArenaOverlay(time);



    context.restore();

  }



  function drawRegionalTerrain(region, time, full=false) {
    const r = region, c = CENTRAL_REGION;
    context.save();
    context.beginPath(); if(r===c) window.AssaultTerrain.shieldPath(context,r.x,r.y,r.w,r.h); else context.rect(r.x,r.y,r.w,r.h); context.clip();
    // Cut the central area out of each outer region.
    if (r !== c && !full) {
      context.beginPath(); context.rect(0, 0, WORLD.w, WORLD.h);
      window.AssaultTerrain.shieldPath(context,c.x,c.y,c.w,c.h); context.clip("evenodd");
    }
    const fills = { F: "rgba(116,38,19,.27)", S: "rgba(139,183,211,.23)",
      D: "rgba(148,105,46,.24)", M: "rgba(90,83,112,.22)", C: "rgba(113,29,39,.12)" };
    context.fillStyle = fills[r.pattern]; context.fillRect(r.x, r.y, r.w, r.h);
    const step = 100;
    const left = Math.max(Math.floor(r.x / step) * step, Math.floor(camera.x / step) * step);
    const top = Math.max(Math.floor(r.y / step) * step, Math.floor(camera.y / step) * step);
    const right = Math.min(r.x + r.w, camera.x + view.w + step);
    const bottom = Math.min(r.y + r.h, camera.y + view.h + step);
    for (let x = left; x < right; x += step) for (let y = top; y < bottom; y += step) {
      const seed = Math.abs(Math.floor(x / step) * 73 + Math.floor(y / step) * 137);
      const px = x + 15 + seed % 55, py = y + 15 + (seed * 7) % 55;
      context.beginPath(); context.lineWidth = 1.6;
      if (r.pattern === "F") {
        context.strokeStyle = "rgba(255,112,55,.54)";
        context.moveTo(px-18,py+12); context.lineTo(px-5,py-3); context.lineTo(px+1,py+1); context.lineTo(px+13,py-15);
        context.moveTo(px-5,py-3); context.lineTo(px-12,py-16);
        context.stroke();
        context.fillStyle = "rgba(255,132,59,.65)";
        context.fillRect(px+8, py-12 + Math.sin(time*2+seed)*3, 3, 3);
      } else if (r.pattern === "S") {
        context.strokeStyle = "rgba(190,229,255,.65)";
        for (let k=0;k<3;k++) {
          const sx=px+(k-1)*18, sy=py+(k%2)*13;
          for (let j=0;j<3;j++) {
            const a=j*Math.PI/3;
            context.moveTo(sx-Math.cos(a)*5,sy-Math.sin(a)*5);
            context.lineTo(sx+Math.cos(a)*5,sy+Math.sin(a)*5);
          }
        }
        context.stroke();
      } else if (r.pattern === "D") {
        context.strokeStyle = "rgba(234,193,119,.52)";
        for (let k=0;k<3;k++) {
          context.moveTo(px-25,py+k*8);
          context.quadraticCurveTo(px,py+k*8-13,px+28,py+k*8);
        }
        context.stroke();
      } else if (r.pattern === "M") {
        context.strokeStyle = "rgba(188,183,209,.5)";
        context.moveTo(px-22,py+12); context.lineTo(px-5,py-15); context.lineTo(px+9,py+2); context.lineTo(px+18,py-9); context.lineTo(px+30,py+12);
        context.moveTo(px-5,py-15); context.lineTo(px-1,py+1); context.lineTo(px+9,py+2);
        context.stroke();
      } else {
        context.strokeStyle = "rgba(255,75,88,.25)";
        context.moveTo(x+8,y+18); context.lineTo(x+18,y+8);
        context.moveTo(x+12,y+25); context.lineTo(x+25,y+12); context.stroke();
      }
    }
    context.strokeStyle = hexToRgba(r.color, .65); context.lineWidth = 3;
    context.setLineDash([14, 12]); if(r===c){context.beginPath();window.AssaultTerrain.shieldPath(context,r.x,r.y,r.w,r.h);context.stroke();} else context.strokeRect(r.x+2,r.y+2,r.w-4,r.h-4);
    context.restore();
  }

  function drawIndustrialFloor(time) {
    const r = CENTRAL_REGION, step = 96;
    context.save(); context.beginPath(); window.AssaultTerrain.shieldPath(context,r.x,r.y,r.w,r.h); context.clip();
    const x0 = Math.max(r.x,Math.floor(camera.x/step)*step);
    const y0 = Math.max(r.y,Math.floor(camera.y/step)*step);
    const x1 = Math.min(r.x+r.w,camera.x+view.w+step);
    const y1 = Math.min(r.y+r.h,camera.y+view.h+step);
    for (let x=x0;x<x1;x+=step) for(let y=y0;y<y1;y+=step) {
      context.fillStyle="rgba(35,42,51,.48)"; context.fillRect(x+2,y+2,step-4,step-4);
      context.strokeStyle="rgba(12,15,20,.8)"; context.lineWidth=2;
      context.strokeRect(x+2,y+2,step-4,step-4);
      context.strokeStyle="rgba(155,170,187,.27)"; context.lineWidth=1;
      context.beginPath(); context.moveTo(x+5,y+step-6);context.lineTo(x+5,y+5);
      context.lineTo(x+step-6,y+5);context.stroke();
      context.fillStyle="rgba(159,173,188,.5)";
      for(const [dx,dy] of [[8,8],[step-9,8],[8,step-9],[step-9,step-9]]) context.fillRect(x+dx,y+dy,2,2);
      const n=Math.abs(Math.floor(x/step)*31+Math.floor(y/step)*17);
      if(n%4===0) {
        context.fillStyle="rgba(12,18,25,.65)";context.fillRect(x+25,y+34,46,24);
        context.strokeStyle="rgba(111,127,142,.55)";context.strokeRect(x+25,y+34,46,24);
        for(let k=0;k<7;k++) context.fillRect(x+29+k*6,y+37,2,18);
      }
      if(n%7===0) {
        const glow=context.createRadialGradient(x+48,y+48,1,x+48,y+48,49);
        glow.addColorStop(0,"rgba(255,40,60,.25)");glow.addColorStop(1,"rgba(255,40,60,0)");
        context.fillStyle=glow;context.fillRect(x,y,step,step);
        context.fillStyle="#ff4050";context.fillRect(x+42,y+46,12,3);
      }
      if(n%5===0) {
        context.strokeStyle="rgba(227,180,87,.38)";context.lineWidth=3;
        for(let k=0;k<4;k++){context.beginPath();context.moveTo(x+22+k*10,y+73);context.lineTo(x+29+k*10,y+65);context.stroke();}
      }
    }
    context.restore();
  }

  function drawSandboxWorld(time) {

    if (G.mode !== "sandbox" || !sandboxRun) return;

    for (const region of SANDBOX_REGIONS) {

      context.save();

      drawRegionalTerrain(region, time);
      context.translate(region.lx, region.ly);

      context.strokeStyle = hexToRgba(region.color, 0.65);

      context.fillStyle = hexToRgba(region.color, 0.13);

      context.lineWidth = 2;

      context.fillRect(-84, -53, 168, 106);

      context.strokeRect(-84, -53, 168, 106);

      if (region.pattern === "F") {

        for (let i = -55; i <= 55; i += 22) context.fillRect(i, -34, 12, 68);

      } else if (region.pattern === "S") {

        for (const r of [16, 29, 42]) { context.beginPath(); context.arc(0, 0, r, 0, TAU); context.stroke(); }

      } else if (region.pattern === "D") {

        for (let x = -50; x <= 50; x += 25) for (const y of [-23, 0, 23]) {

          context.beginPath(); context.arc(x, y, 8, 0, TAU); context.fill(); context.stroke();

        }

      } else {

        for (const r of [18, 28, 38]) context.strokeRect(-r, -r, r * 2, r * 2);

      }

      context.fillStyle = region.color;

      context.font = "700 13px monospace";

      context.textAlign = "center";

      context.fillText(region.landmark.toUpperCase(), 0, 73);

      if (!sandboxRun.terminals?.has(region.name)) {

        context.strokeStyle = "#f2f2f2"; context.strokeRect(95, -10, 20, 20);

        context.fillStyle = "#f2f2f2"; context.font = "700 9px monospace";

        context.fillText("A", 105, 3);

      }

      context.restore();

    }

    drawRegionalTerrain(CENTRAL_REGION, time);
    drawIndustrialFloor(time);

    for (const tower of towers) {

      if (!tower.alive) continue;

      const def = TOWER_VARIANTS[tower.variant] || TOWER_VARIANTS.burst;

      if (tower.phase === "charge") {

        const attack = tower.variant === "boss"
          ? ["fire", "air", "swarm"][(tower.attackCycle || 0) % 3] : tower.variant;
        const radius = towerHazardRadius(attack);
        const progress = clamp(1 - tower.phaseTimer / Math.max(.01, tower.chargeMax || 1), 0, 1);
        if (radius > 0) {
          drawHazardTelegraph({ x: tower.lockX, y: tower.lockY, radius, timer: tower.phaseTimer,
            max: tower.chargeMax || 1, type: attack }, def.color);
        } else if (attack === "swarm") {
          context.save();
          context.strokeStyle = def.color; context.lineWidth = 3; context.setLineDash([8, 6]);
          context.beginPath(); context.arc(tower.x, tower.y, tower.radius + 55, 0, TAU); context.fillStyle = hexToRgba(def.color, .12); context.fill(); context.stroke();
          context.setLineDash([]);
          context.fillStyle = def.color; context.font = "700 12px monospace"; context.textAlign = "center";
          context.fillText("HIVE " + Math.max(0, tower.phaseTimer).toFixed(1) + "s", tower.x, tower.y - tower.radius - 42);
          context.restore();
        } else if (attack === "pulse") {
          context.save();
          context.strokeStyle = def.color; context.lineWidth = 3; context.setLineDash([8, 6]);
          context.beginPath(); context.arc(tower.x, tower.y, tower.radius + 18 + progress * 110, 0, TAU); context.stroke();
          context.setLineDash([]);
          context.fillStyle = def.color; context.font = "700 12px monospace"; context.textAlign = "center";
          context.fillText("PULSE " + Math.max(0, tower.phaseTimer).toFixed(1) + "s", tower.x, tower.y - tower.radius - 42);
          context.restore();
        } else {
          const offsets = attack === "burst" ? [-0.17, 0, 0.17] : [0];
          context.save();
          context.strokeStyle = hexToRgba(def.color, .75); context.lineWidth = attack === "long" ? 3 : 1.5;
          context.setLineDash(attack === "long" ? [12, 6] : [7, 8]);
          for (const off of offsets) {
            const a = tower.lockAngle + off;
            const len = tower.radius + 16 + 620 * progress;
            context.beginPath(); context.moveTo(tower.x + Math.cos(a) * (tower.radius + 16), tower.y + Math.sin(a) * (tower.radius + 16));
            context.lineTo(tower.x + Math.cos(a) * len, tower.y + Math.sin(a) * len); context.stroke();
          }
          context.setLineDash([]);
          context.fillStyle = def.color; context.font = "700 12px monospace"; context.textAlign = "center";
          context.fillText(towerAttackLabel(attack) + " " + Math.max(0, tower.phaseTimer).toFixed(1) + "s", tower.x, tower.y - tower.radius - 42);
          context.restore();
        }

      }

    }

    for (const field of sandboxFireFields) {
      context.save();context.fillStyle="rgba(255,85,28,.24)";context.strokeStyle="#ff7440";
      context.lineWidth=2;context.beginPath();context.arc(field.x,field.y,field.radius,0,TAU);
      context.fill();context.stroke();context.restore();
    }

    for (const hazard of sandboxHazards) drawHazardTelegraph(hazard);

    for (const site of sandboxSites) {

      if (!isVisible(site.x, site.y, site.radius + 30)) continue;

      const colors = { vent: "#ff7546", fog: "#74cfff", vines: "#71e89c", scan: "#d69aff" };

      const color = colors[site.type];

      context.save();

      context.fillStyle = hexToRgba(color, site.type === "fog" ? 0.22 : 0.13);

      context.strokeStyle = hexToRgba(color, 0.75); context.lineWidth = 2;

      context.beginPath(); context.arc(site.x, site.y, site.radius, 0, TAU); context.fill(); context.stroke();

      context.beginPath();

      if (site.type === "vent") {

        for (let k = -2; k <= 2; k++) { context.moveTo(site.x + k * 22 - 10, site.y + 24); context.lineTo(site.x + k * 22 + 10, site.y - 24); }

      } else if (site.type === "fog") {

        for (let k = 0; k < 3; k++) { context.moveTo(site.x - 44, site.y + k * 15 - 15); context.quadraticCurveTo(site.x, site.y + k * 15 - 30, site.x + 44, site.y + k * 15 - 15); }

      } else if (site.type === "vines") {

        for (let k = 0; k < 8; k++) { const a = k * TAU / 8; context.moveTo(site.x, site.y); context.lineTo(site.x + Math.cos(a) * 50, site.y + Math.sin(a) * 50); }

      } else {

        context.arc(site.x, site.y, 20 + ((G.time * 28) % 55), 0, TAU);

      }

      context.stroke();

      context.fillStyle = color; context.font = "700 10px monospace"; context.textAlign = "center";

      context.fillText({ vent: "HEAT VENT", fog: "FOG BANK", vines: "DENSE GROWTH", scan: "SECURITY SCAN" }[site.type], site.x, site.y - site.radius - 8);

      context.restore();

    }

    for (const squad of sandboxDirector.squads.values()) {

      if (squad.deployUntil <= G.time) continue;

      const remaining = squad.deployUntil - G.time;

      context.save(); context.strokeStyle = "#ff925d"; context.fillStyle = "rgba(255,130,80,0.15)";

      context.lineWidth = 3; context.setLineDash([8, 5]);

      context.beginPath(); context.arc(squad.point.x, squad.point.y, 95, 0, TAU); context.fill(); context.stroke();

      context.fillStyle = "#ffb889"; context.font = "700 12px monospace"; context.textAlign = "center";

      context.fillText("DEPLOY " + remaining.toFixed(1) + "s", squad.point.x, squad.point.y - 105);

      context.restore();

    }

    for (const tower of towers) {

      const tx = tower.x + 90, ty = tower.y;

      if (!tower.alive || !isVisible(tx, ty, 40)) continue;

      context.save(); context.strokeStyle = "#f2f2f2"; context.lineWidth = 2;

      context.strokeRect(tx - 10, ty - 10, 20, 20);

      if (distance(player.x, player.y, tx, ty) < 140 && (tower.jamCooldown || 0) <= G.time) {

        context.fillStyle = "#f2f2f2"; context.font = "700 10px monospace"; context.textAlign = "center"; context.fillText("AUTO OVERRIDE", tx, ty - 18);

      }

      context.restore();

    }

    const m = sandboxRun.mission;

    if (m?.type === "escort" && m.started && !m.done) {

      const u = m.unit;

      context.save(); context.translate(u.x, u.y);

      context.fillStyle = "#193c30"; context.strokeStyle = "#8affaa"; context.lineWidth = 2;

      roundRectPath(context, -12, -10, 24, 20, 5); context.fill(); context.stroke();

      context.fillStyle = "#8affaa"; context.fillRect(-5, -3, 10, 4);

      context.fillStyle = "#172522"; context.fillRect(-18, -20, 36, 4);

      context.fillStyle = "#8affaa"; context.fillRect(-18, -20, 36 * u.hp / 100, 4);

      context.font = "700 10px monospace"; context.textAlign = "center"; context.fillText("SURVEY UNIT", 0, -26);

      context.restore();

    }

    const beacons = [

      [m && !m.done && ((m.type === "retrieval" && m.carrying) || (m.type === "escort" && m.started) ? m.destination : m.point),

        m?.type === "defense" ? "DEFEND " + Math.floor(m.progress) + "/12s" :

        m?.type === "escort" && m.started ? "SURVEY EXIT" : m?.type === "retrieval" && m.carrying ? "DELIVER" : "MISSION",

        "#f2f2f2"],

      [m?.type === "escort" && m.started && !m.done && m.destination, "ESCORT EXIT", "#f2f2f2"],

      [sandboxRun.extraction, "EXTRACTION " + (sandboxRun.extracting ? Math.floor(sandboxRun.extractProgress || 0) + "/8s" : "AUTO"), "#ffd66b"]

    ];

    for (const [point, label, color] of beacons) {

      if (!point) continue;

      context.save();

      context.translate(point.x, point.y);

      context.strokeStyle = color;

      context.fillStyle = hexToRgba(color, 0.15);

      context.lineWidth = 3;

      context.beginPath(); context.arc(0, 0, 40 + Math.sin(time * 3) * 3, 0, TAU); context.fill(); context.stroke();

      context.beginPath(); context.moveTo(0, -19); context.lineTo(15, 0); context.lineTo(0, 19); context.lineTo(-15, 0); context.closePath(); context.stroke();

      context.font = "700 12px monospace"; context.textAlign = "center"; context.fillStyle = color;

      context.fillText(label, 0, -52);

      context.restore();

    }

  }



  function drawDeploymentGuidance() {

    if (G.mode !== "sandbox" || G.state !== "playing") return;

    const incoming = [...sandboxDirector.squads.values()].filter(s => s.deployUntil > G.time)

      .sort((a, b) => distance(a.point.x, a.point.y, player.x, player.y) - distance(b.point.x, b.point.y, player.x, player.y))[0];

    if (!incoming) return;

    const x = incoming.point.x - camera.x, y = incoming.point.y - camera.y;

    if (x > 70 && x < view.w - 70 && y > 180 && y < view.h - 100) return;

    const px = clamp(x, 70, view.w - 70), py = clamp(y, 185, view.h - 110);

    context.save(); context.translate(px, py);

    context.fillStyle = "rgba(30,17,12,0.9)"; context.strokeStyle = "#ff986a";

    roundRectPath(context, -58, -13, 116, 26, 4); context.fill(); context.stroke();

    context.fillStyle = "#ffb889"; context.font = "700 10px monospace"; context.textAlign = "center"; context.textBaseline = "middle";

    context.fillText("SQUAD DEPLOYING", 0, 0); context.restore();

  }



  function drawSandboxVisibility() {

    if (!player || !["sandbox","campaign"].includes(G.mode)) return;
    const dune=currentTerrain()?.pattern==="D";
    if(G.mode==="campaign" && !dune) return;
    const blackout = G.mode==="sandbox" && sandboxRun.event === "blackout" && sandboxRun.eventTime > 0;

    const fog = !!siteAt(player.x, player.y, "fog");

    const weather = dune || (G.mode==="sandbox" && sandboxRun.regionEventTime>0 && sandboxRun.currentRegion==="Frostgrave");
    if (!blackout && !fog && !weather) return;

    const x = player.x - camera.x, y = player.y - camera.y;

    const shade = context.createRadialGradient(x, y, 130, x, y, 440);

    shade.addColorStop(0, "rgba(2,5,10,0)");

    shade.addColorStop(1, weather ? (dune ? "rgba(118,81,40,.52)" : "rgba(165,202,220,.48)") :
      fog ? "rgba(37,77,95,0.56)" : "rgba(2,5,10,0.78)");

    context.fillStyle = shade;

    context.fillRect(0, 0, view.w, view.h);

  }



  function drawRunGuidance() {

    if (G.mode !== "sandbox" || G.state !== "playing" || !sandboxRun) return;

    const m = sandboxRun.mission;

    const trackingExit = sandboxRun.trackExtraction && sandboxRun.extraction;

    const point = trackingExit ? sandboxRun.extraction : m.type === "retrieval" && m.carrying ? m.destination :

      m.type === "escort" && m.started ? m.destination : m.point;

    if (!point) return;

    const d = distance(player.x, player.y, point.x, point.y);

    const angle = Math.atan2(point.y - player.y, point.x - player.x);

    context.save();

    const panelBottom = document.querySelector(".objective-panel").getBoundingClientRect().bottom;

    context.translate(view.w / 2, Math.min(view.h - 100, Math.max(151, panelBottom + 20)));

    context.fillStyle = "rgba(8,17,19,0.88)";

    roundRectPath(context, -111, -13, 222, 26, 5); context.fill();

    context.translate(-94, 0); context.rotate(angle);

    context.fillStyle = "#f2f2f2";

    context.beginPath(); context.moveTo(7, 0); context.lineTo(-5, -5); context.lineTo(-5, 5); context.closePath(); context.fill();

    context.rotate(-angle); context.translate(94, 0);

    context.fillStyle = "#d9fff4"; context.font = "700 11px monospace"; context.textAlign = "center"; context.textBaseline = "middle";

    const label = trackingExit ? "EXTRACT" : m.type === "defense" ? "DEFEND" : m.type === "escort" ? "ESCORT" : m.carrying ? "DELIVER" : "RETRIEVE";

    context.fillText(label + " - " + (d < 65 && m.type !== "defense" ? "NEAR" : Math.round(d) + "m") +

      (sandboxRun.extraction ? " [Q]" : ""), 0, 0);

    context.restore();

  }



  function render(time) {

    context.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    context.fillStyle = "#060a0b";

    context.fillRect(0, 0, view.w, view.h);



    context.save();

    context.translate(-camera.x + camera.shakeX, -camera.y + camera.shakeY);



    drawGround();
    if(G.mode==="campaign" && G.state!=="menu" && player) {
      const r=currentTerrain();
      drawRegionalTerrain({...r,x:0,y:0,w:WORLD.w,h:WORLD.h},time,true);
    }

    drawDecals();

    drawPickups(time);

    drawWalls();

    drawSandboxWorld(time);
    drawCampaignGuidance();
    drawCampaignHazards();

    drawTowers(time);

    drawEnemies(time);

    drawPlayer(time);
    drawSandboxPowers(time);
    drawBullets();

    drawParticles(time);

    drawFloatTexts();



    context.restore();



    drawSandboxVisibility();

    drawTowerMarkers();

    drawRunGuidance();

    drawDeploymentGuidance();

    drawCrosshair();

  }



  // =========================================================================

  // Main loop

  // =========================================================================



  function frame(now) {
    if (touchEnabled && G.state !== "playing" &&
        (touchInput.pointers.size || touchInput.fires.size || touchInput.aimAngle !== null)) resetTouchInput();

    const dt = Math.min(Math.max((now - lastFrame) / 1000, 0), 0.033);

    lastFrame = now;

    G.clock += dt;
    const ambientRegion=G.state==="playing" && G.mode!=="arena" && player ? currentTerrain()?.name : null;
    window.AssaultSFX?.ambient(ambientRegion);

    if (G.state === "playing") {

      if (G.mode === "arena") {

        updateArena(dt);

      } else if (G.end) {

        updateEnding(dt);

      } else {

        updateGame(dt);

      }

    } else if (G.state === "arenaending") {

      updateArenaEnding(dt);

    }



    if (G.mode !== "arena" || G.state === "menu") updateCamera(dt);

    updateVisuals(dt);

    if (G.mode === "arena") renderArena(now / 1000);

    else render(now / 1000);

    requestAnimationFrame(frame);

  }



  // =========================================================================

  // Initialization

  // =========================================================================



  function init() {

    resizeCanvas();

    buildBackground();

    buildArenaBackground();

    updateBestLabels();

    bindEvents();

    document.getElementById("close-map-btn").addEventListener("click", toggleRunMap);

    G.mode = "campaign";

    G.state = "menu";

    buildLevel();

    G.state = "menu";

    updateCamera(0, true);

    updateHud(true);

    document.body.classList.remove("is-playing");



    const params = new URLSearchParams(window.location.search);

    if (params.has("debug")) {

      window.__IRON_VEIL__ = {

        start: startGame,

        startSandbox,

        startArena,

        menu: returnToMenu,

        snapshot: () => ({

          state: G.state,

          mode: G.mode,

          media: Media.state(),

          volume: Sound.getVolume(),

          muted: Sound.isMuted(),

          hazards: sandboxHazards.map(h => ({ x: h.x, y: h.y, radius: h.radius, timer: h.timer, max: h.max, type: h.type })),

          sandbox: G.mode === "sandbox" ? { difficulty: sandboxDifficulty, run: sandboxRun ? { round: sandboxRun.round, kills: sandboxRun.kills, lives: sandboxRun.lives, relay: sandboxRun.relay,

            relayDone: sandboxRun.relayDone, extraction: sandboxRun.extraction, extracting: sandboxRun.extracting,

            mission: { ...sandboxRun.mission, unit: { x: sandboxRun.mission.unit.x, y: sandboxRun.mission.unit.y, hp: sandboxRun.mission.unit.hp } },

            region: sandboxRun.currentRegion, burnTime: sandboxRun.burnTime || 0, rocks: walls.filter(w => w.kind === "rock").length, gear: { ...sandboxRun.gear }, weaponMod: sandboxRun.weaponMod, weaponCacheChoices: sandboxWeaponCacheChoices.map(mod => mod.title), discovered: [...sandboxRun.discovered], squads: sandboxDirector.squads.size,

            event: sandboxRun.event, eventTime: sandboxRun.eventTime, eventTimer: sandboxRun.eventTimer,

            regionEventTimer: sandboxRun.regionEventTimer || 0, regionEventTime: sandboxRun.regionEventTime || 0, regionEventPattern: sandboxRun.regionEventPattern || null,

            extractProgress: sandboxRun.extractProgress || 0, extractPulse: sandboxRun.extractPulse ?? null, lastMissionReward: sandboxRun.lastMissionReward || "",

            recentSpawns: (sandboxDirector.recentSpawns || []).map(s => ({ angle: s.angle, time: s.time })) } : null, shots: { ...sandboxFireCounts }, buffs: { ...sandboxBuffs }, pickups: pickups.map(p => ({ type: p.type, x: p.x, y: p.y, rarity: p.rarity, life: p.life })) } : null,

          hp: player ? player.hp : null,

          score: G.score,

          wave: G.wave,

          enemies: enemies.filter((enemy) => !enemy.dead).length,

          towers: towers.map((tower) => ({ id: tower.id, hp: tower.hp, maxHp: tower.maxHp, alive: tower.alive, variant: tower.variant || null, phase: tower.phase || null, phaseTimer: tower.phaseTimer, attackCycle: tower.attackCycle || 0, bossPhase: tower.bossPhase || 1, enraged: Boolean(tower.enraged), lockX: tower.lockX, lockY: tower.lockY, radius: tower.radius })),

          enemyList: enemies

            .filter((enemy) => !enemy.dead)

            .map((enemy) => ({ x: Math.round(enemy.x), y: Math.round(enemy.y), hp: enemy.hp, maxHp: enemy.maxHp, type: enemy.type,

              squad: enemy.squadId, goal: enemy.goal, deploying: enemy.spawnTime > 0 })),

          bullets: bullets.length,

          particles: particles.length,

          player: player

            ? { x: player.x, y: player.y, aim: player.aim, firing: mouse.down, weapon: player.weapon, mag: player.weapons[player.weapon].mag,

                reserve: player.weapons[player.weapon].reserve, bonusGun: bonusGun ? bonusGun.key : null,

                weapons: Object.fromEntries(Object.entries(player.weapons).map(([k, v]) => [k, { mag: v.mag, reserve: v.reserve }])) }

            : null,

          end: G.end,

          arena: arena

            ? {

                countdown: arena.countdown,

                time: arena.time,

                winner: arena.winner,

                bullets: arenaBullets.length,

                nextPickupIn: Math.round(arena.nextPickupIn * 100) / 100,

                pickups: arenaPickups.map((pickup) => ({

                  type: pickup.type,

                  x: Math.round(pickup.x * 10) / 10,

                  y: Math.round(pickup.y * 10) / 10,

                  ttl: Math.round(pickup.ttl * 100) / 100,

                })),

                players: arenaPlayers.map((arenaPlayer) => ({

                  x: Math.round(arenaPlayer.x * 10) / 10,

                  y: Math.round(arenaPlayer.y * 10) / 10,

                  angle: Math.round(arenaPlayer.angle * 100) / 100,

                  hp: arenaPlayer.hp,

                  score: arenaPlayer.score,

                  alive: arenaPlayer.alive,

                  respawnTimer: Math.round(arenaPlayer.respawnTimer * 100) / 100,

                  invulnerable: Math.round(arenaPlayer.invulnerable * 100) / 100,

                  weaponMode: arenaPlayer.weaponMode,

                  weaponTimer: Math.round(arenaPlayer.weaponTimer * 100) / 100,

                  speedTimer: Math.round(arenaPlayer.speedTimer * 100) / 100,

                  shieldTimer: Math.round(arenaPlayer.shieldTimer * 100) / 100,

                  extraLives: arenaPlayer.extraLives,

                  laserBeam: Boolean(arenaPlayer.laserBeam),

                })),

              }

            : null,

        }),

        spawnSandboxPower: (type, x, y) => {
          if (G.mode !== "sandbox" || !SANDBOX_POWERS[type]) return false;
          spawnPickup(x, y, type, "common");
          return true;
        },
        sandboxPowerState: () => ({ shieldPoints, drones: supportDrones.length, effects: sandboxPowerEffects.map(e => e.kind === "beam" ? e.color : e.kind) }),
        spawnPickup: (type, x, y, ttl) => {

          const pickup = spawnArenaPickup(type, x, y, ttl);

          return pickup ? { type: pickup.type, x: pickup.x, y: pickup.y, ttl: pickup.ttl } : null;

        },

        clearPickups: () => {

          arenaPickups = [];

        },

        setNextPickup: (seconds) => {

          if (arena) arena.nextPickupIn = seconds;

        },

        setArenaBuffs: (index, patch) => {

          const arenaPlayer = arenaPlayers[index];

          if (!arenaPlayer || !patch) return;

          if (typeof patch.weaponMode === "string") arenaPlayer.weaponMode = patch.weaponMode;

          for (const key of ["weaponTimer", "speedTimer", "shieldTimer", "fireCooldown", "laserCooldown", "extraLives", "hp"]) {

            if (typeof patch[key] === "number") arenaPlayer[key] = patch[key];

          }

        },

        setArenaPlayer: (index, x, y, angle) => {

          const arenaPlayer = arenaPlayers[index];

          if (!arenaPlayer) return;

          arenaPlayer.x = x;

          arenaPlayer.y = y;

          if (typeof angle === "number") arenaPlayer.angle = angle;

          arenaPlayer.vx = 0;

          arenaPlayer.vy = 0;

          resolveArenaEntity(arenaPlayer);

        },

        setArenaScore: (index, value) => {

          if (arenaPlayers[index]) arenaPlayers[index].score = value;

        },

        defeatLastBot: () => {

          const enemy = [...enemies].reverse().find(e => !e.dead);

          if (enemy) damageEnemy(enemy, enemy.hp + 1, enemy.x, enemy.y);

        },

        testGearCache: () => { spawnPickup(player.x, player.y, "gear", "epic"); collectPickup(pickups[pickups.length - 1]); },

        chooseWeaponCache,

        tickMission: (dt) => updateMission(dt),

        tickExtraction: (dt) => updateRunObjectives(dt),

        tickSandboxTowers: (dt) => updateSandboxTowers(dt),

        tickBullets: (dt) => updateBullets(Math.max(0, Number(dt) || 0)),

        bulletList: () => bullets.map(b => ({ x: b.x, y: b.y, vx: b.vx, vy: b.vy, bounces: b.bounces, pierce: b.pierce,

          splashRadius: b.splashRadius, life: b.life, dead: b.dead })),

        aimAtWorld: (x, y) => {

          if (!player || !Number.isFinite(x) || !Number.isFinite(y)) return null;

          player.aim = Math.atan2(y - player.y, x - player.x);

          mouse.x = x - camera.x;

          mouse.y = y - camera.y;

          mouse.inside = true;

          return player.aim;

        },

        spawnSandboxPickup: (type, x, y, rarity = "common") => {

          if (G.mode !== "sandbox" || !player || !type) return false;

          spawnPickup(Number.isFinite(x) ? x : player.x, Number.isFinite(y) ? y : player.y, String(type), rarity);

          return true;

        },

        setSandboxEvent: (name, seconds = 12) => {

          if (G.mode !== "sandbox" || !sandboxRun) return false;

          if (name === "") { sandboxRun.event = ""; sandboxRun.eventTime = 0; sandboxRun.eventTimer = 35; return true; }

          if (!(name in SANDBOX_EVENT_LABELS)) return false;

          sandboxRun.event = name; sandboxRun.eventTime = seconds; sandboxRun.eventTimer = 35;

          return true;

        },

        triggerSandboxEvent: (name) => {

          if (G.mode !== "sandbox" || !sandboxRun) return false;

          return triggerSandboxEvent(name);

        },

        deploySandboxSquad: (types = ["grunt"]) => {

          if (G.mode !== "sandbox" || !sandboxRun) return null;

          const valid = (Array.isArray(types) ? types : [types]).filter(type => ENEMY_DEFS[type]);

          if (!valid.length) return null;

          const deployed = deploySandboxSquad(valid);

          return deployed ? { id: deployed.id, x: deployed.point.x, y: deployed.point.y, members: valid.length } : null;

        },

        triggerRegionEvent: () => {

          if (G.mode !== "sandbox" || !sandboxRun) return null;

          if (!sandboxRun.currentRegion) updateRegionalSites(0);

          sandboxRun.regionEventTimer = 0;

          updateRegionalSites(0.02);

          updateSandboxStatus();

          return { pattern: sandboxRun.regionEventPattern, time: sandboxRun.regionEventTime, region: sandboxRun.currentRegion };

        },

        setExtraction: (x, y, extracting = false) => {

          if (G.mode !== "sandbox" || !sandboxRun) return null;

          const point = Number.isFinite(x) && Number.isFinite(y) ? { x, y } : findFreeNear(player, 300, 500);

          sandboxRun.extraction = { x: point.x, y: point.y };

          sandboxRun.extracting = Boolean(extracting);

          sandboxRun.extractProgress = 0;

          sandboxRun.extractPulse = 0;

          updateSandboxStatus();

          return { ...sandboxRun.extraction };

        },

        completeSandboxMission: () => {

          if (G.mode !== "sandbox" || G.state !== "playing" || !sandboxRun?.mission || sandboxRun.mission.done) return null;

          completeMission();

          return { state: G.state, reward: sandboxRun.lastMissionReward || "", tier: sandboxRun.rewardTier || null };

        },

        probeMedia: async (id) => {

          const slot = await Media.probe(String(id || ""));

          return slot ? { id: slot.id, path: slot.path, kind: slot.kind } : null;

        },

        grantBonusGun: (key) => {

          if (G.mode !== "sandbox" || !player || !WEAPONS[key] || !GUN_DROPS.includes(key)) return false;

          equipBonusGun(key);

          return true;

        },

        setEscortUnit: (x, y) => { if (sandboxRun?.mission) Object.assign(sandboxRun.mission.unit, { x, y }); },

        damageTower: (index, amount) => {

          if (towers[index]) damageTower(towers[index], amount);

        },

        damagePlayer: (amount) => damagePlayer(amount, 1, 0),

        setMouse: (x, y) => {

          mouse.x = x;

          mouse.y = y;

        },

        setMouseWorld: (x, y) => {

          mouse.x = x - camera.x;

          mouse.y = y - camera.y;

        },

        setPlayer: (x, y) => {

          if (!player) return;

          player.x = x;

          player.y = y;

          resolveEntityWorld(player);

          updateCamera(0, true);

        },

        setInvincible: (enabled) => {

          G.debugInvincible = Boolean(enabled);

        },

        clearWave: () => {

          enemies = [];

          G.toSpawn = [];

          G.breakTimer = null;

        },

        spawnAt: (type, x, y) => {

          if (!ENEMY_DEFS[type]) return;

          spawnEnemy(type);

          const enemy = enemies[enemies.length - 1];

          if (!enemy) return;

          enemy.x = x;

          enemy.y = y;

          enemy.spawnTime = 0;

          enemy.path = null;

          enemy.pathTimer = 0;

        },

        campaign: () => ({stage:campaignStage, mission:campaignMission ? {...campaignMission} : null,
          heat:regionHeat,jammed:regionJammed,region:currentTerrain()?.name,loadout:[...loadout]}),
        tickCampaign: (dt) => updateCampaignMission(dt),
        tickCampaignTowers: (dt) => updateCampaignTowers(Math.max(0, Number(dt) || 0)),
        tickTerrain: (dt) => updateTerrainEffects(dt),
        career: () => ({...career,rank:currentRank().name}),
        finishSandbox: () => { if(G.mode==="sandbox") finishSandboxRun(false); },
        setMagazine: (amount) => {
          if (!player) return;
          player.reloadTimer = 0; player.reloadTotal = 0; player.fireCooldown = 0; player.emptyTimer = 0;
          getWeaponState().mag = Math.max(0, Math.floor(amount));
        },
        setAmmo: (mag,reserve) => {
          if (!player) return;
          player.reloadTimer = 0; player.reloadTotal = 0; player.fireCooldown = 0; player.emptyTimer = 0;
          const a = getWeaponState(); a.mag = mag; a.reserve = reserve;
        },
        fire: () => tryFire(),

      };

    }



    if (params.has("autostart")) {

      window.setTimeout(() => startGame(), 220);

    }



    requestAnimationFrame((timestamp) => {

      lastFrame = timestamp;

      frame(timestamp);

    });

  }



  init();

})();

