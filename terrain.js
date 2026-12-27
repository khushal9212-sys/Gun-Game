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
  function weights(u,v) {
    const right=ease(.39,.61,u), bottom=ease(.39,.61,v);
    const d=Math.hypot((u-.5)/.155,(v-.504)/.18);
    const center=1-ease(.82,1.18,d), outer=1-center;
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
      const basin=a*.22+fine*.05+Math.exp(-Math.pow((d-.82)*9,2))*.09;
      heights[i]=(q[0]+q[1]+q[3])*mountain+q[2]*dunes+q[4]*basin;
    }
    const palettes=[[93,57,46],[111,128,139],[128,100,66],[91,89,99],[76,79,85]];
    for(let y=0;y<h;y++) for(let x=0;x<w;x++){
      const i=y*w+x,k=i*4,e=land[i],z=heights[i], zone=zones[i];
      let r,g,b;
      if(e<0) {
        const ripple=noise(x*.065,y*.12)*5;
        r=15+ripple;g=25+ripple;b=32+ripple;
        if(e>-.025){r+=17;g+=22;b+=23;}
      } else {
        const left=heights[y*w+Math.max(0,x-1)], up=heights[Math.max(0,y-1)*w+x];
        const shade=Math.max(.38,Math.min(1.38,.82+(z-left)*12+(z-up)*16));
        const q=weights(x/w,y/h), grain=(hash(x,y)-.5)*6;
        const snow=q[1]*Math.max(0,z-.55)*70;
        r=grain+snow;g=grain+snow;b=grain+snow;
        for(let j=0;j<5;j++){r+=palettes[j][0]*q[j]*shade;g+=palettes[j][1]*q[j]*shade;b+=palettes[j][2]*q[j]*shade;}
        if(e<.025){r+=20;g+=20;b+=18;}
        if(zone===0 && Math.abs(z-.615)<.006 && noise(x*.02,y*.02)>.54){r+=68;g+=15;}
      }
      image.data[k]=r;image.data[k+1]=g;image.data[k+2]=b;image.data[k+3]=255;
    }
    ctx.putImageData(image,0,0);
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
      ctx.beginPath();ctx.arc(x*canvas.width,y*canvas.height,i===selected?9:4,0,Math.PI*2);
      ctx.fillStyle='#17191c';ctx.fill();ctx.strokeStyle='#ff5965';ctx.lineWidth=2;ctx.stroke();
    });
  }
  window.AssaultTerrain={terrain,drawAtlas};
  drawAtlas();
})();
