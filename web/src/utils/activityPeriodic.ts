/**
 * 活动「周期活动」判断口径（列表列 / 「是否周期活动」筛选 / 「只看周期性活动」共用）：
 * 一律取画布**开始节点**的运行方式是否为「周期性运行」，不再依赖活动表上的独立周期开关。
 * 未配置开始节点（无画布）视为非周期。
 */

export type ActivityNodeLike = {
  type?: string;
  name?: string;
  config?: string;
  meta?: Record<string, unknown> | null;
};

/** 开始节点是否为「周期性运行」 */
export function isPeriodicStartNode(nodes?: ActivityNodeLike[] | null): boolean {
  const list = Array.isArray(nodes) ? nodes : [];
  const start = list.find((n) => n && (n.type === '开始' || n.name === '开始'));
  if (!start) return false;
  const mode = start.meta?.execMode;
  if (typeof mode === 'string' && mode) return mode === 'periodic';
  // 兼容历史节点：无 meta 时按开始节点摘要「周期性 · 每N天 · HH:mm」判断
  return /周期性/.test(String(start.config || ''));
}
