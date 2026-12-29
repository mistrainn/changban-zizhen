import { _decorator, Canvas, Component, Node, Label, Graphics, Color, UITransform, Vec3, view, EventTouch } from 'cc';
import { BENCH_SIZE, GameEvent, GameModel, GRID_COLS, GRID_ROWS } from './core/LegacyGameModel';
import { MiniGamePlatform, PlatformAdapter } from './platform/PlatformAdapter';

const { ccclass } = _decorator;

const COLORS = {
    ink: new Color(29, 40, 36, 255),
    paper: new Color(247, 240, 214, 255),
    jade: new Color(35, 107, 88, 255),
    vermilion: new Color(180, 51, 34, 255),
    gold: new Color(212, 154, 56, 255),
    road: new Color(190, 160, 109, 255),
    shadow: new Color(25, 42, 38, 80),
};

/** Cocos 2D 入口场景。所有 UI 用节点动态生成，避免首版依赖外部字体和图集。 */
@ccclass('ChangbanMain')
export class ChangbanMain extends Component {
    private model!: GameModel;
    private platform: PlatformAdapter = new MiniGamePlatform();
    private ui!: Node;
    private board!: Node;
    private readonly glyphs: Label[] = [];
    private boardGraphics!: Graphics;
    private title!: Label;
    private status!: Label;
    private foodLabel!: Label;
    private timeLabel!: Label;
    private actionLabel!: Label;
    private tacticLabel!: Label;
    private militaryPanel: Node | null = null;
    private militaryTab: 'home' | 'book' | 'rulers' | 'fields' | 'picks' | 'trials' = 'home';
    private draggingFrom = -1;
    private readonly cellSize = 48;
    private readonly boardWidth = GRID_COLS * this.cellSize;
    private readonly boardHeight = GRID_ROWS * this.cellSize;
    private saveClock = 0;
    private renderClock = 0;
    private settled = false;
    private readonly modelListener = (event: GameEvent) => this.onModelEvent(event);

    protected onLoad(): void {
        try {
            const snapshot = this.platform.load();
            this.bindModel(new GameModel(snapshot?.state?.seed ?? Date.now(), snapshot ?? undefined));
            this.buildUi();
            this.layout();
            this.refresh();
        } catch (error) {
            // 入口初始化失败时给出可见错误，避免玩家只看到黑屏而没有诊断信息。
            this.showBootError(error);
            console.error('[字镇山河] Cocos 入口初始化失败', error);
        }
    }

    protected onDestroy(): void {
        this.model?.off(this.modelListener);
    }

    protected update(dt: number): void {
        if (!this.model || this.militaryPanel) return;
        this.model.update(dt);
        this.saveClock += dt;
        this.renderClock += dt;
        if (this.saveClock > 2) {
            this.saveClock = 0;
            this.platform.save(this.model.snapshot());
        }
        if (this.renderClock > 0.05) {
            this.renderClock = 0;
            this.refresh();
        }
    }

    protected onEnable(): void {
        view.on('canvas-resize', this.layout, this);
    }

    protected onDisable(): void {
        view.off('canvas-resize', this.layout, this);
    }

    private uiNode(name: string): Node {
        const node = new Node(name);
        // 运行时 new Node 默认在 DEFAULT 层，挂到 Canvas 下也不会继承相机可见的 UI 层。
        node.layer = this.node.layer;
        node.addComponent(UITransform);
        return node;
    }

