import { sys } from 'cc';
import { FullGameSave } from '../core/LegacyGameModel';

const SAVE_KEY = 'changban.cocos.save.v1';

/** 平台差异集中在这里，规则层不直接碰 wx、浏览器或原生 API。 */
export interface PlatformAdapter {
    save(snapshot: FullGameSave): void;
    load(): FullGameSave | null;
    share(title: string): void;
    vibrate(short?: boolean): void;
    clear(): void;
}

export class MiniGamePlatform implements PlatformAdapter {
    private readonly storage: StorageLike;
    private readonly wx: any;

    public constructor(storage: StorageLike = sys.localStorage, wxObject: any = (globalThis as any).wx) {
        this.storage = storage;
        this.wx = wxObject;
    }

    public save(snapshot: FullGameSave): void {
        try {
            this.storage.setItem(SAVE_KEY, JSON.stringify(snapshot));
        } catch (error) {
            console.warn('[存档] 写入失败', error);
        }
    }

    public load(): FullGameSave | null {
        try {
            const text = this.storage.getItem(SAVE_KEY);
            if (!text) return null;
            const data = JSON.parse(text) as FullGameSave;
            return data && data.version === 2 && data.kind === 'changban-cocos-full' && data.state && data.profile
                ? data
                : null;
        } catch (error) {
            console.warn('[存档] 读取失败', error);
            return null;
        }
    }

    public share(title: string): void {
        if (this.wx && typeof this.wx.shareAppMessage === 'function') {
            this.wx.shareAppMessage({ title, imageUrl: '' });
        }
    }

    public vibrate(short = true): void {
        if (this.wx) {
            const method = short ? 'vibrateShort' : 'vibrateLong';
            if (typeof this.wx[method] === 'function') this.wx[method]();
        }
    }

    public clear(): void {
        try {
            this.storage.removeItem(SAVE_KEY);
        } catch (error) {
            console.warn('[存档] 清除失败', error);
        }
    }
}

export interface StorageLike {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}

