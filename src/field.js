/* 字镇山河 | 纯规则模块，无 DOM 依赖。位置为行优先的一维格号，出战区在前。 */
(function (root) {
  'use strict';
  const COLS=10, ROWS=9, FIELD=COLS*ROWS, PACK=5, STASH=FIELD+PACK, BENCH=PACK+1, SIZE=FIELD+BENCH;
  const STEP=1/60, VERSION=5, LIFE=5, TOOL='铲', SHADOW='影', MAX_STAR=7;
  const dirs=[[-1,0],[1,0],[0,-1],[0,1]];
  const row=i=>Math.floor(i/COLS), col=i=>i%COLS, cell=(x,y)=>y*COLS+x;
  const inside=(x,y)=>x>=0&&x<COLS&&y>=0&&y<ROWS;
  const point=i=>({x:col(i)+.5,y:row(i)+.5});
  const neighbors=i=>dirs.map(([x,y])=>[col(i)+x,row(i)+y]).filter(p=>inside(...p)).map(p=>cell(...p));
  const near=Array.from({length:FIELD},(_,i)=>neighbors(i));
  const dist2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2;
  const adjacent=(a,b)=>a>=0&&b>=0&&a<FIELD&&b<FIELD&&col(a)<COLS-1&&b===a+1;
  const has=(o,key)=>Object.prototype.hasOwnProperty.call(o,key);
  const pick=(xs,random)=>xs[Math.floor(random()*xs.length)];
  const clone=data=>JSON.parse(JSON.stringify(data));
  function shuffle(xs,random) {
    for(let i=xs.length-1;i>0;i--) {
      const j=Math.floor(random()*(i+1)); [xs[i],xs[j]]=[xs[j],xs[i]];
    }
    return xs;
  }
  function stepRandom(source,key) {
    let x=source[key]>>>0||21471;
    x^=x<<13; x^=x>>>17; x^=x<<5;
    source[key]=x>>>0;
    return source[key]/4294967296;
  }

  const border=i=>col(i)===0||col(i)===COLS-1||row(i)===0||row(i)===ROWS-1;

  function pathAt(path,d) {
    const p=Math.max(0,Math.min(d,path.length-1)),i=Math.min(path.length-2,Math.floor(p));
    const a=point(path[i]),b=point(path[i+1]),r=p-i;
    return {x:a.x+(b.x-a.x)*r,y:a.y+(b.y-a.y)*r};
  }

  // 统计非道路地块中 2×2 与 2×3/3×2 连通矩形区块数量，确保能拼出武将
  function countBlocks(road) {
    let b22=0, b23=0;
    for(let y=0;y<=ROWS-2;y++) {
      for(let x=0;x<=COLS-2;x++) {
        if(!road.has(cell(x,y))&&!road.has(cell(x+1,y))&&!road.has(cell(x,y+1))&&!road.has(cell(x+1,y+1))) {
          b22++;
        }
      }
    }
    for(let y=0;y<=ROWS-2;y++) {
      for(let x=0;x<=COLS-3;x++) {
        let ok=true;
        for(let dy=0;dy<2&&ok;dy++)for(let dx=0;dx<3&&ok;dx++)if(road.has(cell(x+dx,y+dy)))ok=false;
        if(ok)b23++;
      }
    }
    for(let y=0;y<=ROWS-3;y++) {
      for(let x=0;x<=COLS-2;x++) {
        let ok=true;
        for(let dy=0;dy<3&&ok;dy++)for(let dx=0;dx<2&&ok;dx++)if(road.has(cell(x+dx,y+dy)))ok=false;
        if(ok)b23++;
      }
    }
    return {b22,b23};
  }


  // 黄金格必须正贴一路，且周围八格中至少四格能接敌。
  function mapStats(path) {
    const road=new Set(path);
    const land=near.map((_,i)=>i).filter(i=>!road.has(i));
    const edge=land.filter(i=>near[i].some(j=>road.has(j)));
    const gold=edge.filter(i=>path.filter(j=>Math.abs(col(i)-col(j))<=1&&Math.abs(row(i)-row(j))<=1).length>=4);
    let turns=0;
    for(let i=1;i<path.length-1;i++)if(path[i+1]-path[i]!==path[i]-path[i-1])turns++;
    return {road,land,edge,gold,turns,...countBlocks(road)};
  }
  function connected(path) {
    if(!Array.isArray(path)||path.length<2||path.length>FIELD)return false;
    const road=new Set(path);
    return path.length===road.size&&path.every((i,k)=>Number.isInteger(i)&&i>=0&&i<FIELD&&
      (!k||near[i].includes(path[k-1]))&&near[i].filter(j=>road.has(j)).length===(k===0||k===path.length-1?1:2));
  }
  // 共用首字与末字各有一条延伸方向，且刚成将时就能覆盖至少三格道路。
  function openingPairs(path,{road,land}) {
    const result=[];
    for(const i of land){
      const next=forward(i).filter(n=>!road.has(n));
      if(next.length<2)continue;
      for(const j of next){
        if(!near[j].some(n=>n<j&&n!==i&&!road.has(n)))continue;
        const a=point(i),b=point(j),mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
        if(path.filter(k=>dist2(mid,point(k))<=1.9**2).length>=3)result.push([i,j]);
      }
    }
    return result;
  }
  function validConstraints(path) {
    if(path.length<35||path.length>43||!connected(path)||!border(path[0])||!border(path[path.length-1]))return false;
    const stats=mapStats(path),{edge,gold,turns,b22,b23}=stats;
    return turns>=10&&edge.length>=32&&edge.length<=49&&gold.length>=12&&gold.length<=24&&
      b22>=3&&b23>=1&&openingPairs(path,stats).length>0;
  }
  // 有界搜索，允许贴边绕行，禁止自交、捷径和死循环。保底路线也遵守同一套约束。
  const fallback=[50,51,61,71,72,82,83,84,85,75,65,66,56,57,58,48,38,39,29,19,18,17,7,6,5,15,14,24,34,44,43,42,32,22,21,20,10,0,1,2];
  function route(random) {
    for(let attempt=0;attempt<16;attempt++){
      const vertical=random()<.5,side=random()<.5;
      const start=vertical?cell(1+Math.floor(random()*(COLS-2)),side?0:ROWS-1):
        cell(side?0:COLS-1,1+Math.floor(random()*(ROWS-2)));
      const head=near[start].find(i=>!border(i));
      const path=[start,head],seen=new Set(path);
      const target=35+Math.floor(random()*8);
      let steps=550;
      function walk(turns) {
        if(--steps<0)return false;
        const i=path[path.length-1],prev=path[path.length-2];
        if(path.length>=target&&turns>=10&&border(i)&&
          Math.abs(row(start)-row(i))+Math.abs(col(start)-col(i))>=5&&validConstraints(path))return true;
        if(path.length>=43)return false;
        const choices=shuffle([...near[i]],random);
        if(path.length>=target-2)choices.sort((a,b)=>Number(border(b))-Number(border(a)));
        for(const j of choices) {
          if(steps<=0)break;
          if(seen.has(j)||near[j].some(k=>k!==i&&seen.has(k)))continue;
          seen.add(j);path.push(j);
          if(walk(turns+Number(j-i!==i-prev)))return true;
          seen.delete(j);path.pop();
        }
        return false;
      }
      if(walk(0))return path;
    }
    const flipX=random()<.5,flipY=random()<.5;
    const path=fallback.map(i=>cell(flipX?COLS-1-col(i):col(i),flipY?ROWS-1-row(i):row(i)));
    return random()<.5?path.reverse():path;
  }
  const forward=i=>near[i].filter(j=>j>i);
  function newMap(random) {
    const path=route(random),stats=mapStats(path),{edge,road}=stats,open=Array(FIELD).fill(false);
    const starts=pick(openingPairs(path,stats),random).slice();
    const available=i=>!starts.includes(i)&&!near[i].some(j=>starts.includes(j));
    const first=shuffle(edge.filter(i=>near[i].some(j=>road.has(j)&&path.indexOf(j)<path.length*.58)),random);
    const want=random()<.5?6:7;
    for(const i of [...first.slice(0,5),...shuffle(edge.slice(),random)]){
      if(starts.length===want)break;
      if(available(i))starts.push(i);
    }
    starts.forEach(i=>open[i]=true);
    return {path,open,starts};
  }

  const field={STASH,SHADOW,COLS,ROWS,FIELD,PACK,BENCH,SIZE,STEP,VERSION,LIFE,TOOL,MAX_STAR,row,col,cell,point,near,forward,
    dist2,adjacent,has,pick,clone,shuffle,stepRandom,pathAt,connected,mapStats,validConstraints,route,newMap};
  if(typeof module!=='undefined'&&module.exports)module.exports=field;
  else root.Changban=field;
})(globalThis);