    private buildUi(): void {
        this.ui = this.uiNode('BattleUI');
        this.node.addChild(this.ui);

        this.title = this.createLabel('字镇山河', 28, COLORS.paper);
        this.title.node.setPosition(0, 340);
        this.status = this.createLabel('准备布阵 · 拖动兵牌到沙盘', 18, COLORS.paper);
        this.status.node.setPosition(0, 292);
        this.foodLabel = this.createLabel('', 19, COLORS.gold);
        this.foodLabel.node.setPosition(-208, 340);
        this.timeLabel = this.createLabel('', 19, COLORS.paper);
        this.timeLabel.node.setPosition(208, 340);
        this.actionLabel = this.createLabel('', 16, COLORS.paper);
        this.actionLabel.node.setPosition(0, -330);

        this.board = this.uiNode('BattleBoard');
        const boardTransform = this.board.getComponent(UITransform)!;
        // 沙盘原点在九行格子中央，触摸区还要覆盖下方一行兵营。
        boardTransform.setContentSize(this.boardWidth, this.boardHeight + this.cellSize);
        boardTransform.setAnchorPoint(0.5, (GRID_ROWS / 2 + 1) / (GRID_ROWS + 1));
        this.board.setPosition(0, 26);
        this.boardGraphics = this.board.addComponent(Graphics);
        this.ui.addChild(this.board);
        this.board.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.board.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.board.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);

