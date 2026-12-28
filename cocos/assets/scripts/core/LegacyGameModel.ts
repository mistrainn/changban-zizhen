import Changban from './LegacyRules';

export type Phase = 'setup' | 'fight' | 'ended';
export type CardKind = 'soldier' | 'letter' | 'tool' | 'hero';

export interface Card {
    id: number;
    key: string;
    kind: CardKind;
    level: number;
    locked?: boolean;
}

export interface Enemy {
    id: number;
    type: string;
    hp: number;
    maxHp: number;
    lane: number;
    distance: number;
    reward: number;
}

export interface GameEvent {
    type: string;
    card?: Card;
    enemy?: Enemy;
    value?: number;
    raw?: any;
}

export interface MilitarySummary {
    merit: number;
    earned: number;
    ruler: string;
    rulerLevel: number;
    field: string;
    fieldLevel: number;
    slots: number;
    pure: boolean;
    heroes: number;
    bonds: number;
    awake: number;
    bosses: number;
}

export interface FullGameSave {
    version: 2;
    kind: 'changban-cocos-full';
    state: any;
    profile: any;
}

export const GRID_COLS = Changban.COLS;
export const GRID_ROWS = Changban.ROWS;
export const FIELD_CELLS = Changban.FIELD;
export const BENCH_SIZE = Changban.PACK + 1;
export const BOARD_CELLS = Changban.SIZE;

const cardKind = (key: string): CardKind => {
    if (key === Changban.TOOL || key === Changban.SHADOW) return 'tool';
    if (Changban.soldiers[key]) return 'soldier';
    if (Changban.glyphs.includes(key)) return 'letter';
    return 'hero';
};

/** 让 Cocos 表现层使用浏览器版完整规则，而不暴露 UMD 和存档细节。 */
export class GameModel {
    public readonly seed: number;
    public readonly game: any;
    public readonly profile: any;
    private listeners: Array<(event: GameEvent) => void> = [];

    public constructor(seed = Date.now(), save?: FullGameSave) {
        this.seed = save?.state?.seed ?? (seed >>> 0 || 1);
        this.profile = save?.profile && Changban.validProfile(save.profile)
            ? save.profile
            : Changban.newProfile();
        this.game = new Changban.Game(this.seed, (type: string, raw: any) => this.handleEvent(type, raw), save?.state ?? null, this.profile);
    }

    public on(listener: (event: GameEvent) => void): void {
        this.listeners.push(listener);
    }

    public off(listener: (event: GameEvent) => void): void {
        this.listeners = this.listeners.filter((item) => item !== listener);
    }

    public get state(): any {
        return this.game.s;
    }

    public get phase(): Phase {
        return this.game.s.phase as Phase;
    }

    public get time(): number {
        return this.game.s.time;
    }

    public get food(): number {
        return this.game.s.food;
    }

    public get life(): number {
        return this.game.s.life;
    }

    public get lifeMax(): number {
        return this.game.terms.life;
    }

    public get kills(): number {
        return this.game.s.kills;
    }

    public get score(): number {
        return this.game.s.kills * 10;
    }

    public get tacticCooldown(): number {
        return this.game.s.tactic;
    }

    public get recruitCost(): number {
        return this.game.cost;
    }

    public get cards(): Array<Card | null> {
        return this.game.s.slots.map((item: any, index: number) => item ? ({
            id: item.id,
            key: item.k,
            kind: cardKind(item.k),
            level: item.lv,
            locked: !!item.stele || index < FIELD_CELLS && this.game.road.has(index),
        }) : null);
    }

    public get enemies(): Enemy[] {
        return this.game.s.mobs.map((mob: any) => ({
            id: mob.id,
            type: mob.k,
            hp: mob.hp,
            maxHp: mob.max,
            lane: Math.max(0, Math.min(GRID_ROWS - 1, Math.round(mob.y ?? 0))),
            distance: mob.d,
            reward: Changban.foes[mob.k]?.drop ?? 0,
        }));
    }

    public cardAt(index: number): Card | null {
        const item = this.cards[index];
        return item ?? null;
    }

    public moveOrMerge(from: number, to: number): boolean {
        const result = this.game.put(from, to);
        if (!result || result.error) return false;
        return true;
    }

    public recruit(): boolean {
        return this.game.recruit() === '';
    }

    public start(): boolean {
        return this.game.start();
    }

    public update(dt: number): void {
        this.game.tick(Math.min(Changban.STEP * 4, Math.max(0, dt)));
    }

    public useTactic(): boolean {
        return !!this.game.useTactic();
    }

    public militarySummary(): MilitarySummary {
        const p = this.profile;
        const plan = p.plan;
        return {
            merit: p.merit,
            earned: p.earned,
            ruler: plan.ruler,
            rulerLevel: p.rulers[plan.ruler],
            field: plan.field || '随机战场',
            fieldLevel: plan.field ? p.fields[plan.field] : 0,
            slots: p.slots,
            pure: plan.pure,
            heroes: Object.keys(p.book.heroes).length,
            bonds: Object.keys(p.book.bonds).length,
            awake: Object.keys(p.book.awake).length,
            bosses: Object.keys(p.book.bosses).length,
        };
    }

    public purchaseRuler(id: string): string {
        return Changban.purchase(this.profile, 'rulers', id);
    }

    public purchaseField(id: string): string {
        return Changban.purchase(this.profile, 'fields', id);
    }

    public purchaseSlot(): string {
        return Changban.purchase(this.profile, 'slots', '');
    }

    public equipRuler(id: string): string {
        return Changban.equip(this.profile, 'ruler', id);
    }

    public equipField(id: string): string {
        return Changban.equip(this.profile, 'field', id);
    }

    public equipTrial(id: string): string {
        return Changban.equip(this.profile, 'trials', id);
    }

    public equipPick(id: string): string {
        return Changban.equip(this.profile, 'picks', id);
    }

    public settle(retreat = false): any {
        return Changban.settle(this.profile, this.game.s, retreat);
    }

    public snapshot(): FullGameSave {
        return {
            version: 2,
            kind: 'changban-cocos-full',
            state: Changban.clone(this.game.s),
            profile: Changban.clone(this.profile),
        };
    }

    private handleEvent(type: string, raw: any): void {
        const mob = raw?.m ?? raw?.boss ?? raw?.enemy;
        const enemy = mob ? {
            id: mob.id,
            type: mob.k,
            hp: mob.hp,
            maxHp: mob.max,
            lane: Math.max(0, Math.min(GRID_ROWS - 1, Math.round(mob.y ?? 0))),
            distance: mob.d,
            reward: Changban.foes[mob.k]?.drop ?? 0,
        } : undefined;
        const mapped: GameEvent = {
            type: type === 'lost' ? 'end' : type === 'draw' ? 'recruit' : type,
            enemy,
            value: raw?.damage ?? raw?.gain ?? raw?.price,
            raw,
        };
        this.listeners.forEach((listener) => listener(mapped));
    }
}

