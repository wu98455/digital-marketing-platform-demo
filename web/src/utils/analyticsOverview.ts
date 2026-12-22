import { MARKETING_CENTERS } from './centers';
import { localDate } from './localTime';
import { buildProductSkuStats } from './productSkuStats';

/** 有访问/销售/订单指标的小程序：四个小程序平台全部有，景区类没有 */
export const COMMERCE_MINI_CENTERS = ['长寿工惠', '山城工惠', '国企优品', '文旅荟'] as const;

/** 折线图备注中的四个小程序 */
export const ASSET_TREND_MINI_CENTERS = [
  '长寿工惠',
  '山城工惠',
  '国企优品',
  '文旅荟',
] as const;

/** 景区类平台：会员总览仅展示累计/新增会员 */
export const SCENIC_CENTERS = ['乐和乐都', '阿依河', '金刀峡', '乌江画廊景区'] as const;

export type MarketingOverviewMetrics = {
  /** 累计会员数 */
  memberTotal: number;
  /** 新增会员数（按注册日期） */
  newMembers: number;
  /** 访问人数（用户行为访问日期；仅小程序） */
  visitUsers: number;
  /** 销售金额（订单金额，剔除退款/取消支付；仅小程序） */
  salesAmount: number;
  /** 订单数量（剔除取消；仅小程序） */
  orderCount: number;
  /** 是否展示访问/销售/订单三张卡片 */
  showCommerceMetrics: boolean;
};

/** 首页营销活动仅展示进行中 / 已结束 */
export type TopActivityStatus = '进行中' | '已结束';

export type TopActivityRow = {
  id: string;
  name: string;
  status: TopActivityStatus;
  reachUsers: number;
  visitUsers: number;
  participateUsers: number;
  /** 转化人数：活动开始后 30 天内点链接并完成支付的人数 */
  convertUsers: number;
  channel: string;
  activityTime: string;
  /** 多触达活动：子行按「触达名称」汇总 */
  children?: TopActivityRow[];
};

/** @deprecated 旧表格行；首页已改为趋势折线 */
export type AssetOverviewRow = {
  center: string;
  visitUsers: number;
  participateUsers: number;
  couponReceiveCount: number;
  couponVerifyCount: number;
  memberTotal: number;
};

export type AssetTrendPoint = {
  date: string;
  newMembers: number;
  visitUsers: number;
};

/**
 * 已结束的营销活动在趋势图上的一个平顶色块（面积图右轴）。
 * 口径：只统计「已结束」活动，直接取活动自身的开始 / 结束日期占位，
 * 区间内高度恒定 = 该活动的选人人数；不按天拆分、不做累加。
 * 多个活动时间重叠时由图表按人数上下叠放，低块不会被高块遮挡。
 */
export type MarketingActivityBlock = {
  id: string;
  name: string;
  /** 选人人数（固定口径，不随所选区间放大缩小） */
  audienceUsers: number;
  /** 活动开始日期 YYYY-MM-DD（已裁剪到趋势区间内） */
  startDate: string;
  /** 活动结束日期 YYYY-MM-DD（已裁剪到趋势区间内） */
  endDate: string;
  /** 活动真实起止时间，供悬停展示 */
  timeText: string;
  /** 覆盖平台 */
  centers: string[];
};

/** 通道用量：各通道累计总量（不按当前账号过滤） */
export type ChannelUsage = {
  /** 短信发送条数 */
  smsSent: number;
  /** 订阅消息推送次数 */
  officialAccountPushes: number;
  /** 积分发放量 */
  pointsIssued: number;
  /** 充值优品值金额（1 优品值 = 1 元） */
  storedValueIssued: number;
  /** 优惠券发放张数 */
  couponIssued: number;
};

export type AnalyticsRangePreset =
  | 'week'
  | 'month'
  | 'halfYear'
  | 'custom'
  | '3d'
  | '7d'
  | '30d';

const RANGE_MUL: Record<string, number> = {
  week: 0.25,
  month: 1,
  halfYear: 5.2,
  custom: 1,
  '3d': 0.18,
  '7d': 0.4,
  '30d': 1,
};