        this.createButton('开战 / 继续', -145, -282, () => {
            if (this.model.phase === 'ended') this.bindModel(this.model.nextGame());
            this.model.start();
            this.refresh();
        });
        this.createButton('换五张', 0, -282, () => {
            if (this.model.recruit()) this.platform.vibrate(true);
            this.refresh();
        });
        this.tacticLabel = this.createButton(this.model.tacticName, 145, -282, () => {
            if (this.model.useTactic()) this.platform.vibrate(false);
            this.refresh();
        });
        this.createButton('军府', -180, -370, () => this.toggleMilitaryPanel());
        this.createButton('分享战报', 180, -370, () => this.platform.share('字镇山河 · 我在长坂守住了城门'));
    }

    private bindModel(model: GameModel): void {
        if (this.model) this.model.off(this.modelListener);
        this.model = model;
        this.settled = false;
        this.model.on(this.modelListener);
    }

    private showBootError(error: unknown): void {
        this.enabled = false;
        const node = this.uiNode('ChangbanBootError');
        node.getComponent(UITransform)!.setContentSize(500, 360);
        node.setPosition(0, 0);
        const label = node.addComponent(Label);
        label.overflow = Label.Overflow.SHRINK;
        label.string = `字镇山河\n启动失败，请重新构建项目\n${String(error).slice(0, 180)}`;
        label.fontSize = 20;
        label.lineHeight = 32;
        label.color = COLORS.paper;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        this.node.addChild(node);
    }

    private createLabel(text: string, size: number, color: Color, parent = this.ui): Label {
        const node = this.uiNode(`Label:${text}`);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 8;
        label.color = color;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        parent.addChild(node);
        return label;
    }

    private createButton(text: string, x: number, y: number, action: () => void): Label {
        const node = this.uiNode(`Button:${text}`);
        const transform = node.getComponent(UITransform)!;
        transform.setContentSize(126, 44);
        node.setPosition(x, y);
        const graphics = node.addComponent(Graphics);
        graphics.fillColor = COLORS.vermilion;
        graphics.roundRect(-63, -22, 126, 44, 10);
        graphics.fill();
        const label = this.createLabel(text, 18, COLORS.paper, node);
        node.on(Node.EventType.TOUCH_END, action, this);
        this.ui.addChild(node);
        return label;
    }

    private layout(): void {
        const size = view.getVisibleSize();
        this.node.getComponent(UITransform)!.setContentSize(size);
        const scale = Math.min(size.width / 550, size.height / 830);
        this.ui.setScale(scale, scale, 1);
        if (this.militaryPanel) {
            const panelScale = Math.min(size.width / 672, size.height / 780);
            this.militaryPanel.setScale(panelScale, panelScale, 1);
        }
    }

    private drawBoard(): void {
        if (!this.boardGraphics) return;
        const g = this.boardGraphics;
        g.clear();
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        g.fillColor = new Color(236, 222, 180, 255);
        g.roundRect(-halfW - 10, -halfH - this.cellSize - 10, this.boardWidth + 20, this.boardHeight + this.cellSize + 20, 16);
        g.fill();
        for (let y = 0; y < GRID_ROWS; y += 1) {
            for (let x = 0; x < GRID_COLS; x += 1) {
                const px = -halfW + x * this.cellSize;
                const py = halfH - (y + 1) * this.cellSize;
                const cell = y * GRID_COLS + x;
                g.fillColor = this.model.state.open[cell] ? new Color(173, 210, 174, 255)
                    : (x + y) % 2 === 0 ? new Color(247, 240, 214, 255) : new Color(230, 218, 179, 255);
                g.rect(px + 1, py + 1, this.cellSize - 2, this.cellSize - 2);
                g.fill();
                g.strokeColor = new Color(108, 90, 58, 90);
                g.lineWidth = 1;
                g.rect(px, py, this.cellSize, this.cellSize);
                g.stroke();
            }
        }
        // 直接绘制规则层生成的路线，保证随机地图与命中格一致。
        g.strokeColor = COLORS.road;
        g.lineWidth = Math.max(8, this.cellSize * 0.18);
        const path = this.model.state.path ?? [];
        path.forEach((cell: number, index: number) => {
            const px = -halfW + (cell % GRID_COLS + 0.5) * this.cellSize;
            const py = halfH - (Math.floor(cell / GRID_COLS) + 0.5) * this.cellSize;
            if (index === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
        });
        g.stroke();
        this.drawCards(g);
        this.drawEnemies(g);
    }

    private drawCards(g: Graphics): void {
        const cards = this.model.cards;
        let glyphCount = 0;
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        for (let i = 0; i < cards.length; i += 1) {
            const card = cards[i];
            if (!card) continue;
            const isBench = i >= GRID_COLS * GRID_ROWS;
            const cell = isBench ? i - GRID_COLS * GRID_ROWS : i;
            const x = isBench ? -halfW + this.cellSize * (cell + 0.5) : -halfW + this.cellSize * ((cell % GRID_COLS) + 0.5);
            const y = isBench ? -halfH - this.cellSize * 0.5 : halfH - this.cellSize * (Math.floor(cell / GRID_COLS) + 0.5);
            g.fillColor = card.kind === 'soldier' ? COLORS.jade : card.kind === 'hero' ? COLORS.vermilion : COLORS.paper;
            g.roundRect(x - this.cellSize * 0.35, y - this.cellSize * 0.35, this.cellSize * 0.7, this.cellSize * 0.7, 7);
            g.fill();
            g.strokeColor = card.kind === 'letter' ? COLORS.vermilion : COLORS.ink;
            g.lineWidth = 2;
            g.roundRect(x - this.cellSize * 0.35, y - this.cellSize * 0.35, this.cellSize * 0.7, this.cellSize * 0.7, 7);
            g.stroke();
            this.drawGlyph(glyphCount++, card.key, x, y, card.kind === 'soldier' || card.kind === 'hero' ? COLORS.paper : COLORS.ink);
            if (card.level > 1) this.drawGlyph(glyphCount++, `${card.level}★`, x + this.cellSize * 0.23, y - this.cellSize * 0.23, COLORS.gold, this.cellSize * 0.18);
        }
        for (let i = glyphCount; i < this.glyphs.length; i++) this.glyphs[i].node.active = false;
    }

    private drawGlyph(index: number, text: string, x: number, y: number, color: Color, size = 22): void {
        // destroy() 在帧末才生效。复用文字节点，避免刷新时取到即将销毁的 Label。
        const label = this.glyphs[index] ??= this.createLabel(text, size, color, this.board);
        label.node.active = true;
        label.node.setPosition(x, y);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 4;
        label.color = color;
    }

    private drawEnemies(g: Graphics): void {
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        for (const enemy of this.model.enemies) {
            const x = -halfW + enemy.x * this.cellSize;
            const y = halfH - enemy.y * this.cellSize;
            g.fillColor = enemy.type === '将' ? COLORS.vermilion : enemy.type === '盾' ? COLORS.ink : COLORS.jade;
            g.circle(x, y, this.cellSize * 0.22);
            g.fill();
            g.fillColor = COLORS.paper;
            g.rect(x - this.cellSize * 0.22, y + this.cellSize * 0.3, this.cellSize * 0.44 * Math.max(0, enemy.hp / enemy.maxHp), 3);
            g.fill();
        }
    }

    private onTouchStart(event: EventTouch): void {
        const point = this.toBoardPoint(event);
        const index = this.indexAt(point.x, point.y);
        if (!this.militaryPanel && index >= 0 && this.model.cardAt(index)) {
            this.draggingFrom = index;
        }
    }

    private onTouchEnd(event: EventTouch): void {
        const point = this.toBoardPoint(event);
        const index = this.indexAt(point.x, point.y);
        if (this.draggingFrom >= 0 && index >= 0) {
            if (this.model.moveOrMerge(this.draggingFrom, index)) this.platform.vibrate(true);
        }
        this.draggingFrom = -1;
        this.refresh();
    }

    private toBoardPoint(event: EventTouch): Vec3 {
        const location = event.getLocation();
        const camera = this.node.getComponent(Canvas)!.cameraComponent!;
        const world = camera.screenToWorld(new Vec3(location.x, location.y, 0));
        return this.board.getComponent(UITransform)!.convertToNodeSpaceAR(world);
    }

    private indexAt(x: number, y: number): number {
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        if (x < -halfW || x >= halfW || y > halfH || y < -halfH - this.cellSize) return -1;
        if (y <= -halfH) {
            const bench = Math.floor((x + halfW) / this.cellSize);
            return bench >= 0 && bench < BENCH_SIZE ? GRID_COLS * GRID_ROWS + bench : -1;
        }
        const col = Math.floor((x + halfW) / this.cellSize);
        const row = Math.floor((halfH - y) / this.cellSize);
        return row * GRID_COLS + col;
    }

    private onModelEvent(event: GameEvent): void {
        if (event.type === 'kill') this.platform.vibrate(true);
        if (event.type === 'end') {
            if (!this.settled) {
                this.model.settle();
                this.settled = true;
                this.platform.save(this.model.snapshot());
            }
            this.status.string = '城门失守 · 军功已结算 · 可重新开始一局';
        }
    }

    private refresh(): void {
        if (!this.model) return;
        const phaseText = this.model.phase === 'setup' ? '布阵中' : this.model.phase === 'fight' ? '坚守中' : '战局结束';
        this.status.string = `${phaseText} · 击破 ${this.model.kills} · 城门 ${this.model.life}/${this.model.lifeMax}`;
        this.foodLabel.string = `桃 ${this.model.food}`;
        this.timeLabel.string = `${Math.floor(this.model.time / 60).toString().padStart(2, '0')}:${Math.floor(this.model.time % 60).toString().padStart(2, '0')}`;
        this.tacticLabel.string = this.model.tacticName;
        this.actionLabel.string = this.model.phase === 'setup'
            ? `兵营换牌 ${this.model.recruitCost} 桃 · 拖到绿色空格布阵 · 同字同星可合成`
            : `${this.model.tacticName} ${this.model.tacticCooldown > 0 ? `${this.model.tacticCooldown.toFixed(1)} 秒` : '就绪'} · 敌军 ${this.model.enemies.length}`;
        this.drawBoard();
    }

    private toggleMilitaryPanel(): void {
        if (this.militaryPanel) {
            this.militaryPanel.destroy();
            this.militaryPanel = null;
            this.ui.active = true;
            this.refresh();
            return;
        }
        this.draggingFrom = -1;
        this.ui.active = false;
        this.renderMilitaryPanel();
    }

    private renderMilitaryPanel(message = '备战设置将在下一局生效'): void {
        if (this.militaryPanel) this.militaryPanel.destroy();
        const summary = this.model.militarySummary();
        const catalog = this.model.militaryCatalog();
        const panel = this.uiNode('MilitaryPanel');
        const transform = panel.getComponent(UITransform)!;
        transform.setContentSize(640, 740);
        const bg = panel.addComponent(Graphics);
        bg.fillColor = new Color(20, 48, 43, 246);
        bg.roundRect(-320, -370, 640, 740, 18);
        bg.fill();
        this.node.addChild(panel);
        this.militaryPanel = panel;
        this.layout();

        this.createPanelLabel(panel, '军府 · 山河字谱', 30, COLORS.gold, 0, 328);
        const tabs: Array<[typeof this.militaryTab, string]> = [['home', '备战'], ['book', '字谱'], ['rulers', '国君'], ['fields', '战场'], ['picks', '点将'], ['trials', '天命']];
        tabs.forEach(([id, label], index) => this.createPanelButton(panel, label, -250 + index * 100, 268,
            () => { this.militaryTab = id; this.renderMilitaryPanel(); }, 92));
        this.createPanelLabel(panel, `军功 ${summary.merit} · 累计 ${summary.earned} · ${summary.pure ? '纯净无尽' : '养成无尽'}`,
            20, COLORS.paper, 0, 214);

        if (this.militaryTab === 'home') {
            const ruler = catalog.rulers.find((item) => item.chosen)!;
            const field = summary.fieldLevel ? `${summary.field} Lv.${summary.fieldLevel}` : summary.field;
            this.createPanelLabel(panel,
                `国君 ${ruler.name} Lv.${summary.rulerLevel} · 战场 ${field}\n名将 ${summary.heroes} · 羁绊 ${summary.bonds} · 觉醒 ${summary.awake} · 敌将 ${summary.bosses}\n会心 ${Math.round(catalog.mastery.rate * 10000) / 100}% · 伤害 ${(catalog.mastery.mult * 100).toFixed(1)}%`,
                22, COLORS.paper, 0, 78);
            this.createPanelButton(panel, summary.pure ? '切回养成' : '切纯净无尽', -130, -80,
                () => this.militaryAction(() => this.model.setPure(!summary.pure)), 180);
            this.createPanelButton(panel, '分享战报', 130, -80, () => this.platform.share('字镇山河 · 军府战报'), 180);
            this.createPanelLabel(panel, '纯净无尽不使用军府的养成加成。', 19, COLORS.paper, 0, -155);
        } else if (this.militaryTab === 'book') {
            const book = catalog.book;
            const count = book.heroes + book.bonds + book.awake + book.bosses;
            this.createPanelLabel(panel, `收集 ${count} / ${book.total} · 印绶 ${catalog.mastery.seals} · 会心点 ${catalog.mastery.points}`, 20, COLORS.gold, 0, 156);
            const sections: Array<[string, string[], number]> = [
                ['名将', book.heroNames, 9], ['羁绊', book.bondNames, 5],
                ['觉醒', book.awakeNames, 9], ['敌将', book.bossNames, 8],
            ];
            sections.forEach(([title, names, perLine], index) => {
                const lines = [];
                for (let i = 0; i < names.length; i += perLine) lines.push(names.slice(i, i + perLine).join('、'));
                this.createPanelLabel(panel, `${title} ${names.length}  ${lines.join('\n') || '尚未收集'}`, 17, COLORS.paper, 0, 85 - index * 92);
            });
        } else if (this.militaryTab === 'rulers') {
            this.createPanelLabel(panel, '国君 · 2、4 级补给，3、5 级专长', 19, COLORS.gold, 0, 157);
            catalog.rulers.forEach((ruler, index) => {
                const y = 94 - index * 74;
                this.createPanelLabel(panel, `${ruler.name} · ${ruler.title} · ${ruler.level ? `Lv.${ruler.level}` : '未解锁'}`, 19, COLORS.paper, -132, y);
                if (ruler.price !== null) {
                    this.createPanelButton(panel, `${ruler.level ? '升级' : '解锁'} ${ruler.price}`, 90, y,
                        () => this.militaryAction(() => this.model.purchaseRuler(ruler.id)));
                }
                if (ruler.level) this.createPanelButton(panel, ruler.chosen ? '已装备' : '装备', 232, y,
                    () => this.militaryAction(() => this.model.equipRuler(ruler.id)));
            });
        } else if (this.militaryTab === 'fields') {
            this.createPanelLabel(panel, '战场 · 每级缩短战法冷却', 19, COLORS.gold, 0, 157);
            catalog.fields.forEach((field, index) => {
                const y = 88 - index * 94;
                this.createPanelLabel(panel, `${field.id} · ${field.level ? `Lv.${field.level}` : '未解锁'} · ${field.cooldown.toFixed(1)} 秒`, 19, COLORS.paper, -144, y);
                if (field.price !== null) {
                    this.createPanelButton(panel, `${field.level ? '升级' : '解锁'} ${field.price}`, 90, y,
                        () => this.militaryAction(() => this.model.purchaseField(field.id)));
                }
                if (field.level) this.createPanelButton(panel, field.chosen ? '已装备' : '装备', 232, y,
                    () => this.militaryAction(() => this.model.equipField(field.id)));
                this.createPanelLabel(panel, field.passive, 16, COLORS.paper, 0, y - 38);
            });
            this.createPanelButton(panel, '随机战场', 0, -203, () => this.militaryAction(() => this.model.equipField('')));
        } else if (this.militaryTab === 'picks') {
            const chosen = catalog.picks.filter((item) => item.chosen).map((item) => item.id);
            this.createPanelLabel(panel, `已选 ${chosen.join('、') || '无'} · 最多 ${summary.slots} 个 · 点选提高换牌概率`, 19, COLORS.gold, 0, 148);
            catalog.picks.forEach((pick, index) => {
                const x = -230 + (index % 6) * 92;
                const y = 78 - Math.floor(index / 6) * 64;
                this.createPanelButton(panel, `${pick.chosen ? '✓ ' : ''}${pick.id}`, x, y,
                    () => this.militaryAction(() => this.model.equipPick(pick.id)), 78);
            });
            if (summary.slotPrice !== null) this.createPanelButton(panel, `增开点将位 · ${summary.slotPrice} 军功`, 0, -198,
                () => this.militaryAction(() => this.model.purchaseSlot()), 260);
        } else {
            this.createPanelLabel(panel, '天命 · 装备后提高结算军功', 19, COLORS.gold, 0, 157);
            catalog.trials.forEach((trial, index) => {
                const y = 93 - index * 93;
                this.createPanelLabel(panel, `${trial.name} +${trial.bonus}%`, 21, COLORS.paper, -90, y);
                this.createPanelLabel(panel, trial.desc, 16, COLORS.paper, 0, y - 38);
                this.createPanelButton(panel, trial.unlocked ? (trial.chosen ? '撤下' : '装备') : '锁定', 190, y,
                    () => this.militaryAction(() => this.model.equipTrial(trial.id)));
            });
        }
        this.createPanelLabel(panel, message, 19, COLORS.gold, 0, -257);
        this.createPanelButton(panel, '关闭', 0, -316, () => this.toggleMilitaryPanel());
    }

    private createPanelLabel(parent: Node, text: string, size: number, color: Color, x: number, y: number): Label {
        const label = this.createLabel(text, size, color, parent);
        label.node.setPosition(x, y);
        return label;
    }

    private createPanelButton(parent: Node, text: string, x: number, y: number, action: () => void, width = 122): Node {
        const node = this.uiNode(`PanelButton:${text}`);
        node.getComponent(UITransform)!.setContentSize(width, 42);
        node.setPosition(x, y);
        const graphics = node.addComponent(Graphics);
        graphics.fillColor = COLORS.vermilion;
        graphics.roundRect(-width / 2, -21, width, 42, 9);
        graphics.fill();
        this.createLabel(text, 20, COLORS.paper, node);
        node.on(Node.EventType.TOUCH_END, action, this);
        parent.addChild(node);
        return node;
    }

    private militaryAction(action: () => string): void {
        const message = action();
        if (!message) this.platform.save(this.model.snapshot());
        this.renderMilitaryPanel(message || '已保存 · 下一局生效');
    }
}
