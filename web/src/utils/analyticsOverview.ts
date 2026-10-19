import { MARKETING_CENTERS } from './centers';

/** 有访问/销售/订单指标的小程序（用户指定） */
export const COMMERCE_MINI_CENTERS = ['长寿工惠', '山城工惠', '国企优品'] as const;

/** 折线图备注中的四个小程序 */
export const ASSET_TREND_MINI_CENTERS = [
  '长寿工惠',
  '山城工惠',
  '国企优品',
  '文旅惠',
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

export type ChannelUsage = {
  smsSent: number;
  wecomPushes: number;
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

function buildMarketingMetrics(
  list: string[],
  range: string,
): MarketingOverviewMetrics {
  const m = mulOf(range);
  const factor = Math.max(1, Math.min(list.length || 1, 8));
  const commerceList = list.filter((c) =>
    (COMMERCE_MINI_CENTERS as readonly string[]).includes(c),
  );
  const showCommerce = showCommerceMetricsForCenters(list);
  const commerceFactor = Math.max(1, commerceList.length || (showCommerce ? 3 : 0));

  const memberTotal = Math.floor((186000 + list.length * 12000) * Math.min(factor, 4) * 0.45);
  const newMembers = Math.floor((4200 + list.length * 380) * factor * m);
  const visitUsers = showCommerce
    ? Math.floor((18600 + commerceFactor * 2200) * commerceFactor * 0.55 * m)
    : 0;
  const orderCount = showCommerce
    ? Math.floor((3200 + commerceFactor * 480) * commerceFactor * 0.5 * m)
    : 0;
  const salesAmount = showCommerce
    ? Math.floor((860000 + commerceFactor * 92000) * commerceFactor * 0.48 * m)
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
  createdAt?: string;
  pinned?: boolean;
};

function buildActivityMetrics(
  reachUsers: number,
  visitRate = 0.28,
  participateRate = 0.12,
): Pick<TopActivityRow, 'reachUsers' | 'visitUsers' | 'participateUsers'> {
  return {
    reachUsers,
    visitUsers: Math.floor(reachUsers * visitRate),
    participateUsers: Math.floor(reachUsers * participateRate),
  };
}

/** 画布含多个已命名触达的活动（与 demoApiRouter.isFestivalCare4 对齐） */
function isMultiReachActivity(item: { id?: string; name?: string }) {
  const id = item.id || '';
  const name = item.name || '';
  return (
    id === 'ACT202603' ||
    id === 'ACT202600' ||
    name === '中秋团圆礼遇触达' ||
    name === '中秋团圆礼遇触达-1' ||
    name === '端午重宾粽礼触达'
  );
}

function inferActivityChannel(name: string): string {
  if (/沉默|唤醒/.test(name)) return '短信+小程序发券';
  if (/中秋|端午|团圆|礼遇/.test(name)) return '短信+小程序发券';
  if (/生日/.test(name)) return '短信';
  if (/企微|社群/.test(name)) return '企微';
  if (/发券|券包/.test(name)) return '小程序发券';
  if (/召回|年卡/.test(name)) return '企微';
  return '短信';
}

function formatActivityTime(row: ActivitySourceRow): string {
  const start = (row.executedAt || row.createdAt || '').slice(0, 10);
  if (!start) return '-';
  const endBase = row.executedAt || row.createdAt || '';
  const endDay = endBase.slice(0, 10);
  /** 演示：活动窗口约一周 */
  if (endDay && endDay !== start) return `${start} ~ ${endDay}`;
  const d = new Date(`${start}T00:00:00`);
  if (Number.isNaN(d.getTime())) return start;
  d.setDate(d.getDate() + 7);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${start} ~ ${y}-${m}-${day}`;
}

function reachBaseFromId(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return 3200 + (h % 9600);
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
      if (isMultiReachActivity(a)) {
        const reaches = [
          { id: 'reachA', name: '礼遇长短信', ratio: 0.6 },
          { id: 'reachB', name: '简讯短短信', ratio: 0.4 },
        ];
        row.children = reaches.map((reach, ri) => {
          const reachCnt = Math.floor(reachUsers * reach.ratio);
          const reachMetrics = buildActivityMetrics(
            reachCnt,
            visitRate * (1 - ri * 0.04),
            participateRate * (1 - ri * 0.05),
          );
          return {
            id: `${a.id}::${reach.id}`,
            name: reach.name,
            status,
            ...reachMetrics,
            channel,
            activityTime,
          };
        });
      }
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

  for (let offset = days - 1; offset >= 0; offset -= step) {
    const d = new Date(end);
    d.setDate(end.getDate() - offset);
    const i = points.length;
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
  }
  return points;
}

/**
 * 首页概览 Mock 数据（本地 mock / Pages demoApiRouter 共用）
 * @param centersRaw 页面通用平台（活动 Top 等）
 * @param memberCentersRaw 仅会员总览使用；不传则与 centersRaw 相同
 * @param activitySource 营销活动列表同源；不传则首页活动表为空
 */
export function buildAnalyticsOverview(
  centersRaw: string,
  salesRange: string = 'month',
  topRange: string = 'week',
  assetRange: string = 'month',
  memberCentersRaw?: string,
  activitySource?: ActivitySourceRow[],
) {
  const centers = parseCenters(centersRaw);
  const list = centers.length > 0 ? centers : [...MARKETING_CENTERS];
  const memberParsed = parseCenters(memberCentersRaw ?? centersRaw);
  const memberList = memberParsed.length > 0 ? memberParsed : list;
  const factor = Math.max(1, Math.min(list.length, 8));
  const source = activitySource || [];

  const channelUsage: ChannelUsage = {
    smsSent: Math.floor(42680 * factor),
    wecomPushes: Math.floor(12840 * factor),
  };

  const now = new Date();
  const updatedAt = `${now.toISOString().slice(0, 10)} ${String(now.getHours()).padStart(2, '0')}:00:00`;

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
    /** 折线固定四个小程序口径，不受会员总览平台筛选影响 */
    assetTrend: buildAssetTrend([...ASSET_TREND_MINI_CENTERS], assetRange),
    /** 兼容旧字段：空数组 */
    assetOverview: [] as AssetOverviewRow[],
  };
}
