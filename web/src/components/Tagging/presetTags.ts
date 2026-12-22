/**
 * 标签「预置 / 自定义」双层口径（商品标签、活动标签共用）
 *
 * - **预置标签**：数仓 DWD 下发的标准标签，两级结构「分类 → 标签名」，业务侧只读、不可编辑；
 * - **自定义标签**：在「商品标签 / 专题活动」里由运营打上的标签，
 *   详情中标签后带的用户名即打标人（TagItem.lastBy）。
 *
 * 本文件同时提供：
 * 1. DWD 预置标签清单（分类 → 标签）；
 * 2. 筛选条件下拉的分组选项（预置在上、自定义在下）；
 * 3. 某条商品 / 专题命中的预置标签（按 ID 稳定生成，列表与详情一致）。
 */

import type { TagGroup, TagItem } from './types';
import { sortTagsByTaggedAtDesc } from './types';

export type EntityTagKind = 'product' | 'campaign';

/** 下拉第一级分组名 */
export const PRESET_TAG_SECTION = '预置标签';
export const CUSTOM_TAG_SECTION = '自定义标签';

/** 商品 · 预置标签（DWD）：一级分类 → 二级标签名 */
export const PRESET_PRODUCT_TAG_CATALOG: TagGroup[] = [
  { group: '价格带', tags: ['0-99元', '100-299元', '300-599元', '600元以上'] },
  { group: '售卖周期', tags: ['日常售卖', '季节性售卖', '限时秒杀', '预售商品'] },
  { group: '履约方式', tags: ['即买即用', '需预约入园', '指定游玩日', '电子券核销'] },
  { group: '渠道来源', tags: ['小程序直营', 'OTA分销', '线下门店', '企业团购'] },
  { group: '内容题材', tags: ['亲子游乐', '研学科普', '康养温泉', '夜游演艺'] },
];

/** 专题活动 · 预置标签（DWD）：一级分类 → 二级标签名 */
export const PRESET_CAMPAIGN_TAG_CATALOG: TagGroup[] = [
  { group: '活动形态', tags: ['满减', '折扣', '秒杀', '拼团', '抽奖'] },
  { group: '投放周期', tags: ['日常投放', '节庆投放', '周末限定', '长周期投放'] },
  { group: '参与门槛', tags: ['全员可参与', '新客专享', '仅限会员', '积分兑换'] },
  { group: '数据来源', tags: ['订单回流', '行为埋点', '券核销', '活动报名'] },
];

export function presetCatalogOf(kind: EntityTagKind): TagGroup[] {
  return kind === 'product' ? PRESET_PRODUCT_TAG_CATALOG : PRESET_CAMPAIGN_TAG_CATALOG;
}

/** 分组标题行在级联里的标识前缀（不可点、无子级） */
const TAG_SECTION_FLAG = '__tagSection__';

/** 级联节点：分类 / 标签为正常节点，分组标题为 isSection 的禁用行 */
export type ScopedTagCascaderNode = {
  label: string;
  value: string;
  children?: ScopedTagCascaderNode[];
  /** 分组标题行（只作视觉分隔，不可选、不可展开） */
  isSection?: boolean;
  disabled?: boolean;
};

const toCategoryNodes = (catalog: TagGroup[]): ScopedTagCascaderNode[] =>
  catalog.map((g) => ({
    label: g.group,
    value: g.group,
    children: (g.tags || []).map((t) => ({ label: t, value: t })),
  }));

const sectionNode = (label: string): ScopedTagCascaderNode => ({
  label,
  value: `${TAG_SECTION_FLAG}${label}`,
  isSection: true,
  disabled: true,
});

/**
 * 筛选条件下拉的**级联选项（多选带勾选）**，第一列按分组标题分隔：
 * 「预置标签」→ 各预置分类 → 标签名；「自定义标签」→ 各标签库分类 → 标签名。
 *
 * 注意：分组标题只是一行不可点的标题（不参与选中），选中值仍是
 * 两位路径「分类 / 标签名」，不因分组多出一级。
 */
export function buildScopedTagCascaderOptions(
  kind: EntityTagKind,
  customCatalog: TagGroup[],
): ScopedTagCascaderNode[] {
  return [
    sectionNode(PRESET_TAG_SECTION),
    ...toCategoryNodes(presetCatalogOf(kind)),
    sectionNode(CUSTOM_TAG_SECTION),
    ...toCategoryNodes(customCatalog),
  ];
}

