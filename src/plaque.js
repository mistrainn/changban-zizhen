/* 连匾只消费已成阵的武将，不改变单字位置和战斗坐标。尺寸单位为 96px 一格。 */
(function(C){
  'use strict';
  const P=96,dirs=['t','r','b','l'],dx=[1,0,-1,0],dy=[0,1,0,-1];
  // 每条有向边右手边都是玉料。角点有两个出口时优先右转，内孔自然反向绕行。
  function outlines(edges){
    const key=(x,y,d)=>((y*(C.COLS+1)+x)*4+d);
    const rest=new Map(edges.map(e=>[key(e.x,e.y,e.d),e])),loops=[];
    for(const [start,e] of rest){
      const loop=[];
      let {x,y,d}=e;
      do{
        rest.delete(key(x,y,d));
        x+=dx[d];y+=dy[d];
        const next=[1,0,3].map(n=>(d+n)%4).find(n=>key(x,y,n)===start||rest.has(key(x,y,n)));
        if(next!==d)loop.push({x:x*P,y:y*P,d,next});
        d=next;
      }while(key(x,y,d)!==start);
      loops.push(loop);
    }
    return loops;
  }
  function curves(loops,inset){
    return loops.map(loop=>loop.map(({x,y,d,next})=>{
      x-=inset*(dy[d]+dy[next]);y+=inset*(dx[d]+dx[next]);
      const r=(d+1)%4===next?13-inset:inset+2;
      return [x-r*dx[d],y-r*dy[d],x,y,x+r*dx[next],y+r*dy[next]];
    }));
  }
  // rebuild 每次都会产生新的 groups。同一次合字可能同时触发 move、formation 和 drawGrid。
  const plans=new WeakMap();
  function layout(game){
    if(plans.has(game.groups))return plans.get(game.groups);
    const cells=new Map(),teams=[];
    for(const team of game.groups){
      const ids=new Set(team.flatMap(t=>[t.left,t.right])),edges=[];
      const lift=[...ids].some(i=>game.s.ground[i]==='high')&&![...ids].some(i=>C.row(i)===0)?14:0;
      const group={ids,lift,team};
      for(const i of ids){
        const x=C.col(i),y=C.row(i),joins=[];
        for(let d=0;d<4;d++){
          const nx=x+dy[d],ny=y-dx[d];
          if(nx>=0&&nx<C.COLS&&ids.has(ny*C.COLS+nx))joins.push(dirs[d]);
          else edges.push({x:x+Number(d===1||d===2),y:y+Number(d>=2),d});
        }
        cells.set(i,{joins,group});
      }
      group.loops=outlines(edges);teams.push(group);
    }
    const plan={cells,teams};
    plans.set(game.groups,plan);
    return plan;
  }
  C.plaque={layout,curves};
})(globalThis.Changban);
