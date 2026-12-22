/**
 * 正式运行前的「开始节点时间范围」校验（列表操作列与画布页共用）。
 *
 * 口径：
 * - 周期性运行：开始节点配置了「运行时间范围」（rangeStart ~ rangeEnd），
 *   正式运行时当前时间必须落在该范围内，否则不允许正式运行。
 * - 定时运行：校验「运行时间」；运行时间已过则直接运行（校验通过，运行时间取当前时间），
 *   尚未到运行时间不允许正式运行。
 * - 即时运行：没有时间约束，不做校验。
 * - 无开始节点（画布未配置）：直接拦截。
 */

import type { ActivityNodeLike } from './activityPeriodic';

export type StartWindowCheck = { ok: true } | { ok: false; message: string };

/** 'YYYY-MM-DD HH:mm:ss' / 'YYYY-MM-DD' → Date（避免各浏览器 Date 解析差异） */
function parseDateTime(raw?: unknown): Date | null {
  const text = String(raw ?? '').trim();
  if (!text) return null;
  const m = text.match(
    /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/,
  );
  if (!m) {
    const fallback = new Date(text.replace(' ', 'T'));
    return Number.isNaN(fallback.getTime()) ? null : fallback;
  }
  const [, y, mo, d, h = '00', mi = '00', s = '00'] = m;
  const date = new Date(
    Number(y),
    Number(mo) - 1,
    Number(d),
    Number(h),
    Number(mi),
    Number(s),
  );
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDateTime(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** 取画布开始节点 */
export function findStartNode(nodes?: ActivityNodeLike[] | null): ActivityNodeLike | undefined {
  const list = Array.isArray(nodes) ? nodes : [];
  return list.find((n) => n && (n.type === '开始' || n.name === '开始'));
}

/**
 * 校验当前时间是否在开始节点的时间范围内。
 * @param nodes 画布节点
 * @param now 校验基准时间（默认当前时间，便于测试注入）
 */
export function validateStartWindow(
  nodes?: ActivityNodeLike[] | null,
  now: Date = new Date(),
): StartWindowCheck {
  const start = findStartNode(nodes);
  if (!start) {
    return { ok: false, message: '未找到开始节点，请先在画布中配置开始节点后再正式运行' };
  }
  const meta = (start.meta || {}) as Record<string, unknown>;
  const execMode =
    typeof meta.execMode === 'string' && meta.execMode ? meta.execMode : 'immediate';

  if (execMode === 'schedule') {
    const scheduleAt = parseDateTime(meta.scheduleAt);
    if (!scheduleAt) {
      return {
        ok: false,
        message: '开始节点为定时运行，请先补全「运行时间」后再正式运行',
      };
    }
    if (now.getTime() < scheduleAt.getTime()) {
      return {
        ok: false,
        message: `开始节点的运行时间为 ${formatDateTime(
          scheduleAt,
        )}，尚未到运行时间，暂不能正式运行`,
      };
    }
    // 运行时间已过：直接运行，校验通过
    return { ok: true };
  }

  if (execMode !== 'periodic') {
    // 即时运行：开始节点没有时间范围，不校验
    return { ok: true };
  }

  const rangeStart = parseDateTime(meta.rangeStart);
  const rangeEnd = parseDateTime(meta.rangeEnd);
  if (!rangeStart || !rangeEnd) {
    return {
      ok: false,
      message: '开始节点为周期性运行，请先补全「运行时间范围」后再正式运行',
    };
  }
  if (now.getTime() < rangeStart.getTime() || now.getTime() > rangeEnd.getTime()) {
    return {
      ok: false,
      message: `当前时间不在开始节点的运行时间范围内（${formatDateTime(
        rangeStart,
      )} ~ ${formatDateTime(rangeEnd)}），暂不能正式运行`,
    };
  }
  return { ok: true };
}
