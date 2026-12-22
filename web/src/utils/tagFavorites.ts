/**
 * 个人收藏 / 最近常用（按用户维度 localStorage）
 */

import { getDemoUsername } from './demoMock';

const favKey = (user: string) => `dmp-tag-fav:${user || 'anon'}`;
const recentKey = (user: string) => `dmp-tag-recent:${user || 'anon'}`;

export function tagIdentity(group: string, tag: string) {
  return `${group}::${tag}`;
}

export function getFavoriteTagKeys(username?: string): string[] {
  const user = username || getDemoUsername();
  try {
    return JSON.parse(localStorage.getItem(favKey(user)) || '[]');
  } catch {
    return [];
  }
}

export function toggleFavoriteTag(group: string, tag: string, username?: string) {
  const user = username || getDemoUsername();
  const key = tagIdentity(group, tag);
  const set = new Set(getFavoriteTagKeys(user));
  if (set.has(key)) set.delete(key);
  else set.add(key);
  const next = Array.from(set);
  localStorage.setItem(favKey(user), JSON.stringify(next));
  return next;
}

export function isFavoriteTag(group: string, tag: string, username?: string) {
  return getFavoriteTagKeys(username).includes(tagIdentity(group, tag));
}

export function pushRecentTag(group: string, tag: string, username?: string) {
  const user = username || getDemoUsername();
  const key = tagIdentity(group, tag);
  const now = Date.now();
  const prev = readRecentEntries(user).filter((entry) => entry.key !== key);
  const next = [{ key, at: now }, ...prev].slice(0, 30);
  localStorage.setItem(recentKey(user), JSON.stringify(next));
  return next.map((entry) => entry.key);
}

function readRecentEntries(username?: string): { key: string; at: number }[] {
  const user = username || getDemoUsername();
  try {
    const raw = JSON.parse(localStorage.getItem(recentKey(user)) || '[]') as unknown[];
    const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    return raw
      .map((item) => (typeof item === 'string' ? { key: item, at: 0 } : item as { key?: string; at?: number }))
      .filter((item): item is { key: string; at: number } => Boolean(item.key) && Number(item.at) >= cutoff);
  } catch {
    return [];
  }
}

export function getRecentTagKeys(username?: string): string[] {
  return readRecentEntries(username).map((entry) => entry.key);
}

/** 标签改名/改分类后，同步收藏与最近常用中的 identity */
export function remapTagIdentity(
  from: { group: string; tag: string },
  to: { group: string; tag: string },
  username?: string,
) {
  const user = username || getDemoUsername();
  const fromKey = tagIdentity(from.group, from.tag);
  const toKey = tagIdentity(to.group, to.tag);
  if (fromKey === toKey) return;

  const fav = getFavoriteTagKeys(user).map((k) => (k === fromKey ? toKey : k));
  localStorage.setItem(favKey(user), JSON.stringify(Array.from(new Set(fav))));

  const recent = readRecentEntries(user)
    .map((entry) => ({ ...entry, key: entry.key === fromKey ? toKey : entry.key }))
    .filter((entry, i, arr) => arr.findIndex((item) => item.key === entry.key) === i);
  localStorage.setItem(recentKey(user), JSON.stringify(recent));
}
