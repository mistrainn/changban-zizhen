import { realpathSync } from 'node:fs';

// 较早的 Node 22 没有 import.meta.main。入口可能是软链接，也可能从标准输入运行。
export function isMain(meta) {
  if (meta.main !== undefined) return meta.main;
  const entry = process.argv[1];
  if (!entry || entry === '-') return false;
  try {
    return meta.filename === entry || meta.filename === realpathSync(entry);
  } catch {
    return false;
  }
}
