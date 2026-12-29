/* Canvas 浏览器宿主。 */
globalThis.Changban.web={
  canvas:()=>document.createElement('canvas'),
  mount:screen=>document.body.appendChild(screen),
  storage:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v)},
  size:()=>({windowWidth:innerWidth,windowHeight:innerHeight,pixelRatio:devicePixelRatio}),
  bind({screen,app,input,view,cancel,fit,hide,show}){
      for(const event of ['down','move','up','cancel'])screen.addEventListener('pointer'+event,e=>input(event,e));
      screen.addEventListener('wheel',e=>{e.preventDefault();app.scroll(e.deltaY/view.scale);},{passive:false});
      addEventListener('resize',fit);addEventListener('blur',cancel);
      addEventListener('pagehide',hide);addEventListener('pageshow',show);
      document.addEventListener('visibilitychange',()=>document.hidden?hide():show());
  }
};
