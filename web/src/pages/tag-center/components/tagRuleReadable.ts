/**
 * 打标规则「条件明细」：面向打标人的可读摘要（非技术字段名 / JSON）。
 */

import {
  CONDITION_OPS,
  DIM_KEYS,
  DIM_LABELS,
  LEGACY_DIM_LABELS,
  PRODUCT_CATEGORY_OPTIONS,
  filledCount,
  normalizeTagRuleConditions,
  type ActiveDimKey,
  type DimKey,
  type DualModeTimeValue,
  type MarketingJoinCountValue,
  type OpValue,
  type RelativeTimeEndpoint,
  type TagRuleConditions,
} from '@/utils/tagRuleTypes';
import { scopedTagSectionShort } from '@/components/Tagging/presetTags';
import { labelOfFilter, USER_BEHAVIOR_SUMMARY_UNITS } from './tagRuleFilterCatalog';

export type ReadableFieldLine = {
  label: string;
  value: string;
};

export type ReadableGroup = {
  index: number;
  /** 组内关系文案 */
  withinGroupLogic: string;
  fields: ReadableFieldLine[];
};

export type ReadableDimBlock = {
  dimKey: string;
  dimLabel: string;
  /** 本条件组的平台范围 */
  centers?: string[];
  /** 组间关系文案 */
  betweenGroupsLogic: string;
  groups: ReadableGroup[];
};

export type TagRuleReadableSummary = {
  centersText: string;
  /** 维度之间：且 / 或 */
  dimLogicText: string;
  dims: ReadableDimBlock[];
};

const EXTRA_FIELD_LABELS: Record<string, string> = {
  scenicPlayDateRange: '景区游玩日期',
  routePlayDateRange: '线路游玩日期',
  campingPlayDateRange: '露营游玩日期',
  checkInDateRange: '入住日期',
  browseTimeRange: '浏览时间',
  cartTimeRange: '加购时间',
  aiAssistantTimeRange: '使用时间',
  searchTimeRange: '搜索时间',
};

const OP_LABEL: Record<string, string> = Object.fromEntries(
  CONDITION_OPS.map((o) => [o.value, o.label]),
);

function fieldLabel(dim: DimKey, key: string): string {
  if (EXTRA_FIELD_LABELS[key]) return EXTRA_FIELD_LABELS[key];
  if (DIM_KEYS.includes(dim as ActiveDimKey)) {
    return labelOfFilter(dim, key);
  }
  return key;
}

function dimLabelOf(dim: DimKey, mergeProductGroup = true): string {
  if (mergeProductGroup && dim === 'orderProduct') return DIM_LABELS.order;
  if (dim in DIM_LABELS) return DIM_LABELS[dim as ActiveDimKey];
  if (dim in LEGACY_DIM_LABELS) {
    return LEGACY_DIM_LABELS[dim as keyof typeof LEGACY_DIM_LABELS];
  }
  return String(dim);
}

function formatRelativeEndpoint(e?: RelativeTimeEndpoint): string {
  if (!e) return '—';
  const dir = e.direction === 'after' ? '后' : '前';
  const amount = Number(e.amount ?? 0);
  const time = e.time || '00:00:00';
  if (amount === 0) return `现在（${time}）`;
  if (e.unit === 'month') {
    const day = e.dayOfMonth != null ? `第${e.dayOfMonth}日` : '未选日';
    return `${dir} ${amount} 个月 ${day}（${time}）`;
  }
  return `${dir} ${amount} 天（${time}）`;
}

function formatDualModeTime(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '—';
  if (Array.isArray(raw) && raw.length >= 2) {
    return `${raw[0]} 至 ${raw[1]}`;
  }
  const v = raw as DualModeTimeValue;
  if (v.mode === 'absolute') {
    const r = v.absoluteRange;
    if (r?.[0] && r?.[1]) return `绝对时间：${r[0]} 至 ${r[1]}`;
    return '绝对时间（未填完整）';
  }
  if (v.mode === 'relative' && v.relative) {
    return `相对时间：从 ${formatRelativeEndpoint(v.relative.start)} 到 ${formatRelativeEndpoint(v.relative.end)}`;
  }
  return '时间（未填完整）';
}

function formatOpValue(raw: unknown, unit?: string): string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return String(raw ?? '—');
  const v = raw as OpValue;
  const u = unit ? ` ${unit}` : '';
  const op = OP_LABEL[String(v.op || '')] || (v.op ? String(v.op) : '');
  if (v.op === 'BETWEEN') {
    return `${op || '介于'} ${v.min ?? '—'}${u} ～ ${v.max ?? '—'}${u}`;
  }
  if (op) return `${op} ${v.value ?? '—'}${u}`;
  if (v.value !== undefined && v.value !== '') return `${v.value}${u}`;
  return '—';
}

