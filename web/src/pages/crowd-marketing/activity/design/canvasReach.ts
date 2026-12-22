/**
 * 画布触达身份：触达名称（用户填）+ 触达 ID（有名称时按活动 ID+节点 ID 生成）
 * 多触达时名称必填；触达 ID 仅为后台唯一字段标记（允许同名名称），不在配置表单用控件展示。
 * 运行结果 Tab/列表以触达名称展示，ID 仅悬停关联；底座回写用 baseBatchKey→batch_biz_id。
 *
 * ---------------------------------------------------------------------------
 * 【底座协议 · Demo 占位】底座尚未建设，以下字段名为前端/对接约定的临时命名，
 * 底座落地后可改正式名，但语义保持不变。画布 meta 内仍用 baseBatchKey 存值。
 *
 * 下发请求（短信 / 发券 / 加积分 → 底座）：
 *   - batch_biz_id：批次业务键，取值 = 触达 ID（有名称时）或 营销活动 ID（无触达名称时）
 *   - 用途：底座记录本批人归属；动作完成后按同字段回写「触达完成人群」给营销工具
 *
 * 回执查询（底座 → 营销工具，短信重试用）：
 *   - 【约束】最少约 5 分钟回执一次；单次最多 200 条
 *   - send_status：SUCCESS | FAIL | PENDING（占位枚举）
 *   - fail_code：失败时可选，占位映射见 BASE_RECEIPT_FAIL_CODES
 *   - 失败重发：FAIL 且未达 smsMaxSend（失败重发上限）→ 再发；SUCCESS → 停；PENDING → 等下次回执
 *
 * 通道边界：
 *   - 走底座 + batch_biz_id：发短信、小程序发券、加积分、充值、订阅消息推送
 *   - 订阅消息推送：经微信小程序下发，前端仅存平台与模板 ID，字段值由底座包装后下发
 *
 * 【已下线】企微发消息：触达方式已从画布工具箱移除；加载旧画布时按 isWecomNode 清理节点并桥接上下游，
 * 下列常量与 isWecomNode 仅用于该兼容清理，不得再用于新增节点。
 * ---------------------------------------------------------------------------
 */

import { demoHexId } from '@/utils/demoIds';

/** 底座下发请求中的批次业务键字段名（Demo 占位，底座未建） */
export const BASE_BATCH_BIZ_ID_FIELD = 'batch_biz_id' as const;

/** 底座回执发送状态字段名与占位枚举（Demo 占位） */
export const BASE_RECEIPT_STATUS_FIELD = 'send_status' as const;
export const BASE_RECEIPT_STATUS = {
  SUCCESS: 'SUCCESS',
  FAIL: 'FAIL',
  PENDING: 'PENDING',
} as const;

/** 底座回执失败码字段名（Demo 占位） */
export const BASE_RECEIPT_FAIL_CODE_FIELD = 'fail_code' as const;

/**
 * 回执失败码占位映射（底座未建；联调前可替换）。
 * 仅 FAIL 时可能带 fail_code；未知码按需重试策略由后端定。
 */
export const BASE_RECEIPT_FAIL_CODES: Record<
  string,
  { label: string; retryable: boolean }
> = {
  E_TIMEOUT: { label: '通道超时', retryable: true },
  E_REJECT: { label: '通道拒收/内容拦截', retryable: false },
  E_RATE_LIMIT: { label: '频控限流', retryable: true },
  E_USER_INVALID: { label: '号码/账号无效', retryable: false },
  E_UNKNOWN: { label: '未知失败', retryable: true },
};

/** 需向底座传 batch_biz_id 的触达节点名 */
export const BASE_BATCH_CHANNEL_NAMES = [
  '发短信',
  '小程序发券',
  '加积分',
  '充值',
  '订阅消息推送',
] as const;

export function usesBaseBatchKey(nodeName: string): boolean {
  return (BASE_BATCH_CHANNEL_NAMES as readonly string[]).includes(nodeName);
}

