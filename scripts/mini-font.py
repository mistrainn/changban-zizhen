"""从随仓库分发的 OFL 字体提取战斗题字。说明和长文使用系统字体。"""
from pathlib import Path
import re
import subprocess
from fontTools import subset
from fontTools.ttLib import TTFont

font = TTFont("assets/brush.woff2", recalcTimestamp=False)
# 从正式规则中取动态拼接的兵牌、武将、连营、觉醒、敌将及技能名。
words = subprocess.check_output(["node", "-e", """
const c=require('./src/rules.js');
console.log([...c.basics,c.SHADOW,c.TOOL,...c.names,...c.fields,...Object.keys(c.foes),
  ...c.names.flatMap(k=>[c.heroes[k].skillName,c.awakening({k})[0]]),
  ...c.basics.map(k=>c.soldiers[k].title),...c.bonds.map(b=>b.name),
  ...c.bosses.flatMap(b=>[b.name,b.tag]),...Object.values(c.terrain).map(t=>t.mark),
  ...c.fields.map(k=>c.battlefields[k].name),...c.lords.flatMap(k=>[c.rulers[k].name,c.rulers[k].title])
].join(''));
"""], text=True)
chars = set(words.strip() + "0123456789×+-./%s·一二三四五六七八九十万")
for name in ("pieces", "render", "landscape", "canvas/board", "canvas/panels"):
    source = Path("src", name + ".js").read_text()
    for line in source.splitlines():
        if name == 'canvas/panels' and not re.search(r'titles=|report:|tactic:|title\(|confirm\(', line):
            continue
        for word in re.findall(r"""['"]([^'"\n]{1,14})['"]""", line):
            chars.update(re.findall(r"[一-鿿]", word))
chars.update("字镇山河初战守城拼字成将纯净无尽军功结算撤军失守看视频再战出征开战继续暂停换五张桃")
sub = subset.Subsetter()
sub.populate(text="".join(sorted(chars)))
sub.subset(font)
font.flavor = None
target = Path("assets/mini/brush.ttf")
target.parent.mkdir(exist_ok=True, parents=True)
font.save(target)
print(len(font.getBestCmap()), "glyphs,", target.stat().st_size, "bytes")
