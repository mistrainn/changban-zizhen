/* 即时绘制，触点只命中当前帧的可见区域。弹窗滚动用设计稿坐标。 */
(function(C){
  'use strict';
  const ink='#24372f',jade='#20564b',red='#9e3624',gold='#edc980',ivory='#fff2cc';
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(v=>String(v).padStart(2,'0')).join(':');
  class UI {
    constructor(ctx){this.c=ctx;this.cache=new Map();this.begin();}
    begin(){this.hits=[];this.offset=0;this.clip=null;}
    gradient(y,h,...colors){
      const g=this.c.createLinearGradient(0,y,0,y+h);
      colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
    }
    box(x,y,w,h,fill,border,r=4,line=1){
      const c=this.c;c.beginPath();c.roundRect(x,y,w,h,r);
      if(fill){c.fillStyle=fill;c.fill();}
      if(border){c.lineWidth=line;c.strokeStyle=border;c.stroke();}
    }
    text(value,x,y,size=15,color=ink,align='center',max=380,brush=false){
      const c=this.c;
      c.font=size+'px '+(brush?C.platform.font:'sans-serif');
      c.fillStyle=color;c.textBaseline='middle';c.textAlign=align;
      c.fillText(String(value),x,y,max);
    }
    wrap(value,width,size){
      const key=width+'/'+size+'/'+value;
      if(this.cache.has(key))return this.cache.get(key);
      const c=this.c,lines=[];c.font=size+'px sans-serif';
      for(const part of String(value).split('\n')){
        let line='';
        for(const ch of part){
          if(line&&c.measureText(line+ch).width>width){lines.push(line);line='';}
          line+=ch;
        }
        lines.push(line);
      }
      if(this.cache.size>=400)this.cache.clear();
      this.cache.set(key,lines);return lines;
    }
    paragraph(value,x,y,width,size=14,color=ink){
      for(const line of this.wrap(value,width,size)){
        if(!this.clip||y+this.offset+size+6>this.clip.top&&y+this.offset<this.clip.end)
          this.text(line,x,y+size/2+3,size,color,'left',width);
        y+=size+7;
      }
      return y;
    }
    hit(id,x,y,w,h,fn){
      y+=this.offset;
      const t=this.clip?Math.max(y,this.clip.top):y,b=this.clip?Math.min(y+h,this.clip.end):y+h;
      if(t<b)this.hits.push({id,x,y:t,w,h:b-t,fn});
    }
    find(x,y){
      for(let i=this.hits.length-1;i>=0;i--){
        const b=this.hits[i];
        if(x>=b.x&&x<b.x+b.w&&y>=b.y&&y<b.y+b.h)return b;
      }
    }
    button(id,label,x,y,w,h,fn,style='paper',size=16){
      const [hi,lo,edge,fg]={
        paper:['#fff5d8','#e8d4aa','#aa8552',ink],jade:['#327164','#164339','#15392e',ivory],
        red:['#bd5033','#86281c','#631d13',ivory],dark:['#3a5046','#172f2c','#af925d',gold],
        off:['#dfd3b6','#d9c9a6','#b6a585','#81735d']
      }[style];
      const pressed=(this.pointer?.hit?.id===id||this.pointer?.hit?.id===id+'Touch')&&!this.pointer.moved;
      const oy=pressed?2:0;
      this.box(x,y+2,w,h,'#38230f60',null,5);
      this.box(x,y+oy,w,h,this.gradient(y+oy,h,hi,lo),edge,5);
      this.box(x+2.5,y+2.5+oy,w-5,h-5,null,'#fff3c94d',3);
      this.text(label,x+w/2,y+h/2+.5+oy,size,fg,'center',w-9,size>=18);
      if(fn)this.hit(id,x,y,w,h,fn);
    }
    modal(page,title,body,close,footer){
      this.begin();
      const H=C.platform.view.H;
      // 首战引导需要留出阵型示意和导入提示，其他轻弹窗保持紧凑。
      const intro=page.id==='welcome';
      const smallHeight=intro?410:362;
      const top=page.small?(H-smallHeight)/2:24,h=page.small?smallHeight:H-48;
      const c=this.c;
      c.fillStyle='rgba(10,21,19,.72)';c.fillRect(-400,-400,1190,H+800);
      this.box(13,top+5,364,h,'#191910',null,10);
      this.box(13,top,364,h,this.gradient(top,h,'#fff4d7','#ead9b5'),gold,9,2);
      this.box(18,top+5,354,h-10,null,'#bd9b65',5);
      this.box(22,top+9,346,49,this.gradient(top,60,'#326354','#193b35'),'#86683d');
      this.text(title,37,top+34,25,ivory,'left',255,true);
      if(close){
        this.button('close','返回',299,top+16,60,34,close,'dark',14);
        // 返回按钮的可点区域略大于视觉按钮，适配单手触控和刘海屏边缘。
        this.hit('closeTouch',286,top+9,86,48,close);
      }
      const start=top+64,end=top+h-(footer?66:15);
      page.top=start;page.end=end;
      this.clip=page;this.offset=start-page.y;
      c.save();c.beginPath();c.rect(24,start,342,end-start);c.clip();c.translate(0,this.offset);
      const bottom=body(8)+10;
      c.restore();this.offset=0;this.clip=null;
      page.max=Math.max(0,bottom-(end-start));
      if(page.max){
        const len=(end-start)**2/bottom;
        this.box(363,start+clamp(page.y,0,page.max)/page.max*(end-start-len),3,len,'#967641',null,1);
      }
      footer?.(end+6);
    }
  }
  class ScrollView {
    constructor(id,data,small=false){Object.assign(this,{id,data,small,y:0,v:0,max:0});}
    drag(delta,ms){
      if(!this.max)return;
      this.v=clamp(delta*1000/Math.max(12,ms),-1800,1800);
      this.y=clamp(this.y+delta,-32,this.max+32);
    }
    tick(dt){
      const target=clamp(this.y,0,this.max);
      if(this.y!==target){
        this.v=0;this.y+= (target-this.y)*Math.min(1,dt*18);
        if(Math.abs(target-this.y)<.5)this.y=target;
      }else if(Math.abs(this.v)>4){
        this.y+=this.v*dt;this.v*=Math.exp(-6*dt);
      }else return false;
      return true;
    }
  }
  Object.assign(C,{UI,ScrollView,colors:{ink,jade,red,gold,ivory},clock,clamp});
})(globalThis.Changban);
