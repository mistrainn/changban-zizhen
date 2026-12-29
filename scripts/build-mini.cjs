/* 与浏览器入口共用加载顺序。闭包内使用各模块的浏览器导出分支，不需要 DOM 或全局 require。 */
const fs=require('node:fs');
const path=require('node:path');
const esbuild=require('esbuild');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
function loadConfig(env){
  const release=env.WX_RELEASE==='1';
  const profile=env.WX_CONFIG|| (release?'release':'test');
  const defaultFile=path.join(root,'config','wechat.'+profile+'.json');
  const file=env.WX_CONFIG_FILE||defaultFile;
  let saved={};
  if(fs.existsSync(file))saved=JSON.parse(fs.readFileSync(file,'utf8'));
  const appid=env.WX_APPID||saved.appid||'';
  const rewarded=env.WX_REWARDED_ID||saved.rewarded||'';
  const interstitial=env.WX_INTERSTITIAL_ID||saved.interstitial||'';
  if(release&&(!/^wx[a-f0-9]{16}$/i.test(appid)||!/^adunit-[\da-z]+$/i.test(rewarded)))
    throw Error('正式构建需要有效的 AppID 和 WX_REWARDED_ID。请使用未纳入版本库的 config/wechat.release.json，或传入 WX_* 环境变量');
  if(!release&&!appid)throw Error('测试构建缺少 AppID。请填写 config/wechat.test.json');
  return {profile,appid,config:{rewarded,interstitial}};
}
function build(out=path.join(root,'dist/wechat'),env=process.env){
  const files=Array.from(read('canvas.html').matchAll(/<script src="(src\/[\w/]+\.js)"/g),m=>m[1])
    .filter(file=>!['src/sound.js','src/canvas/web.js'].includes(file));
  const {profile,appid,config}=loadConfig(env);
  const source='(function(globalThis){\n'+files.map(read).join('\n;\n')+
    '\n globalThis.Changban.startCanvas('+JSON.stringify(config)+');\n})({});';
  const {code}=esbuild.transformSync(source,{target:'es2018',minify:true,charset:'utf8',
    define:{module:'undefined',require:'undefined'},treeShaking:true});
  fs.mkdirSync(path.join(out,'assets'),{recursive:true});
  const write=(key,value)=>fs.writeFileSync(path.join(out,key),typeof value==='string'?value:JSON.stringify(value,null,2)+'\n');
  write('game.js',code);
  write('game.json',{deviceOrientation:'portrait',showStatusBar:false});
  write('project.config.json',{appid,compileType:'game',projectname:'zizhen-canvas-'+profile,
    setting:{es6:false,minified:false,urlCheck:true},description:'字镇山河 Canvas 2D 微信小游戏 · '+profile});
  for(const f of ['brush.ttf','audio'])fs.cpSync(path.join(root,'assets/mini',f),path.join(out,'assets',f),{recursive:true});
  fs.copyFileSync(path.join(root,'assets/OFL.txt'),path.join(out,'assets/OFL.txt'));
  return code;
}
module.exports=build;
if(require.main===module){
  build();
  const profile=process.env.WX_CONFIG||(process.env.WX_RELEASE==='1'?'release':'test');
  console.log('微信小游戏工程 dist/wechat · 配置 '+profile+' · 来源 '+
    (process.env.WX_CONFIG_FILE||'config/wechat.'+profile+'.json')+' · '+
    (process.env.WX_REWARDED_ID?'已配置激励视频':'激励视频关闭'));
}
