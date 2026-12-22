import { findUserByUsername, getOrgPersons } from './systemAdminStore';

/**
 * 统一把系统内部记录的用户标识（登录账号 username）显示为组织架构里的姓名。
 * 数据层仍以 username 存储与鉴权，仅在展示时转换，避免历史数据失配。
 */
export function displayUserName(username?: string): string {
  const key = String(username || '').trim();
  if (!key) return '';
  // 组织架构里有人事记录时以其姓名为准（同一账号两套名字时，展示口径统一为组织架构）
  const person = getOrgPersons().find((p) => p.username === key || p.id === key);
  if (person?.name) return person.name;
  const user = findUserByUsername(key);
  if (user?.name) return user.name;
  // 传入的可能已经是姓名
  const byName = getOrgPersons().find((p) => p.name === key);
  if (byName?.name) return byName.name;
  return key;
}

/** 姓名或账号都能匹配到同一个人 */
export function userKeywordMatched(username: string | undefined, keyword?: string): boolean {
  const kw = String(keyword || '').trim();
  if (!kw) return true;
  const key = String(username || '');
  return (
    key.includes(kw) ||
    displayUserName(key).includes(kw) ||
    (findUserByUsername(key)?.name || '').includes(kw)
  );
}

/** 用于「我创建的 / 待我审批」判断：兼容存量数据里已存姓名的记录 */
export function isSameUser(recorded: string | undefined, username: string | undefined): boolean {
  const a = String(recorded || '').trim();
  const b = String(username || '').trim();
  if (!a || !b) return false;
  return a === b || displayUserName(a) === displayUserName(b) || a === displayUserName(b);
}
