/**
 * 平台数据权限枚举与辅助方法
 */

export const MARKETING_CENTERS = [
  '长寿工惠',
  '山城工惠',
  '国企优品',
  '文旅荟',
  '乐和乐都',
  '阿依河',
  '金刀峡',
  '乌江画廊景区',
] as const;

export type MarketingCenter = (typeof MARKETING_CENTERS)[number];

/** 历史误写「文旅惠」→ 正确名「文旅荟」（兼容 localStorage 旧数据） */
export function migrateCenterName(center: string): string {
  // 旧字面量须保留「惠」，勿全局替换成「荟」
  if (center === '文旅' + '惠') return '文旅荟';
  return center;
}

/** 小程序平台：打标落在「平台 + 会员编码」 */
export const MINI_PROGRAM_CENTERS: readonly MarketingCenter[] = [
  '长寿工惠',
  '山城工惠',
  '国企优品',
  '文旅荟',
];

/** 非小程序（景区等）：通常仅有手机号，打标落在「平台 + 手机号」 */
export const PHONE_ONLY_CENTERS: readonly MarketingCenter[] = [
  '乐和乐都',
  '阿依河',
  '金刀峡',
  '乌江画廊景区',
];

export const CENTER_OPTIONS = MARKETING_CENTERS.map((c) => ({
  label: c,
  value: c,
}));

export function isMiniProgramCenter(center: string): boolean {
  return (MINI_PROGRAM_CENTERS as readonly string[]).includes(center);
}

/** 短信单价（元），演示成本估算 */
export const DEMO_SMS_UNIT_COST = 0.05;

export function normalizeCenters(input?: string[] | null): MarketingCenter[] {
  if (!input?.length) return [];
  const set = new Set(MARKETING_CENTERS as unknown as string[]);
  const out: MarketingCenter[] = [];
  input.forEach((raw) => {
    const c = migrateCenterName(String(raw));
    if (set.has(c) && !out.includes(c as MarketingCenter)) {
      out.push(c as MarketingCenter);
    }
  });
  return out;
}

export function centersIntersect(
  allowed: string[] | undefined,
  recordCenters: string[] | undefined,
): boolean {
  if (!allowed?.length) return false;
  if (!recordCenters?.length) return false;
  const set = new Set(allowed);
  return recordCenters.some((c) => set.has(c));
}

/** 列表单元格展示多平台 */
export function formatCenters(centers?: string[] | null): string {
  if (!centers?.length) return '--';
  return centers.join('、');
}

/** 演示 OneID（模拟中台下发，非产品自研规则） */
export function mockOneId(seed: string | number, day = '20260812'): string {
  const n = String(seed).replace(/\D/g, '') || '0';
  const seq = String(Number(n) % 10000).padStart(4, '0');
  // 中台演示号段：无横杠
  return `OID${day}${seq}`;
}