function mulOf(range: string) {
  if (range.startsWith('custom:')) {
    const part = range.slice('custom:'.length);
    const [a, b] = part.split('_');
    if (a && b) {
      const days =
        (new Date(b).getTime() - new Date(a).getTime()) / (24 * 3600 * 1000) + 1;
      return Math.max(0.05, Math.min(6, days / 30));
    }
    return 1;
  }
  return RANGE_MUL[range] ?? 1;
}

function parseCenters(centersRaw: string): string[] {
  return String(centersRaw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function showCommerceMetricsForCenters(centers: string[]): boolean {
  if (!centers.length) return true;
  return centers.some((c) => (COMMERCE_MINI_CENTERS as readonly string[]).includes(c));
}

/** 各平台演示基数（月度口径）：切换平台时每张卡片数据都要不同，全部 = 8 平台累加 */
type CenterMetricBase = {
  /** 累计会员数（存量，不随区间变化） */
  members: number;
  /** 月新增会员数 */
  newPerMonth: number;
  /** 月访问人数（仅小程序） */
  visits: number;
  /** 月订单数（仅小程序） */
  orders: number;
  /** 月销售金额（仅小程序） */
  sales: number;
};

const CENTER_METRIC_BASE: Record<string, CenterMetricBase> = {
  乐和乐都: { members: 121875, newPerMonth: 1860, visits: 0, orders: 0, sales: 0 },
  文旅荟: { members: 88932, newPerMonth: 1520, visits: 24600, orders: 3420, sales: 786000 },
  国企优品: { members: 76089, newPerMonth: 1180, visits: 20900, orders: 3050, sales: 928000 },
  山城工惠: { members: 55887, newPerMonth: 1260, visits: 15400, orders: 1980, sales: 436000 },
  阿依河: { members: 55785, newPerMonth: 980, visits: 0, orders: 0, sales: 0 },
  金刀峡: { members: 45684, newPerMonth: 760, visits: 0, orders: 0, sales: 0 },
  长寿工惠: { members: 32943, newPerMonth: 890, visits: 9750, orders: 1310, sales: 262000 },
  乌江画廊景区: { members: 30405, newPerMonth: 520, visits: 0, orders: 0, sales: 0 },
};

/** 未纳入基数表的平台兜底（保证指标不为 0） */
const FALLBACK_METRIC_BASE: CenterMetricBase = {
  members: 40000,
  newPerMonth: 800,
  visits: 12000,
  orders: 1600,
  sales: 380000,
};

function buildMarketingMetrics(
  list: string[],
  range: string,
): MarketingOverviewMetrics {
  const m = mulOf(range);
  const showCommerce = showCommerceMetricsForCenters(list);
  const bases = (list.length ? list : [...MARKETING_CENTERS]).map(
    (c) => CENTER_METRIC_BASE[c] || FALLBACK_METRIC_BASE,
  );

  const memberTotal = bases.reduce((sum, b) => sum + b.members, 0);
  const newMembers = Math.floor(
    bases.reduce((sum, b) => sum + b.newPerMonth, 0) * m,
  );
  const visitUsers = showCommerce
    ? Math.floor(bases.reduce((sum, b) => sum + b.visits, 0) * m)
    : 0;
  const orderCount = showCommerce
    ? Math.floor(bases.reduce((sum, b) => sum + b.orders, 0) * m)
    : 0;
  const salesAmount = showCommerce
    ? Math.floor(bases.reduce((sum, b) => sum + b.sales, 0) * m)
    : 0;

  return {
    memberTotal,
    newMembers,
    visitUsers,
    salesAmount,
    orderCount,
    showCommerceMetrics: showCommerce,
  };
}

/** 与营销活动列表同源的字段（首页只读 status / 名称等） */
export type ActivitySourceRow = {
  id: string;
  name: string;
  status: string;
  centers?: string[];
  executedAt?: string;
  /** 运行结束时间；为空时按执行方式兜底推算 */
  endAt?: string;
  createdAt?: string;
  /** 周期性活动（按周期多次运行）；立即执行的活动当天跑完 */
  periodic?: boolean;
  pinned?: boolean;
  creator?: string;
};

/**
 * 活动运行窗口（按天）。
 *
 * - 有结束时间：开始日 ~ 结束日，按真实区间计入。
 * - 立即执行且无结束时间：当天就能跑完，只占开始日一天。
 * - 周期性且无结束时间：最多持续一周（开始日 + 6 天）；仍在运行的不超过今天。
 */
function resolveActivityWindow(
  activity: ActivitySourceRow,
  today: string,
): { start: string; end: string } | null {
  const start = (activity.executedAt || activity.createdAt || '').slice(0, 10);
  if (!start) return null;
  const endRaw = (activity.endAt || '').slice(0, 10);
  if (endRaw && endRaw >= start) return { start, end: endRaw };
  if (!activity.periodic) return { start, end: start };
  const weekEnd = shiftDate(start, 6);
  return { start, end: weekEnd > today ? today : weekEnd };
}

function shiftDate(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00`);
  if (Number.isNaN(d.getTime())) return date;
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

/**
 * 面积图右轴数据：只取「已结束」活动，一场活动一块平顶。
 *
 * 口径：
 * 1. 只统计已结束活动：进行中的活动还在跑，选人/触达数据未定稿，不计入。
 * 2. 直接取活动自身的开始时间与结束时间（有结束时间按真实区间，缺省只占开始当天），
 *    落在区间内的部分原样铺成一块，块内高度恒定 = 该活动选人人数，不做逐日拆分。
 * 3. 多个活动时间重叠时由图表分层叠放，各块高度仍是自身选人人数，不做求和，因此不会有逐日起伏。
 * 4. 人数固定按月度口径取值，切换区间时同一活动的高度不变。
 */
function buildMarketingActivityBlocks(
  source: ActivitySourceRow[],
  trend: AssetTrendPoint[],
): MarketingActivityBlock[] {
  if (!trend.length) return [];
  const firstDate = trend[0].date;
  const lastDate = trend[trend.length - 1].date;
  const trendCenters = new Set(ASSET_TREND_MINI_CENTERS as readonly string[]);
  const audienceById = new Map(
    buildTopActivitiesFromList(source, ASSET_TREND_MINI_CENTERS.length, 'month').map(
      (activity) => [activity.id, activity.reachUsers],
    ),
  );

  const blocks: MarketingActivityBlock[] = [];
  source.forEach((activity) => {
    if (activity.status !== '已结束') return;
    if (activity.centers?.length && !activity.centers.some((c) => trendCenters.has(c))) return;
    const start = (activity.executedAt || activity.createdAt || '').slice(0, 10);
    if (!start) return;
    const endRaw = (activity.endAt || '').slice(0, 10);
    const end = endRaw && endRaw >= start ? endRaw : start;
    if (end < firstDate || start > lastDate) return;
    const audience = audienceById.get(activity.id) || 0;
    if (audience <= 0) return;
    blocks.push({
      id: activity.id,
      name: activity.name,
      audienceUsers: audience,
      startDate: start < firstDate ? firstDate : start,
      endDate: end > lastDate ? lastDate : end,
      timeText: formatActivityTime(activity),
      centers: activity.centers || [],
    });
  });

  /** 开始早的在前，便于悬停列表按时间先后展示；重叠时的分层顺序由图表按人数计算 */
  return blocks.sort(
    (a, b) => a.startDate.localeCompare(b.startDate) || a.audienceUsers - b.audienceUsers,
  );
}

/** 转化人数：活动开始后 30 天内完成支付的人数；演示口径固定为访问人数的 18%。 */
export function estimateActivityOrderUsers(visitUsers: number): number {
  return Math.floor(Math.max(0, visitUsers) * 0.18);
}

function buildActivityMetrics(
  reachUsers: number,
  visitRate = 0.28,
  participateRate = 0.12,
): Pick<TopActivityRow, 'reachUsers' | 'visitUsers' | 'participateUsers' | 'convertUsers'> {
  const visitUsers = Math.floor(reachUsers * visitRate);
  return {
    reachUsers,
    visitUsers,
    participateUsers: Math.floor(reachUsers * participateRate),
    /** 转化人数：活动开始后 30 天内下单，与运行结果「转化人数」同口径 */
    convertUsers: estimateActivityOrderUsers(visitUsers),
  };
}

function inferActivityChannel(name: string): string {
  if (/沉默|唤醒/.test(name)) return '短信+小程序发券';
  if (/中秋|端午|团圆|礼遇/.test(name)) return '短信+小程序发券';
  if (/生日/.test(name)) return '短信';
  if (/订阅消息|服务号推送|站内信|社群/.test(name)) return '订阅消息推送';
  if (/发券|券包/.test(name)) return '小程序发券';
  if (/召回|年卡/.test(name)) return '短信';
  return '短信';
}

function formatActivityTime(row: ActivitySourceRow): string {
  const window = resolveActivityWindow(row, localDate(new Date()));
  if (!window) return '-';
  const { start, end } = window;
  return end === start ? start : `${start} ~ ${end}`;
}

/**
 * 活动触达人数基数：由活动 ID 稳定散列，保证同一活动在各处取到同一数值。
 * 用 FNV-1a + 位混淆（而不是简单累加），避免 ID 只差一位时数值几乎相同。
 */
function reachBaseFromId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909) >>> 0;
  h ^= h >>> 16;
  h >>>= 0;
  return 2600 + (h % 12400);
}

/**
 * 首页「营销活动」：数据来自营销活动列表，仅 进行中 / 已结束。
 */
export function buildTopActivitiesFromList(
  source: ActivitySourceRow[] | undefined,
  factor: number,
  range: string,
  centerFilter: string[] = [],
): TopActivityRow[] {
  const m = mulOf(range);
  const allowed = new Set(centerFilter.filter(Boolean));
  const rows = (source || []).filter((a) => {
    if (a.status !== '进行中' && a.status !== '已结束') return false;
    if (allowed.size > 0 && a.centers?.length) {
      if (!a.centers.some((c) => allowed.has(c))) return false;
    }
    return true;
  });

  const timeKey = (a: ActivitySourceRow) => a.executedAt || a.createdAt || '';

  return rows
    .slice()
    /** 最近 → 过去（执行时间优先，否则创建时间） */
    .sort((a, b) => String(timeKey(b)).localeCompare(String(timeKey(a))))
    .map((a, i) => {
      const status = a.status as TopActivityStatus;
      const reachUsers = Math.floor(reachBaseFromId(a.id) * factor * m * (1 - (i % 8) * 0.01));
      const visitRate = 0.28 + (i % 5) * 0.03;
      const participateRate = 0.12 + (i % 4) * 0.02;
      const metrics = buildActivityMetrics(reachUsers, visitRate, participateRate);
      const channel = inferActivityChannel(a.name);
      const activityTime = formatActivityTime(a);
      const row: TopActivityRow = {
        id: a.id,
        name: a.name,
        status,
        ...metrics,
        channel,
        activityTime,
      };
      return row;
    });
}

function rangeDayCount(range: string): number {
  if (range.startsWith('custom:')) {
    const part = range.slice('custom:'.length);
    const [a, b] = part.split('_');
    if (a && b) {
      return Math.max(
        1,
        Math.round((new Date(b).getTime() - new Date(a).getTime()) / (24 * 3600 * 1000)) + 1,
      );
    }
  }
  if (range === 'week' || range === '7d') return 7;
  if (range === '3d') return 3;
  if (range === 'halfYear') return 180;
  if (range === '30d') return 30;
  return 30;
}

function formatDay(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** 客户资产：按日新增会员 / 访问人数（四个小程序汇总口径） */
function buildAssetTrend(list: string[], range: string): AssetTrendPoint[] {
  const miniSelected = list.filter((c) =>
    (ASSET_TREND_MINI_CENTERS as readonly string[]).includes(c),
  );
  const commerceSelected = list.filter((c) =>
    (COMMERCE_MINI_CENTERS as readonly string[]).includes(c),
  );
  const newMemberBases = miniSelected.length ? miniSelected : list;
  const visitBases = commerceSelected.length
    ? commerceSelected
    : miniSelected.length
      ? miniSelected.filter((c) => (COMMERCE_MINI_CENTERS as readonly string[]).includes(c))
      : [];

  const days = rangeDayCount(range);
  const step = days > 60 ? 7 : days > 40 ? 2 : 1;
  const points: AssetTrendPoint[] = [];
  const end = new Date();
  end.setHours(12, 0, 0, 0);

  const offsets: number[] = [];
  for (let offset = days - 1; offset >= 0; offset -= step) offsets.push(offset);
  if (offsets[offsets.length - 1] !== 0) offsets.push(0);

  offsets.forEach((offset, i) => {
    const d = new Date(end);
    d.setDate(end.getDate() - offset);
    const wave = 0.75 + 0.25 * Math.sin(i / 2.4) + ((i * 17) % 9) / 40;
    const newMembers = Math.max(
      0,
      Math.floor((48 + newMemberBases.length * 12) * wave * (0.85 + (i % 5) * 0.04)),
    );
    const visitUsers =
      visitBases.length > 0
        ? Math.max(
            0,
            Math.floor((220 + visitBases.length * 55) * wave * (0.9 + (i % 4) * 0.05)),
          )
        : 0;
    points.push({ date: formatDay(d), newMembers, visitUsers });
  });
  return points;
}

/**
 * 首页概览 Mock 数据（本地 mock / Pages demoApiRouter 共用）
 * @param centersRaw 页面通用平台（活动 Top 等）
 * @param memberCentersRaw 仅会员总览使用；不传则与 centersRaw 相同
 * @param activitySource 营销活动列表同源；不传则首页活动表为空
 * @param productRange 商品经营概览的统计区间（默认本月）
 */
export function buildAnalyticsOverview(
  centersRaw: string,
  salesRange: string = 'month',
  topRange: string = 'week',
  assetRange: string = 'month',
  memberCentersRaw?: string,
  activitySource?: ActivitySourceRow[],
  activityCreator?: string,
  channelRange: string = 'month',
  productRange: string = 'month',
) {
  const centers = parseCenters(centersRaw);
  const list = centers.length > 0 ? centers : [...MARKETING_CENTERS];
  const memberParsed = parseCenters(memberCentersRaw ?? centersRaw);
  const memberList = memberParsed.length > 0 ? memberParsed : list;
  const factor = Math.max(1, Math.min(list.length, 8));
  const allSource = activitySource || [];
  const source = activityCreator
    ? allSource.filter((activity) => activity.creator === activityCreator)
    : allSource;
  // 通道用量统计全部人员和全部四个平台，不受当前账号平台权限影响。
  const channelFactor =
    MARKETING_CENTERS.length * (channelRange.startsWith('custom:') ? 0.6 : channelRange === 'month' ? 1 : 0.5);

  const channelUsage: ChannelUsage = {
    smsSent: Math.floor(42680 * factor * channelFactor),
    officialAccountPushes: Math.floor(12840 * factor * channelFactor),
    pointsIssued: Math.floor(86400 * factor * channelFactor),
    storedValueIssued: Math.floor(320000 * factor * channelFactor),
    couponIssued: Math.floor(18600 * factor * channelFactor),
  };

  const now = new Date();
  const updatedAt = `${localDate(now)} ${String(now.getHours()).padStart(2, '0')}:00:00`;
  const assetTrend = buildAssetTrend([...ASSET_TREND_MINI_CENTERS], assetRange);
  /** 营销活动覆盖量：独立右轴，每场已结束活动按自身起止时间铺一块平顶 */
  const marketingBlocks = buildMarketingActivityBlocks(allSource, assetTrend);

  return {
    updatedAt,
    marketingOverview: buildMarketingMetrics(memberList, salesRange),
    activityEntryCounts: {
      designing: source.filter((a) => a.status === '草稿' || a.status === '已驳回').length,
      pendingApprove: source.filter((a) => a.status === '待审批').length,
      running: source.filter((a) => a.status === '进行中').length,
      finished: source.filter((a) => a.status === '已结束').length,
    },
    channelUsage,
    topActivities: buildTopActivitiesFromList(source, factor, topRange, list),
    /** 趋势线固定四个小程序口径，不受会员总览平台筛选影响 */
    assetTrend,
    /** 已结束营销活动的平顶覆盖块（面积图右轴） */
    marketingBlocks,
    /** 商品经营概览：SKU 粒度的交易 / 累计 / 新增 */
    productSkuStats: buildProductSkuStats(productRange, list),
    /** 兼容旧字段：空数组 */
    assetOverview: [] as AssetOverviewRow[],
  };
}
