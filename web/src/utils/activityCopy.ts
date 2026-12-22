/**
 * 复制活动的公共逻辑（营销活动列表「复制」用）
 *
 * 业务口径：复制 = 以某个已有活动为蓝本，另存为一个「草稿」活动。
 * - 活动列表里的活动数量/种类多于模板库，找不到合适模板时从这里复制；
 * - 复制品不继承运行态（状态重置为草稿、无运行时间、不置顶）；
 * - 画布结构（节点/连线/节点坐标）整体复制，触达身份按新活动 ID 重算，
 *   避免两个活动共用同一 batch_biz_id 导致底座批次串号。
 */

import { demoHexId } from './demoIds';

/** 与 pages/crowd-marketing/activity/design/canvasReach.buildReachId 同口径 */
function buildReachId(activityId: string, nodeId: string) {
  const aid = String(activityId || 'draft').trim() || 'draft';
  const nid = String(nodeId || '').trim() || 'node';
  return `${aid}R${demoHexId(`${aid}:${nid}`, 6).toUpperCase()}`;
}

/** 名称末尾既有的复制后缀：`-复制` / `-复制1`（兼容旧「-副本」） */
const COPY_NAME_SUFFIX = /[-－](复制|副本)\d*$/;

/**
 * 副本名称：原名 + 「-复制」；活动名不可重复，重名则追加序号
 * （第 2 次复制「原名-复制1」，第 3 次「原名-复制2」，以此类推）。
 *
 * - 从副本再复制时先剥掉已有复制后缀，避免出现「-复制-复制」的链式名称；
 * - 与全部既有活动名去重（不只是同一次会话里新建的）。
 */
export function buildCopyActivityName(sourceName: string, existingNames: string[]) {
  const raw = String(sourceName || '').trim() || '未命名活动';
  const base = raw.replace(COPY_NAME_SUFFIX, '').trim() || raw;
  const taken = new Set((existingNames || []).map((n) => String(n || '').trim()));
  const first = `${base}-复制`;
  if (!taken.has(first)) return first;
  let i = 1;
  while (taken.has(`${first}${i}`)) i += 1;
  return `${first}${i}`;
}

/**
 * 复制画布节点：深拷贝 + 按新活动 ID 重算触达身份（reachId / baseBatchKey）
 */
export function copyCanvasNodes<T extends { id: string; meta?: Record<string, any> }>(
  nodes: T[] | undefined,
  newActivityId: string,
): T[] {
  const list = Array.isArray(nodes) ? nodes : [];
  return list.map((node) => {
    const meta = node.meta;
    if (!meta || typeof meta !== 'object') return { ...node };
    const nextMeta: Record<string, any> = { ...meta };
    const reachName = String(meta.reachName || '').trim();
    if (reachName) {
      const rid = buildReachId(newActivityId, node.id);
      nextMeta.reachId = rid;
      nextMeta.baseBatchKey = rid;
    } else if (meta.baseBatchKey) {
      // 无触达名称时批次键回退为活动 ID
      nextMeta.baseBatchKey = newActivityId;
    }
    return { ...node, meta: nextMeta };
  });
}

/** 复制画布连线：深拷贝 */
export function copyCanvasEdges<T>(edges: T[] | undefined): T[] {
  return Array.isArray(edges) ? edges.map((e) => ({ ...e })) : [];
}
