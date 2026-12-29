/* 原网页和演示页的 DOM 图层与 14° 透视。纯画布入口不加载。 */
(function(C){
  'use strict';
  const P=96,dirs=['t','r','b','l'];
  C.platform={
    canvas:id=>id?document.getElementById(id):document.createElement('canvas'),
    reduced:()=>matchMedia('(prefers-reduced-motion:reduce)').matches,
    measure(){
      const board=document.getElementById('board');
      return {cell:(board.offsetWidth||board.getBoundingClientRect().width)/C.COLS,ratio:devicePixelRatio||1,limit:2.65};
    }
  };
  function path(loops,inset){
    return C.plaque.curves(loops,inset).map(loop=>loop.map(([a,b,x,y,u,v],i)=>
      (i?'L':'M')+a+' '+b+'Q'+x+' '+y+' '+u+' '+v).join('')+'Z').join('');
  }
  function mount(root,plan){
    const shapes=plan.teams.map(({loops,lift})=>{
      const d=path(loops,3);
      const support=lift?'<path d="'+d+'" transform="translate(2 14)" fill="#243e3c" stroke="#304748" stroke-width="3"/>'+
        '<path d="'+d+'" transform="translate(1 10)" fill="#416460" stroke="#b0b594" stroke-width="2"/>':'';
      return '<g transform="translate(0 '+(-lift)+')">'+support+
        '<path d="'+d+'" transform="translate(1 6)" fill="#132624" stroke="#382c1c" stroke-width="3"/>'+
        '<path d="'+d+'" fill="url(#plaque-jade)" stroke="#513615" stroke-width="5"/>'+
        '<path d="'+d+'" fill="none" stroke="url(#plaque-gilt)" stroke-width="3"/>'+
        '<path d="'+path(loops,6)+'" fill="none" stroke="#edcd80" stroke-width="1.35"/></g>';
    }).join('');
    root.innerHTML=shapes?'<svg class="plaques" viewBox="0 0 960 864" preserveAspectRatio="none"><defs>'+
      '<linearGradient id="plaque-jade" x2=".35" y2="1"><stop stop-color="#326958"/><stop offset="1" stop-color="#122e2d"/></linearGradient>'+
      '<linearGradient id="plaque-gilt" x2=".3" y2="1"><stop stop-color="#fff0b5"/><stop offset=".46" stop-color="#c58d3a"/><stop offset=".7" stop-color="#f7d78e"/><stop offset="1" stop-color="#976122"/></linearGradient>'+
      '</defs>'+shapes+'</svg>':'';
  }
  function decorate(b,i,plan){
    const part=plan.cells.get(i);
    b.classList.toggle('top-row',C.row(i)===0);
    b.classList.toggle('joined',!!part);
    for(const d of dirs)b.classList.toggle('join-'+d,!!part?.joins.includes(d));
    b.style.setProperty('--row',C.row(i));
    b.style.setProperty('--lift',-(part?.group.lift||0)/P+'em');
  }
  function seal(root,t,plan){
    const node=document.createElement('span'),part=plan.cells.get(t.left);
    node.className='bond'+(t.vertical?' vertical':'')+(t.disabled?' sealed':'')+(t.awake?' ascended':'')+(t.bonds.length?' tied':'');
    node.dataset.king=t.awake?'觉':'将';
    node.style.left=t.x/C.COLS*100+'%';
    node.style.top=(t.y-(part?.group.lift||0)/P)/C.ROWS*100+'%';
    for(const other of part?.group.team||[]){
      if(other===t)continue;
      if(t.vertical===other.vertical){
        if(other.right===t.left)node.style.setProperty('--start','.46em');
        if(other.left===t.right)node.style.setProperty('--end','.46em');
      }else if(!t.vertical&&other.right===t.left){
        node.classList.add('corner');
      }
    }
    node.innerHTML='<i></i>';root.append(node);
    return node;
  }
  // 棋盘绕中心作 perspective(depth) rotateX(tiltDeg) 透视倾倒后的精确逆投影。
  // view={rect,w,h,tilt,depth}，返回局部棋盘格坐标 {cx,cy}；tilt=0 时退化为线性映射。
  function unproject(x,y,view){
    const r=view.rect,w=view.w||r.width,h=view.h||r.height;
    const deg=Number.isFinite(view.tilt)?view.tilt:0,D=Number.isFinite(view.depth)?view.depth:0;
    if(!deg||D<=0){
      return {cx:(x-r.left)/(r.width/C.COLS),cy:(y-r.top)/(r.height/C.ROWS)};
    }
    const rad=deg*Math.PI/180,sin=Math.sin(rad),cos=Math.cos(rad);
    const halfH=h/2;
    const topY=(-halfH*cos*D)/(D+halfH*sin);
    const originX=(r.left+r.right)/2,originY=r.top-topY;
    const sx=x-originX,sy=y-originY;
    const denom=D*cos+sy*sin;
    if(denom<=1e-3)return {cx:-1,cy:-1};
    const v=(sy*D)/denom;
    const scale=D/(D-v*sin);
    const u=sx/scale;
    return {cx:(u+w/2)/(w/C.COLS),cy:(v+halfH)/(h/C.ROWS)};
  }
  Object.assign(C.plaque,{mount,decorate,seal,unproject});
})(globalThis.Changban);