/** 偏好活跃时段：多选时段 → 「9点-10点、10点-11点」（按起始小时升序） */
function formatActivePeriods(raw: unknown): string {
  if (!Array.isArray(raw) || !raw.length) return '—';
  const parseStart = (v: unknown) => {
    const m = String(v).match(/^(\d+)\s*-\s*(\d+)$/);
    return m ? Number(m[1]) : Number(v);
  };
  return (
    [...raw]
      .filter((x) => Number.isFinite(parseStart(x)))
      .sort((a, b) => parseStart(a) - parseStart(b))
      .map((x) => {
        const s = parseStart(x);
        return `${s}点-${s + 1}点`;
      })
      .join('、') || '—'
  );
}

function formatPathList(paths: unknown): string {
  if (!Array.isArray(paths) || !paths.length) return '—';
  return paths
    .map((p) => {
      if (!Array.isArray(p)) return String(p);
      const arr = p.filter(Boolean).map(String);
      // 标签类路径（预置标签 / 自定义标签 / 分类 / 标签名）：前缀改写为「预置·…」「自定义·…」
      const short = scopedTagSectionShort(arr[0]);
      if (short && arr.length >= 2) return `${short}·${arr.slice(1).join(' / ')}`;
      return arr.join(' / ');
    })
    .filter(Boolean)
    .join('；');
}

function formatStringList(list: unknown): string {
  if (!Array.isArray(list) || !list.length) return '—';
  return list.map((x) => String(x)).join('、');
}

function formatProductCategory(list: unknown): string {
  if (!Array.isArray(list) || !list.length) return '—';
  const map = Object.fromEntries(PRODUCT_CATEGORY_OPTIONS.map((o) => [o.value, o.label]));
  return list.map((v) => map[String(v)] || String(v)).join('、');
}

function formatBirthday(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '—';
  const b = raw as { mode?: string; month?: number; monthDay?: string; day?: string };
  if (b.mode === 'monthDay' || b.monthDay || b.day) {
    return `每年 ${b.monthDay || b.day}`;
  }
  if (b.mode === 'month' || b.month != null) {
    return b.month != null ? `每年 ${b.month} 月` : '按月份（未选具体月）';
  }
  return '—';
}

function isFilledValue(v: unknown): boolean {
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return filledCount(v as Record<string, unknown>) > 0;
  return true;
}

function formatFieldValue(dim: DimKey, key: string, value: unknown): string {
  if (key === 'repeatBrowseSameProduct') {
    const repeated = (value || {}) as {
      products?: { id?: string; name?: string }[];
      count?: OpValue;
      timeRange?: unknown;
    };
    const products = repeated.products?.map((p) => p.name || p.id).filter(Boolean).join('、') || '全部商品';
    const timeText = repeated.timeRange ? ` · ${formatDualModeTime(repeated.timeRange)}` : '';
    return `${products} · 浏览次数 ${formatOpValue(repeated.count, '次')}${timeText}`;
  }
  if (key === 'birthday') return formatBirthday(value);
  if (key === 'finishedActivities') {
    return Array.isArray(value) && value.length ? value.map(String).join('、') : '—';
  }
  if (key === 'joinCount') {
    const v = (value || {}) as MarketingJoinCountValue;
    const unitLabel = v.recentUnit === 'week' ? '周(7天)' : v.recentUnit === 'month' ? '月(30天)' : '天';
    const range = `最近 ${v.recentAmount ?? 1} ${unitLabel}`;
    if (v.op === 'BETWEEN' || !v.op) {
      return `${range} 参加 ${v.min ?? '—'}-${v.max ?? '—'} 次`;
    }
    const opText = v.op === 'LTE' ? '≤' : '≥';
    if (v.value === undefined || v.value === null) return `${range} 参加次数`;
    return `${range} 参加 ${opText} ${v.value} 次`;
  }
  if (key === 'preferredActivePeriods') return formatActivePeriods(value);
  if (key === 'productCategory') return formatProductCategory(value);
  if (
    key.endsWith('Range') ||
    key === 'expireTime' ||
    key === 'timeRange' ||
    key === 'registrationRange'
  ) {
    if (value && typeof value === 'object' && !Array.isArray(value) && 'mode' in (value as object)) {
      return formatDualModeTime(value);
    }
    if (Array.isArray(value) && value.length >= 2 && typeof value[0] === 'string') {
      return formatDualModeTime(value);
    }
  }
  if (
    key === 'age' ||
    key === 'storedValueBalance' ||
    key === 'availablePoints' ||
    key.endsWith('Amount') ||
    key.endsWith('Count') ||
    key.endsWith('Duration') ||
    key === 'buyQuantity' ||
    key === 'maxScrollDistance'
  ) {
    if (value && typeof value === 'object' && !Array.isArray(value) && ('op' in (value as object) || 'value' in (value as object))) {
      return formatOpValue(value, USER_BEHAVIOR_SUMMARY_UNITS[key]);
    }
  }
  if (
    key === 'regionPath' ||
    key === 'productName' ||
    key === 'productId' ||
    key === 'productClassify' ||
    key === 'productTags' ||
    key === 'campaignTags' ||
    key === 'browseProducts' ||
    key === 'cartProducts'
  ) {
    return formatPathList(value);
  }
  if (Array.isArray(value)) {
    if (value.length && Array.isArray(value[0])) return formatPathList(value);
    return formatStringList(value);
  }
  if (value && typeof value === 'object') {
    if ('op' in (value as object)) return formatOpValue(value, USER_BEHAVIOR_SUMMARY_UNITS[key]);
    if ('mode' in (value as object)) return formatDualModeTime(value);
  }
  return String(value ?? '—');
}

