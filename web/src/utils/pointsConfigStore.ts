/** 画布「加积分」节点上限配置（系统管理） */

const LS_KEY = 'dmp-points-config-v1';

export type PointsConfig = {
  /** 单次发放积分数量上限 */
  maxPoints: number;
};

/** 展示口径：50 积分 = 1 元 */
export const POINTS_PER_YUAN = 50;

const DEFAULT_CONFIG: PointsConfig = {
  maxPoints: 100,
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) } as T;
  } catch {
    return fallback;
  }
}

export function getPointsConfig(): PointsConfig {
  const c = readJson(LS_KEY, DEFAULT_CONFIG);
  const max = Number(c.maxPoints);
  return {
    maxPoints: Number.isFinite(max) && max >= 1 ? Math.floor(max) : DEFAULT_CONFIG.maxPoints,
  };
}

export function savePointsConfig(next: PointsConfig): PointsConfig {
  const max = Number(next.maxPoints);
  const cleaned: PointsConfig = {
    maxPoints: Number.isFinite(max) && max >= 1 ? Math.floor(max) : DEFAULT_CONFIG.maxPoints,
  };
  localStorage.setItem(LS_KEY, JSON.stringify(cleaned));
  return cleaned;
}

export function getPointsMax(): number {
  return getPointsConfig().maxPoints;
}

export function formatPointsYuanHint(points: number): string {
  const yuan = points / POINTS_PER_YUAN;
  return `约合 ¥${yuan.toFixed(2)}（${POINTS_PER_YUAN} 积分 = 1 元）`;
}
