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
  type OpValue,
  type RelativeTimeEndpoint,
  type TagRuleConditions,
} from '@/utils/tagRuleTypes';
import { labelOfFilter } from './tagRuleFilterCatalog';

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

function dimLabelOf(dim: DimKey): string {
  if (dim in DIM_LABELS) return DIM_LABELS[dim as ActiveDimKey];
  if (dim in LEGACY_DIM_LABELS) {
    return LEGACY_DIM_LABELS[dim as keyof typeof LEGACY_DIM_LABELS];
  }
  return String(dim);
}

function formatRelativeEndpoint(e?: RelativeTimeEndpoint): string {
  if (!e) return '—';
  const unit = e.unit === 'month' ? '个月' : '天';
  const amount = Number(e.amount ?? 0);
  const time = e.time || '00:00:00';
  if (amount === 0) return `现在（${time}）`;
  return `前 ${amount} ${unit}（${time}）`;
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

function formatOpValue(raw: unknown): string {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return String(raw ?? '—');
  const v = raw as OpValue;
  const op = OP_LABEL[String(v.op || '')] || (v.op ? String(v.op) : '');
  if (v.op === 'BETWEEN') {
    return `${op || '介于'} ${v.min ?? '—'} ～ ${v.max ?? '—'}`;
  }
  if (op) return `${op} ${v.value ?? '—'}`;
  if (v.value !== undefined && v.value !== '') return String(v.value);
  return '—';
}

function formatPathList(paths: unknown): string {
  if (!Array.isArray(paths) || !paths.length) return '—';
  return paths
    .map((p) => (Array.isArray(p) ? p.filter(Boolean).join(' / ') : String(p)))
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
  if (key === 'birthday') return formatBirthday(value);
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
      return formatOpValue(value);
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
    if ('op' in (value as object)) return formatOpValue(value);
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
 * 约定：组内「且」、同维度多组之间「或」、维度之间由 dimLogic 决定。
 */
export function describeTagRuleForOperator(
  conditions?: TagRuleConditions | Record<string, unknown> | null,
  centers?: string[],
): TagRuleReadableSummary {
  const c = normalizeTagRuleConditions(conditions);
  const dimLogicText =
    c.dimLogic === 'OR'
      ? '满足任一维度即可（或）'
      : '须同时满足下列各维度（且）';

  const dims: ReadableDimBlock[] = [];
  const dimOrder = [
    ...DIM_KEYS,
    ...(Object.keys(LEGACY_DIM_LABELS) as DimKey[]),
  ];
  dimOrder.forEach((dim) => {
    const groups = (c as any)[dim]?.groups || [];
    const readableGroups: ReadableGroup[] = [];
    groups.forEach((g: Record<string, unknown>, i: number) => {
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
      dimLabel: dimLabelOf(dim),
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
