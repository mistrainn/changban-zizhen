/**
 * 字镇山河的可移植规则层。
 *
 * 这里不引用 Cocos API，方便在微信小游戏、原生包和编辑器预览中复用。
 * 现有浏览器版的复杂战斗规则可以逐步替换进本文件，表现层不需要改动。
 */

export type Phase = 'setup' | 'fight' | 'ended';
export type CardKind = 'soldier' | 'letter' | 'tool' | 'hero';

export interface Card {
    id: number;
    key: string;
    kind: CardKind;
    level: number;
}

export interface Enemy {
    id: number;
    type: '卒' | '盾' | '疾' | '将';
    hp: number;
    maxHp: number;
    lane: number;
    speed: number;
    distance: number;
    reward: number;
}

export interface Tower {
    cardId: number;
    key: string;
    level: number;
    x: number;
    y: number;
    damage: number;
    range: number;
    cooldown: number;
    attackIn: number;
    hero: boolean;
}

export interface GameSnapshot {
    version: 1;
    seed: number;
    phase: Phase;
    time: number;
    food: number;
    draws: number;
    life: number;
    kills: number;
    score: number;
    nextId: number;
    nextEnemyId: number;
    spawnIn: number;
    randomState: number;
    attackTimers: Record<string, number>;
    cards: Array<Card | null>;
    enemies: Enemy[];
    tacticCooldown: number;
}

export interface GameEvent {
    type: 'place' | 'merge' | 'recruit' | 'spawn' | 'kill' | 'damage' | 'tactic' | 'end';
    card?: Card;
    enemy?: Enemy;
    value?: number;
}

const COLS = 10;
const ROWS = 6;
const FIELD_SIZE = COLS * ROWS;
const BENCH_SIZE = 5;
export const BOARD_CELLS = FIELD_SIZE + BENCH_SIZE;
export const GRID_COLS = COLS;
export const GRID_ROWS = ROWS;
export const START_FOOD = 22;

const SOLDIERS: Record<string, { damage: number; range: number; cooldown: number }> = {
    刀: { damage: 18, range: 1.5, cooldown: 0.85 },
    枪: { damage: 14, range: 2.25, cooldown: 1.05 },
    弓: { damage: 10, range: 3.4, cooldown: 0.65 },
    骑: { damage: 13, range: 2.15, cooldown: 1.15 },
};

const HEROES: Record<string, { damage: number; range: number; cooldown: number }> = {
    赵云: { damage: 25, range: 2.7, cooldown: 0.65 },
    张飞: { damage: 31, range: 2.0, cooldown: 1.05 },
    李白: { damage: 28, range: 2.2, cooldown: 0.8 },
    岳飞: { damage: 30, range: 3.1, cooldown: 0.9 },
};

const LETTERS = ['赵', '云', '张', '飞', '李', '白', '岳', '飞'];
const SOLDIER_KEYS = Object.keys(SOLDIERS);

export class GameModel {
    public readonly seed: number;
    public phase: Phase = 'setup';
    public time = 0;
    public food = START_FOOD;
    public draws = 0;
    public life = 5;
    public kills = 0;
    public score = 0;
    public tacticCooldown = 0;
    public readonly cards: Array<Card | null> = Array(BOARD_CELLS).fill(null);
    public readonly enemies: Enemy[] = [];
    private nextId = 1;
    private nextEnemyId = 1;
    private spawnIn = 2.2;
    private randomState: number;
    private readonly attackTimers = new Map<string, number>();
    private listeners: Array<(event: GameEvent) => void> = [];

    public constructor(seed = Date.now(), snapshot?: GameSnapshot) {
        this.seed = seed >>> 0 || 1;
        this.randomState = this.seed;
        if (snapshot) {
            this.restore(snapshot);
        } else {
            this.createOpeningHand();
        }
    }

    public on(listener: (event: GameEvent) => void): void {
        this.listeners.push(listener);
    }

    public off(listener: (event: GameEvent) => void): void {
        this.listeners = this.listeners.filter((item) => item !== listener);
    }

    public start(): boolean {
        if (this.phase !== 'setup') return false;
        this.phase = 'fight';
        return true;
    }

    public toggleStart(): void {
        if (this.phase === 'setup') this.start();
        else if (this.phase === 'fight') this.phase = 'setup';
    }

    public cardAt(index: number): Card | null {
        return this.cards[index] ?? null;
    }

    public canPlace(from: number, to: number): boolean {
        if (from < 0 || from >= BOARD_CELLS || to < 0 || to >= FIELD_SIZE) return false;
        const card = this.cards[from];
        return !!card && !this.cards[to];
    }

