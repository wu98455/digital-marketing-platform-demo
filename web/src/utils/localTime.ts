/**
 * 本地时间字符串工具
 * 说明：`toISOString()` 输出的是 UTC，比东八区少 8 小时，直接用于展示会导致
 * 「刚创建的东西时间显示成几小时前」。所有对外展示的时间统一走这里。
 */

function pad(n: number) {
  return String(n).padStart(2, '0');
}

/** YYYY-MM-DD HH:mm:ss（本地时区） */
export function localDateTime(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** YYYY-MM-DD（本地时区） */
export function localDate(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
