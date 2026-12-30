/* 案头宣纸沙盘 · 金石笔墨。棋盘底图只在开局与缩放时画一次，战时天气每帧极轻。
   纯 Canvas 2D 程序化绘制，零贴图；只用自带的定值随机序列，不触碰游戏随机数。 */
(function(C) {
  'use strict';
  const {COLS,ROWS}=C;
  const P=96, W=COLS*P, H=ROWS*P, tau=Math.PI*2, RW=90;
  const INK='#1d2824', MOON='#f7f0d6', CINNABAR='#b43322', AZURITE='#1e5f74', GOLD='#d49a38', GREEN='#236b58', SILK='#d5c297';
  const FONT="Zhen, 'STKaiti', 'KaiTi', serif";
  const rgba=(rgb,a)=>'rgba('+rgb+','+a+')';

  /* 三种战场：纸色、山色、路色、岸线。rule/ridge 为 rgb 前缀。 */
  const THEMES=[
    {key:'guandu', paper:['#ecdab2','#e4c896','#d2b27a'], edge:'rgba(96,60,24,.20)', fd:'rgba(120,78,36,.10)', fl:'rgba(255,247,224,.16)',
      rule:'74,48,24', ridge:['140,108,66','78,98,80','66,50,34'], road:'#8a5e38', shadow:'rgba(38,22,8,.34)', bank:'rgba(60,36,16,.42)',
      water:['rgba(74,48,24,.13)','rgba(255,248,226,.5)']},
    {key:'bagua', paper:['#e3e4cb','#d6dcc4','#c3cfbb'], edge:'rgba(22,52,58,.20)', fd:'rgba(30,74,78,.09)', fl:'rgba(250,252,240,.18)',
      rule:'20,52,58', ridge:['30,95,116','35,107,88','24,48,54'], road:'#4d6b6e', shadow:'rgba(8,24,28,.36)', bank:'rgba(12,34,38,.42)',
      water:['rgba(20,52,58,.12)','rgba(247,250,240,.55)']},
    {key:'hulao', paper:['#dcd9c8','#cfcdc0','#bcbdb2'], edge:'rgba(29,40,36,.26)', fd:'rgba(40,48,48,.11)', fl:'rgba(250,250,244,.16)',
      rule:'29,40,36', ridge:['92,104,108','62,80,84','29,40,36'], road:'#7b837a', shadow:'rgba(14,20,20,.36)', bank:'rgba(20,26,26,.45)',
      water:['rgba(29,40,36,.12)','rgba(247,247,238,.45)']}
  ];
  function themeOf(g) {
    const f=(g&&g.s&&g.s.field)||'';
    return f.indexOf('八卦')>=0?THEMES[1]:f.indexOf('虎牢')>=0?THEMES[2]:THEMES[0];
  }
  /* 定值随机：同一种子重绘结果一致，缩放不闪。 */
  function rng(seed) {
    let a=(seed>>>0)||0x9e3779b9;
    return function() {
      a=a+0x6D2B79F5|0;
      let t=Math.imul(a^a>>>15,1|a);
      t=t+Math.imul(t^t>>>7,61|t)^t;
      return ((t^t>>>14)>>>0)/4294967296;
    };
  }
  function circle(c,x,y,r,fill,stroke,width) {
    c.beginPath();c.arc(x,y,r,0,tau);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
  }
  function rr(c,x,y,w,h,r,fill,stroke,width) {
    c.beginPath();c.roundRect(x,y,w,h,r);
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();}
  }
  function trace(x,path,at,dx,dy) {
    dx=dx||0;dy=dy||0;x.beginPath();
    for(let j=0;j<path.length;j++){const a=at(path[j]);j?x.lineTo(a.x+dx,a.y+dy):x.moveTo(a.x+dx,a.y+dy);}
  }
  function traceFrom(x,path,at,from) {
    x.beginPath();
    for(let j=Math.max(0,from);j<path.length;j++){const a=at(path[j]);j===Math.max(0,from)?x.moveTo(a.x,a.y):x.lineTo(a.x,a.y);}
  }
  function layer(c) {
    const cv=document.createElement('canvas');cv.width=c.canvas.width;cv.height=c.canvas.height;
    const x=cv.getContext('2d');x.setTransform(c.getTransform());x.lineCap='round';x.lineJoin='round';
    return {cv,x};
  }

  /* 纸：底色渐变、四角旧色、帘纹与纤维。 */
  function paperBase(c,T,rnd) {
    const g=c.createLinearGradient(0,0,W,H);
    g.addColorStop(0,T.paper[0]);g.addColorStop(.55,T.paper[1]);g.addColorStop(1,T.paper[2]);
    c.fillStyle=g;c.fillRect(0,0,W,H);
    const v=c.createRadialGradient(W*.5,H*.46,W*.25,W*.5,H*.5,W*.78);
    v.addColorStop(0,'rgba(0,0,0,0)');v.addColorStop(1,T.edge);
    c.fillStyle=v;c.fillRect(0,0,W,H);
    c.save();c.globalAlpha=.4;              /* 帘纹降到原有四成，给宣纸留白 */
    c.fillStyle=T.fd;
    for(let y=5;y<H;y+=9)c.fillRect(0,y,W,1);
    c.restore();
    c.lineCap='round';
    for(let i=0;i<560;i++) {
      const x=rnd()*W,y=rnd()*H,len=5+rnd()*24,a=(rnd()-.5)*.5+(rnd()<.2?1.2:0);
      c.strokeStyle=rnd()<.55?T.fd:T.fl;c.lineWidth=.5+rnd()*.8;
      c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len);c.stroke();
    }
  }
  /* 纸面底纹：竹笺、玄石颗粒、秋赭水渍。 */
  function paperDress(c,T,rnd) {
    if(T.key==='bagua') {
      c.strokeStyle=rgba(T.rule,.028);c.lineWidth=1;c.beginPath();   /* 竖帘纹同降到四成 */
      for(let x=16.5;x<W;x+=32){c.moveTo(x,0);c.lineTo(x,H);}
      c.stroke();
      c.strokeStyle=rgba(T.rule,.15);c.lineWidth=1.5;
      for(const y of [H*.2,H*.5,H*.8]){c.beginPath();c.moveTo(0,y);c.lineTo(W,y);c.moveTo(0,y+5);c.lineTo(W,y+5);c.stroke();}
    } else if(T.key==='hulao') {
      for(let i=0;i<520;i++){c.fillStyle=rnd()<.5?'rgba(29,40,36,.12)':'rgba(250,250,244,.14)';c.fillRect(rnd()*W,rnd()*H,1+rnd()*2.2,1+rnd()*2.2);}
      c.strokeStyle='rgba(29,40,36,.15)';c.lineWidth=1;c.lineJoin='round';
      for(let k=0;k<5;k++) {
        let x=rnd()*W,y=rnd()*H;c.beginPath();c.moveTo(x,y);
        for(let s=0;s<7;s++){x+=(rnd()-.5)*70;y+=8+rnd()*22;c.lineTo(x,y);}
        c.stroke();
      }
    } else {
      for(let k=0;k<5;k++) {
        const x=rnd()*W,y=rnd()*H,r=90+rnd()*130,g=c.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'rgba(170,110,56,.10)');g.addColorStop(1,'rgba(170,110,56,0)');
        c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
      }
    }
  }

  /* 一层山：峰形由几座主峰叠加，向下淡入留白；轮廓断续，披麻皴顺坡而下，苔点稀疏。 */
  function ridge(c,rnd,T,idx,y,amp,thick) {
    const n=96,a=new Float32Array(n+1),rgb=T.ridge[idx],A=[.16,.21,.27][idx];
    const np=3+Math.floor(rnd()*2);
    for(let k=0;k<np;k++) {
      const px=.06+rnd()*.88,pw=.05+rnd()*.08,ph=.5+rnd()*.5;
      for(let i=0;i<=n;i++){const d=(i/n-px)/pw;a[i]+=ph*Math.exp(-d*d);}
    }
    for(let i=0;i<=n;i++)a[i]+=(rnd()-.5)*.16;
    for(let k=0;k<2;k++)for(let i=1;i<n;i++)a[i]=(a[i-1]+2*a[i]+a[i+1])*.25;
    const yy=i=>y-a[i]*amp, X=i=>i/n*W;
    c.beginPath();c.moveTo(-2,y+thick);
    for(let i=0;i<=n;i++)c.lineTo(X(i),yy(i));
    c.lineTo(W+2,y+thick);c.closePath();
    const g=c.createLinearGradient(0,y-amp,0,y+thick);
    g.addColorStop(0,rgba(rgb,A));g.addColorStop(.5,rgba(rgb,A*.55));g.addColorStop(1,rgba(rgb,0));
    c.fillStyle=g;c.fill();
    c.strokeStyle=rgba(rgb,.42);c.lineWidth=1.1;c.beginPath();
    for(let i=0;i<n;i++){if(rnd()<.25)continue;c.moveTo(X(i),yy(i));c.lineTo(X(i+1),yy(i+1));}
    c.stroke();
    c.strokeStyle=rgba(rgb,.3);
    for(let k=0;k<46;k++) {
      const i=2+Math.floor(rnd()*(n-4)),x=X(i),sl=(yy(i+1)-yy(i-1))/(2*W/n);
      const top=yy(i)+4+rnd()*amp*.4,len=Math.min(10+rnd()*26,y+thick*.7-top);
      if(len<6)continue;
      const dx=sl*len*(.7+rnd()*.7);
      c.lineWidth=.7+rnd()*.8;c.beginPath();c.moveTo(x,top);c.quadraticCurveTo(x+dx*.35+(rnd()-.5)*6,top+len*.5,x+dx,top+len);c.stroke();
    }
    c.fillStyle=rgba(rgb,.45);
    for(let k=0;k<14;k++){const i=1+Math.floor(rnd()*(n-1));circle(c,X(i)+(rnd()-.5)*10,yy(i)+2+rnd()*10,1+rnd()*1.1,rgba(rgb,.45));}
  }
  /* 留白水纹：山脚几道细波。 */
  function ripples(c,rnd,T,y0,y1,count) {
    for(let k=0;k<count;k++) {
      const y=y0+rnd()*(y1-y0),x=rnd()*W,len=90+rnd()*260,amp=1.2+rnd()*2.2,ph=rnd()*tau,light=k%3===0;
      c.strokeStyle=light?T.water[1]:T.water[0];c.lineWidth=light?1.6:.9;
      c.beginPath();
      for(let s=0;s<=len;s+=8){const yy=y+Math.sin(s*.045+ph)*amp;s?c.lineTo(x+s,yy):c.moveTo(x,yy);}
      c.stroke();
    }
  }
  function landscape(c,T,rnd) {
    ridge(c,rnd,T,0,H*.30,150,150);ripples(c,rnd,T,H*.26,H*.40,7);
    ridge(c,rnd,T,1,H*.60,170,150);ripples(c,rnd,T,H*.56,H*.68,7);
    ridge(c,rnd,T,2,H*.90,150,120);ripples(c,rnd,T,H*.86,H*.97,5);
  }

  /* 乌丝栏：竖栏略重、横栏更淡，双线边框，星位以朱砂点睛。 */
  function ruling(c,T) {
    c.lineCap='butt';
    c.strokeStyle=rgba(T.rule,.11);c.lineWidth=1;c.beginPath();
    for(let k=1;k<COLS;k++){c.moveTo(k*P+.5,0);c.lineTo(k*P+.5,H);}
    c.stroke();
    c.strokeStyle=rgba(T.rule,.06);c.beginPath();
    for(let k=1;k<ROWS;k++){c.moveTo(0,k*P+.5);c.lineTo(W,k*P+.5);}
    c.stroke();
    c.strokeStyle=rgba(T.rule,.34);c.lineWidth=2.4;c.strokeRect(5,5,W-10,H-10);
    c.lineWidth=1;c.strokeRect(10.5,10.5,W-21,H-21);
    for(let k=2;k<COLS;k+=2)for(let j=2;j<ROWS;j+=2) {
      const x=k*P+.5,y=j*P+.5;
      circle(c,x,y,4.6,null,rgba(T.rule,.3),1.2);
      circle(c,x,y,1.5,'rgba(179,51,34,.5)');
    }
    c.lineCap='round';
  }

  /* 路面横缝：沿路径每隔 step 一道，暗缝加一道受光边。 */
  function joints(x,path,at,step,dark,light) {
    x.lineCap='butt';
    for(let j=1;j<path.length;j++) {
      const a=at(path[j-1]),b=at(path[j]);
      const ux=(b.x-a.x)/P,uy=(b.y-a.y)/P,nx=-uy,ny=ux,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
      for(let s=-P/2;s<=P/2+.1;s+=step) {
        const px=mx+ux*s,py=my+uy*s;
        x.strokeStyle=dark;x.lineWidth=1.6;x.beginPath();x.moveTo(px-nx*48,py-ny*48);x.lineTo(px+nx*48,py+ny*48);x.stroke();
        x.strokeStyle=light;x.lineWidth=1;x.beginPath();x.moveTo(px-nx*48+ux*1.6,py-ny*48+uy*1.6);x.lineTo(px+nx*48+ux*1.6,py+ny*48+uy*1.6);x.stroke();
      }
    }
    x.lineCap='round';
  }
  /* 官渡：焦褐驿道，两道车辙、碎石与蹄印般的石缝。 */
  function patGuandu(x,path,at,rnd,T) {
    x.strokeStyle='rgba(48,26,8,.20)';x.lineWidth=44;trace(x,path,at);x.stroke();
    x.strokeStyle=T.road;x.lineWidth=35;trace(x,path,at);x.stroke();
    joints(x,path,at,48,'rgba(40,22,8,.30)','rgba(255,238,200,.20)');
    for(let i=0;i<420;i++){circle(x,rnd()*W,rnd()*H,.7+rnd()*1.7,rnd()<.55?'rgba(40,22,8,.26)':'rgba(255,240,205,.20)');}
  }
  /* 八卦阵：墨青石板，纵横板缝，干支暗刻。 */
  function patBagua(x,path,at,rnd,T) {
    joints(x,path,at,24,'rgba(6,22,26,.34)','rgba(214,232,226,.20)');
    x.strokeStyle='rgba(6,22,26,.20)';x.lineWidth=1.2;
    for(let j=1;j<path.length;j++){const a=at(path[j-1]),b=at(path[j]);x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke();}
    const GZ='甲乙丙丁戊己庚辛壬癸子丑寅卯辰巳午未申酉戌亥';
    x.font='16px '+FONT;x.textAlign='center';x.textBaseline='middle';
    for(let j=1;j<path.length;j++) {
      const a=at(path[j-1]),b=at(path[j]);
      const nx=-(b.y-a.y)/P,ny=(b.x-a.x)/P,s=j%2?30:-30,cx=(a.x+b.x)/2+nx*s,cy=(a.y+b.y)/2+ny*s,ch=GZ[(j*5)%22];
      x.fillStyle='rgba(220,236,230,.22)';x.fillText(ch,cx+1,cy+1.2);
      x.fillStyle='rgba(6,22,26,.46)';x.fillText(ch,cx,cy);
    }
  }
  /* 虎牢关：粗粝青砖，错缝砌筑，颗粒斑驳。 */
  function patHulao(x,path,at,rnd,T) {
    joints(x,path,at,16,'rgba(14,20,20,.32)','rgba(240,242,230,.18)');
    x.strokeStyle='rgba(14,20,20,.26)';x.lineWidth=1.2;x.lineCap='butt';
    for(let j=1;j<path.length;j++) {
      const a=at(path[j-1]),b=at(path[j]);
      const ux=(b.x-a.x)/P,uy=(b.y-a.y)/P,nx=-uy,ny=ux,mx=(a.x+b.x)/2,my=(a.y+b.y)/2;
      let k=0;
      for(let s=-40;s<48;s+=16,k++)for(const o of (k%2?[23,-23]:[0,46,-46])) {
        const px=mx+ux*s+nx*o,py=my+uy*s+ny*o;
        x.beginPath();x.moveTo(px-ux*8,py-uy*8);x.lineTo(px+ux*8,py+uy*8);x.stroke();
      }
    }
    x.lineCap='round';
    for(let i=0;i<620;i++){circle(x,rnd()*W,rnd()*H,.6+rnd()*1.6,rnd()<.55?'rgba(14,20,20,.26)':'rgba(244,244,234,.20)');}
  }
  const PAT={guandu:patGuandu,bagua:patBagua,hulao:patHulao};

  /* 岸沿：同一路面减去偏移后的自身，留下贴边的一弯。 */
  function rim(r,cv,path,at,color,offsets) {
    r.save();r.setTransform(1,0,0,1,0,0);r.clearRect(0,0,cv.width,cv.height);r.restore();
    for(const o of offsets) {
      r.globalCompositeOperation='source-over';r.strokeStyle=color;r.lineWidth=RW;trace(r,path,at);r.stroke();
      r.globalCompositeOperation='destination-out';trace(r,path,at,o[0],o[1]);r.stroke();
    }
    r.globalCompositeOperation='source-over';
  }
  // 在整条驿道的轮廓内切出一层立面，弯道和相邻路段共用一道岸线。
  function embankment(x,r,cv,path,at,T,rnd){
    const earth=T.key==='guandu',fort=T.key==='hulao';
    const stone=earth?'#98623d':fort?'#54534c':'#526968';
    const depth=fort?16:14;
    for(const [sx,sy,color] of [[6,depth+6,'#221e1a55'],[-5,2,'#fff0c585'],[5,depth,stone]]){
      rim(r,cv,path,at,color,[[sx,sy]]);
      if(color===stone){
        r.globalCompositeOperation='source-atop';
        const step=earth?5:fort?15:8;
        for(let y=3;y<H;y+=P){
          const shade=r.createLinearGradient(0,y,0,y+depth);
          shade.addColorStop(0,'#ffefba69');shade.addColorStop(.18,'#ffedbd12');shade.addColorStop(1,'#17141397');
          r.fillStyle=shade;r.fillRect(0,y,W,depth);
          for(let k=0;k<depth;k+=step){
            r.fillStyle='#241c1996';r.fillRect(0,y+k,W,1.4);
            r.fillStyle='#fff2c64d';r.fillRect(0,y+k+1.4,W,1);
            for(let u=rnd()*24;u<W;u+=earth?9:fort?48:27){
              const j=u+rnd()*4;
              r.fillStyle='#19171488';r.fillRect(j,y+k,earth?6:2,earth?1+rnd()*2:step);
              r.fillStyle='#fff5cd54';r.fillRect(j+2,y+k+2,earth?4:1,earth?1:step-2);
            }
          }
        }
        // 侧壁窄于北壁，分段刻出向下的斜缝。
        r.strokeStyle='#1c191773';r.lineWidth=1.6;r.beginPath();
        for(let y=22;y<H;y+=fort?31:19)for(let u=3;u<W;u+=P){
          r.moveTo(u,y);r.lineTo(u+6,y+5);
        }
        r.stroke();r.globalCompositeOperation='source-over';
      }
      x.drawImage(cv,0,0,W,H);
    }
  }
  /* 道路凹入纸面：岸外暖白光、岸线、路面纹理、左上内收阴影与右下受光。 */
  function road(c,path,at,T,rnd) {
    const sc=c.canvas.width/W;
    c.save();
    c.shadowColor='rgba(255,248,226,.95)';c.shadowBlur=13*sc;c.shadowOffsetX=0;c.shadowOffsetY=0;
    c.strokeStyle='rgba(247,240,214,.55)';c.lineWidth=RW+1;trace(c,path,at);c.stroke();
    c.restore();
    c.strokeStyle=T.bank;c.lineWidth=RW+3;trace(c,path,at);c.stroke();
    const L=layer(c),x=L.x,R=layer(c),r=R.x;
    x.strokeStyle=T.road;x.lineWidth=RW;trace(x,path,at);x.stroke();
    x.globalCompositeOperation='source-atop';
    const lg=x.createLinearGradient(0,0,W,H);
    lg.addColorStop(0,'rgba(255,244,214,.15)');lg.addColorStop(1,'rgba(16,12,8,.16)');
    x.fillStyle=lg;x.fillRect(0,0,W,H);
    PAT[T.key](x,path,at,rnd,T);
    embankment(x,r,R.cv,path,at,T,rnd);
    x.globalCompositeOperation='source-over';
    c.drawImage(L.cv,0,0,W,H);
  }

  /* 印章：守、敌。 */
  function stamp(c,p,k,ink) {
    c.save();c.translate(p.x,p.y);
    const r=35;
    rr(c,-r,-r+3,2*r,2*r,9,'rgba(29,40,36,.28)');
    rr(c,-r,-r,2*r,2*r,9,ink,MOON,2.4);
    rr(c,-r+5,-r+5,2*r-10,2*r-10,5,null,'rgba(247,240,214,.5)',1.3);
    for(const a of [-1,1])for(const b of [-1,1])circle(c,a*26,b*26,2,GOLD);
    c.textAlign='center';c.textBaseline='middle';
    c.font='51px '+FONT;
    c.lineWidth=5;c.strokeStyle='rgba(29,40,36,.35)';c.strokeText(k,0,3);
    c.fillStyle=MOON;c.fillText(k,0,3);
    c.restore();
  }
  function chevron(c,x,y,ang,s,color) {
    c.save();c.translate(x,y);c.rotate(ang);
    c.beginPath();c.moveTo(-s*.47,-s*.72);c.lineTo(s*.3,0);c.lineTo(-s*.47,s*.72);
    c.lineWidth=s*.32;c.strokeStyle=color;c.stroke();c.restore();
  }
  /* 手绘笔锋箭纹：月白起笔，渐入淡金，收笔出锋；无圆底无描边。 */
  function brushChevron(c,x,y,ang,s,alpha) {
    c.save();c.translate(x,y);c.rotate(ang);
    const gr=c.createLinearGradient(-s*.46,0,s*.42,0);
    gr.addColorStop(0,'rgba(226,200,150,'+(.14*alpha)+')');
    gr.addColorStop(.5,'rgba(240,231,205,'+(.52*alpha)+')');
    gr.addColorStop(1,'rgba(247,240,214,'+(.78*alpha)+')');
    c.fillStyle=gr;
    for(const k of [-1,1]) {
      c.beginPath();
      c.moveTo(s*.42,0);
      c.quadraticCurveTo(s*.03,k*s*.476,-s*.46,k*s*.72);
      c.quadraticCurveTo(-s*.149,k*s*.287,s*.16,0);
      c.closePath();c.fill();
    }
    c.restore();
  }
  /* 据守段、方向、守、敌、终点。 */
  function marks(c,g,path,at) {
    const gs=g.guardStart;               /* Infinity＝未开据守，保持原语义，不再 |0 */
    const held=Number.isFinite(gs);
    if(g.terms&&g.terms.hold&&held) {
      c.lineCap='butt';
      c.strokeStyle='rgba(35,107,88,.42)';c.lineWidth=60;traceFrom(c,path,at,gs);c.stroke();
      c.strokeStyle='rgba(35,107,88,.30)';c.lineWidth=52;traceFrom(c,path,at,gs);c.stroke();
      c.lineCap='round';
    }
    let last=-99;
    for(let j=1;j<path.length-1;j++) {
      const p=at(path[j]),n=at(path[j+1]);
      const th=Math.atan2(n.y-p.y,n.x-p.x);
      const turn=path[j+1]-path[j]!==path[j]-path[j-1];
      if(j===gs){stamp(c,p,'守',GREEN);continue;}
      if(g.s.landform?.[path[j]])continue;
      let run=1;
      while(j+run<path.length-1&&path[j+run+1]-path[j+run]===path[j+1]-path[j])run++;
      const key=turn||j===1||j===path.length-2;
      const straight=!turn&&run>=4&&j%4===1;
      if(!(key||straight)||j-last<3)continue;   /* 笔锋之间至少隔两格 */
      last=j;
      const d=turn?18:27;                        /* 落在格缘，避开兵棋 */
      brushChevron(c,p.x+Math.cos(th)*d,p.y+Math.sin(th)*d,th,turn?15:12,turn?1:.82);
    }
    stamp(c,at(path[0]),'敌',CINNABAR);
    const e=at(path[path.length-1]),sc=c.canvas.width/W;
    c.save();
    c.shadowColor='rgba(255,240,190,.9)';c.shadowBlur=18*sc;
    circle(c,e.x,e.y,44,'#ffecb2','#986335',3);
    c.restore();
    circle(c,e.x,e.y,36,null,'rgba(212,154,56,.6)',1.4);
  }
  // 节点从前一格的中线铺到后一格的中线，与行军判定一致。转角只描一次底色。
  const wash={
    shoal:['#194e5799','#3a9097d1','#a5d4c661'],
    oil:['#7a3018ad','#b45926ca','#df952b6b'],
    slope:['#473328d9','#8d6944df','#d0a87177']
  };
  function segmentWash(c,path,at,first,end,kind){
    const a=at(path[first-1]),b=at(path[first]),d=at(path[end-1]),e=at(path[end]);
    c.save();c.lineCap='butt';c.lineJoin='round';
    c.beginPath();c.moveTo((a.x+b.x)/2,(a.y+b.y)/2);
    for(let j=first;j<end;j++){const p=at(path[j]);c.lineTo(p.x,p.y);}
    c.lineTo((d.x+e.x)/2,(d.y+e.y)/2);
    wash[kind].forEach((ink,i)=>{
      c.lineWidth=[80,73,54][i];c.strokeStyle=ink;c.stroke();
    });
    c.restore();
  }
  function ripples(c,fog){
    if(fog){
      const mist=c.createRadialGradient(0,-10,3,0,-8,46);
      mist.addColorStop(0,'#ebfff5a6');mist.addColorStop(1,'#e9fff500');
      c.fillStyle=mist;c.fillRect(-45,-45,90,90);
    }
    for(const [x,y,w] of [[-29,-16,44],[-22,-2,53],[-30,13,44]]){
      c.beginPath();c.moveTo(x,y);
      c.bezierCurveTo(x+w*.3,y+11,x+w*.6,y-10,x+w,y);
      c.strokeStyle='#145667c4';c.lineWidth=6;c.stroke();
      c.strokeStyle='#e3ffefde';c.lineWidth=3.3;c.stroke();
    }
    circle(c,23,15,4,'#245461');circle(c,22,13,2.6,'#e0eacc');
    circle(c,27,-18,2.8,'#fff8e2');
  }
  // 石拱、城砖、檐角与窄朱门都保持正立，避免竖路上的关楼倒置。
  function gateway(c,fort){
    rr(c,-40,23,80,10,3,'#554b3f');
    for(let k=0;k<3;k++)rr(c,-22-k*5,21+k*6,44+k*10,5,1,'#e5d5b0','#554636',2);
    rr(c,-34,-10,68,35,3,'#b8aa8e','#382f27',3);
    c.strokeStyle='#726144';c.lineWidth=2;
    for(const y of [1,12]){
      c.beginPath();c.moveTo(-32,y);c.lineTo(32,y);
      for(const side of [-1,1]){c.moveTo((y===1?26:20)*side,y);c.lineTo((y===1?26:20)*side,y-10);}
      c.stroke();
    }
    c.beginPath();c.moveTo(-13,24);c.lineTo(-13,9);c.arc(0,9,13,Math.PI,tau);c.lineTo(13,24);c.closePath();
    c.fillStyle='#352725';c.fill();c.lineWidth=3;c.strokeStyle='#f3ddaa';c.stroke();
    rr(c,-27,-25,54,16,1,fort?'#a33621':'#864322','#442722',3);
    for(const x of [-19,-10,10,19])rr(c,x-2,-23,4,11,1,'#f1bf6d');
    c.beginPath();c.moveTo(-42,-32);c.quadraticCurveTo(-18,-26,-9,-40);
    c.lineTo(9,-40);c.quadraticCurveTo(18,-26,42,-32);c.lineTo(33,-21);c.lineTo(-33,-21);c.closePath();
    c.fillStyle='#2a3632';c.fill();c.strokeStyle='#f5d9a1';c.lineWidth=2.5;c.stroke();
    if(fort){
      rr(c,-8,-25,16,15,1,'#f3c464','#502a1d',2);
      rr(c,-3,-22,6,9,1,CINNABAR);
    }
  }
  function trestle(c,angle){
    c.rotate(angle);
    for(let x=-39;x<44;x+=16){
      c.beginPath();c.moveTo(x-7,-33);c.lineTo(x+7,33);
      c.strokeStyle='#422e24cb';c.lineWidth=6;c.stroke();
      c.strokeStyle='#efcf97b0';c.lineWidth=2.2;c.stroke();
    }
    for(const x of [-15,9]){
      c.beginPath();c.moveTo(x-6,-17);c.lineTo(x+9,0);c.lineTo(x-6,17);
      c.strokeStyle='#6a301b';c.lineWidth=12;c.stroke();
      c.strokeStyle='#ffe6a1';c.lineWidth=6;c.stroke();
    }
  }
  function hay(c){
    // 草梗在火苗后交叠，橙红外焰与浅金焰心在黄纸上仍有明暗差。
    for(const side of [-1,1])for(let k=0;k<3;k++){
      c.beginPath();c.moveTo(-side*9,23);c.lineTo(side*(25+k*4),6-k*8);
      c.strokeStyle='#7a371e';c.lineWidth=5;c.stroke();
      c.strokeStyle='#f0bd60';c.lineWidth=2;c.stroke();
    }
    c.beginPath();c.moveTo(-1,-31);c.quadraticCurveTo(16,-19,11,-5);
    c.lineTo(19,-12);c.bezierCurveTo(36,30,-19,34,-21,7);
    c.quadraticCurveTo(-22,0,-17,-9);c.lineTo(-12,-2);c.quadraticCurveTo(0,-13,-1,-31);
    c.fillStyle='#a3311e';c.fill();c.strokeStyle='#ffdaa2';c.lineWidth=3;c.stroke();
    c.beginPath();c.moveTo(1,-9);c.bezierCurveTo(29,24,-24,28,-7,4);c.closePath();
    c.fillStyle='#ffd267';c.fill();
  }
  function landforms(c,g,path,at,T){
    const forms=g.s.landform;
    if(!forms)return;
    for(let j=1;j<path.length-1;j++){
      const kind=forms[path[j]];
      if(!kind)continue;
      if(wash[kind]&&forms[path[j-1]]!==kind){
        let end=j+1;
        while(forms[path[end]]===kind)end++;
        segmentWash(c,path,at,j,end,kind);
      }
      const p=at(path[j]),next=at(path[j+1]);
      c.save();c.translate(p.x,p.y);
      if(kind==='shoal')ripples(c,T.key==='bagua');
      if(kind==='gate')gateway(c,T.key==='hulao');
      if(kind==='slope')trestle(c,Math.atan2(next.y-p.y,next.x-p.x));
      if(kind==='oil')hay(c);
      c.restore();
    }
  }

  function mistBand(c,y,h,x0,x1,a) {
    const g=c.createLinearGradient(0,y-h,0,y+h);
    g.addColorStop(0,'rgba(247,240,214,0)');g.addColorStop(.5,'rgba(247,240,214,'+a+')');g.addColorStop(1,'rgba(247,240,214,0)');
    c.fillStyle=g;c.fillRect(x0,y-h,x1-x0,h*2);
  }
  /* 静态天气只画在底图：余烬、轻雾、斜尘。 */
  function still(c,T,rnd,g) {
    if(T.key==='bagua') {
      mistBand(c,H*.33,50,-40,W+40,.20);mistBand(c,H*.66,60,-40,W+40,.17);mistBand(c,H*.9,44,-40,W+40,.14);
    } else if(T.key==='hulao') {
      c.lineCap='round';
      for(let k=0;k<8;k++) {
        const x=rnd()*W-80,y=rnd()*H*.9,len=160+rnd()*220;
        c.strokeStyle='rgba(247,247,238,'+(.07+rnd()*.07)+')';c.lineWidth=1+rnd()*1.4;
        c.beginPath();c.moveTo(x,y);c.lineTo(x+len,y+len*.32);c.stroke();
      }
    }
  }

  /* 棋盘底图，替换原 boardArt。 */
  C.boardArt=function(c,g) {
    const path=g.s.path,at=i=>{const q=C.point(i);return {x:q.x*P,y:q.y*P};};
    const T=themeOf(g),rnd=rng(((g.s.seed|0)*7919+13)^(T.key.length*977));
    c.clearRect(0,0,W,H);c.lineCap='round';c.lineJoin='round';
    paperBase(c,T,rnd);paperDress(c,T,rnd);
    landscape(c,T,rnd);
    ruling(c,T);
    road(c,path,at,T,rnd);
    landforms(c,g,path,at,T);
    marks(c,g,path,at);
    still(c,T,rnd,g);
  };

  /* 战时天气：每帧寥寥数笔，位置只由时间推出；低特效模式直接跳过。 */
  C.drawWeather=function(c,g,t,reduced) {
    if(reduced)return;
    const T=themeOf(g),tt=t||0;
    c.save();c.lineCap='round';
    if(T.key==='bagua') {
      for(let k=0;k<3;k++) {
        const y=H*(.2+.3*k)+Math.sin(tt*.11+k*2.1)*10,w=300+k*90,x=((tt*(6+k*3)+k*380)%(W+w))-w;
        mistBand(c,y,34+k*6,x,x+w*1.5,.1);
      }
    } else if(T.key==='hulao') {
      c.strokeStyle='rgba(247,247,238,.2)';c.lineWidth=1.2;c.beginPath();
      for(let k=0;k<9;k++) {
        const len=60+k*13,u=((tt*(46+k*7)+k*197)%(W+400))-200,y=((k*113)%(H+120))-60+u*.32;
        c.moveTo(u,y);c.lineTo(u+len,y+len*.32);
      }
      c.stroke();
    } else {
      for(let k=0;k<5;k++) {
        const y=H+20-((tt*(9+k*2.4)+k*171)%(H+40));
        const x=((k*211+37)%(W-80))+40+Math.sin(tt*.7+k*1.7)*14;
        const a=.35+.35*Math.sin(tt*2.1+k*2.3);
        circle(c,x,y,4.2,'rgba(212,154,56,'+(a*.45).toFixed(3)+')');
        circle(c,x,y,1.6,'rgba(179,51,34,'+a.toFixed(3)+')');
      }
    }
    c.restore();
  };
})(window.Changban);
