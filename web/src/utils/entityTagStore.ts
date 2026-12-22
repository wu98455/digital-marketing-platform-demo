import type { TagItem } from '@/components/Tagging';
import { tagKey } from '@/components/Tagging';

/** 商品 / 专题打标与会员手动打标：本地 Demo 持久化 */
export type EntityTagKind = 'product' | 'campaign' | 'customer';

export type ManualMemberTagDefinition = {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
};

/** 会员已关联的手动标签（定义字段 + 会员归属与关联时间） */
export type ManualMemberTag = ManualMemberTagDefinition & {
  memberId: string;
  assignedAt: string;
  /** 该次打标选中的平台；旧数据为空表示按会员全部平台 */
  centers?: string[];
};

export type EntityTagLog = {
  id: string;
  kind: EntityTagKind;
  entityId: string;
  at: string;
  actor: string;
  action: '打标' | '移除标签' | '更新标签';
  detail: string;
};

type ManualMemberTagAssignment = { tagId: string; assignedAt: string; centers?: string[] };

type Store = {
  tags: Record<string, TagItem[]>;
  logs: EntityTagLog[];
  /** 兼容旧版本地存储；read() 会迁移至全局定义 + 会员关联后清空 */
  manualMemberTags?: Record<string, {
    id: string;
    memberId: string;
    name: string;
    description: string;
    createdAt: string;
    updatedAt: string;
  }[]>;
  manualTagCatalog?: ManualMemberTagDefinition[];
  manualMemberTagIds?: Record<string, ManualMemberTagAssignment[]>;
  /** 初次打开时插入演示手动标签，之后用户删除不会被重新生成 */
  manualTagSeeded?: boolean;
  /** 一次性为预置手动标签关联演示会员，后续用户改动不会被重置 */
  manualMemberSamplesSeeded?: boolean;
};

const KEY = 'dm-entity-tag-v1';
const DEFAULT_MANUAL_TAGS = [
  { name: '重点跟进', description: '需要优先联系或持续关注的会员。', members: ['c1', 'c3', 'c7', 'c12'] },
  { name: '高意向客户', description: '对产品或服务表现出较强兴趣，适合进一步跟进。', members: ['c2', 'c5', 'c8', 'c13'] },
  { name: 'VIP关怀', description: '需要提供重点维护与专属关怀的会员。', members: ['c4', 'c6', 'c9', 'c14'] },
  { name: '生日关怀', description: '适合发送生日祝福或生日权益提醒的会员。', members: ['c1', 'c10', 'c15', 'c20'] },
  { name: '活动邀约', description: '适合邀请参与营销活动或专题活动的会员。', members: ['c3', 'c11', 'c16', 'c21'] },
  { name: '复购客户', description: '适合进行复购维护或新品推荐的会员。', members: ['c2', 'c12', 'c17', 'c22'] },
  { name: '沉睡唤醒', description: '近期互动较少，适合开展唤醒触达的会员。', members: ['c5', 'c13', 'c18', 'c23'] },
  { name: '流失风险', description: '需要及时回访或采取挽留措施的会员。', members: ['c7', 'c14', 'c19', 'c24'] },
  { name: '新注册会员', description: '适合开展新会员欢迎与入会引导的会员。', members: ['c8', 'c15', 'c20', 'c25'] },
  { name: '服务回访', description: '需要进行服务体验或售后回访的会员。', members: ['c9', 'c16', 'c21', 'c26'] },
] as const;

function slot(kind: EntityTagKind, entityId: string) {
  return `${kind}:${entityId}`;
}

function nowStr() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** 演示用打标历史：最新一条固定时间，避免每次刷新都在变 */
const SEED_TAG_AT = '2026-07-12 10:00:00';
/** 演示打标人（其它账号先打，当前账号最后确认） */
const SEED_TAG_ACTORS = ['WangSiyi', 'JiangYajuan'] as const;

function hashSeed(input: string) {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) h = (h * 31 + input.charCodeAt(i)) >>> 0;
  return h;
}

/** 在固定基准时间上回退天数/分钟，保证同一实体每次生成的历史完全一致 */
function shiftSeedTime(base: string, days: number, minutes: number) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(base);
  if (!m) return base;
  const d = new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6]),
  );
  d.setDate(d.getDate() - days);
  d.setMinutes(d.getMinutes() - minutes);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/**
 * 生成演示打标历史（至少 3 条、多人多次），并按记录回填每条标签的最后打标人与时间。
 * 标签较少时补一条「移除 → 重新打标」，避免看起来只有一次操作。
 */
