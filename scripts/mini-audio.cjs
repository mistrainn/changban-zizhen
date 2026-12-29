// 在离线音频上下文中运行网页的同一份乐谱，最后由 ffmpeg 编码。
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const out = 'assets/mini/audio';
async function render(){
  const browser = await chromium.launch({channel:'chrome',headless:true});
  try {
    const page = await browser.newPage();
    await page.evaluate(()=>{window.Changban={};});
    await page.addScriptTag({path:'src/sound.js'});
    fs.mkdirSync(out,{recursive:true});
    const variants = {arrow:'arrow',charge:'charge',sweep:'sweep',attack:'pierce'};
    const names = [...Object.keys(variants),...'critical seal special skill quake urgent guard warning bossSkill kill draw move merge copy dig formation awake boss victory tactic lost ui'.split(' ')];
    for(const name of names){
      const samples=await page.evaluate(async ({name,variants})=>{
        const c=new OfflineAudioContext(1,22050,22050), fx=new Changban.Effects();
        let seed=1;
        Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
        fx.configure(true,1);
        fx.attach(c);
        const action=variants[name]?'attack':name==='quake'?'skill':name==='awake'?'formation':name;
        fx.play(action,{m:{},t:{def:{style:variants[name]}},skillStyle:name,awakened:name==='awake'?[1]:[]});
        const data=(await c.startRendering()).getChannelData(0);
        let n=data.length;
        while(n&&Math.abs(data[n-1])<.00005)n--;
        return Array.from(data.slice(0,n+220));
      },{name,variants});
      if(samples.length<=220)throw Error('音轨静音 '+name);
      execFileSync(process.env.FFMPEG||'ffmpeg',['-v','error','-y','-f','f32le','-ar','22050','-ac','1','-i','-','-b:a','48k','-map_metadata','-1',out+'/'+name+'.mp3'],
        {input:Buffer.from(new Float32Array(samples).buffer)});
    }
    console.log(names.length+' 个音效');
  } finally {await browser.close();}
}
render().catch(e=>{console.error(e);process.exitCode=1;});
