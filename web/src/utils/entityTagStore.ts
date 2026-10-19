import type { TagItem } from '@/components/Tagging';
import { tagKey } from '@/components/Tagging';

/** 商品 / 专题打标：同平台用户共享标签，并记录最后打标人与时间轴 */
export type EntityTagKind = 'product' | 'campaign';

export type EntityTagLog = {
  id: string;
  kind: EntityTagKind;
  entityId: string;
  at: string;
  actor: string;
  action: '打标' | '移除标签' | '更新标签';
  detail: string;
};

type Store = {
  tags: Record<string, TagItem[]>;
  logs: EntityTagLog[];
};

const KEY = 'dm-entity-tag-v1';

function slot(kind: EntityTagKind, entityId: string) {
  return `${kind}:${entityId}`;
}

function nowStr() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

function read(): Store {
  if (typeof window === 'undefined') return { tags: {}, logs: [] };
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return { tags: {}, logs: [] };
    const parsed = JSON.parse(raw) as Store;
    return {
      tags: parsed.tags || {},
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
  } catch {
    return { tags: {}, logs: [] };
  }
}

function write(store: Store) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEY, JSON.stringify(store));
}

export function getStoredEntityTags(kind: EntityTagKind, entityId: string): TagItem[] | undefined {
  const list = read().tags[slot(kind, entityId)];
  return list ? list.map((t) => ({ ...t })) : undefined;
}

export function listEntityTagLogs(kind: EntityTagKind, entityId: string): EntityTagLog[] {
  return read()
    .logs.filter((x) => x.kind === kind && x.entityId === entityId)
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/** 首次进入时补一条种子历史（仅当该实体尚无记录） */
export function ensureSeedTagLog(
  kind: EntityTagKind,
  entityId: string,
  tags: TagItem[],
  actor = 'demo',
  at = '2026-07-12 10:00:00',
) {
  if (!tags.length) return tags.map((t) => ({ ...t, lastBy: t.lastBy || actor }));
  const store = read();
  const key = slot(kind, entityId);
  if (store.logs.some((x) => x.kind === kind && x.entityId === entityId)) {
    return (store.tags[key] || tags).map((t) => ({ ...t, lastBy: t.lastBy || actor }));
  }
  const stamped = tags.map((t) => ({ ...t, lastBy: t.lastBy || actor }));
  store.tags[key] = stamped;
  store.logs.push({
    id: `${key}-seed`,
    kind,
    entityId,
    at,
    actor,
    action: '打标',
    detail: stamped.map((t) => t.tag).join('、'),
  });
  write(store);
  return stamped;
}

/**
 * 保存打标结果：变更的标签记最后打标人，并追加时间轴（打标 / 移除）。
 * 同平台其他用户可见同一份结果。
 */
export function saveEntityTags(
  kind: EntityTagKind,
  entityId: string,
  before: TagItem[],
  after: TagItem[],
  actor: string,
): TagItem[] {
  const prevMap = new Map(before.map((t) => [tagKey(t), t]));
  const nextKeys = new Set(after.map((t) => tagKey(t)));
  const added = after.filter((t) => !prevMap.has(tagKey(t)));
  const removed = before.filter((t) => !nextKeys.has(tagKey(t)));
  const stamped: TagItem[] = after.map((t) => {
    const prev = prevMap.get(tagKey(t));
    if (!prev) return { ...t, lastBy: actor };
    return { ...t, lastBy: prev.lastBy || actor };
  });

  const store = read();
  const at = nowStr();
  store.tags[slot(kind, entityId)] = stamped;
  if (added.length) {
    store.logs.push({
      id: `${slot(kind, entityId)}-${Date.now()}-add`,
      kind,
      entityId,
      at,
      actor,
      action: '打标',
      detail: added.map((t) => `${t.group}/${t.tag}`).join('、'),
    });
  }
  if (removed.length) {
    store.logs.push({
      id: `${slot(kind, entityId)}-${Date.now()}-rm`,
      kind,
      entityId,
      at,
      actor,
      action: '移除标签',
      detail: removed.map((t) => `${t.group}/${t.tag}`).join('、'),
    });
  }
  write(store);
  return stamped;
}