const SECTION_SHORT: Record<string, string> = {
  [PRESET_TAG_SECTION]: '预置',
  [CUSTOM_TAG_SECTION]: '自定义',
};

/** 分组名 → 展示前缀（预置 / 自定义）；非分组名返回 undefined */
export function scopedTagSectionShort(label?: string): string | undefined {
  return SECTION_SHORT[String(label ?? '')];
}

/**
 * 级联显示文案：去掉第一级分组，只展示「分类 / 标签」；
 * 历史两位路径（分类 / 标签）原样展示。
 */
export function formatScopedTagPath(labels?: (string | undefined)[]): string {
  const arr = (labels || []).map((x) => String(x ?? '')).filter(Boolean);
  if (!arr.length) return '';
  const section = SECTION_SHORT[arr[0]];
  if (section && arr.length >= 2) return `${section}·${arr.slice(1).join('/')}`;
  return arr.join('/');
}

function hashKey(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) {
    h = (h * 31 + s.charCodeAt(i)) % 100000007;
  }
  return h;
}

/** 按种子稳定打乱（同一实体每次结果一致，列表与详情不会跳变） */
function seededShuffle<T>(list: T[], seed: number): T[] {
  const arr = [...list];
  let s = seed || 1;
  const rand = () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * 某商品 / 某专题命中的预置标签（DWD）：固定 3 条，随机分布在 3 个不同分类里。
 * 按实体 ID 稳定生成，不带打标人（无 lastBy），故不可编辑。
 */
export function presetTagsForEntity(kind: EntityTagKind, entityId: string): TagItem[] {
  const catalog = presetCatalogOf(kind).filter((g) => (g.tags || []).length);
  if (!catalog.length) return [];
  const h = hashKey(`${kind}:${entityId || ''}`);
  const out: TagItem[] = [];
  // 先打乱分类顺序，每个分类取 1 条 —— 保证 3 条落在不同分类
  seededShuffle(catalog, h).forEach((g) => {
    if (out.length >= 3) return;
    const tag = g.tags[(h + out.length * 7) % g.tags.length];
    if (!out.some((t) => t.tag === tag)) out.push({ group: g.group, tag, preset: true });
  });
  // 分类不足 3 类时，用其余标签补齐
  if (out.length < 3) {
    seededShuffle(
      catalog.flatMap((g) => g.tags.map((tag) => ({ group: g.group, tag }))),
      h,
    ).forEach((item) => {
      if (out.length >= 3) return;
      if (!out.some((t) => t.tag === item.tag)) out.push({ ...item, preset: true });
    });
  }
  return out;
}

/**
 * 合并展示用。
 * @param presetFirst true（详情）：预置在前；false（列表）：自定义在前，避免预置占满可视位
 */
export function mergePresetTags(
  kind: EntityTagKind,
  entityId: string,
  custom: TagItem[] = [],
  opts: { presetFirst?: boolean } = {},
): TagItem[] {
  const presets = presetTagsForEntity(kind, entityId);
  const customKeys = new Set(custom.map((t) => `${t.group}::${t.tag}`));
  const merged = [
    ...presets.filter((p) => !customKeys.has(`${p.group}::${p.tag}`)),
    ...custom,
  ];
  if (opts.presetFirst === false) {
    return [...custom, ...merged.filter((t) => t.preset)];
  }
  return merged;
}

/**
 * 列表「标签」列预览：**最多 2 个**。
 * 取「最近打标的」（按打标时间倒序）在前，不足 2 个时由预置标签（DWD 同步）补齐；
 * 完整标签在详情「标签」Tab 查看。
 */
export function listTagPreview(
  kind: EntityTagKind,
  entityId: string,
  custom: TagItem[] = [],
  limit = 2,
): TagItem[] {
  const sortedCustom = sortTagsByTaggedAtDesc(custom);
  return mergePresetTags(kind, entityId, sortedCustom, { presetFirst: false }).slice(0, limit);
}

/**
 * 列表「标签」列全量：自定义（按打标时间倒序）在前 + 预置标签，不截断。
 * 由 TagChips 的 maxVisible 控制可视数量，其余以「+N」汇总。
 */
export function listAllTags(
  kind: EntityTagKind,
  entityId: string,
  custom: TagItem[] = [],
): TagItem[] {
  return mergePresetTags(kind, entityId, sortTagsByTaggedAtDesc(custom), { presetFirst: false });
}
