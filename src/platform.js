/* 一个可见画布，坐标统一为宽 390 的竖屏设计稿。首个 createCanvas 必须留给主屏。 */
(function(C){
  'use strict';
  const measure=()=>({cell:view.scale*37,ratio:view.ratio,limit:1.35});
  const api=typeof wx==='undefined'?null:wx;
  const create=()=>api?api.createCanvas():C.web.canvas();
  function canvas(){
    const cv=create(),c=cv.getContext('2d');
    if(!c.canvas)c.canvas=cv;
    if(!c.roundRect)c.roundRect=(x,y,w,h,r)=>{
      r=Math.min(w/2,h/2,r);
      c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
      c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();
    };
    if(!c.ellipse)c.ellipse=(x,y,a,b,rot,start,end)=>{
      c.save();c.translate(x,y);c.rotate(rot);c.scale(a,b);c.arc(0,0,1,start,end);c.restore();
    };
    if(!c.setLineDash)c.setLineDash=()=>{};
    return cv;
  }
  const screen=canvas(),view={};
  let font="Zhen, STKaiti, KaiTi, serif";
  if(api){
    font='sans-serif';
    try{font=api.loadFont('assets/brush.ttf')||font;}catch{}
    try{api.showShareMenu({menus:['shareAppMessage']});}catch{}
    api.onShareAppMessage?.(()=>({title:'字镇山河 · 拼字成将，守住王城'}));
  }else C.web.mount(screen);
  const storage=api?{
    getItem:k=>api.getStorageSync(k)||null,
    setItem:(k,v)=>api.setStorageSync(k,v)
  }:C.web.storage;
  function resize(){
    const info=api?(api.getWindowInfo?.()||api.getSystemInfoSync()):
      C.web.size();
    const {windowWidth:w,windowHeight:h,safeArea:a}=info;
    let top=a?.top||0;
    const menu=api?.getMenuButtonBoundingClientRect?.();
    if(menu?.bottom>top)top=menu.bottom+4;
    const left=a?.left||0,width=Math.min(w,a?.right||w)-left,height=Math.min(h,a?.bottom||h)-top;
    const scale=Math.min(width/390,height/678),H=Math.min(854,height/scale);
    const ratio=Math.min(3,info.pixelRatio||1,2400/Math.max(w,h));
    Object.assign(view,{ratio,scale,H,width:w,height:h,x:left+(width-390*scale)/2,y:top+(height-H*scale)/2});
    screen.width=Math.round(w*ratio);screen.height=Math.round(h*ratio);
  }
  function bind(app){
    let id=null;
    let last=null;
    const cancel=()=>{id=null;last=null;app.cancel();};
    const list=(event,kind)=>{
      const asArray=value=>value?Array.from(value):[];
      const changed=asArray(event?.changedTouches);
      const touches=asArray(event?.touches);
      // 模拟器和部分旧基础库在 move 事件中只给 touches，真机通常给两者。
      const groups=kind==='move'?[changed,touches]:[changed,touches];
      for(const group of groups){
        const touch=group.find(t=>id===null||t.identifier===id);
        if(touch)return touch;
      }
      return null;
    };
    const hasTouch=e=>Array.from(e?.changedTouches||[]).length>0||Array.from(e?.touches||[]).length>0;
    const coordinate=(touch,axis)=>{
      const key=axis==='x'?['clientX','pageX','x']:['clientY','pageY','y'];
      for(const name of key)if(touch?.[name]!==undefined&&touch[name]!==null)return Number(touch[name]);
      return NaN;
    };
    function input(kind,e){
      if(kind==='cancel')return cancel();
      const touchEvent=api&&(e?.changedTouches!==undefined||e?.touches!==undefined);
      const p=api?(touchEvent?list(e,kind):e):e;
      // 开发者工具部分版本的 TouchEnd 会同时省略 changedTouches 和 touches。
      // 仍然要把最后一个 up 交给游戏，否则点击只会留下悬挂指针。
      if(!p){
        if(api&&kind==='up'&&id!==null&&last&&!hasTouch(e)){
          const ended=last;id=null;last=null;
          app.input('up',(ended.x-view.x)/view.scale,(ended.y-view.y)/view.scale);
        }
        return;
      }
      const key=api?(touchEvent?p.identifier:(p.pointerId??0)):p.pointerId;
      if(kind==='down'){
        if(id!==null||(!touchEvent&&e.button!==undefined&&e.button!==0))return;
        id=key;
        // 开发者工具用脚本合成 pointer 事件时可能没有可捕获的原生指针。
        // 真机和真实浏览器事件仍会正常捕获，合成事件则继续交给游戏层处理。
        try{screen.setPointerCapture?.(key);}catch{}
      }else if(id===null||id!==key)return;
      const x=coordinate(p,'x'),y=coordinate(p,'y');
      if(!Number.isFinite(x)||!Number.isFinite(y))return;
      last={x,y};
      if(kind==='up'){id=null;last=null;}
      app.input(kind,(x-view.x)/view.scale,(y-view.y)/view.scale);
    }
    const fit=()=>{cancel();resize();app.resize();};
    const hide=()=>{cancel();app.hide();};
    const show=()=>{app.show();fit();};
    if(api){
      api.onTouchStart(e=>input('down',e));api.onTouchMove(e=>input('move',e));
      api.onTouchEnd(e=>input('up',e));api.onTouchCancel(cancel);
      // 开发者工具的模拟画布在部分版本只派发原生事件，真机仍使用上面的 wx 回调。
      if(typeof screen.addEventListener==='function'){
        screen.addEventListener('touchstart',e=>input('down',e));
        screen.addEventListener('touchmove',e=>input('move',e));
        screen.addEventListener('touchend',e=>input('up',e));
        screen.addEventListener('touchcancel',cancel);
        screen.addEventListener('pointerdown',e=>input('down',e));
        screen.addEventListener('pointermove',e=>input('move',e));
        screen.addEventListener('pointerup',e=>input('up',e));
        screen.addEventListener('pointercancel',cancel);
        screen.addEventListener('mousedown',e=>input('down',e));
        screen.addEventListener('mousemove',e=>input('move',e));
        screen.addEventListener('mouseup',e=>input('up',e));
      }
      api.onHide(hide);api.onShow(show);api.onWindowResize?.(fit);
    }else{
      C.web.bind({screen,app,input,view,cancel,fit,hide,show});
    }
  }
  resize();
  C.platform={api,canvas,screen,storage,font,view,bind,measure};
})(globalThis.Changban);
