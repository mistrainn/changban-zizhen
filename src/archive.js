/* 一份存档含一个本地档案和一场战斗。单次写入让战报与军功一起落盘。 */
(function (root) {
  'use strict';
  const common = typeof module !== 'undefined' && module.exports;
  const C = common ? require('./rules.js') : root.Changban;
  const archiveKey = 'shanhe.save.1';
  function unpack(data, local = false) {
    if (!data || !['字镇山河', '长坂字阵'].includes(data.game)) return null;
    const state = C.loadSave(data.state);
    if (!state || (!local && state.phase === 'ended')) return null;
    if (data.profile !== undefined && (!C.validProfile(data.profile) || !state.run)) return null;
    if (local && !data.profile) return null;
    const result = { state, profile: data.profile || null };
    // 只恢复本机的教学进度。跨设备读档不应将人锁在导入者的教学步骤中。
    if (local && typeof data.lesson === 'string') result.lesson = data.lesson;
    return result;
  }
  function encode(profile, state, lesson) {
    return JSON.stringify({ game: '字镇山河', profile, state, lesson: lesson || undefined });
  }
  class Archive {
    constructor(storage) {
      this.storage = storage;
      this.last = null;
      this.conflict = false;
      this.failure = '';
    }
    open() {
      try {
        this.last = this.storage.getItem(archiveKey);
        if (this.last === null) return null;
        try {
          const current = unpack(JSON.parse(this.last), true);
          if (current) return current;
        } catch {}
        // 保留损坏的原始内容，避免自动存档直接覆盖它。
        this.storage.setItem(archiveKey + '.recovery', this.last);
        this.failure = '存档损坏，已保留原档副本';
      } catch {
        this.failure = '无法读取本地存档';
      }
      return null;
    }
    save(profile, state, lesson) {
      try {
        if (this.conflict || this.storage.getItem(archiveKey) !== this.last) {
          this.conflict = true;
          return false;
        }
        const data = encode(profile, state, lesson);
        if (data !== this.last) this.storage.setItem(archiveKey, data);
        this.last = data;
        return true;
      } catch {
        this.failure = '无法保存，请导出全档';
        return false;
      }
    }
  }
  const data = { Archive, archiveKey, unpack, encode };
  if (common) module.exports = data;
  else Object.assign(root.Changban, data);
})(globalThis);
