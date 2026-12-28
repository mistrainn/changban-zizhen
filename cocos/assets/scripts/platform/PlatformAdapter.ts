import { sys } from 'cc';
import { GameSnapshot } from '../core/GameModel';

const SAVE_KEY = 'changban.cocos.save.v1';

/** 平台差异集中在这里，规则层不直接碰 wx、浏览器或原生 API。 */
export interface PlatformAdapter {
    save(snapshot: GameSnapshot): void;
    load(): GameSnapshot | null;
    share(title: string): void;
    vibrate(short?: boolean): void;
}

export class MiniGamePlatform implements PlatformAdapter {
    public save(snapshot: GameSnapshot): void {
        try {
            sys.localStorage.setItem(SAVE_KEY, JSON.stringify(snapshot));
        } catch (error) {
            console.warn('[存档] 写入失败', error);
        }
    }

    public load(): GameSnapshot | null {
        try {
            const text = sys.localStorage.getItem(SAVE_KEY);
            if (!text) return null;
            const data = JSON.parse(text) as GameSnapshot;
            return data && data.version === 1 && Array.isArray(data.cards) ? data : null;
        } catch (error) {
            console.warn('[存档] 读取失败', error);
            return null;
        }
    }

    public share(title: string): void {
        const wx = (globalThis as any).wx;
        if (wx && typeof wx.shareAppMessage === 'function') {
            wx.shareAppMessage({ title, imageUrl: '' });
        }
    }

    public vibrate(short = true): void {
        const wx = (globalThis as any).wx;
        if (wx) {
            const method = short ? 'vibrateShort' : 'vibrateLong';
            if (typeof wx[method] === 'function') wx[method]();
        }
    }
}