function buildSeedTagHistory(
  kind: EntityTagKind,
  entityId: string,
  tags: TagItem[],
  actor: string,
  baseAt: string,
) {
  const seed = hashSeed(`${kind}:${entityId}`);
  const firstAt = shiftSeedTime(baseAt, 34 + (seed % 4), 20 + (seed % 30));
  const secondAt = shiftSeedTime(baseAt, 16 + (seed % 4), 5 + (seed % 25));
  const lastAt = shiftSeedTime(baseAt, 0, seed % 40);
  const firstActor = SEED_TAG_ACTORS[seed % SEED_TAG_ACTORS.length];
  const secondActor = SEED_TAG_ACTORS[(seed + 1) % SEED_TAG_ACTORS.length];

  const half = Math.max(1, Math.ceil(tags.length / 2));
  const early = tags.slice(0, half);
  const late = tags.slice(half);
  const logs: EntityTagLog[] = [];
  const stamp = new Map<string, { lastBy: string; taggedAt: string }>();

  const push = (
    at: string,
    who: string,
    action: EntityTagLog['action'],
    list: TagItem[],
  ) => {
    if (!list.length) return;
    logs.push({
      id: `${slot(kind, entityId)}-seed-${logs.length + 1}`,
      kind,
      entityId,
      at,
      actor: who,
      action,
      detail: list.map((t) => `${t.group}/${t.tag}`).join('、'),
    });
  };
  const mark = (list: TagItem[], who: string, at: string) =>
    list.forEach((t) => stamp.set(tagKey(t), { lastBy: who, taggedAt: at }));

  push(firstAt, firstActor, '打标', early);
  mark(early, firstActor, firstAt);

  if (late.length) {
    push(secondAt, secondActor, '打标', late);
    mark(late, secondActor, secondAt);
    push(lastAt, actor, '更新标签', tags);
    return { logs, stamp };
  }

  // 标签只有一条时：打标 → 移除 → 重新打标，形成可读的完整轨迹
  const only = early.slice(0, 1);
  push(secondAt, secondActor, '移除标签', only);
  mark(only, secondActor, secondAt);
  push(lastAt, actor, '打标', only);
  mark(only, actor, lastAt);
  return { logs, stamp };
}

function emptyStore(): Store {
  return {
    tags: {},
    logs: [],
    manualMemberTags: {},
    manualTagCatalog: [],
    manualMemberTagIds: {},
    manualTagSeeded: false,
    manualMemberSamplesSeeded: false,
  };
}

