/** 画布「加积分」节点上限配置（系统管理） */

const LS_KEY = 'dmp-points-config-v1';
const LEGACY_CONFIG_KEY = '__legacy__';

type StoredPointsConfigs = Record<string, PointsConfig>;

export type PointsConfig = {
  /** 单次发放积分数量上限；null 表示未配置、不限制 */
  maxPoints: number | null;
};

const UNLIMITED_CONFIG: PointsConfig = {
  maxPoints: null,
};

function normalizeMaxPoints(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const max = Number(value);
  return Number.isFinite(max) && max >= 1 ? Math.floor(max) : null;
}

function normalizeConfig(config?: Partial<PointsConfig> | null): PointsConfig {
  return {
    maxPoints: normalizeMaxPoints(config?.maxPoints),
  };
}

function normalizeCompanyId(companyId?: string | null): string | undefined {
  const value = String(companyId || '').trim();
  return value || undefined;
}

function readConfigs(): StoredPointsConfigs {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};

    // 兼容旧版全局结构：仅供无 companyId 的旧调用读取，不影响公司级读取。
    if (Object.prototype.hasOwnProperty.call(parsed, 'maxPoints')) {
      return { [LEGACY_CONFIG_KEY]: normalizeConfig(parsed as Partial<PointsConfig>) };
    }

    return Object.keys(parsed).reduce<StoredPointsConfigs>((result, key) => {
      const value = parsed[key];
      if (value && typeof value === 'object') {
        result[key] = normalizeConfig(value as Partial<PointsConfig>);
      }
      return result;
    }, {});
  } catch {
    return {};
  }
}

function writeConfigs(configs: StoredPointsConfigs) {
  localStorage.setItem(LS_KEY, JSON.stringify(configs));
}

export function getPointsConfig(companyId?: string): PointsConfig {
  const configs = readConfigs();
  const key = normalizeCompanyId(companyId) || LEGACY_CONFIG_KEY;
  return configs[key] ? normalizeConfig(configs[key]) : { ...UNLIMITED_CONFIG };
}

export function savePointsConfig(next: PointsConfig): PointsConfig;
export function savePointsConfig(companyId: string | undefined, next: PointsConfig): PointsConfig;
export function savePointsConfig(
  companyIdOrNext: string | undefined | PointsConfig,
  maybeNext?: PointsConfig,
): PointsConfig {
  const companyId = typeof companyIdOrNext === 'string' ? companyIdOrNext : undefined;
  const next = typeof companyIdOrNext === 'object' ? companyIdOrNext : maybeNext;
  const cleaned = normalizeConfig(next);
  const configs = readConfigs();
  configs[normalizeCompanyId(companyId) || LEGACY_CONFIG_KEY] = cleaned;
  writeConfigs(configs);
  return cleaned;
}

export function getPointsMax(companyId?: string): number | null {
  return getPointsConfig(companyId).maxPoints;
}
