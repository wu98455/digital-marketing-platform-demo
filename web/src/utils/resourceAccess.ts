/**
 * 资源可见性 / 归属：平台数据权限 + 创建人操作边界（人群标签 / 目标人群 / 营销活动等同理）
 */
import { isSameUser } from './userDisplay';

/** 资源所属平台与当前用户平台权限是否有交集 */
export function centersIntersect(
  resourceCenters: string[] | undefined,
  allowedCenters: string[],
): boolean {
  if (!allowedCenters.length) return false;
  const rc = (resourceCenters || []).filter(Boolean);
  if (!rc.length) return false;
  return rc.some((c) => allowedCenters.includes(c));
}

/** 单平台字段（商品/活动行上的 center） */
export function centerAllowed(center: string | undefined, allowedCenters: string[]): boolean {
  if (!allowedCenters.length) return false;
  if (!center) return false;
  return allowedCenters.includes(center);
}

export function isResourceOwner(creator: string | undefined, username: string | undefined): boolean {
  return isSameUser(creator, username);
}

/** 更新时间倒序；无更新时间时用创建时间 */
export function sortByUpdatedDesc<T extends { updatedAt?: string; createdAt?: string }>(
  list: T[],
): T[] {
  return [...list].sort((a, b) => {
    const ka = a.updatedAt || a.createdAt || '';
    const kb = b.updatedAt || b.createdAt || '';
    return String(kb).localeCompare(String(ka));
  });
}

/** 执行时间倒序；无执行时间用创建时间；置顶优先 */
export function sortByExecutedThenCreated<T extends {
  executedAt?: string;
  createdAt?: string;
  pinned?: boolean;
}>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const pin = Number(!!b.pinned) - Number(!!a.pinned);
    if (pin) return pin;
    const ka = a.executedAt || a.createdAt || '';
    const kb = b.executedAt || b.createdAt || '';
    return String(kb).localeCompare(String(ka));
  });
}

/** 开始时间倒序（执行记录） */
export function sortByStartAtDesc<T extends { startAt?: string }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const ka = a.startAt || '';
    const kb = b.startAt || '';
    if (!ka && !kb) return 0;
    if (!ka) return 1;
    if (!kb) return -1;
    return String(kb).localeCompare(String(ka));
  });
}