function seedManualTagDefinitions(store: Store) {
  if (store.manualTagSeeded) return false;
  const catalog = store.manualTagCatalog || [];
  const now = nowStr();
  DEFAULT_MANUAL_TAGS.forEach((seed, index) => {
    if (catalog.some((item) => item.name.toLocaleLowerCase() === seed.name.toLocaleLowerCase())) return;
    const seedId = `manual-seed-${String(index + 1).padStart(2, '0')}`;
    catalog.push({
      id: catalog.some((item) => item.id === seedId)
        ? `${seedId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        : seedId,
      name: seed.name,
      description: seed.description,
      createdAt: now,
      updatedAt: now,
    });
  });
  store.manualTagCatalog = catalog;
  store.manualTagSeeded = true;
  return true;
}

function seedManualTagMemberAssignments(store: Store) {
  if (store.manualMemberSamplesSeeded) return false;
  const catalog = store.manualTagCatalog || [];
  const assignments = store.manualMemberTagIds || {};
  const now = nowStr();
  DEFAULT_MANUAL_TAGS.forEach((seed) => {
    const definition = catalog.find((item) => item.name.toLocaleLowerCase() === seed.name.toLocaleLowerCase());
    if (!definition) return;
    seed.members.forEach((memberId) => {
      const current = assignments[memberId] || (assignments[memberId] = []);
      if (!current.some((item) => item.tagId === definition.id)) {
        current.push({ tagId: definition.id, assignedAt: now });
      }
    });
  });
  store.manualMemberTagIds = assignments;
  store.manualMemberSamplesSeeded = true;
  return true;
}

function read(): Store {
  if (typeof window === 'undefined') return emptyStore();
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) {
      const store = emptyStore();
      seedManualTagDefinitions(store);
      seedManualTagMemberAssignments(store);
      write(store);
      return store;
    }
    const parsed = JSON.parse(raw) as Store;
    const store: Store = {
      tags: parsed.tags || {},
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
      manualMemberTags: parsed.manualMemberTags || {},
      manualTagCatalog: Array.isArray(parsed.manualTagCatalog) ? parsed.manualTagCatalog : [],
      manualMemberTagIds: parsed.manualMemberTagIds || {},
      manualTagSeeded: parsed.manualTagSeeded === true,
      manualMemberSamplesSeeded: parsed.manualMemberSamplesSeeded === true,
    };
    const legacy = store.manualMemberTags || {};
    const catalog = store.manualTagCatalog!;
    const assignments = store.manualMemberTagIds!;
    let migrated = false;
    const definitionByContent = new Map<string, ManualMemberTagDefinition>(
      catalog.map((item) => [`${item.name.trim()}\u0000${item.description.trim()}`, item] as const),
    );
    Object.entries(legacy).forEach(([memberId, tags]) => {
      (tags || []).forEach((tag) => {
        const contentKey = `${String(tag.name || '').trim()}\u0000${String(tag.description || '').trim()}`;
        let definition = definitionByContent.get(contentKey);
        if (!definition) {
          const idTaken = catalog.some((item) => item.id === tag.id);
          definition = {
            id: idTaken ? `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` : tag.id,
            name: String(tag.name || '').trim(),
            description: String(tag.description || '').trim(),
            createdAt: tag.createdAt || nowStr(),
            updatedAt: tag.updatedAt || tag.createdAt || nowStr(),
          };
          catalog.push(definition);
          definitionByContent.set(contentKey, definition);
        }
        const memberAssignments = assignments[memberId] || (assignments[memberId] = []);
        if (!memberAssignments.some((item) => item.tagId === definition!.id)) {
          memberAssignments.push({ tagId: definition.id, assignedAt: tag.updatedAt || definition.updatedAt });
        }
        migrated = true;
      });
    });
    if (Object.keys(legacy).length) {
      store.manualMemberTags = {};
      migrated = true;
    }
    migrated = seedManualTagDefinitions(store) || migrated;
    migrated = seedManualTagMemberAssignments(store) || migrated;
    if (migrated) write(store);
    return store;
  } catch {
    return emptyStore();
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

export function ensureSeedTagLog(
  kind: EntityTagKind,
  entityId: string,
  tags: TagItem[],
  actor = 'demo',
  at = SEED_TAG_AT,
) {
  if (!tags.length) return tags.map((t) => ({ ...t, lastBy: t.lastBy || actor }));
  const store = read();
  const key = slot(kind, entityId);
  const existing = store.logs.filter((x) => x.kind === kind && x.entityId === entityId);
  /** 旧版本只插过一条种子记录（id 以 -seed 结尾）：升级为多条历史 */
  const legacySeed = existing.length === 1 && existing[0].id.endsWith('-seed');
  if (existing.length && !legacySeed) {
    return (store.tags[key] || tags).map((t) => ({ ...t, lastBy: t.lastBy || actor }));
  }
  const base = store.tags[key] || tags;
  if (legacySeed) {
    store.logs = store.logs.filter((x) => !(x.kind === kind && x.entityId === entityId));
  }
  const { logs, stamp } = buildSeedTagHistory(kind, entityId, base, actor, at);
  const stamped = base.map((t) => {
    const mark = stamp.get(tagKey(t));
    return {
      ...t,
      lastBy: mark?.lastBy || t.lastBy || actor,
      taggedAt: mark?.taggedAt || t.taggedAt || at,
    };
  });
  store.tags[key] = stamped;
  store.logs.push(...logs);
  write(store);
  return stamped;
}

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
  const at = nowStr();
  const stamped: TagItem[] = after.map((t) => {
    const prev = prevMap.get(tagKey(t));
    if (!prev) return { ...t, lastBy: actor, taggedAt: t.taggedAt || at };
    return { ...t, lastBy: prev.lastBy || actor, taggedAt: prev.taggedAt || t.taggedAt };
  });
  const store = read();
  store.tags[slot(kind, entityId)] = stamped;
  if (added.length) store.logs.push({ id: `${slot(kind, entityId)}-${Date.now()}-add`, kind, entityId, at, actor, action: '打标', detail: added.map((t) => `${t.group}/${t.tag}`).join('、') });
  if (removed.length) store.logs.push({ id: `${slot(kind, entityId)}-${Date.now()}-rm`, kind, entityId, at, actor, action: '移除标签', detail: removed.map((t) => `${t.group}/${t.tag}`).join('、') });
  write(store);
  return stamped;
}

export function listManualMemberTagDefinitions(): ManualMemberTagDefinition[] {
  return [...(read().manualTagCatalog || [])].sort((a, b) =>
    a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.name.localeCompare(b.name),
  );
}

export function getManualMemberTagDefinition(id: string): ManualMemberTagDefinition | undefined {
  const item = (read().manualTagCatalog || []).find((definition) => definition.id === id);
  return item ? { ...item } : undefined;
}

export function listManualMemberTagAssignments(
  tagId: string,
): { memberId: string; assignedAt: string; centers?: string[] }[] {
  const store = read();
  return Object.entries(store.manualMemberTagIds || {})
    .flatMap(([memberId, items]) => {
      const assignment = items.find((item) => item.tagId === tagId);
      return assignment
        ? [{ memberId, assignedAt: assignment.assignedAt, centers: assignment.centers }]
        : [];
    })
    .sort((a, b) => (a.assignedAt < b.assignedAt ? 1 : a.assignedAt > b.assignedAt ? -1 : 0));
}

export function getManualMemberTags(memberId: string): ManualMemberTag[] {
  const store = read();
  const definitions = new Map((store.manualTagCatalog || []).map((item) => [item.id, item] as const));
  return [...(store.manualMemberTagIds?.[memberId] || [])]
    .map((assignment) => {
      const definition = definitions.get(assignment.tagId);
      return definition
        ? {
            ...definition,
            memberId,
            assignedAt: assignment.assignedAt,
            centers: assignment.centers,
          }
        : undefined;
    })
    .filter((item): item is ManualMemberTag => Boolean(item))
    .sort((a, b) => (a.assignedAt < b.assignedAt ? 1 : a.assignedAt > b.assignedAt ? -1 : 0));
}

export function countManualMemberTagUsage(tagId: string): number {
  const assignments = read().manualMemberTagIds || {};
  return Object.values(assignments).filter((items) => items.some((item) => item.tagId === tagId)).length;
}

export function createManualMemberTagDefinition(input: {
  name: string;
  description?: string;
}): { item?: ManualMemberTagDefinition; error?: string } {
  const name = input.name.trim();
  const description = (input.description || '').trim();
  if (!name) return { error: '请输入标签名称' };
  const store = read();
  if ((store.manualTagCatalog || []).some((item) => item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    return { error: '手动标签名称已存在' };
  }
  const now = nowStr();
  const item: ManualMemberTagDefinition = {
    id: `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    description,
    createdAt: now,
    updatedAt: now,
  };
  store.manualTagCatalog = [...(store.manualTagCatalog || []), item];
  write(store);
  return { item };
}

export function updateManualMemberTagDefinition(
  id: string,
  input: { name: string; description?: string },
): { item?: ManualMemberTagDefinition; error?: string } {
  const name = input.name.trim();
  const description = (input.description || '').trim();
  if (!name) return { error: '请输入标签名称' };
  const store = read();
  const current = (store.manualTagCatalog || []).find((item) => item.id === id);
  if (!current) return { error: '手动标签不存在或已删除' };
  if ((store.manualTagCatalog || []).some((item) => item.id !== id && item.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
    return { error: '手动标签名称已存在' };
  }
  const updated: ManualMemberTagDefinition = { ...current, name, description, updatedAt: nowStr() };
  store.manualTagCatalog = (store.manualTagCatalog || []).map((item) => (item.id === id ? updated : item));
  write(store);
  return { item: updated };
}

/**
 * 设置当前会员的手动标签集合；保留已有标签的关联时间与打标平台。
 * 新增的标签使用本次选择的平台（centers）。
 */
export function setManualMemberTags(
  memberId: string,
  tagIds: string[],
  centers?: string[],
): ManualMemberTag[] {
  const store = read();
  const validIds = new Set((store.manualTagCatalog || []).map((item) => item.id));
  const previous = store.manualMemberTagIds?.[memberId] || [];
  const previousById = new Map(previous.map((item) => [item.tagId, item] as const));
  const scopedCenters = Array.from(new Set((centers || []).map(String).filter(Boolean)));
  const now = nowStr();
  const next = Array.from(new Set(tagIds))
    .filter((id) => validIds.has(id))
    .map(
      (tagId) =>
        previousById.get(tagId) || {
          tagId,
          assignedAt: now,
          ...(scopedCenters.length ? { centers: scopedCenters } : {}),
        },
    );
  store.manualMemberTagIds = { ...(store.manualMemberTagIds || {}), [memberId]: next };
  write(store);
  return getManualMemberTags(memberId);
}

export function deleteManualMemberTagDefinition(tagId: string): number {
  const store = read();
  const affected = Object.values(store.manualMemberTagIds || {}).filter((items) =>
    items.some((item) => item.tagId === tagId),
  ).length;
  store.manualTagCatalog = (store.manualTagCatalog || []).filter((item) => item.id !== tagId);
  store.manualMemberTagIds = Object.fromEntries(
    Object.entries(store.manualMemberTagIds || {}).map(([memberId, items]) => [
      memberId,
      items.filter((item) => item.tagId !== tagId),
    ]),
  );
  write(store);
  return affected;
}

/** 从指定会员移除关联；不删除全局标签定义 */
export function deleteManualMemberTag(memberId: string, id: string) {
  const store = read();
  const current = store.manualMemberTagIds?.[memberId] || [];
  store.manualMemberTagIds = {
    ...(store.manualMemberTagIds || {}),
    [memberId]: current.filter((item) => item.tagId !== id),
  };
  write(store);
}