    public place(from: number, to: number): boolean {
        if (!this.canPlace(from, to)) return false;
        this.cards[to] = this.cards[from];
        this.cards[from] = null;
        this.emit({ type: 'place', card: this.cards[to]! });
        return true;
    }

    public merge(from: number, to: number): boolean {
        const a = this.cards[from];
        const b = this.cards[to];
        if (!a || !b || a.key !== b.key || a.level !== b.level || a.level >= 3) return false;
        a.level += 1;
        this.cards[from] = a;
        this.cards[to] = null;
        this.emit({ type: 'merge', card: a });
        return true;
    }

    public moveOrMerge(from: number, to: number): boolean {
        if (from === to || from < 0 || from >= BOARD_CELLS || !this.cards[from]) return false;
        if (to < FIELD_SIZE && this.cards[to]) return this.merge(from, to);
        return this.place(from, to);
    }

    public recruit(): boolean {
        const cost = this.recruitCost;
        if (this.food < cost) return false;
        this.food -= cost;
        this.draws += 1;
        for (let i = FIELD_SIZE; i < BOARD_CELLS; i += 1) this.cards[i] = this.drawCard();
        this.emit({ type: 'recruit', value: cost });
        return true;
    }

    public useTactic(): boolean {
        if (this.phase !== 'fight' || this.tacticCooldown > 0) return false;
        const targets = this.enemies.filter((enemy) => enemy.type !== '将').slice(0, 7);
        targets.forEach((enemy) => this.damageEnemy(enemy, enemy.maxHp * 0.75));
        this.tacticCooldown = 18;
        this.emit({ type: 'tactic', value: targets.length });
        return true;
    }

    public update(dt: number): void {
        if (this.phase !== 'fight' || this.life <= 0) return;
        const step = Math.min(dt, 0.25);
        this.time += step;
        this.tacticCooldown = Math.max(0, this.tacticCooldown - step);
        this.spawnIn -= step;
        if (this.spawnIn <= 0) {
            this.spawnEnemy();
            this.spawnIn = Math.max(0.65, 2.2 - this.time * 0.012);
        }

        const towers = this.towers;
        for (const tower of towers) {
            const timerKey = `${tower.cardId}:${tower.key}:${tower.x}:${tower.y}`;
            const attackIn = (this.attackTimers.get(timerKey) ?? 0) - step;
            if (attackIn > 0) {
                this.attackTimers.set(timerKey, attackIn);
                continue;
            }
            const target = this.enemies
                .filter((enemy) => enemy.hp > 0 && this.inRange(tower, enemy))
                .sort((a, b) => b.distance - a.distance)[0];
            if (!target) continue;
            target.hp -= tower.damage;
            this.attackTimers.set(timerKey, tower.cooldown);
            this.emit({ type: 'damage', enemy: target, value: tower.damage });
            if (target.hp <= 0) this.killEnemy(target);
        }

        for (const enemy of [...this.enemies]) {
            if (enemy.hp <= 0) continue;
            enemy.distance += enemy.speed * step;
            if (enemy.distance >= 10.5) {
                this.life -= enemy.type === '将' ? 2 : 1;
                this.removeEnemy(enemy);
                if (this.life <= 0) {
                    this.life = 0;
                    this.phase = 'ended';
                    this.emit({ type: 'end' });
                }
            }
        }
    }

    public get recruitCost(): number {
        return 20 + this.draws * 2;
    }

    public get towers(): Tower[] {
        const result: Tower[] = [];
        for (let index = 0; index < FIELD_SIZE; index += 1) {
            const card = this.cards[index];
            if (!card) continue;
            if (card.kind === 'soldier') {
                const base = SOLDIERS[card.key];
                result.push({ cardId: card.id, key: card.key, level: card.level, x: index % COLS, y: Math.floor(index / COLS),
                    damage: base.damage * (1 + (card.level - 1) * 0.8), range: base.range, cooldown: base.cooldown,
                    attackIn: 0, hero: false });
            }
        }
        for (let index = 0; index < FIELD_SIZE - 1; index += 1) {
            const first = this.cards[index];
            const second = this.cards[index + 1];
            if (!first || !second || index % COLS === COLS - 1) continue;
            const key = first.key + second.key;
            const base = HEROES[key];
            if (!base) continue;
            result.push({ cardId: first.id, key, level: Math.min(first.level, second.level), x: index % COLS + 0.5,
                y: Math.floor(index / COLS), damage: base.damage * (1 + (Math.min(first.level, second.level) - 1) * 0.9),
                range: base.range, cooldown: base.cooldown, attackIn: 0, hero: true });
        }
        return result;
    }

