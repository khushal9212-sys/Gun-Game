(() => {
  const hash = (x,y) => {
    let n = Math.imul(x,374761393) + Math.imul(y,668265263);
    n = Math.imul(n ^ (n >>> 13),1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const smooth = t => t*t*(3-2*t);
  const mix = (a,b,t) => a+(b-a)*t;
  function noise(x,y) {
    const ix=Math.floor(x), iy=Math.floor(y), u=smooth(x-ix), v=smooth(y-iy);
    return mix(mix(hash(ix,iy),hash(ix+1,iy),u),mix(hash(ix,iy+1),hash(ix+1,iy+1),u),v);
  }
  function fbm(x,y) {
    let value=0, amp=.5;
    for(let i=0;i<5;i++){value+=amp*noise(x,y);x=x*2.07+17.3;y=y*2.07-9.1;amp*=.5;}
    return value;
  }
  function ease(a,b,x) { return smooth(Math.max(0,Math.min(1,(x-a)/(b-a)))); }
  // The outline follows the shield in the Assault Protocol mark.
  const shieldPoints=[[.5,0],[.9,.15],[1,.39],[.93,.75],[.5,1],[.07,.75],[0,.39],[.1,.15]];
  function shieldPath(ctx,x,y,w,h) {
    shieldPoints.forEach(([u,v],i)=>ctx[i?'lineTo':'moveTo'](x+u*w,y+v*h));
    ctx.closePath();
  }
  function shieldDistance(u,v) {
    let d=Infinity;
    for(let i=0;i<shieldPoints.length;i++){
      const [ax,ay]=shieldPoints[i], [bx,by]=shieldPoints[(i+1)%shieldPoints.length];
      d=Math.min(d,((bx-ax)*(v-ay)-(by-ay)*(u-ax))/Math.hypot(bx-ax,by-ay));
    }
    return d;
  }
  function drawSymbol(ctx,index,x,y,size) {
    const colors=['#ff8864','#bce8ff','#f0c47d','#d4c9eb','#ff5868'];
    ctx.save();ctx.translate(x,y);ctx.scale(size/40,size/40);
    ctx.fillStyle='#11171d';ctx.strokeStyle=colors[index];ctx.lineWidth=2.2;
    ctx.lineJoin='round';ctx.lineCap='round';
    if(index===4) {
      ctx.beginPath();shieldPath(ctx,-17,-19,34,38);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.moveTo(-11,-5);ctx.lineTo(0,0);ctx.lineTo(11,-5);
      ctx.lineTo(6,6);ctx.lineTo(0,12);ctx.lineTo(-6,6);ctx.closePath();ctx.stroke();
    } else {
      ctx.beginPath();ctx.moveTo(-18,-12);ctx.lineTo(0,-19);ctx.lineTo(18,-12);
      ctx.lineTo(16,11);ctx.lineTo(0,19);ctx.lineTo(-16,11);ctx.closePath();ctx.fill();ctx.stroke();
      ctx.beginPath();
      if(index===0) {
        ctx.moveTo(0,-13);ctx.bezierCurveTo(1,-5,12,-2,9,6);
        ctx.quadraticCurveTo(6,13,0,13);ctx.quadraticCurveTo(-11,11,-9,2);
        ctx.lineTo(-4,-5);ctx.lineTo(-3,3);ctx.closePath();
      } else if(index===1) {
        for(let k=0;k<3;k++){
          const a=k*Math.PI/3,dx=Math.cos(a)*12,dy=Math.sin(a)*12;
          ctx.moveTo(-dx,-dy);ctx.lineTo(dx,dy);
        }
      } else if(index===2) {
        for(let k=-1;k<=1;k++){ctx.moveTo(-12,k*6+3);ctx.quadraticCurveTo(0,k*6-8,12,k*6+2);}
      } else {
        ctx.moveTo(-12,9);ctx.lineTo(-3,-11);ctx.lineTo(3,0);ctx.lineTo(7,-7);
        ctx.lineTo(13,9);ctx.closePath();ctx.moveTo(-3,-11);ctx.lineTo(-1,4);ctx.lineTo(3,0);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function weights(u,v) {
    const right=ease(.39,.61,u), bottom=ease(.39,.61,v);
    const d=Math.hypot((u-.5)/.155,(v-.504)/.18);
    const center=ease(-.06,.06,shieldDistance((u-1250/3600)/(1100/3600),(v-800/2500)/(900/2500))), outer=1-center;
    return [outer*(1-right)*(1-bottom),outer*right*(1-bottom),
      outer*(1-right)*bottom,outer*right*bottom,center];
  }
  let cache;
  function terrain() {
    if(cache) return cache;
    const w=720,h=500, canvas=document.createElement('canvas');
    canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d'), image=ctx.createImageData(w,h);
    const heights=new Float32Array(w*h), land=new Float32Array(w*h), zones=new Uint8Array(w*h);
    for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
      const u=x/w,v=y/h, i=y*w+x;
      const warp=fbm(u*5+8,v*5+3);
      const edge=1-Math.pow((u-.5)/.48,2)-Math.pow((v-.5)/.47,2)+(warp-.49)*1.15;
      land[i]=edge;
      const dx=(u-.5)/.155,dy=(v-.504)/.18, d=Math.hypot(dx,dy);
      const zone=d<1?4:(v<.5?(u<.5?0:1):(u<.5?2:3));
      zones[i]=zone;
      const a=fbm(u*7+warp*2,v*7-warp*2);
      const ridge=1-Math.abs(2*fbm(u*15+a*3,v*15-a*2)-1);
      const fine=fbm(u*48,v*48);
      const q=weights(u,v);
      const mountain=ridge*ridge*.46+a*.32+fine*.10;
      const dunes=a*.3+Math.sin(u*70+v*19+a*15)*.025+fine*.07;
      const sd=shieldDistance((u-1250/3600)/(1100/3600),(v-800/2500)/(900/2500));
      const basin=a*.22+fine*.05+Math.exp(-Math.pow((sd-.035)*24,2))*.07;
      heights[i]=(q[0]+q[1]+q[3])*mountain+q[2]*dunes+q[4]*basin;
    }
    // Charcoal satellite palette; each region keeps a faint tint.
    const palettes=[[68,42,38],[72,80,88],[76,66,52],[60,59,66],[52,52,56]];
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=y*w+x,k=i*4,e=land[i],z=heights[i], zone=zones[i];
      let r,g,b;
      if(e<0) {
        const ripple=noise(x*.065,y*.12)*5;
        r=8+ripple;g=10+ripple;b=13+ripple;
        if(e>-.025){r+=16;g+=9;b+=10;}
        if(e>-.006){r+=70;g+=8;b+=14;}
      } else {
        const left=heights[y*w+Math.max(0,x-1)], up=heights[Math.max(0,y-1)*w+x];
        const shade=Math.max(.38,Math.min(1.38,.82+(z-left)*12+(z-up)*16));
        const q=weights(x/w,y/h), grain=(hash(x,y)-.5)*6;
        const snow=q[1]*Math.max(0,z-.55)*70;
        r=grain+snow;g=grain+snow;b=grain+snow;
        for(let j=0;j<5;j++){r+=palettes[j][0]*q[j]*shade;g+=palettes[j][1]*q[j]*shade;b+=palettes[j][2]*q[j]*shade;}
        if(e<.025){r+=20;g+=20;b+=18;}
        if(zone===0 && Math.abs(z-.615)<.006 && noise(x*.02,y*.02)>.54){r+=120;g+=18;}
        // Elevation contour lines.
        if(Math.floor(z*16)!==Math.floor(left*16) || Math.floor(z*16)!==Math.floor(up*16)){r+=17;g+=17;b+=19;}
      }
      image.data[k]=r;image.data[k+1]=g;image.data[k+2]=b;image.data[k+3]=255;
    }
    ctx.putImageData(image,0,0);
    // Roads from each region to the centre, then drifting fog.
    ctx.lineCap='round';
    [[.21,.22,.34,.42],[.78,.22,.66,.3],[.21,.78,.3,.6],[.78,.78,.72,.56]].forEach(([ax,ay,cx,cy])=>{
      ctx.beginPath();ctx.moveTo(ax*w,ay*h);ctx.quadraticCurveTo(cx*w,cy*h,.5*w,.504*h);
      ctx.strokeStyle='rgba(0,0,0,.6)';ctx.lineWidth=5;ctx.stroke();
      ctx.strokeStyle='rgba(170,165,160,.45)';ctx.lineWidth=1.5;ctx.stroke();
    });
    [[.12,.55,150],[.62,.12,120],[.86,.6,130],[.42,.9,140]].forEach(([u,v,radius])=>{
      const fog=ctx.createRadialGradient(u*w,v*h,0,u*w,v*h,radius);
      fog.addColorStop(0,'rgba(170,175,185,.14)');fog.addColorStop(1,'rgba(170,175,185,0)');
      ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
    });
    cache=canvas;return cache;
  }
  function drawAtlas(selected = 0) {
    const canvas=document.getElementById('terrain-atlas');
    if(!canvas)return;
    const ctx=canvas.getContext('2d');
    ctx.drawImage(terrain(),0,0,canvas.width,canvas.height);
    const points=[[.21,.22],[.78,.22],[.21,.78],[.78,.78],[.5,.504]];
    ctx.strokeStyle='rgba(255,95,105,.6)';ctx.lineWidth=1.5;ctx.setLineDash([4,5]);
    for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(points[i][0]*canvas.width,points[i][1]*canvas.height);ctx.lineTo(.5*canvas.width,.504*canvas.height);ctx.stroke();}
    ctx.setLineDash([]);
    points.forEach(([x,y],i)=>{
      const px=x*canvas.width, py=y*canvas.height;
      if(i===selected){
        const glow=ctx.createRadialGradient(px,py,8,px,py,34);
        glow.addColorStop(0,'rgba(255,95,105,.34)');glow.addColorStop(1,'rgba(255,95,105,0)');
        ctx.fillStyle=glow;ctx.beginPath();ctx.arc(px,py,34,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='rgba(255,135,144,.92)';ctx.lineWidth=2;ctx.setLineDash([3,4]);
        ctx.beginPath();ctx.arc(px,py,25,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
      }
      drawSymbol(ctx,i,px,py,38);
    });
  }
  window.AssaultTerrain={terrain,drawAtlas,shieldPath,shieldDistance,drawSymbol};
  drawAtlas();
})();
