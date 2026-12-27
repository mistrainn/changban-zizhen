/* 所有距离以格计，时间以秒计。冷却、控制抗性、技能和索敌规则分别定义。 */
(function(root){
  'use strict';
  const soldiers={
    刀:{title:'刀兵',style:'whirl',tag:'近身清群',atk:18,cd:.86,range:1.43,color:'#a73c26',
      desc:'横扫目标周围 1.15 格。每第 3 次攻击扩大至 1.6 格，并使敌人流血 3 秒，期间无法接受军医治疗。'},
    枪:{title:'枪兵',style:'pierce',tag:'贯穿破甲',atk:14,cd:1.04,range:2.05,color:'#225e86',
      desc:'沿路贯穿最多 4 人，无视护甲并使护甲失效 2.4 秒。打护盾造成双倍伤害。'},
    弓:{title:'弓兵',style:'execute',tag:'远程收割',atk:9,cd:.64,range:3.25,color:'#14654d',
      desc:'优先射击离城门最近的敌人。对生命低于 35% 的目标造成 2.4 倍伤害。标记目标 2 秒，后续友军伤害提高 15%。'},
    骑:{title:'骑兵',style:'charge',tag:'拦截快马',atk:12,cd:1.18,range:2.12,color:'#735584',
      desc:'优先拦截疾兵。冲击前后 3 人，减速 45% 持续 1.8 秒，击退 0.24 格，打断疾驰。'},
    索:{title:'绊马索',style:'rope',tag:'夹道布索',atk:0,cd:0,range:4,support:true,color:'#a06828',
      desc:'隔着道路与同一行或列的另一名兵相连，最远 4 格。过索的敌人减速至少 55%，持续 2.4 秒。只拦截，不攻击。'},
    谋:{title:'谋士',style:'advisor',tag:'协同增益',atk:0,cd:0,range:1.95,support:true,color:'#40599a',
      desc:'周围 1.95 格内的兵将增加 20% 攻击和 15% 攻速。升星强化光环，只取最高星。自身不攻击。'}
  };

  function hero(style,atk,cd,range,skillName,skillCd,skillStyle,color,desc) {
    return {style,atk,cd,range,skillName,skillCd,skillStyle,color,desc};
  }
  const heroes={
    赵云:hero('spear',23,.57,2.52,'七进七出',6,'dash','#207694','普攻贯穿两人。穿梭 7 次，每段造成 1.55 倍穿甲伤害，反复突刺未倒的敌人。'),
    岳云:hero('smash',36,.96,1.95,'金锤破阵',6.6,'hammer','#aa5c12','重锤溅射。双锤砸碎最密集处 1.6 格内的护盾，造成 4 倍伤害并震晕 1.6 秒。'),
    岳飞:hero('hunt',26,.72,2.62,'直捣黄龙',8,'pillar','#157467','优先攻击敌将，普攻对其增伤 65%。锁定敌将或最强敌人，造成 7 倍穿甲伤害，剩余 20% 生命时斩杀。'),
    张飞:hero('roar',28,.95,1.92,'当阳怒吼',7,'roar','#ad3926','近身群攻。怒吼造成 3 倍伤害，震晕 2.3 秒，破甲 4 秒。'),
    张辽:hero('charge',27,.84,2.12,'威震逍遥津',6.8,'raid','#ab5d23','突击疾兵。追逐最前方 4 人，造成 3.5 倍伤害并把他们击退 2.4 格。'),
    张良:hero('net',19,.83,2.58,'运筹帷幄',8,'order','#366880','双目标减速。号令周围 2.6 格的友军，攻击间隔缩短 35%，持续 4 秒。'),
    张角:hero('arc',22,.84,2.45,'天公雷法',7.5,'thunder','#7650aa','电弧弹射 3 人。雷击至多 6 人，造成 3.8 倍穿甲伤害并打断蓄力。'),
    李白:hero('sweep',26,.71,2.15,'青莲剑歌',6.4,'poem','#237b83','剑气横扫。五道剑光斩向范围内所有敌人，每道造成 0.9 倍伤害，自身攻速翻倍 2 秒。'),
    白起:hero('hunt',33,.89,2.2,'长平杀阵',7.6,'reap','#993045','优先对付敌将。对附近敌人造成 3.5 倍伤害，斩杀余血低于 35% 的普通敌人或低于 12% 的敌将。'),
    李广:hero('arrow',21,.64,3.56,'百步穿杨',6.7,'volley','#94631d','每第 4 箭暴击。齐射 6 支穿甲箭，每箭 1.65 倍，自动转向前排存活目标。'),
    李牧:hero('pierce',24,.84,2.27,'雁门箭阵',7,'rain','#206b52','长矛贯穿破甲。向最密集处布下 3 秒箭雨，每半秒造成 0.85 倍穿甲伤害。'),
    李信:hero('spear',31,.82,2.3,'轻骑破袭',6.5,'rush','#8e4c23','双目标突刺。穿透沿路相邻的 6 名敌人，造成 3.6 倍伤害，击破后立刻再刺一次。'),
    李靖:hero('pierce',24,.86,2.52,'夜袭阴山',7.8,'breach','#365681','贯穿破甲。粉碎范围内全部护盾，使敌人 4 秒内受到的伤害增加 40%，并造成 3 倍伤害。'),
    韩信:hero('net',20,.79,2.61,'十面埋伏',7.8,'ambush','#256c63','双目标减速。埋伏持续 4 秒，范围内敌人减速 60%、受到伤害增加 25%，每半秒受伤。'),
    杜牧:hero('arc',21,.89,2.5,'赤壁东风',7.5,'fire','#ae4721','折扇弹射 3 人。点燃周围敌军，持续 5 秒，每秒造成 1.6 倍伤害。'),
    杜甫:hero('arrow',19,.67,2.93,'春夜喜雨',9,'spring','#366f94','第四击暴击。春雨造成 3 倍范围伤害，解除所有冰封，并使其他武将的技能冷却缩短 2 秒，其他杜甫除外。'),
    关羽:hero('sweep',39,1.04,2.03,'青龙偃月',7.2,'crescent','#14614a','横斩成群敌人。大范围挥刀造成 4.2 倍伤害，每击败一人额外获得 1 枚桃子。'),
    项羽:hero('smash',43,1.06,1.96,'力拔山兮',8,'quake','#953728','重击溅射。震地造成 4 倍伤害，击退周围敌军 2 格，令其减速 2 秒。')
  };
  const basics=Object.keys(soldiers), frontline=basics.filter(k=>!soldiers[k].support), names=Object.keys(heroes);
  const glyphs=[...new Set(names.join(''))];
  const partners=Object.fromEntries(glyphs.map(k=>[k,names.filter(n=>n.includes(k))]));

  // 护甲 a 抵消 a/(100+a) 的物理伤害。韧性按比例缩短眩晕、减速与击退。
  const foes={
    卒:{name:'步卒',hp:38,speed:.99,armor:0,tenacity:0,drop:2,harm:1,color:'#9b3a28',desc:'成群行进，适合用范围攻击。'},
    疾:{name:'疾兵',hp:26,speed:1.48,armor:0,tenacity:.1,drop:2,harm:1,color:'#b55617',desc:'每 5 秒疾驰 1.3 秒，提速 45%。'},
    盾:{name:'盾兵',hp:53,speed:.78,armor:65,tenacity:.35,drop:3,harm:1,color:'#5c5044',desc:'携带额外 20% 生命的护盾，破甲可以让友军集火。'},
    医:{name:'军医',hp:33,speed:.9,armor:8,tenacity:0,drop:4,harm:1,color:'#547535',desc:'每 4 秒为周围 2 格的友军恢复 8% 生命。'},
    将:{name:'敌将',hp:440,speed:.86,armor:22,tenacity:.6,drop:18,harm:3,color:'#8f1f2e',desc:'击破后可为国君恢复 1 点体力。'}
  };
  const bosses=[
    {name:'陆逊',skill:'blaze',tag:'火烧连营',cd:10.5,wind:2.4,hp:1.05,speed:.95,armor:14,
      desc:'优先圈定共享武将最多的格子，读条后焚毁该格内的牌。把牌移到空位或从红圈内拖出去升星。'},
    {name:'吕布',skill:'lubu',tag:'无双冲锋',cd:6.8,wind:1.4,hp:1,speed:1.07,armor:12,
      desc:'蓄力后冲过 3.3 格，免控 2 秒。半血后行军加速 35%。'},
    {name:'董卓',skill:'dongzhuo',tag:'铁壁',cd:8.2,wind:1.45,hp:1.06,speed:.89,armor:65,
      desc:'重甲护体，周期获得 21% 最大生命的护盾。护盾存在时加速 30%。'},
    {name:'曹操',skill:'caocao',tag:'虎豹来援',cd:7.6,wind:1.7,hp:.94,speed:.98,armor:15,
      desc:'召来两名疾兵与一名盾兵，附近军队行军速度提高 40%，持续 4 秒。'},
    {name:'司马懿',skill:'sima',tag:'霜封',cd:8.5,wind:1.8,hp:1,speed:.96,armor:20,
      desc:'锁定两个出战位置，蓄力后冻结地格 4.5 秒。预警时可移牌避开。'},
    {name:'黄巢',skill:'riot',tag:'冲散阵形',cd:11.2,wind:2.6,hp:1,speed:1.03,armor:20,
      desc:'圈出至多四个出战格，读条后让圈内的牌轮换位置。移出红圈能逃脱，空位不参与。'},
    {name:'蚩尤',skill:'howl',tag:'震慑',cd:10,wind:2.5,hp:1.14,speed:.92,armor:25,
      desc:'圈出至多一半高星阵位，最多四格。读条后圈内的牌下降一星，最低一星。及时移出高星牌。'},
    {name:'嬴政',skill:'qin',tag:'一统六合',cd:7.5,wind:1.5,hp:1.13,speed:.91,armor:28,
      desc:'周围小兵减伤 30%。吸收至多三名部下，每名恢复 7% 最大生命并永久加速 12%。'}
  ];
  const data={frontline,soldiers,heroes,basics,names,glyphs,partners,foes,bosses};
  if(typeof module!=='undefined'&&module.exports)module.exports=data;
  else Object.assign(root.Changban,data);
})(globalThis);