    public snapshot(): GameSnapshot {
        return { version: 1, seed: this.seed, phase: this.phase, time: this.time, food: this.food, draws: this.draws,
            life: this.life, kills: this.kills, score: this.score, nextId: this.nextId, nextEnemyId: this.nextEnemyId,
            spawnIn: this.spawnIn, randomState: this.randomState, attackTimers: Object.fromEntries(this.attackTimers),
            cards: this.cards.map((card) => card ? { ...card } : null), enemies: this.enemies.map((enemy) => ({ ...enemy })),
            tacticCooldown: this.tacticCooldown };
    }

    private restore(snapshot: GameSnapshot): void {
        this.phase = snapshot.phase;
        this.time = snapshot.time;
        this.food = snapshot.food;
        this.draws = snapshot.draws;
        this.life = snapshot.life;
        this.kills = snapshot.kills;
        this.score = snapshot.score;
        this.nextId = snapshot.nextId;
        this.nextEnemyId = snapshot.nextEnemyId ?? 1;
        this.spawnIn = snapshot.spawnIn ?? 2.2;
        this.randomState = snapshot.randomState ?? this.seed;
        this.attackTimers.clear();
        Object.entries(snapshot.attackTimers ?? {}).forEach(([key, value]) => this.attackTimers.set(key, value));
        this.tacticCooldown = snapshot.tacticCooldown;
        snapshot.cards.forEach((card, index) => this.cards[index] = card ? { ...card } : null);
        snapshot.enemies.forEach((enemy) => this.enemies.push({ ...enemy }));
    }

    private createOpeningHand(): void {
        this.cards[2] = this.createCard('赵', 'letter');
        this.cards[3] = this.createCard('云', 'letter');
        this.cards[12] = this.createCard('刀', 'soldier');
        this.cards[24] = this.createCard('弓', 'soldier');
        for (let i = FIELD_SIZE; i < BOARD_CELLS; i += 1) this.cards[i] = this.drawCard();
    }

    private drawCard(): Card {
        if (this.random() < 0.25) return this.createCard(LETTERS[Math.floor(this.random() * LETTERS.length)], 'letter');
        const key = SOLDIER_KEYS[Math.floor(this.random() * SOLDIER_KEYS.length)];
        return this.createCard(key, 'soldier');
    }

    private createCard(key: string, kind: CardKind, level = 1): Card {
        return { id: this.nextId++, key, kind, level };
    }

    private spawnEnemy(): void {
        const roll = this.random();
        const type: Enemy['type'] = this.time > 45 && roll < 0.08 ? '将' : roll < 0.25 ? '盾' : roll < 0.5 ? '疾' : '卒';
        const hp = type === '将' ? 420 + this.time * 3 : type === '盾' ? 85 + this.time : type === '疾' ? 45 + this.time * 0.5 : 55 + this.time * 0.7;
        const enemy: Enemy = { id: this.nextEnemyId++, type, hp, maxHp: hp, lane: Math.floor(this.random() * ROWS),
            speed: type === '疾' ? 1.5 : type === '盾' ? 0.72 : type === '将' ? 0.7 : 1, distance: 0, reward: type === '将' ? 18 : 2 };
        this.enemies.push(enemy);
        this.emit({ type: 'spawn', enemy });
    }

    private inRange(tower: Tower, enemy: Enemy): boolean {
        const x = Math.min(COLS - 1, Math.max(0, enemy.distance));
        return Math.hypot(tower.x - x, tower.y - enemy.lane) <= tower.range;
    }

    private damageEnemy(enemy: Enemy, damage: number): void {
        if (enemy.hp <= 0) return;
        enemy.hp -= damage;
        if (enemy.hp <= 0) this.killEnemy(enemy);
    }

    private killEnemy(enemy: Enemy): void {
        if (enemy.hp < 0) enemy.hp = 0;
        this.kills += 1;
        this.score += enemy.reward * 10;
        this.food += enemy.reward;
        this.emit({ type: 'kill', enemy, value: enemy.reward });
        this.removeEnemy(enemy);
    }

    private removeEnemy(enemy: Enemy): void {
        const index = this.enemies.indexOf(enemy);
        if (index >= 0) this.enemies.splice(index, 1);
    }

    private random(): number {
        let value = this.randomState;
        value ^= value << 13;
        value ^= value >>> 17;
        value ^= value << 5;
        this.randomState = value >>> 0;
        return this.randomState / 0x100000000;
    }

    private emit(event: GameEvent): void {
        this.listeners.forEach((listener) => listener(event));
    }
}

