import { _decorator, Component, Node, Label, Graphics, Color, UITransform, Vec3, view, EventTouch } from 'cc';
import { BENCH_SIZE, BOARD_CELLS, GameEvent, GameModel, GRID_COLS, GRID_ROWS } from './core/LegacyGameModel';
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
    private board!: Node;
    private boardGraphics!: Graphics;
    private title!: Label;
    private status!: Label;
    private foodLabel!: Label;
    private timeLabel!: Label;
    private actionLabel!: Label;
    private militaryPanel: Node | null = null;
    private draggingFrom = -1;
    private selected = -1;
    private cellSize = 48;
    private boardWidth = GRID_COLS * 48;
    private boardHeight = GRID_ROWS * 48;
    private saveClock = 0;
    private renderClock = 0;
    private settled = false;
    private readonly modelListener = (event: GameEvent) => this.onModelEvent(event);

    protected onLoad(): void {
        const snapshot = this.platform.load();
        this.bindModel(new GameModel(snapshot?.seed ?? Date.now(), snapshot ?? undefined));
        this.buildUi();
        this.layout();
        this.refresh();
    }

    protected onDestroy(): void {
        this.model?.off(this.modelListener);
    }

    protected update(dt: number): void {
        if (!this.model) return;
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

    private buildUi(): void {
        // 保留场景中的 Main Camera，重载脚本时只清理动态 UI。
        this.node.children.filter((child) => child.name !== 'Main Camera').forEach((child) => child.destroy());
        const rootTransform = this.node.getComponent(UITransform) ?? this.node.addComponent(UITransform);
        rootTransform.setContentSize(view.getVisibleSize());

        this.title = this.createLabel('字镇山河', 28, COLORS.paper);
        this.title.node.setPosition(0, 330);
        this.status = this.createLabel('准备布阵 · 拖动兵牌到沙盘', 15, COLORS.paper);
        this.status.node.setPosition(0, 294);
        this.foodLabel = this.createLabel('', 16, COLORS.gold);
        this.foodLabel.node.setPosition(-220, 330);
        this.timeLabel = this.createLabel('', 16, COLORS.paper);
        this.timeLabel.node.setPosition(220, 330);
        this.actionLabel = this.createLabel('', 14, COLORS.paper);
        this.actionLabel.node.setPosition(0, -330);

        this.board = new Node('BattleBoard');
        this.board.addComponent(UITransform);
        this.boardGraphics = this.board.addComponent(Graphics);
        this.node.addChild(this.board);
        this.board.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.board.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.board.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);

        this.createButton('开战 / 继续', -145, -282, () => {
            if (this.model.phase === 'ended') this.bindModel(new GameModel(Date.now()));
            this.model.start();
            this.refresh();
        });
        this.createButton('换五张', 0, -282, () => {
            if (this.model.recruit()) this.platform.vibrate(true);
            this.refresh();
        });
        this.createButton('落石', 145, -282, () => {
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

    private createLabel(text: string, size: number, color: Color): Label {
        const node = new Node(`Label:${text}`);
        const transform = node.addComponent(UITransform);
        transform.setContentSize(420, size + 10);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 8;
        label.color = color;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        this.node.addChild(node);
        return label;
    }

    private createButton(text: string, x: number, y: number, action: () => void): Node {
        const node = new Node(`Button:${text}`);
        const transform = node.addComponent(UITransform);
        transform.setContentSize(126, 44);
        node.setPosition(x, y);
        const graphics = node.addComponent(Graphics);
        graphics.fillColor = COLORS.vermilion;
        graphics.roundRect(-63, -22, 126, 44, 10);
        graphics.fill();
        const label = this.createLabel(text, 15, COLORS.paper);
        label.node.parent = node;
        label.node.setPosition(0, 0);
        node.on(Node.EventType.TOUCH_END, action, this);
        this.node.addChild(node);
        return node;
    }

    private layout(): void {
        const size = view.getVisibleSize();
        const scale = Math.min(1, (size.width - 32) / (GRID_COLS * 48));
        this.cellSize = 48 * scale;
        this.boardWidth = this.cellSize * GRID_COLS;
        this.boardHeight = this.cellSize * GRID_ROWS;
        this.board.getComponent(UITransform)?.setContentSize(this.boardWidth, this.boardHeight + this.cellSize * 0.85);
        this.board.setPosition(0, 20);
        this.drawBoard();
    }

    private drawBoard(): void {
        if (!this.boardGraphics) return;
        const g = this.boardGraphics;
        g.clear();
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        g.fillColor = new Color(236, 222, 180, 255);
        g.roundRect(-halfW - 10, -halfH - 10, this.boardWidth + 20, this.boardHeight + this.cellSize + 20, 16);
        g.fill();
        for (let y = 0; y < GRID_ROWS; y += 1) {
            for (let x = 0; x < GRID_COLS; x += 1) {
                const px = -halfW + x * this.cellSize;
                const py = halfH - (y + 1) * this.cellSize;
                g.fillColor = (x + y) % 2 === 0 ? new Color(247, 240, 214, 255) : new Color(230, 218, 179, 255);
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
        this.board.children.filter((child) => child.name.startsWith('Glyph:')).forEach((child) => child.destroy());
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        for (let i = 0; i < BOARD_CELLS; i += 1) {
            const card = this.model.cardAt(i);
            if (!card) continue;
            const isBench = i >= GRID_COLS * GRID_ROWS;
            const cell = isBench ? i - GRID_COLS * GRID_ROWS : i;
            const x = isBench ? -halfW + this.cellSize * (cell + 0.5) : -halfW + this.cellSize * ((cell % GRID_COLS) + 0.5);
            const y = isBench ? -halfH - this.cellSize * 0.42 : halfH - this.cellSize * (Math.floor(cell / GRID_COLS) + 0.5);
            g.fillColor = card.kind === 'soldier' ? COLORS.jade : card.kind === 'hero' ? COLORS.vermilion : COLORS.paper;
            g.roundRect(x - this.cellSize * 0.35, y - this.cellSize * 0.35, this.cellSize * 0.7, this.cellSize * 0.7, 7);
            g.fill();
            g.strokeColor = card.kind === 'letter' ? COLORS.vermilion : COLORS.ink;
            g.lineWidth = 2;
            g.roundRect(x - this.cellSize * 0.35, y - this.cellSize * 0.35, this.cellSize * 0.7, this.cellSize * 0.7, 7);
            g.stroke();
            this.drawGlyph(g, card.key, x, y, card.kind === 'soldier' ? COLORS.paper : COLORS.ink);
            if (card.level > 1) this.drawGlyph(g, `${card.level}★`, x + this.cellSize * 0.23, y - this.cellSize * 0.23, COLORS.gold, this.cellSize * 0.18);
        }
    }

    private drawGlyph(g: Graphics, text: string, x: number, y: number, color: Color, size = this.cellSize * 0.34): void {
        // Graphics 不负责字体，使用临时 Label 保持首版零资源运行。
        const node = this.board.getChildByName(`Glyph:${x}:${y}`) ?? new Node(`Glyph:${x}:${y}`);
        const label = node.getComponent(Label) ?? node.addComponent(Label);
        node.parent = this.board;
        node.setPosition(x, y);
        const transform = node.getComponent(UITransform) ?? node.addComponent(UITransform);
        transform.setContentSize(this.cellSize, this.cellSize);
        label.string = text;
        label.fontSize = size;
        label.color = color;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
    }

    private drawEnemies(g: Graphics): void {
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        for (const enemy of this.model.enemies) {
            const x = -halfW + Math.min(GRID_COLS, enemy.distance) * this.cellSize;
            const y = halfH - (enemy.lane + 0.5) * this.cellSize;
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
        if (index >= 0 && this.model.cardAt(index)) {
            this.draggingFrom = index;
            this.selected = index;
        }
    }

    private onTouchEnd(event: EventTouch): void {
        const point = this.toBoardPoint(event);
        const index = this.indexAt(point.x, point.y);
        if (this.draggingFrom >= 0 && index >= 0) {
            this.model.moveOrMerge(this.draggingFrom, index);
            this.platform.vibrate(true);
        }
        this.draggingFrom = -1;
        this.refresh();
    }

    private toBoardPoint(event: EventTouch): Vec3 {
        const location = event.getUILocation();
        const transform = this.board.getComponent(UITransform)!;
        return transform.convertToNodeSpaceAR(new Vec3(location.x, location.y, 0));
    }

    private indexAt(x: number, y: number): number {
        const halfW = this.boardWidth / 2;
        const halfH = this.boardHeight / 2;
        if (x < -halfW || x > halfW || y > halfH || y < -halfH - this.cellSize) return -1;
        if (y < -halfH) {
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
        this.actionLabel.string = this.model.phase === 'setup'
            ? `兵营换牌 ${this.model.recruitCost} 桃 · 拖动牌到沙盘 · 相同字牌可升星`
            : `落石 ${this.model.tacticCooldown > 0 ? `${this.model.tacticCooldown.toFixed(1)} 秒` : '就绪'} · 敌军 ${this.model.enemies.length}`;
        this.drawBoard();
    }

    private toggleMilitaryPanel(): void {
        if (this.militaryPanel) {
            this.militaryPanel.destroy();
            this.militaryPanel = null;
            return;
        }
        const summary = this.model.militarySummary();
        const panel = new Node('MilitaryPanel');
        const transform = panel.addComponent(UITransform);
        transform.setContentSize(640, 520);
        panel.setPosition(0, 20);
        const bg = panel.addComponent(Graphics);
        bg.fillColor = new Color(20, 48, 43, 246);
        bg.roundRect(-320, -260, 640, 520, 18);
        bg.fill();
        this.node.addChild(panel);
        this.militaryPanel = panel;

        this.createPanelLabel(panel, '军府 · 山河字谱', 24, COLORS.gold, 0, 205);
        this.createPanelLabel(panel,
            `军功 ${summary.merit} · 累计 ${summary.earned}\n国君 ${summary.ruler} Lv.${summary.rulerLevel} · 战场 ${summary.field} Lv.${summary.fieldLevel}\n名将 ${summary.heroes} · 羁绊 ${summary.bonds} · 觉醒 ${summary.awake} · 敌将 ${summary.bosses}`,
            16, COLORS.paper, 0, 105);
        this.createPanelLabel(panel, '可操作项目会在军功足够时生效，购买与装备沿用浏览器版校验。', 13, COLORS.paper, 0, 25);
        this.createPanelButton(panel, '购买李煜', -205, -70, () => this.militaryAction(() => this.model.purchaseRuler('shu')));
        this.createPanelButton(panel, '装备李煜', -68, -70, () => this.militaryAction(() => this.model.equipRuler('shu')));
        this.createPanelButton(panel, '购买官渡', 68, -70, () => this.militaryAction(() => this.model.purchaseField('官渡')));
        this.createPanelButton(panel, '装备官渡', 205, -70, () => this.militaryAction(() => this.model.equipField('官渡')));
        this.createPanelButton(panel, '解锁急鼓', -137, -145, () => this.militaryAction(() => this.model.equipTrial('haste')));
        this.createPanelButton(panel, '关闭', 137, -145, () => this.toggleMilitaryPanel());
    }

    private createPanelLabel(parent: Node, text: string, size: number, color: Color, x: number, y: number): Label {
        const node = new Node(`PanelLabel:${text.slice(0, 5)}`);
        node.addComponent(UITransform).setContentSize(580, size * 3 + 16);
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = size;
        label.lineHeight = size + 8;
        label.color = color;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        node.setPosition(x, y);
        parent.addChild(node);
        return label;
    }

    private createPanelButton(parent: Node, text: string, x: number, y: number, action: () => void): Node {
        const node = new Node(`PanelButton:${text}`);
        node.addComponent(UITransform).setContentSize(122, 42);
        node.setPosition(x, y);
        const graphics = node.addComponent(Graphics);
        graphics.fillColor = COLORS.vermilion;
        graphics.roundRect(-61, -21, 122, 42, 9);
        graphics.fill();
        const label = node.addComponent(Label);
        label.string = text;
        label.fontSize = 14;
        label.color = COLORS.paper;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        node.on(Node.EventType.TOUCH_END, action, this);
        parent.addChild(node);
        return node;
    }

    private militaryAction(action: () => string): void {
        const message = action();
        this.status.string = message || '军府操作已生效';
        this.platform.save(this.model.snapshot());
        if (this.militaryPanel) {
            this.militaryPanel.destroy();
            this.militaryPanel = null;
        }
        this.toggleMilitaryPanel();
    }
}