function collectGroupFields(dim: DimKey, group: Record<string, unknown>): ReadableFieldLine[] {
  const keys = Object.keys(group).filter((k) => !k.startsWith('__') && isFilledValue(group[k]));
  // 优先按 __keys 顺序展示（与编辑页一致）
  const ordered =
    Array.isArray(group.__keys) && (group.__keys as string[]).length
      ? [
          ...(group.__keys as string[]).filter((k) => keys.includes(k)),
          ...keys.filter((k) => !(group.__keys as string[]).includes(k)),
        ]
      : keys;
  return ordered.map((key) => ({
    label: fieldLabel(dim, key),
    value: formatFieldValue(dim, key, group[key]),
  }));
}

/**
 * 生成打标人可读的条件明细结构。
 * v2：条件组之间由 groupLogic 决定；组内由 conditionLogic 决定；筛选项可跨维。
 */
export function describeTagRuleForOperator(
  conditions?: TagRuleConditions | Record<string, unknown> | null,
  centers?: string[],
  options?: { mergeProductGroup?: boolean },
): TagRuleReadableSummary {
  const mergeProductGroup = options?.mergeProductGroup ?? true;
  const c = normalizeTagRuleConditions(conditions);
  const groupLogic = c.groupLogic === 'AND' ? 'AND' : c.dimLogic === 'AND' ? 'AND' : 'OR';
  const dimLogicText =
    groupLogic === 'OR'
      ? '条件组之间为「或」（满足任一条件组即可）'
      : '条件组之间为「且」（须同时满足各条件组）';

  // v2 ruleGroups
  if (c.ruleGroups?.some((g) => (g.filters || []).some((f) => f.dim && f.fieldKey))) {
    const dims: ReadableDimBlock[] = [];
    c.ruleGroups.forEach((g, gi) => {
      const fields: ReadableFieldLine[] = [];
      (g.filters || []).forEach((slot) => {
        if (!slot.dim || !slot.fieldKey) return;
        const rawVal = slot.values?.[slot.fieldKey];
        if (!isFilledValue(rawVal)) return;
        const summary = (slot.values as Record<string, unknown> | undefined)?.__summary as
          | { key?: string; value?: unknown }
          | undefined;
        const summaryText =
          summary?.key && isFilledValue(summary.value)
            ? ` · 汇总：${fieldLabel(slot.dim as DimKey, summary.key)} ${formatFieldValue(
                slot.dim as DimKey,
                summary.key,
                summary.value,
              )}`
            : '';
        fields.push({
          label: `${dimLabelOf(slot.dim as DimKey, mergeProductGroup)} · ${fieldLabel(slot.dim as DimKey, slot.fieldKey)}`,
          value: `${formatFieldValue(slot.dim as DimKey, slot.fieldKey, rawVal)}${summaryText}`,
        });
      });
      if (!fields.length) return;
      dims.push({
        dimKey: g.id || `group_${gi}`,
        dimLabel: `条件组 ${dims.length + 1}`,
        centers: g.centers || [],
        betweenGroupsLogic:
          g.conditionLogic === 'OR'
            ? '组内各项为「或」（满足任一筛选即可）'
            : '组内各项为「且」（须同时满足）',
        groups: [
          {
            index: 1,
            withinGroupLogic:
              g.conditionLogic === 'OR'
                ? '组内各项为「或」'
                : '组内各项为「且」',
            fields,
          },
        ],
      });
    });
    return {
      centersText: '各条件组按本组选择的平台筛选，列表平台按实际命中的会员展示',
      dimLogicText,
      dims,
    };
  }

  // 兼容：旧按维分桶（无 ruleGroups 内容时）
  const dims: ReadableDimBlock[] = [];
  const dimOrder = [
    ...DIM_KEYS,
    ...(Object.keys(LEGACY_DIM_LABELS) as DimKey[]),
  ];
  dimOrder.forEach((dim) => {
    const groups = (c as any)[dim]?.groups || [];
    const readableGroups: ReadableGroup[] = [];
    groups.forEach((g: Record<string, unknown>) => {
      const fields = collectGroupFields(dim, g || {});
      if (!fields.length) return;
      readableGroups.push({
        index: readableGroups.length + 1,
        withinGroupLogic: '组内各项须同时满足（且）',
        fields,
      });
    });
    if (!readableGroups.length) return;
    dims.push({
      dimKey: dim,
      dimLabel: dimLabelOf(dim, mergeProductGroup),
      betweenGroupsLogic:
        readableGroups.length > 1
          ? '本维度多个条件组之间为「或」（满足任一条件组即可）'
          : '本维度仅 1 个条件组',
      groups: readableGroups,
    });
  });

  return {
    centersText: centers?.length ? centers.join('、') : '未选择平台',
    dimLogicText,
    dims,
  };
}