/** 【已下线】仅用于识别旧画布里的企微节点 */
export const WECOM_NODE_NAME = '企微发消息（规划中）';
/** 【已下线】兼容旧画布裸名 */
export const WECOM_NODE_NAME_LEGACY = '企微发消息';
/** 【已下线】兼容曾用「（二期）」后缀的画布 */
export const WECOM_NODE_NAME_LEGACY_PHASE2 = '企微发消息（二期）';

export function isWecomNode(name?: string): boolean {
  return (
    name === WECOM_NODE_NAME ||
    name === WECOM_NODE_NAME_LEGACY ||
    name === WECOM_NODE_NAME_LEGACY_PHASE2
  );
}

export const REACH_NODE_NAMES = [
  '发短信',
  '小程序发券',
  '加积分',
  '充值',
  '订阅消息推送',
] as const;

export type ReachNodeLike = {
  id: string;
  name: string;
  type?: string;
  meta?: Record<string, string>;
};

export function isReachNode(n: ReachNodeLike): boolean {
  return n.type === '触达' || (REACH_NODE_NAMES as readonly string[]).includes(n.name);
}

/**
 * 有触达名称时生成稳定触达 ID。
 * 规则与活动 ID 同族：活动 ID + 「R」+ 短后缀（由节点 ID 稳定派生），例：ACT202603R0A3F1B。
 * 同名触达名称靠不同节点后缀区分；未填名称则不生成。
 */
export function buildReachId(activityId: string, nodeId: string): string {
  const aid = String(activityId || 'draft').trim() || 'draft';
  const nid = String(nodeId || '').trim() || 'node';
  const suffix = demoHexId(`${aid}:${nid}`, 6).toUpperCase();
  return `${aid}R${suffix}`;
}

/** 写入/清空触达身份；返回 next meta */
export function applyReachIdentity(
  meta: Record<string, string> | undefined,
  opts: { activityId: string; nodeId: string; reachName: string },
): Record<string, string> {
  const name = String(opts.reachName || '').trim();
  const next = { ...(meta || {}) };
  if (!name) {
    delete next.reachName;
    delete next.reachId;
    // 无触达名称时底座批次键回退活动 ID（由调用方写入）
    next.baseBatchKey = opts.activityId || '';
    return next;
  }
  next.reachName = name;
  next.reachId = buildReachId(opts.activityId, opts.nodeId);
  next.baseBatchKey = next.reachId;
  return next;
}

/** 底座批次键：优先触达 ID，否则活动 ID */
export function resolveBaseBatchKey(
  meta: Record<string, string> | undefined,
  activityId: string,
): string {
  const rid = String(meta?.reachId || '').trim();
  if (rid) return rid;
  const named = String(meta?.reachName || '').trim();
  if (named && activityId) return buildReachId(activityId, 'legacy');
  return String(activityId || '').trim();
}

/**
 * 多个触达节点时，每个都须填写触达名称。
 * @returns 错误文案；通过则 null
 */
export function validateMultiReachNames(nodes: ReachNodeLike[]): string | null {
  const reaches = nodes.filter(isReachNode);
  if (reaches.length <= 1) return null;
  const missing = reaches.filter((n) => !String(n.meta?.reachName || '').trim());
  if (!missing.length) return null;
  const labels = missing.map((n) => n.name || n.id).join('、');
  return `画布存在多个触达节点时，须为每个触达填写「触达名称」（未填：${labels}）`;
}

export function listConfiguredReaches(nodes: ReachNodeLike[]): {
  nodeId: string;
  channel: string;
  reachName: string;
  reachId: string;
}[] {
  return nodes
    .filter(isReachNode)
    .map((n) => ({
      nodeId: n.id,
      channel: n.name,
      reachName: String(n.meta?.reachName || '').trim(),
      reachId: String(n.meta?.reachId || '').trim(),
    }))
    .filter((r) => r.reachName && r.reachId);
}
