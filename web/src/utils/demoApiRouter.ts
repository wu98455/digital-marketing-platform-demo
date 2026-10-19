import { systemAdminHandlers } from './systemAdminHandlers';
import { resolveSmsLibraryEntry, smsTemplateHandlers } from './smsTemplateStore';
import { appendAudit, validateActivityApprover } from './systemAdminStore';
import {
  beginCalculating,
  loadPersistedJson,
  LS_CROWDS,
  LS_TAG_RULES,
  resolveCalcFields,
  savePersistedJson,
} from './asyncCalc';
import {
  estimateCount as estimateTagCount,
  samplesFromConditions,
  summarizeDimFilters,
  normalizeTagRuleConditions,
} from './tagRuleTypes';
import { MARKETING_CENTERS, mockOneId } from './centers';
import { DEMO_PRODUCT_IDS, demoHexId } from './demoIds';
import { listSmsSendTasks } from './smsSendDetailStore';
import { buildAnalyticsOverview } from './analyticsOverview';

/** 与 canvasReach.buildReachId 同口径，避免 utils→pages 反向依赖：活动ID + R + 短后缀 */
function buildReachId(activityId: string, nodeId: string) {
  const aid = String(activityId || 'draft').trim() || 'draft';
  const nid = String(nodeId || '').trim() || 'node';
  return `${aid}R${demoHexId(`${aid}:${nid}`, 6).toUpperCase()}`;
}

function pageSlice<T>(list: T[], current: string | number = 1, pageSize: string | number = 20) {
  const c = Number(current) || 1;
  const p = Number(pageSize) || 20;
  const start = (c - 1) * p;
  return {
    data: list.slice(start, start + p),
    total: list.length,
    success: true,
    pageSize: p,
    current: c,
  };
}

function pageSliceMarketing<T>(list: T[], current: string | number = 1, pageSize: string | number = 10) {
  const c = Number(current) || 1;
  const p = Number(pageSize) || 10;
  const start = (c - 1) * p;
  return {
    data: list.slice(start, start + p),
    total: list.length,
    success: true,
    pageSize: p,
    current: c,
  };
}

const maskPhone = (p: string) => `${p.slice(0, 3)}****${p.slice(-4)}`;
const maskId = (id: string) => `${id.slice(0, 1)}*****${id.slice(-1)}`;

const CENTER_SEED = MARKETING_CENTERS;
/** 按行循环分配平台；偶发两值便于列表展示 */
const seedCenters = (i: number): string[] => {
  const a = CENTER_SEED[i % CENTER_SEED.length];
  if (i % 7 === 0) {
    const b = CENTER_SEED[(i + 1) % CENTER_SEED.length];
    return a === b ? [a] : [a, b];
  }
  return [a];
};

const CHANNEL_CODE_SEED = ['CH_WX_OA', 'CH_WX_MP', 'CH_SMS', 'CH_H5', 'CH_APP', 'CH_OFFLINE'] as const;
const CHANNEL_NAME_SEED = [
  '山城工惠公众号',
  '长寿工惠小程序',
  '国企优品短信通道',
  '文旅惠 H5',
  '线下扫码点位',
  '乐和乐都投放号',
] as const;
const PROMOTE_TYPE_SEED = [
  { code: 'B001', label: '公众号' },
  { code: 'B002', label: '服务号' },
  { code: 'B003', label: '外部小程序' },
  { code: 'B004', label: '短信' },
  { code: 'B005', label: '小程序二维码' },
  { code: 'B006', label: '外部H5' },
  { code: 'B007', label: '外部app' },
  { code: 'B008', label: '线下渠道' },
] as const;

const topicCampaigns = [
  {
    id: 'A1001',
    name: '金刀峡暑期亲子专题',
    channelCode: CHANNEL_CODE_SEED[1],
    channelName: CHANNEL_NAME_SEED[1],
    promoteType: PROMOTE_TYPE_SEED[4].code,
    promoteTypeLabel: PROMOTE_TYPE_SEED[4].label,
    status: '进行中',
    center: MARKETING_CENTERS[6],
    centers: [MARKETING_CENTERS[6]],
    startAt: '2026-07-01',
    endAt: '2026-08-31',
    createdAt: '2026-06-20 10:00:00',
  },
  {
    id: 'A1002',
    name: '国企优品会员日投放',
    channelCode: CHANNEL_CODE_SEED[2],
    channelName: CHANNEL_NAME_SEED[2],
    promoteType: PROMOTE_TYPE_SEED[3].code,
    promoteTypeLabel: PROMOTE_TYPE_SEED[3].label,
    status: '已结束',
    center: MARKETING_CENTERS[2],
    centers: [MARKETING_CENTERS[2]],
    startAt: '2026-06-01',
    endAt: '2026-06-30',
    createdAt: '2026-05-18 14:20:00',
  },
  {
    id: 'A1003',
    name: '中秋景区联票节',
    channelCode: CHANNEL_CODE_SEED[0],
    channelName: CHANNEL_NAME_SEED[0],
    promoteType: PROMOTE_TYPE_SEED[0].code,
    promoteTypeLabel: PROMOTE_TYPE_SEED[0].label,
    status: '未开始',
    center: MARKETING_CENTERS[1],
    centers: [MARKETING_CENTERS[1]],
    startAt: '2026-09-10',
    endAt: '2026-09-18',
    createdAt: '2026-08-28 09:10:00',
  },
  {
    id: 'A1004',
    name: '文创市集线下召回',
    channelCode: CHANNEL_CODE_SEED[5],
    channelName: CHANNEL_NAME_SEED[4],
    promoteType: PROMOTE_TYPE_SEED[7].code,
    promoteTypeLabel: PROMOTE_TYPE_SEED[7].label,
    status: '已结束',
    center: MARKETING_CENTERS[3],
    centers: [MARKETING_CENTERS[3]],
    startAt: '2026-05-01',
    endAt: '2026-05-07',
    createdAt: '2026-04-12 16:00:00',
  },
  {
    id: 'A1005',
    name: '沉默大会员站内信唤醒',
    channelCode: CHANNEL_CODE_SEED[3],
    channelName: CHANNEL_NAME_SEED[3],
    promoteType: PROMOTE_TYPE_SEED[5].code,
    promoteTypeLabel: PROMOTE_TYPE_SEED[5].label,
    status: '进行中',
    center: MARKETING_CENTERS[0],
    centers: [MARKETING_CENTERS[0]],
    startAt: '2026-07-15',
    endAt: '2026-08-15',
    createdAt: '2026-07-02 11:30:00',
  },
];

const customers = Array.from({ length: 48 }).map((_, i) => {
  const rawId = `00017c7b8bdaa3de01cb1cda607ee2${String(i).padStart(2, '0')}`;
  const phone = `13${String(400000000 + i * 17).slice(0, 9)}`;
  const regionSeeds = [
    { province: '重庆市', city: '渝中区', district: '解放碑街道' },
    { province: '重庆市', city: '江北区', district: '观音桥街道' },
    { province: '四川省', city: '成都市', district: '武侯区' },
    { province: '贵州省', city: '贵阳市', district: '南明区' },
  ];
  const region = regionSeeds[i % regionSeeds.length];
  const userType = i % 3 === 0 ? '非会员' : '会员';
  return {
    id: `c${i + 1}`,
    customerId: rawId,
    customerIdMasked: maskId(rawId),
    name: i % 5 === 0 ? ['张三', '李四', '王五'][i % 3] : '',
    age: i % 4 === 0 ? 20 + (i % 40) : undefined,
    phone,
    phoneMasked: maskPhone(phone),
    memberPhone: i % 3 === 0 ? maskPhone(phone) : '',
    email: i % 6 === 0 ? `user${i}@example.com` : '',
    province: region.province,
    city: region.city,
    district: region.district,
    gender: ['未知', '男', '女', '未知'][i % 4],
    birthday: i % 7 === 0 ? '1990-05-12' : '',
    constellation: i % 7 === 0 ? '金牛座' : '',
    status: i % 8 === 0 ? '潜在客户' : '正式客户',
    memberId: `M${10000 + i}`,
    memberLevel: ['VIP001', 'VIP002', 'VIP003', 'VIP004', 'VIP005'][i % 5],
    centers: seedCenters(i),
    /** 用户类型：会员 / 非会员 */
    userType,
    availablePoints: userType === '非会员' ? 0 : 20 + ((i * 37) % 2000),
    orderCount: (i * 3) % 40,
    consumeAmount: Number((((i * 17) % 500) + i * 0.13).toFixed(2)),
    pointsExchangeOrderCount: i % 5 === 0 ? (i % 4) : 0,
    enterWay: ['自动', '后台录入', '批量导入', '渠道同步'][i % 4],
    registeredAt: `2026-${String((i % 9) + 1).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')} ${String(10 + (i % 12)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}:${String((i * 11) % 60).padStart(2, '0')}`,
  };
});

const memberTagStore: Record<string, { group: string; tag: string; source: string }[]> = {};

let tagRules: {
  id: string;
  name: string;
  targetTag: { group: string; tag: string };
  description?: string;
  conditions: Record<string, any>;
  centers?: string[];
  enabled: boolean;
  lastRunAt?: string;
  lastRunCount?: number;
  creator?: string;
  updatedAt: string;
  createdAt: string;
  calcStatus?: 'calculating' | 'success' | 'failed';
  calcStartedAt?: string;
  calcError?: string;
  calcApplied?: boolean;
}[] = loadPersistedJson(LS_TAG_RULES, [
  {
    id: 'RULE001',
    name: '近90天订单金额大于等于500打标规则',
    targetTag: { group: '消费类', tag: '近90天订单金额大于等于500' },
    description: '近 90 天订单成交金额大于等于 500',
    conditions: {
      member: { groups: [{}] },
      order: {
        groups: [{ amount: { op: 'GREATER_THAN_OR_EQUAL', value: 500 }, salesMethod: '正常售卖' }],
      },
      product: { groups: [{}] },
      combo: { groups: [{}] },
      campaign: { groups: [{}] },
      coupon: { groups: [{}] },
      points: { groups: [{}] },
      storedValue: { groups: [{}] },
      userBehavior: { groups: [{}] },
    },
    centers: seedCenters(0),
    enabled: true,
    creator: 'demo',
    lastRunAt: '2026-08-01 10:00:00',
    lastRunCount: 18,
    createdAt: '2026-07-20 09:00:00',
    updatedAt: '2026-08-01 10:00:00',
    calcStatus: 'success',
    calcApplied: true,
  },
  {
    id: 'RULE002',
    name: '领取过召回券未核销打标规则',
    targetTag: { group: '消费类', tag: '领取过召回券未核销' },
    description: '领取召回券且使用状态为未使用',
    conditions: {
      member: { groups: [{}] },
      order: { groups: [{}] },
      product: { groups: [{}] },
      combo: { groups: [{}] },
      campaign: { groups: [{}] },
      coupon: {
        groups: [
          {
            __keys: ['couponNames', 'writeOffStatus'],
            couponNames: ['召回券'],
            writeOffStatus: '008001',
          },
        ],
      },
      points: { groups: [{}] },
      storedValue: { groups: [{}] },
      userBehavior: { groups: [{}] },
    },
    centers: seedCenters(1),
    enabled: true,
    creator: 'WangSiyi',
    createdAt: '2026-07-28 15:00:00',
    updatedAt: '2026-07-28 15:00:00',
    lastRunCount: 12,
    calcStatus: 'success',
    calcApplied: true,
  },
  {
    id: 'RULE003',
    name: '近7天登录次数大于3次打标规则',
    targetTag: { group: '行为类', tag: '近7天登录次数大于3次' },
    description: '近 7 天总访问次数大于 3（按天去重）',
    conditions: {
      member: { groups: [{}] },
      order: { groups: [{}] },
      product: { groups: [{}] },
      combo: { groups: [{}] },
      campaign: { groups: [{}] },
      coupon: { groups: [{}] },
      points: { groups: [{}] },
      storedValue: { groups: [{}] },
      userBehavior: {
        groups: [
          {
            __keys: ['timeRange', 'totalVisitCount'],
            timeRange: ['2026-08-01 00:00:00', '2026-08-07 23:59:59'],
            totalVisitCount: { op: 'GREATER_THAN', value: 3 },
          },
        ],
      },
    },
    centers: seedCenters(2),
    enabled: true,
    creator: 'demo',
    createdAt: '2026-08-02 09:00:00',
    updatedAt: '2026-08-02 09:30:00',
    lastRunCount: 26,
    lastRunAt: '2026-08-02 09:30:00',
    calcStatus: 'success',
    calcApplied: true,
  },
  {
    id: 'RULE004',
    name: '优品卡余额大于100打标规则',
    targetTag: { group: '消费类', tag: '优品卡余额大于100' },
    description: '储值卡最近有充值记录的会员',
    conditions: {
      member: { groups: [{}] },
      order: { groups: [{}] },
      product: { groups: [{}] },
      combo: { groups: [{}] },
      campaign: { groups: [{}] },
      coupon: { groups: [{}] },
      points: { groups: [{}] },
      storedValue: {
        groups: [
          {
            __keys: ['rechargeType', 'latestRechargeRange'],
            rechargeType: '154001',
            latestRechargeRange: ['2026-01-01 00:00:00', '2026-12-31 23:59:59'],
          },
        ],
      },
      userBehavior: { groups: [{}] },
    },
    centers: seedCenters(3),
    enabled: true,
    creator: 'JiangYajuan',
    createdAt: '2026-08-03 11:00:00',
    updatedAt: '2026-08-03 11:20:00',
    lastRunCount: 9,
    lastRunAt: '2026-08-03 11:20:00',
    calcStatus: 'success',
    calcApplied: true,
  },
  {
    id: 'RULE005',
    name: '端午重宾粽礼意向打标规则',
    targetTag: { group: '节日', tag: '端午重宾粽礼意向' },
    description: '浏览或加购重宾粽礼相关商品（端午场景）',
    conditions: {
      member: { groups: [{}] },
      order: { groups: [{}] },
      product: { groups: [{}] },
      combo: { groups: [{}] },
      campaign: { groups: [{}] },
      coupon: { groups: [{}] },
      points: { groups: [{}] },
      storedValue: { groups: [{}] },
      userBehavior: {
        groups: [
          {
            __keys: ['browseProducts', 'cartProducts'],
            browseProducts: [{ id: 'p1', name: '重宾粽礼寻香蒲', sku: 'SKU-ZONG-01' }],
            cartProducts: [{ id: 'p1', name: '重宾粽礼寻香蒲', sku: 'SKU-ZONG-01' }],
          },
        ],
      },
    },
    centers: seedCenters(4),
    enabled: true,
    creator: 'demo',
    createdAt: '2026-08-05 10:00:00',
    updatedAt: '2026-08-05 10:15:00',
    lastRunCount: 15,
    lastRunAt: '2026-08-05 10:15:00',
    calcStatus: 'success',
    calcApplied: true,
  },
  {
    id: 'RULE006',
    name: 'VIP001会员打标规则',
    targetTag: { group: '基础属性', tag: 'VIP001会员' },
    description: '会员等级为雾都新手（示意 VIP001）',
    conditions: {
      member: {
        groups: [{ memberLevels: ['雾都新手'], __keys: ['memberLevels'] }],
      },
      order: { groups: [{}] },
      product: { groups: [{}] },
      combo: { groups: [{}] },
      campaign: { groups: [{}] },
      coupon: { groups: [{}] },
      points: { groups: [{}] },
      storedValue: { groups: [{}] },
      userBehavior: { groups: [{}] },
    },
    centers: seedCenters(0),
    enabled: true,
    creator: 'WangSiyi',
    createdAt: '2026-07-15 08:00:00',
    updatedAt: '2026-07-15 08:10:00',
    lastRunCount: 42,
    lastRunAt: '2026-07-15 08:10:00',
    calcStatus: 'success',
    calcApplied: true,
  },
  {
    id: 'RULE007',
    name: '生日祝福打标规则',
    targetTag: { group: '关怀类', tag: '生日祝福' },
    description: '会员生日按月份圈选（示意当月关怀）',
    conditions: {
      member: {
        groups: [{ birthday: { mode: 'month', month: 9 }, __keys: ['birthday'] }],
      },
      order: { groups: [{}] },
      product: { groups: [{}] },
      combo: { groups: [{}] },
      campaign: { groups: [{}] },
      coupon: { groups: [{}] },
      points: { groups: [{}] },
      storedValue: { groups: [{}] },
      userBehavior: { groups: [{}] },
    },
    centers: seedCenters(1),
    enabled: true,
    creator: 'customer',
    createdAt: '2026-09-20 09:00:00',
    updatedAt: '2026-09-20 09:10:00',
    lastRunCount: 28,
    lastRunAt: '2026-09-20 09:10:00',
    calcStatus: 'success',
    calcApplied: true,
  },
]);
tagRules = tagRules.map((r) => ({
  ...r,
  conditions: normalizeTagRuleConditions(r.conditions),
}));
/** 老缓存补齐生日祝福标签 */
if (
  !tagRules.some(
    (r) => r.id === 'RULE007' || (r.targetTag?.group === '关怀类' && r.targetTag?.tag === '生日祝福'),
  )
) {
  tagRules = [
    ...tagRules,
    {
      id: 'RULE007',
      name: '生日祝福打标规则',
      targetTag: { group: '关怀类', tag: '生日祝福' },
      description: '会员生日按月份圈选（示意当月关怀）',
      conditions: normalizeTagRuleConditions({
        member: {
          groups: [{ birthday: { mode: 'month', month: 9 }, __keys: ['birthday'] }],
        },
        order: { groups: [{}] },
        product: { groups: [{}] },
        combo: { groups: [{}] },
        campaign: { groups: [{}] },
        coupon: { groups: [{}] },
        points: { groups: [{}] },
        storedValue: { groups: [{}] },
        userBehavior: { groups: [{}] },
      }),
      centers: seedCenters(1),
      enabled: true,
      creator: 'customer',
      createdAt: '2026-09-20 09:00:00',
      updatedAt: '2026-09-20 09:10:00',
      lastRunCount: 28,
      lastRunAt: '2026-09-20 09:10:00',
      calcStatus: 'success',
      calcApplied: true,
    },
  ];
  savePersistedJson(LS_TAG_RULES, tagRules);
}

const persistTagRules = () => savePersistedJson(LS_TAG_RULES, tagRules);

const resolveTagRule = (rule: (typeof tagRules)[number]) =>
  resolveCalcFields(rule, (draft) => {
    const result = applyTagsToMembers(draft.targetTag, `规则:${draft.name}`, draft.conditions);
    const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
    return {
      ...draft,
      lastRunAt: ts,
      lastRunCount: result.count,
      updatedAt: ts,
      enabled: true,
    };
  });

const resolveAllTagRules = () => {
  let changed = false;
  tagRules = tagRules.map((r) => {
    const next = resolveTagRule(r);
    if (next !== r && next.calcStatus !== r.calcStatus) changed = true;
    else if (next.calcApplied !== r.calcApplied) changed = true;
    return next;
  });
  if (changed) persistTagRules();
};

function mergeMemberTag(id: string, inst: { group: string; tag: string; source: string }) {
  const prev = memberTagStore[id] || [];
  const key = `${inst.group}::${inst.tag}`;
  const next = prev.filter((t) => `${t.group}::${t.tag}` !== key);
  next.push(inst);
  memberTagStore[id] = next;
}

function applyTagsToMembers(
  targetTag: { group: string; tag: string },
  source: string,
  conditions: Record<string, any>,
) {
  const count = estimateTagCount(conditions);
  const ids = Array.from({ length: count }, (_, i) => `c${i + 1}`);
  ids.forEach((id) => mergeMemberTag(id, { ...targetTag, source }));
  return { count, ids };
}

const CROWD_DESC_BY_ID: Record<string, string> = {
  '241075': '国企优品高客单与复购会员，用于会员日投放与专属礼遇触达',
  '241076': '近7天浏览金刀峡门票详情页的意向客，适合短链路转化短信',
  '241077': '金刀峡购后关怀客群：已核销游客，推送周边玩法与二次到访券',
  '237295': '亲子乐园年卡意向：近30天多次浏览年卡/亲子套餐未下单',
  '230001': '游轮航次关注客群，覆盖询价与收藏行为，用于航次开售提醒',
  '229880': '惠游重庆近90天新注册会员，首单礼遇与景区联票引导',
  '228100': '端午重宾粽礼意向客群（演示小样本），用于礼品升单试点',
};

const CROWD_DESC_FALLBACKS = [
  '营销活动默认目标人群，可按活动节点引用',
  '基于标签圈选的条件人群，支持定期重算',
  '沉默召回试点客群，配合站内信与短信双通道',
  '景区专题投放客群，优先匹配本地会员',
];

const defaultCrowdTags = (name: string) => [
  {
    source: 'person',
    sourceLabel: '人群标签',
    kind: 'customer' as const,
    group: '行为类',
    tag: name.includes('亲子') ? '亲子家庭' : '高价值',
  },
];

let crowds: {
  id: string;
  name: string;
  description?: string;
  count: number;
  type: string;
  creator: string;
  source: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: string;
  catalog: string;
  canDelete?: boolean;
  canCopy?: boolean;
  /** 不可删除时的说明 */
  deleteDisabledReason?: string;
  centers?: string[];
  calcStatus?: 'calculating' | 'success' | 'failed';
  calcStartedAt?: string;
  calcError?: string;
  calcApplied?: boolean;
  conditions?: Record<string, any>;
  /** 包含条件标签（与历史字段 tags 同义，持久化时双写） */
  tags?: any[];
  /** 排除条件标签 */
  excludeTags?: any[];
}[] = loadPersistedJson(LS_CROWDS, null as any);

const crowdTagKey = (t: any) => {
  if (!t || typeof t !== 'object') return String(t || '');
  if (t.source && t.group && t.tag) return `${t.source}::${t.group}::${t.tag}`;
  return `${t.group || ''}::${t.tag || t.name || ''}`;
};

const parseCrowdTagSets = (body: Record<string, any>) => {
  const includeTags = Array.isArray(body.includeTags)
    ? body.includeTags
    : Array.isArray(body.tags)
      ? body.tags
      : [];
  const excludeTags = Array.isArray(body.excludeTags) ? body.excludeTags : [];
  return { includeTags, excludeTags };
};

const crowdTagsOverlap = (includeTags: any[], excludeTags: any[]) => {
  const set = new Set(includeTags.map(crowdTagKey));
  return excludeTags.some((t) => set.has(crowdTagKey(t)));
};

/** Demo 估数：包含标签加权 − 排除标签，结果下限 0 */
const estimateCrowdSize = (includeTags: any[], excludeTags: any[] = []) => {
  if (!includeTags.length) return 0;
  const includeScore = includeTags.reduce((sum, t, i) => {
    const n = Number(t?.count);
    return sum + (Number.isFinite(n) && n > 0 ? n : 900 + ((i * 137) % 400));
  }, 0);
  const excludeScore = excludeTags.reduce((sum, t, i) => {
    const n = Number(t?.count);
    return sum + (Number.isFinite(n) && n > 0 ? Math.min(n, 600) : 320 + ((i * 97) % 180));
  }, 0);
  return Math.max(0, Math.round(includeScore * 0.55 - excludeScore * 0.35));
};

if (!crowds) {
  crowds = [
  {
    id: '241075',
    name: '国企优品高价值客户',
    description: CROWD_DESC_BY_ID['241075'],
    count: 12840,
    type: '静态人群',
    creator: 'JiangYajuan',
    source: '人群工坊',
    createdAt: '2026-03-12 14:22:01',
    updatedAt: '2026-06-01 09:11:20',
    syncStatus: '未同步',
    catalog: '文旅人群',
    canDelete: false,
    deleteDisabledReason: '系统预置人群，不可删除',
    canCopy: false,
    centers: seedCenters(0),
    tags: defaultCrowdTags('国企优品高价值客户'),
  },
  {
    id: '241076',
    name: '近7天浏览金刀峡门票',
    description: CROWD_DESC_BY_ID['241076'],
    count: 3260,
    type: '临时人群',
    creator: 'demo',
    source: '规则计算',
    createdAt: '2026-07-28 11:00:00',
    updatedAt: '2026-07-28 11:05:00',
    syncStatus: '未同步',
    catalog: '文旅人群',
    canDelete: true,
    canCopy: true,
    centers: seedCenters(1),
    tags: defaultCrowdTags('近7天浏览金刀峡门票'),
  },
  {
    id: '241077',
    name: '金刀峡购后关怀',
    description: CROWD_DESC_BY_ID['241077'],
    count: 890,
    type: '条件人群',
    creator: 'WangSiyi',
    source: '人群工坊',
    createdAt: '2026-06-18 09:20:00',
    updatedAt: '2026-07-01 16:00:00',
    syncStatus: '同步成功',
    catalog: '业务目录',
    canDelete: true,
    canCopy: true,
    centers: seedCenters(2),
    tags: defaultCrowdTags('金刀峡购后关怀'),
  },
  {
    id: '237295',
    name: '亲子乐园年卡意向客',
    description: CROWD_DESC_BY_ID['237295'],
    count: 5621,
    type: '条件人群',
    creator: 'WangSiyi',
    source: '人群工坊',
    createdAt: '2026-02-08 10:05:33',
    updatedAt: '2026-05-20 16:40:12',
    syncStatus: '同步成功',
    catalog: '文旅人群',
    canDelete: false,
    deleteDisabledReason: '该人群已被营销活动引用，不可删除',
    canCopy: true,
    centers: seedCenters(3),
    tags: defaultCrowdTags('亲子乐园年卡意向客'),
  },
  {
    id: '230001',
    name: '游轮航次关注客群',
    description: CROWD_DESC_BY_ID['230001'],
    count: 932,
    type: '静态人群',
    creator: 'demo',
    source: '人群工坊',
    createdAt: '2026-01-15 11:20:00',
    updatedAt: '2026-04-02 08:00:00',
    syncStatus: '未同步',
    catalog: '未分类',
    canDelete: true,
    canCopy: true,
    centers: seedCenters(4),
    tags: defaultCrowdTags('游轮航次关注客群'),
  },
  {
    id: '229880',
    name: '惠游重庆新客礼遇',
    description: CROWD_DESC_BY_ID['229880'],
    count: 3102,
    type: '条件人群',
    creator: 'WangSiyi',
    source: '人群工坊',
    createdAt: '2025-12-01 09:00:00',
    updatedAt: '2026-03-18 12:30:00',
    syncStatus: '同步成功',
    catalog: '文旅人群',
    canDelete: false,
    deleteDisabledReason: '该人群已被营销活动引用，不可删除',
    canCopy: true,
    centers: seedCenters(5),
    tags: defaultCrowdTags('惠游重庆新客礼遇'),
  },
  {
    id: '228100',
    name: '重宾粽礼意向客群',
    description: CROWD_DESC_BY_ID['228100'],
    count: 12,
    type: '静态人群',
    creator: 'demo',
    source: '人群工坊',
    createdAt: '2026-07-01 18:00:00',
    updatedAt: '2026-07-01 18:00:00',
    syncStatus: '未同步',
    catalog: '未分类',
    canDelete: true,
    canCopy: true,
    centers: seedCenters(6),
    tags: defaultCrowdTags('重宾粽礼意向客群'),
  },
];
  crowds = crowds.map((c) => ({
    ...c,
    calcStatus: c.calcStatus || 'success',
    calcApplied: c.calcApplied ?? true,
  }));
  savePersistedJson(LS_CROWDS, crowds);
}

const CROWD_DELETE_REASON_BY_ID: Record<string, string> = {
  '241075': '系统预置人群，不可删除',
  '237295': '该人群已被营销活动引用，不可删除',
  '229880': '该人群已被营销活动引用，不可删除',
};

/** 兼容本地已持久化、尚无 description/tags 的旧数据 */
{
  let patched = false;
  crowds = crowds.map((c, i) => {
    const next = { ...c };
    if (!next.description) {
      next.description =
        CROWD_DESC_BY_ID[c.id] || CROWD_DESC_FALLBACKS[i % CROWD_DESC_FALLBACKS.length];
      patched = true;
    }
    if (!next.tags?.length) {
      next.tags = defaultCrowdTags(c.name);
      patched = true;
    }
    if (next.canDelete === false && !next.deleteDisabledReason) {
      next.deleteDisabledReason =
        CROWD_DELETE_REASON_BY_ID[c.id] ||
        (c.type === '静态人群' ? '系统预置人群，不可删除' : '该人群已被营销活动引用，不可删除');
      patched = true;
    }
    return next;
  });
  if (patched) savePersistedJson(LS_CROWDS, crowds);
}

const persistCrowds = () => savePersistedJson(LS_CROWDS, crowds);

const resolveCrowd = (crowd: (typeof crowds)[number]) =>
  resolveCalcFields(crowd, (draft) => {
    const include = draft.tags?.length ? draft.tags : [];
    const exclude = draft.excludeTags || [];
    const fromTags = estimateCrowdSize(include, exclude);
    const fromCond = estimateTagCount(draft.conditions || {});
    const count = fromTags || fromCond || draft.count || 200;
    const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
    return {
      ...draft,
      count,
      updatedAt: ts,
      canDelete: draft.canDelete !== false,
      canCopy: true,
    };
  });

const resolveAllCrowds = () => {
  let changed = false;
  crowds = crowds.map((c) => {
    const next = resolveCrowd(c);
    if (next.calcStatus !== c.calcStatus || next.count !== c.count || next.calcError !== c.calcError) {
      changed = true;
    }
    return next;
  });
  if (changed) persistCrowds();
};

const shopTags = Array.from({ length: 12 }).map((_, i) => ({
  id: `st${1000 + i}`,
  name:
    ['亲子家庭', '复购顾客', '高价值会员', '节庆礼赠', '景区打卡', '新客礼遇'][i % 6] +
    (i > 5 ? `-${i}` : ''),
  type: ['手工标签', '规则标签'][i % 2],
  group: ['惠游重庆', '国企优品', '文旅惠', '重庆文旅集团大会员'][i % 4],
  operateType: ['自营', '三方'][i % 2],
  syncStatus: ['未同步', '同步成功', '未同步'][i % 3],
  desc: ['消费偏好客群识别', '新客识别', '沉默客召回', '营销互动识别'][i % 4],
  valid: ['永久', '2026-12-31', '2027-06-30'][i % 3],
  perm: ['仅自己', '本部门', '全员'][i % 3],
  taggedCount: 100 + i * 37,
  creator: ['demo', 'WangSiyi', 'JiangYajuan'][i % 3],
  createdAt: `2026-0${(i % 6) + 1}-12 10:00:00`,
}));

const activityTags = Array.from({ length: 8 }).map((_, i) => ({
  id: `at${200 + i}`,
  name: ['金刀峡专题', '暑期游', '夜游重庆', '会员日', '新客礼', '渠道投放A'][i % 6] + (i > 5 ? `-${i}` : ''),
  type: ['手工标签', '规则标签'][i % 2],
  group: ['专题活动', '渠道投放', '节日营销'][i % 3],
  object: '活动',
  syncStatus: ['未同步', '同步成功'][i % 2],
  taggedCount: 3 + i * 2,
  creator: ['demo', 'WangSiyi'][i % 2],
  createdAt: `2026-0${(i % 6) + 1}-08 10:00:00`,
}));

const omniTags = Array.from({ length: 10 }).map((_, i) => ({
  id: `ot${2000 + i}`,
  name: ['RFM-高活', '全渠道新客', '跨店复购', '会员等级A', '潜客'][i % 5] + (i > 4 ? `-${i}` : ''),
  type: ['手工标签', '规则标签'][i % 2],
  group: ['RFM', '生命周期', '行为'][i % 3],
  taggedCount: 200 + i * 51,
  creator: ['demo', 'WangSiyi'][i % 2],
  createdAt: `2026-0${(i % 5) + 1}-08 15:20:00`,
  hasChild: i % 3 === 0,
}));

const importBatches = Array.from({ length: 8 }).map((_, i) => ({
  id: `ib${i + 1}`,
  batchNo: `IMP202607${String(10 + i).padStart(2, '0')}`,
  level: ['店铺标签', '全渠道标签'][i % 2],
  platform: ['全部平台', '文旅惠', '惠游重庆'][i % 3],
  store: ['乐和乐都旗舰店', '惠游重庆', '--'][i % 3],
  group: ['惠游重庆', '国企优品', '文旅惠', '重庆文旅集团大会员'][i % 4],
  matchKey: ['手机号', '全渠道客户ID', '平台账号'][i % 3],
  status: ['成功', '失败', '处理中', '成功'][i % 4],
  successCount: 100 + i * 10,
  failCount: i % 4 === 1 ? 5 + i : 0,
  createdAt: `2026-07-${String(10 + i).padStart(2, '0')} 11:00:00`,
}));

const PRODUCT_CATEGORY_SEED = ['酒店类', '景区类', '电商类', '线路类', '露营类'] as const;
const PRODUCT_SUPPLIER_SEED = [
  '安诚财产保险股份有限公司',
  '重庆市巴渝民宿集团有限公司武隆分公司',
  '北大荒集团黑龙江洪河农场有限公司',
  '国企优品重庆东站店',
  '京东',
  '天猫',
  '高德',
] as const;
const PRODUCT_CLASSIFY_SEED = [
  '酒水乳饮 / 茗茶 / 红茶',
  '生鲜果蔬 / 新鲜水果 / 苹果',
  '文旅票务 / 景区门票 / 大门票',
  '住宿酒店 / 民宿套房 / 大床房',
  '线路游 / 川西环线 / 小环线',
] as const;
const PRODUCT_SPEC_SEED: Record<string, { id: string; name: string }[]> = {
  乐和乐都双主题乐园年卡: [
    { id: '11821', name: '成人年卡' },
    { id: '11822', name: '亲子年卡' },
    { id: '11823', name: '老年年卡' },
  ],
  金刀峡景区大门票: [
    { id: '22001', name: '成人票' },
    { id: '22002', name: '儿童票' },
  ],
  统景两江假日酒店: [
    { id: '33011', name: '大床房' },
    { id: '33012', name: '双床房' },
  ],
};

const products = Array.from({ length: 20 }).map((_, i) => {
  const name = [
    '乐和乐都双主题乐园年卡',
    '抚仙湖旅居大巴6日游',
    '重庆市歌舞团成人夜校艺术课程',
    '啄木鸟多功能登机箱20英寸',
    '五粮液普五第八代52度500ml',
    '黄金游轮重庆-宜昌豪华标间4天3晚',
    '天友百特轻酸奶250g*10',
    '金刀峡景区大门票',
    '千年金山红178纪念茶100g',
    '奇趣动物来敲门图书套装',
    '洞利萨柬埔寨茉莉香米5KG',
    '统景两江假日酒店',
    '长江奇迹神龙架航次五天四晚',
    '重庆国际马戏城门票',
    '川西小环线4天3晚',
    '重宾粽礼寻香蒲',
  ][i % 16];
  const category = PRODUCT_CATEGORY_SEED[i % PRODUCT_CATEGORY_SEED.length];
  const center = MARKETING_CENTERS[i % MARKETING_CENTERS.length];
  const specsRaw =
    PRODUCT_SPEC_SEED[name] ||
    [
      { id: `${10000 + i * 3 + 1}`, name: '默认规格' },
      { id: `${10000 + i * 3 + 2}`, name: '升级规格' },
    ];
  const stockInAt = `2026-0${(i % 6) + 1}-${String((i % 20) + 1).padStart(2, '0')} 09:00:00`;
  const specs = specsRaw.map((s, si) => ({
    ...s,
    code: `SP${s.id}`,
    status: si % 2 === 0 ? '启用' : '停用',
    stockInAt: `2026-0${((i + si) % 6) + 1}-${String(((i + si) % 20) + 1).padStart(2, '0')} 11:00:00`,
  }));
  return {
    id: DEMO_PRODUCT_IDS[i],
    name,
    sku: `SKU${10000 + i}`,
    center,
    centers: [center],
    status: ['上架', '下架'][i % 2],
    category,
    supplier: PRODUCT_SUPPLIER_SEED[i % PRODUCT_SUPPLIER_SEED.length],
    classify: PRODUCT_CLASSIFY_SEED[i % PRODUCT_CLASSIFY_SEED.length],
    stockInAt,
    specs,
    price: (99 + i * 13).toFixed(2),
    syncedAt: `2026-07-${String((i % 15) + 1).padStart(2, '0')} 09:00:00`,
    tagValues: i % 3 === 0 ? '热销爆款,亲子家庭' : '--',
    /** 兼容旧字段 */
    platform: center,
    store: center,
  };
});

const productTags = Array.from({ length: 10 }).map((_, i) => ({
  id: `pt${i + 1}`,
  name: ['热销爆款', '会员专享', '季节限定', '亲子家庭', '企业礼赠'][i % 5] + (i > 4 ? `组${i}` : ''),
  status: ['启用', '停用'][i % 2],
  type: ['手工', '规则'][i % 2],
  productCount: 5 + i * 3,
  group: ['营销属性', '品类属性'][i % 2],
}));

const taggingTasks = Array.from({ length: 6 }).map((_, i) => ({
  id: `tt${i + 1}`,
  tagName: productTags[i % 5].name,
  status: ['执行中', '已完成', '已终止', '待执行'][i % 4],
  startAt: `2026-07-${String(10 + i).padStart(2, '0')} 08:00:00`,
  creator: ['demo', 'WangSiyi'][i % 2],
  batchNo: `IMP202607${String(10 + i).padStart(2, '0')}`,
}));

const ACTIVITY_STATUSES = ['草稿', '待审批', '已通过', '进行中', '已暂停', '已结束', '已驳回'] as const;
const APPROVER_POOL = ['demo', 'WangSiyi', 'JiangYajuan'];

type DesignNode = {
  id: string;
  name: string;
  type: string;
  config?: string;
  meta?: Record<string, any>;
  x?: number;
  y?: number;
};

type DesignEdge = {
  id: string;
  source: string;
  target: string;
  sourceSide?: string;
  targetSide?: string;
  label?: string;
};

type ActivityRow = {
  id: string;
  name: string;
  status: string;
  catalog: string;
  creator: string;
  createdAt: string;
  /** 正式执行时间；未执行则为空 */
  executedAt?: string;
  periodic: boolean;
  mine: boolean;
  approver: string;
  canEdit: boolean;
  canDelete: boolean;
  pinned: boolean;
  centers: string[];
  /** 创建时写入的画布；有则详情优先返回，避免新建后画布空白 */
  nodes?: DesignNode[];
  edges?: DesignEdge[];
  templateId?: string;
};

/** 中秋团圆礼遇触达（ACT202603）及置顶副本（ACT202600 / 中秋团圆礼遇触达-1）：选人后双分支（60%/40%）短信→等待→是否购买 */
function isFestivalCare4(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (!item) return false;
  const id = item.id || item.activityId || '';
  const name = item.name || item.activityName || '';
  return (
    id === 'ACT202603' ||
    id === 'ACT202600' ||
    name === '中秋团圆礼遇触达' ||
    name === '中秋团圆礼遇触达-1' ||
    name === '端午重宾粽礼触达'
  );
}

/** 沉默大会员唤醒（ACT202607）：开始 → 选人 → 发短信 → 发优惠券 → 结束 */
function isSilentWake8(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (!item) return false;
  const id = item.id || item.activityId || '';
  const name = item.name || item.activityName || '';
  return id === 'ACT202607' || name === '沉默大会员唤醒';
}

/** 生日祝福（ACT202620）：开始 → 选人(生日祝福标签) → 发短信(生日关怀模板) → 结束 */
function isBirthdayBlessing(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (!item) return false;
  const id = item.id || item.activityId || '';
  const name = item.name || item.activityName || '';
  return id === 'ACT202620' || name === '生日祝福';
}

const FESTIVAL_SMS_A =
  '【重庆旅游云】中秋快乐！团圆月饼礼盒限时满减，精选中秋伴手礼打开小程序立即选购。拒收请回复 R';
const FESTIVAL_SMS_B =
  '【重庆旅游云】中秋佳节至，会员专享月饼券已到账，到店/小程序核销享优惠。详情见活动页。拒收请回复 R';

function festivalCare4DesignNodes() {
  /** 上下分支加大间距；开始(72)与选人(92)按中心对齐，避免连线倾斜 */
  const rowA = 40;
  const rowB = 440;
  const spineCenterY = (rowA + 46 + rowB + 46) / 2;
  const startY = spineCenterY - 36;
  const pickY = spineCenterY - 46;
  /** 多触达用触达名称分桶（无「链路」节点）；选人右锚可一对多连两支 */
  const xSample = 440;
  const xSms = 620;
  const xWait = 800;
  const xBuy = 980;
  const xCoupon = 1160;
  const aid = 'ACT202603';
  const reachA = buildReachId(aid, 'n4a');
  const reachB = buildReachId(aid, 'n4b');
  const reachCouponA = buildReachId(aid, 'n7a');
  const reachCouponB = buildReachId(aid, 'n7b');
  return [
    { id: 'n1', name: '开始', type: '开始', config: '即时执行', x: 80, y: startY },
    {
      id: 'n2',
      name: '选人',
      type: '人群',
      config: '人群标签：中秋意向',
      meta: {
        audienceSource: 'tag',
        tagKeys: '行为类::中秋意向',
        tagKey: '行为类::中秋意向',
        tagGroup: '行为类',
        tagName: '人群标签：中秋意向',
        audienceCenters: '长寿工惠,山城工惠',
      },
      x: 260,
      y: pickY,
    },
    // 分支1 · 60% · 触达「礼遇长短信」
    {
      id: 'n3a',
      name: '随机抽取',
      type: '处理',
      config: '按比例抽取 60%',
      meta: { sampleMode: 'ratio', sampleRatio: '60' },
      x: xSample,
      y: rowA,
    },
    {
      id: 'n4a',
      name: '发短信',
      type: '触达',
      config: FESTIVAL_SMS_A,
      meta: {
        reachName: '礼遇长短信',
        reachId: reachA,
        baseBatchKey: reachA,
        smsChannel: 'normal',
        smsTemplateKey: 'A',
        smsContent: FESTIVAL_SMS_A,
        smsMaxSend: '2',
      },
      x: xSms,
      y: rowA,
    },
    {
      id: 'n5a',
      name: '等待',
      type: '等待',
      config: '等待 3 天',
      meta: { waitAmount: '3', waitUnit: 'day' },
      x: xWait,
      y: rowA,
    },
    {
      id: 'n6a',
      name: '是否购买',
      type: '判断',
      config: '已购买 / 未购买',
      meta: { purchaseScope: 'any' },
      x: xBuy,
      y: rowA,
    },
    {
      id: 'n7a',
      name: '小程序发券',
      type: '触达',
      config: '发券·中秋满减券 ×1',
      meta: {
        reachName: '礼遇发券',
        reachId: reachCouponA,
        baseBatchKey: reachCouponA,
        couponId: '2104816892049805314',
        couponIds: '2104816892049805314',
        couponName: '中秋满减券',
        couponNames: '中秋满减券',
        couponCount: '1',
      },
      x: xCoupon,
      y: rowA,
    },
    { id: 'n8a', name: '结束', type: '结束', config: '完成', x: xCoupon, y: rowA + 160 },
    // 分支2 · 40% · 触达「简讯短短信」
    {
      id: 'n3b',
      name: '随机抽取',
      type: '处理',
      config: '按比例抽取 40%',
      meta: { sampleMode: 'ratio', sampleRatio: '40' },
      x: xSample,
      y: rowB,
    },
    {
      id: 'n4b',
      name: '发短信',
      type: '触达',
      config: FESTIVAL_SMS_B,
      meta: {
        reachName: '简讯短短信',
        reachId: reachB,
        baseBatchKey: reachB,
        smsChannel: 'normal',
        smsTemplateKey: 'B',
        smsContent: FESTIVAL_SMS_B,
        smsMaxSend: '2',
      },
      x: xSms,
      y: rowB,
    },
    {
      id: 'n5b',
      name: '等待',
      type: '等待',
      config: '等待 3 天',
      meta: { waitAmount: '3', waitUnit: 'day' },
      x: xWait,
      y: rowB,
    },
    {
      id: 'n6b',
      name: '是否购买',
      type: '判断',
      config: '已购买 / 未购买',
      meta: { purchaseScope: 'any' },
      x: xBuy,
      y: rowB,
    },
    {
      id: 'n7b',
      name: '小程序发券',
      type: '触达',
      config: '发券·中秋满减券 ×1',
      meta: {
        reachName: '简讯发券',
        reachId: reachCouponB,
        baseBatchKey: reachCouponB,
        couponId: '2104816892049805314',
        couponIds: '2104816892049805314',
        couponName: '中秋满减券',
        couponNames: '中秋满减券',
        couponCount: '1',
      },
      x: xCoupon,
      y: rowB,
    },
    { id: 'n8b', name: '结束', type: '结束', config: '完成', x: xCoupon, y: rowB + 160 },
  ];
}

function festivalCare4DesignEdges() {
  const link = (
    from: string,
    to: string,
    extra?: { label?: string; sourceSide?: string; targetSide?: string },
  ) => ({
    id: `e_${from}_${to}${extra?.label ? `_${extra.label}` : ''}`,
    source: from,
    target: to,
    sourceSide: extra?.sourceSide || 'right',
    targetSide: extra?.targetSide || 'left',
    ...(extra?.label ? { label: extra.label } : {}),
  });
  return [
    /** 开始→选人：同中心水平连线 */
    link('n1', 'n2', { sourceSide: 'right', targetSide: 'left' }),
    /** 选人右锚一对多 → 两支随机抽取 */
    link('n2', 'n3a', { sourceSide: 'right', targetSide: 'left' }),
    link('n2', 'n3b', { sourceSide: 'right', targetSide: 'left' }),
    link('n3a', 'n4a'),
    link('n4a', 'n5a'),
    link('n5a', 'n6a'),
    link('n6a', 'n7a', { label: '未购买' }),
    link('n6a', 'n8a', { label: '已购买', sourceSide: 'bottom', targetSide: 'top' }),
    link('n7a', 'n8a', { sourceSide: 'bottom', targetSide: 'top' }),
    link('n3b', 'n4b'),
    link('n4b', 'n5b'),
    link('n5b', 'n6b'),
    link('n6b', 'n7b', { label: '未购买' }),
    link('n6b', 'n8b', { label: '已购买', sourceSide: 'bottom', targetSide: 'top' }),
    link('n7b', 'n8b', { sourceSide: 'bottom', targetSide: 'top' }),
  ];
}

function silentWake8DesignNodes() {
  const aid = 'ACT202607';
  const smsReach = buildReachId(aid, 'n3');
  const couponReach = buildReachId(aid, 'n4');
  return [
    { id: 'n1', name: '开始', type: '开始', config: '活动触发' },
    { id: 'n2', name: '选人', type: '人群', config: '目标人群包 / 人群标签' },
    {
      id: 'n3',
      name: '发短信',
      type: '触达',
      config: '沉默唤醒短信',
      meta: {
        reachName: '沉默唤醒短信',
        reachId: smsReach,
        baseBatchKey: smsReach,
        smsMaxSend: '2',
      },
    },
    {
      id: 'n4',
      name: '发优惠券',
      type: '触达',
      config: '唤醒满减券',
      meta: {
        reachName: '唤醒满减券',
        reachId: couponReach,
        baseBatchKey: couponReach,
      },
    },
    { id: 'n5', name: '结束', type: '结束', config: '完成' },
  ];
}

function birthdayBlessingDesignNodes() {
  const sms = resolveSmsLibraryEntry('C');
  const smsContent =
    sms?.content ||
    '【重庆旅游云】生日快乐！专属生日礼遇已到账，酒店连住立减券限本月使用，详情见小程序「我的卡券」。拒收请回复 R';
  return [
    {
      id: 'n1',
      name: '开始',
      type: '开始',
      config: '周期性 · 每1天 · 10:00',
      meta: {
        execMode: 'periodic',
        periodType: 'day',
        dayEvery: '1',
        periodExecAt: '10:00',
        rangeStart: '2026-09-01 00:00:00',
        rangeEnd: '2026-12-31 23:59:59',
      },
      x: 80,
      y: 160,
    },
    {
      id: 'n2',
      name: '选人',
      type: '人群',
      config: '人群标签：生日祝福',
      meta: {
        audienceSource: 'tag',
        tagKeys: '关怀类::生日祝福',
        tagKey: '关怀类::生日祝福',
        tagGroup: '关怀类',
        tagName: '人群标签：生日祝福',
        audienceCenters: '长寿工惠,山城工惠',
      },
      x: 280,
      y: 150,
    },
    {
      id: 'n3',
      name: '发短信',
      type: '触达',
      config: smsContent,
      meta: {
        smsChannel: 'normal',
        smsTemplateKey: 'C',
        smsContent,
      },
      x: 500,
      y: 150,
    },
    {
      id: 'n4',
      name: '结束',
      type: '结束',
      config: '完成',
      x: 720,
      y: 150,
    },
  ];
}

function birthdayBlessingDesignEdges() {
  return [
    { id: 'e-bb-1', source: 'n1', target: 'n2', sourceSide: 'right', targetSide: 'left' },
    { id: 'e-bb-2', source: 'n2', target: 'n3', sourceSide: 'right', targetSide: 'left' },
    { id: 'e-bb-3', source: 'n3', target: 'n4', sourceSide: 'right', targetSide: 'left' },
  ];
}

function resolveDesignNodes(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (isFestivalCare4(item)) return festivalCare4DesignNodes();
  if (isSilentWake8(item)) return silentWake8DesignNodes();
  if (isBirthdayBlessing(item)) return birthdayBlessingDesignNodes();
  return defaultDesignNodes();
}

function resolveDesignEdges(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (isFestivalCare4(item)) return festivalCare4DesignEdges();
  if (isBirthdayBlessing(item)) return birthdayBlessingDesignEdges();
  return null;
}

function festivalCare4BranchMetrics(entered: number, ratio: number, smsOkRate: number, convertRate: number) {
  const branchEntered = Math.floor(entered * ratio);
  const smsOk = Math.floor(branchEntered * smsOkRate);
  const smsFail = branchEntered - smsOk;
  const convertSuccess = Math.floor(smsOk * convertRate);
  const convertFail = smsOk - convertSuccess;
  const couponOk = Math.floor(convertFail * 0.92);
  return {
    entered: branchEntered,
    smsOk,
    smsFail,
    convertSuccess,
    convertFail,
    couponOk,
    couponFail: convertFail - couponOk,
  };
}

function festivalCare4ReportNodes(input?: {
  entered?: number;
  reachSuccess?: number;
  reachFail?: number;
  benefitIssued?: number;
}) {
  const entered = input?.entered ?? 12840;
  const a = festivalCare4BranchMetrics(entered, 0.6, 0.94, 0.28);
  const b = festivalCare4BranchMetrics(entered, 0.4, 0.93, 0.26);
  const smsOk = a.smsOk + b.smsOk;
  const convertSuccess = a.convertSuccess + b.convertSuccess;
  const convertFail = a.convertFail + b.convertFail;
  const couponOk = a.couponOk + b.couponOk;
  return [
    { id: '1', nodeName: '开始', nodeType: '开始', entered: 0, success: 0, failed: 0, duration: '-' },
    { id: '2', nodeName: '选人', nodeType: '人群', entered, success: entered, failed: 0, duration: '30s' },
    {
      id: '3',
      nodeName: '随机抽取',
      nodeType: '处理',
      entered,
      success: entered,
      failed: 0,
      duration: '20s',
    },
    {
      id: '4',
      nodeName: '发短信',
      nodeType: '触达',
      entered,
      success: smsOk,
      failed: a.smsFail + b.smsFail,
      duration: '2m',
    },
    {
      id: '5',
      nodeName: '是否购买',
      nodeType: '判断',
      entered: smsOk,
      success: convertSuccess,
      failed: convertFail,
      duration: '3d',
    },
    {
      id: '6',
      nodeName: '小程序发券',
      nodeType: '触达',
      entered: convertFail,
      success: couponOk,
      failed: convertFail - couponOk,
      duration: '1m',
    },
    {
      id: '7',
      nodeName: '结束',
      nodeType: '结束',
      entered: convertSuccess + couponOk,
      success: convertSuccess + couponOk,
      failed: 0,
      duration: '1s',
    },
  ];
}

function festivalCare4ReachBucketNodes(
  reachId: string,
  reachName: string,
  m: ReturnType<typeof festivalCare4BranchMetrics>,
) {
  return [
    {
      id: `${reachId}_sample`,
      nodeName: '随机抽取',
      nodeType: '处理',
      entered: m.entered,
      success: m.entered,
      failed: 0,
      duration: '20s',
    },
    {
      id: `${reachId}_sms`,
      nodeName: '发短信',
      nodeType: '触达',
      entered: m.entered,
      success: m.smsOk,
      failed: m.smsFail,
      duration: '2m',
    },
    {
      id: `${reachId}_buy`,
      nodeName: '是否购买',
      nodeType: '判断',
      entered: m.smsOk,
      success: m.convertSuccess,
      failed: m.convertFail,
      duration: '3d',
    },
    {
      id: `${reachId}_coupon`,
      nodeName: '小程序发券',
      nodeType: '触达',
      entered: m.convertFail,
      success: m.couponOk,
      failed: m.couponFail,
      duration: '1m',
    },
    {
      id: `${reachId}_end`,
      nodeName: '结束',
      nodeType: '结束',
      entered: m.convertSuccess + m.couponOk,
      success: m.convertSuccess + m.couponOk,
      failed: 0,
      duration: '1s',
    },
  ];
}

/**
 * 执行结果固定监测（与画布节点解耦，口径对齐打标规则）：
 * - 触发成功/失败：触达方式是否发送成功（短信 / 小程序发券 / 加积分）
 * - 访问：短信链接是否点击（对齐专题「访问」）
 * - 参与：点击后页面有交互（对齐专题「是否参与」）
 * - 下单：活动时段内是否有订单（对齐订单维）
 */
function fixedMonitorSummary(input: {
  entered: number;
  triggerSuccess: number;
  triggerFail: number;
  benefitIssued?: number;
}) {
  const { entered, triggerSuccess, triggerFail, benefitIssued = 0 } = input;
  const visitUsers = Math.floor(triggerSuccess * 0.42);
  const participateUsers = Math.floor(visitUsers * 0.55);
  const orderUsers = Math.floor(triggerSuccess * 0.18);
  return {
    entered,
    /** 触发成功（渠道发送成功） */
    reachSuccess: triggerSuccess,
    reachFail: triggerFail,
    visitUsers,
    participateUsers,
    orderUsers,
    benefitIssued,
    hasConvert: false,
  };
}

/** 节日关怀：按触达名称/触达 ID 分桶的执行结果（无多触达则报告可不返回） */
function festivalCare4ReachBuckets(entered = 12840) {
  const a = festivalCare4BranchMetrics(entered, 0.6, 0.94, 0.28);
  const b = festivalCare4BranchMetrics(entered, 0.4, 0.93, 0.26);
  const pathSummary = (m: ReturnType<typeof festivalCare4BranchMetrics>) =>
    fixedMonitorSummary({
      entered: m.entered,
      triggerSuccess: m.smsOk,
      triggerFail: m.smsFail,
      benefitIssued: m.couponOk,
    });
  const aid = 'ACT202603';
  const idA = buildReachId(aid, 'n4a');
  const idB = buildReachId(aid, 'n4b');
  return [
    {
      id: idA,
      name: '礼遇长短信',
      summary: pathSummary(a),
      nodes: festivalCare4ReachBucketNodes(idA, '礼遇长短信', a),
    },
    {
      id: idB,
      name: '简讯短短信',
      summary: pathSummary(b),
      nodes: festivalCare4ReachBucketNodes(idB, '简讯短短信', b),
    },
  ];
}

/** 节日关怀：固定监测汇总（不与「是否购买」等节点挂钩） */
function festivalCare4ReportSummary(entered = 12840) {
  const a = festivalCare4BranchMetrics(entered, 0.6, 0.94, 0.28);
  const b = festivalCare4BranchMetrics(entered, 0.4, 0.93, 0.26);
  return fixedMonitorSummary({
    entered,
    triggerSuccess: a.smsOk + b.smsOk,
    triggerFail: a.smsFail + b.smsFail,
    benefitIssued: a.couponOk + b.couponOk,
  });
}

function silentWake8ReportNodes(input?: {
  entered?: number;
  reachSuccess?: number;
  reachFail?: number;
  benefitIssued?: number;
}) {
  /** 串行：选人 → 短信 → 发券 → 结束；仅成功下流 */
  const entered = input?.entered ?? 9600;
  const smsSuccess = Math.floor(entered * 0.9);
  const smsFail = entered - smsSuccess;
  const couponIn = smsSuccess;
  const couponSuccess = Math.min(couponIn, Math.floor(couponIn * 0.92));
  const couponFail = couponIn - couponSuccess;
  return [
    {
      id: '1',
      nodeName: '开始',
      nodeType: '开始',
      entered: 0,
      success: 0,
      failed: 0,
      duration: '-',
    },
    {
      id: '2',
      nodeName: '选人',
      nodeType: '人群',
      entered,
      success: entered,
      failed: 0,
      duration: '30s',
    },
    {
      id: '3',
      nodeName: '发短信',
      nodeType: '触达',
      entered,
      success: smsSuccess,
      failed: smsFail,
      duration: '2m',
    },
    {
      id: '4',
      nodeName: '发优惠券',
      nodeType: '触达',
      entered: couponIn,
      success: couponSuccess,
      failed: couponFail,
      duration: '1m',
    },
    {
      id: '5',
      nodeName: '结束',
      nodeType: '结束',
      entered: couponSuccess,
      success: couponSuccess,
      failed: 0,
      duration: '1s',
    },
  ];
}

function silentWake8ReportSummary(entered = 9600) {
  const nodes = silentWake8ReportNodes({ entered });
  const sms = nodes.find((n) => n.nodeName === '发短信');
  const coupon = nodes.find((n) => n.nodeName === '发优惠券');
  return fixedMonitorSummary({
    entered,
    triggerSuccess: sms?.success ?? 0,
    triggerFail: sms?.failed ?? 0,
    benefitIssued: coupon?.success ?? 0,
  });
}

function birthdayBlessingReportNodes(input?: { entered?: number }) {
  const entered = input?.entered ?? 2800;
  const smsOk = Math.floor(entered * 0.95);
  return [
    { id: '1', nodeName: '开始', nodeType: '开始', entered: 0, success: 0, failed: 0, duration: '-' },
    { id: '2', nodeName: '选人', nodeType: '人群', entered, success: entered, failed: 0, duration: '20s' },
    {
      id: '3',
      nodeName: '发短信',
      nodeType: '触达',
      entered,
      success: smsOk,
      failed: entered - smsOk,
      duration: '1m',
    },
    {
      id: '4',
      nodeName: '结束',
      nodeType: '结束',
      entered: smsOk,
      success: smsOk,
      failed: 0,
      duration: '1s',
    },
  ];
}

function birthdayBlessingReportSummary(entered = 2800) {
  const nodes = birthdayBlessingReportNodes({ entered });
  const sms = nodes.find((n) => n.nodeName === '发短信');
  return fixedMonitorSummary({
    entered,
    triggerSuccess: sms?.success ?? 0,
    triggerFail: sms?.failed ?? 0,
    benefitIssued: 0,
  });
}

function resolveReportNodes(
  item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null,
  input?: {
    entered?: number;
    reachSuccess?: number;
    reachFail?: number;
    benefitIssued?: number;
  },
) {
  if (isFestivalCare4(item)) return festivalCare4ReportNodes(input);
  if (isSilentWake8(item)) return silentWake8ReportNodes(input);
  if (isBirthdayBlessing(item)) return birthdayBlessingReportNodes(input);
  if (input?.entered != null) {
    const entered = input.entered;
    const reachSuccess = input.reachSuccess ?? Math.floor(entered * 0.8);
    const reachFail = input.reachFail ?? Math.floor(entered * 0.03);
    return [
      {
        id: '1',
        nodeName: '开始',
        nodeType: '开始',
        entered: 0,
        success: 0,
        failed: 0,
        duration: '-',
      },
      {
        id: '2',
        nodeName: '人群圈选',
        nodeType: '人群',
        entered,
        success: entered,
        failed: 0,
        duration: '45s',
      },
      {
        id: '3',
        nodeName: '小程序站内信',
        nodeType: '触达',
        entered,
        success: reachSuccess,
        failed: reachFail,
        duration: '2m',
      },
      {
        id: '4',
        nodeName: '结束',
        nodeType: '结束',
        entered: reachSuccess,
        success: reachSuccess,
        failed: 0,
        duration: '1s',
      },
    ];
  }
  return defaultReportNodes();
}

function defaultDesignNodes() {
  return [
    { id: 'n1', name: '开始', type: '开始', config: '活动触发' },
    {
      id: 'n2',
      name: '选人',
      type: '人群',
      config: '目标人群 · 高价值客户',
    },
    { id: 'n3', name: '发短信', type: '触达', config: '召回短信模板 A' },
    { id: 'n4', name: '等待', type: '等待', config: '等待 3 天' },
    { id: 'n5', name: '是否购买', type: '判断', config: '已购买 / 未购买' },
    { id: 'n6', name: '小程序发券', type: '触达', config: '酒店满减券' },
    { id: 'n7', name: '结束', type: '结束', config: '完成' },
  ];
}

/** 新建「空白活动」初始画布：仅「开始」，其余由用户自行配置 */
function blankDesignNodes(): DesignNode[] {
  return [{ id: 'n1', name: '开始', type: '开始', config: '活动触发', x: 120, y: 160 }];
}

function blankDesignEdges(): DesignEdge[] {
  return [];
}

function resolveTemplateDesign(templateId?: string): { nodes: DesignNode[]; edges?: DesignEdge[] } {
  const tid = String(templateId || 'blank').trim();
  if (!tid || tid === 'blank') {
    return { nodes: blankDesignNodes(), edges: blankDesignEdges() };
  }
  const tpl = localTemplates.find((t) => t.id === tid);
  if (tpl && (tpl.id === 'TPL_BIRTHDAY' || tpl.name === '生日祝福')) {
    return { nodes: birthdayBlessingDesignNodes(), edges: birthdayBlessingDesignEdges() };
  }
  // 其它本地模板：通用四节点骨架
  return {
    nodes: [
      { id: 'n1', name: '开始', type: '开始', config: '活动触发', x: 120, y: 160 },
      { id: 'n2', name: '选人', type: '人群', config: '请选择目标人群', x: 320, y: 160 },
      { id: 'n3', name: '发短信', type: '触达', config: '请配置短信', x: 520, y: 160 },
      { id: 'n4', name: '结束', type: '结束', config: '完成', x: 720, y: 160 },
    ],
    edges: [
      { id: 'e1', source: 'n1', target: 'n2', sourceSide: 'right', targetSide: 'left' },
      { id: 'e2', source: 'n2', target: 'n3', sourceSide: 'right', targetSide: 'left' },
      { id: 'e3', source: 'n3', target: 'n4', sourceSide: 'right', targetSide: 'left' },
    ],
  };
}

function defaultReportNodes() {
  return [
    { id: '1', nodeName: '开始', nodeType: '开始', entered: 0, success: 0, failed: 0, duration: '-' },
    { id: '2', nodeName: '人群圈选', nodeType: '人群', entered: 12840, success: 12840, failed: 0, duration: '45s' },
    { id: '3', nodeName: '行为触发', nodeType: '行为', entered: 4200, success: 4180, failed: 20, duration: '实时' },
    { id: '4', nodeName: '小程序站内信', nodeType: '触达', entered: 4180, success: 3900, failed: 280, duration: '2m' },
    { id: '5', nodeName: '发券', nodeType: '优惠', entered: 860, success: 860, failed: 0, duration: '30s' },
    { id: '6', nodeName: '结束', nodeType: '结束', entered: 12600, success: 12600, failed: 0, duration: '1s' },
  ];
}

let activities: ActivityRow[] = Array.from({ length: 16 }).map((_, i) => {
  const status = ACTIVITY_STATUSES[i % ACTIVITY_STATUSES.length];
  const creator = APPROVER_POOL[i % 3];
  const approver = APPROVER_POOL[(i + 1) % 3];
  const createdAt = `2026-0${(i % 6) + 1}-${String(10 + (i % 15)).padStart(2, '0')} 10:00:00`;
  const executed =
    status === '进行中' || status === '已暂停' || status === '已结束'
      ? `2026-0${(i % 6) + 1}-${String(12 + (i % 10)).padStart(2, '0')} ${String(9 + (i % 8)).padStart(2, '0')}:30:00`
      : undefined;
  return {
    id: `ACT${202600 + i}`,
    name: ['乐和乐都亲子年卡召回', '国企优品会员日促销', '沉默大会员唤醒', '中秋团圆礼遇触达', '高价值客户专属礼'][i % 5],
    status,
    catalog: ['文旅营销', '业务目录', '未分类'][i % 3],
    creator,
    createdAt,
    executedAt: executed,
    periodic: i % 4 === 0,
    mine: creator === 'demo',
    approver: status === '待审批' && i % 7 === 1 ? 'demo' : approver,
    canEdit: ['草稿', '已驳回', '已通过'].includes(status),
    canDelete: !['进行中', '已暂停'].includes(status),
    pinned: i === 0,
    centers: seedCenters(i),
  };
});

(() => {
  /** 演示：至少一条待我（demo）审批；另保留一条非 demo 审批人，便于对比可见性 */
  const pendings = activities.filter((a) => a.status === '待审批');
  if (pendings[0]) pendings[0].approver = 'demo';
  if (pendings[1]) pendings[1].approver = 'WangSiyi';
  const draft = activities.find((a) => a.status === '草稿');
  if (draft) {
    draft.approver = 'WangSiyi';
    draft.creator = 'demo';
    draft.mine = true;
  }
  const approved = activities.find((a) => a.status === '已通过');
  if (approved) {
    approved.approver = 'WangSiyi';
    approved.creator = 'demo';
    approved.mine = true;
  }
  const paused = activities.find((a) => a.status === '已暂停');
  if (paused) {
    paused.canEdit = false;
    paused.canDelete = false;
  }
  const silentWake8 = activities.find((a) => a.id === 'ACT202607' || a.name === '沉默大会员唤醒');
  if (silentWake8) {
    silentWake8.status = '已结束';
    silentWake8.canEdit = false;
    silentWake8.canDelete = true;
  }
  /** 置顶活动：同中秋画布内容，仅改名，不改状态 */
  const pinnedAct = activities.find((a) => a.pinned) || activities.find((a) => a.id === 'ACT202600');
  if (pinnedAct) {
    pinnedAct.name = '中秋团圆礼遇触达-1';
  }
  /** 生日祝福：进行中 + 周期 */
  if (!activities.some((a) => a.id === 'ACT202620' || a.name === '生日祝福')) {
    activities.unshift({
      id: 'ACT202620',
      name: '生日祝福',
      status: '进行中',
      catalog: '文旅营销',
      creator: 'customer',
      createdAt: '2026-09-20 09:30:00',
      executedAt: '2026-09-20 10:00:00',
      periodic: true,
      mine: false,
      approver: 'demo',
      canEdit: false,
      canDelete: false,
      pinned: false,
      centers: seedCenters(2),
    });
  }
  /** 已结束活动必须有执行时间 */
  activities.forEach((a) => {
    if (a.status === '已结束' && !a.executedAt) {
      a.executedAt = a.createdAt?.replace('10:00:00', '09:30:00') || '2026-07-08 10:00:00';
    }
  });
})();

/** 首页「营销活动」与列表同源 */
export function getActivitySourceForAnalytics() {
  return activities.map((a) => ({
    id: a.id,
    name: a.name,
    status: a.status,
    centers: a.centers,
    executedAt: a.executedAt,
    createdAt: a.createdAt,
    pinned: a.pinned,
  }));
}

function findActivityRow(id: string) {
  return activities.find((a) => a.id === id);
}

function patchActivityRow(id: string, patch: Partial<ActivityRow>) {
  const idx = activities.findIndex((a) => a.id === id);
  if (idx < 0) return null;
  activities[idx] = { ...activities[idx], ...patch };
  return activities[idx];
}

/** 画布实时保存：节点坐标 / 连线锚点随编辑写入，关闭再打开保持原样 */
const LS_ACTIVITY_CANVAS = 'dm_activity_canvas_v1';
const LS_TEMPLATE_CANVAS = 'dm_template_canvas_v1';

type CanvasSnap = { nodes: DesignNode[]; edges: DesignEdge[] };

function readCanvasMap(key: string): Record<string, CanvasSnap> {
  return loadPersistedJson<Record<string, CanvasSnap>>(key, {});
}

function writeCanvasSnap(key: string, id: string, snap: CanvasSnap) {
  const map = readCanvasMap(key);
  map[id] = snap;
  savePersistedJson(key, map);
}

function hydrateCanvasesFromStorage() {
  const actMap = readCanvasMap(LS_ACTIVITY_CANVAS);
  Object.entries(actMap).forEach(([aid, snap]) => {
    if (!snap?.nodes?.length) return;
    const row = findActivityRow(aid);
    if (row) {
      row.nodes = snap.nodes;
      row.edges = snap.edges || [];
    }
  });
  const tplMap = readCanvasMap(LS_TEMPLATE_CANVAS);
  Object.entries(tplMap).forEach(([tid, snap]) => {
    if (!snap?.nodes?.length) return;
    const row = localTemplates.find((t) => t.id === tid) as any;
    if (row) {
      row.nodes = snap.nodes;
      row.edges = snap.edges || [];
    }
  });
}

function canEditActivityCanvas(status?: string) {
  return !['待审批', '进行中', '已暂停', '已结束'].includes(String(status || ''));
}

function isExecutedActivityStatus(status: string) {
  return ['进行中', '已暂停', '已结束'].includes(status);
}

let localTemplates: Array<Record<string, any>> = [
  {
    id: 'TPL_BIRTHDAY',
    name: '生日祝福',
    catalog: '文旅营销',
    target: '全渠道会员',
    category: '关怀',
    creator: 'customer',
    createdAt: '2026-09-20 09:00:00',
    updatedAt: '2026-09-22 11:00:00',
    mine: true,
    periodic: true,
    centers: seedCenters(2),
  },
  ...Array.from({ length: 10 }).map((_, i) => ({
    id: `TPL${100 + i}`,
    name: ['亲子乐园欢迎流程', '游轮复购激励', '会员生日关怀', '沉默会员召回'][i % 4],
    catalog: ['文旅营销', '业务目录', '未分类'][i % 3],
    target: ['全渠道会员', '店铺会员', '潜客'][i % 3],
    category: ['召回', '促活', '关怀'][i % 3],
    creator: ['demo', 'WangSiyi'][i % 2],
    createdAt: `2026-0${(i % 5) + 1}-15 14:00:00`,
    updatedAt: `2026-0${(i % 5) + 1}-${String(16 + (i % 10)).padStart(2, '0')} 10:00:00`,
    mine: i % 2 === 0,
    periodic: i % 3 === 0,
    centers: seedCenters(i),
  })),
];

hydrateCanvasesFromStorage();

const activityExecRecords = Array.from({ length: 20 }).map((_, i) => {
  const status = ['待执行', '执行中', '成功', '失败', '部分成功'][i % 5];
  const targetCount = 8000 + i * 137;
  const reachSuccess = status === '待执行' ? 0 : Math.floor(targetCount * (0.7 + (i % 5) * 0.04));
  const reachFail = status === '待执行' ? 0 : Math.floor(targetCount * (0.02 + (i % 4) * 0.01));
  const day = String(20 - (i % 15)).padStart(2, '0');
  const hour = String(8 + (i % 10)).padStart(2, '0');
  return {
    id: `AER${i + 1}`,
    activityId: `ACT${202600 + (i % 8)}`,
    activityName: ['乐和乐都亲子年卡召回', '国企优品会员日促销', '沉默大会员唤醒', '中秋团圆礼遇触达'][i % 4],
    periodic: i % 3 === 0,
    status,
    startAt: status === '待执行' ? '' : `2026-07-${day} ${hour}:05:00`,
    endAt: ['待执行', '执行中'].includes(status) ? '' : `2026-07-${day} ${hour}:40:00`,
    targetCount,
    reachSuccess,
    reachFail,
    centers: seedCenters(i),
  };
});

type RouteContext = {
  params: Record<string, any>;
  pathParams: Record<string, string>;
  data?: any;
};

type RouteDef = {
  method: string;
  path: string;
  handler: (ctx: RouteContext) => any;
};

function parseUrl(url?: string): { pathname: string; query: Record<string, string> } {
  if (!url) {
    return { pathname: '', query: {} };
  }

  let pathname = url;
  const query: Record<string, string> = {};

  if (url.startsWith('http://') || url.startsWith('https://')) {
    try {
      const parsed = new URL(url);
      pathname = parsed.pathname;
      parsed.searchParams.forEach((value, key) => {
        query[key] = value;
      });
      return { pathname, query };
    } catch {
      /* fall through */
    }
  }

  const qIndex = url.indexOf('?');
  if (qIndex >= 0) {
    pathname = url.slice(0, qIndex);
    const search = url.slice(qIndex + 1);
    new URLSearchParams(search).forEach((value, key) => {
      query[key] = value;
    });
  }

  return { pathname, query };
}

function matchPath(pathname: string, template: string): Record<string, string> | null {
  const normalize = (p: string) => p.replace(/\/+$/, '').split('/').filter(Boolean);
  const pathSegs = normalize(pathname);
  const tplSegs = normalize(template);

  if (pathSegs.length !== tplSegs.length) {
    return null;
  }

  const pathParams: Record<string, string> = {};
  for (let i = 0; i < tplSegs.length; i += 1) {
    const tpl = tplSegs[i];
    const seg = pathSegs[i];
    if (tpl.startsWith(':')) {
      pathParams[tpl.slice(1)] = decodeURIComponent(seg);
    } else if (tpl !== seg) {
      return null;
    }
  }
  return pathParams;
}

const routes: RouteDef[] = [
  {
    method: 'GET',
    path: '/api/analytics/overview',
    handler: ({ params }) => ({
      success: true,
      data: buildAnalyticsOverview(
        String(params.centers || ''),
        String(params.salesRange || params.range || 'month'),
        String(params.topRange || params.range || 'week'),
        String(params.assetRange || 'month'),
        String(params.memberCenters || params.centers || ''),
        getActivitySourceForAnalytics(),
      ),
    }),
  },
  {
    method: 'GET',
    path: '/api/analytics/sms-send-tasks',
    handler: ({ params }) => listSmsSendTasks(params),
  },
  {
    method: 'GET',
    path: '/api/tag-center/campaigns',
    handler: ({ params }) => pageSlice(topicCampaigns, params.current, params.pageSize),
  },
  {
    method: 'GET',
    path: '/api/customer-asset/customers',
    handler: ({ params }) => {
      const {
        current = 1,
        pageSize = 20,
        customerId,
        phone,
        name,
        tagKey,
        tagKeys,
        oneId,
        center,
        userType,
        gender,
        ageMin,
        ageMax,
        regionPath,
      } = params;
      let list = customers.map((c, idx) => {
        const storeTags = memberTagStore[c.id] || [];
        const tagGroups: Record<string, string[]> = {};
        storeTags.forEach((t) => {
          tagGroups[t.group] = tagGroups[t.group] || [];
          if (!tagGroups[t.group].includes(t.tag)) tagGroups[t.group].push(t.tag);
        });
        return {
          ...c,
          oneId: (c as any).oneId || mockOneId(idx + 1),
          centers: (c as any).centers?.length ? (c as any).centers : seedCenters(idx),
          tagInstances: storeTags,
          tags: Object.keys(tagGroups).map((group) => ({ group, tags: tagGroups[group] })),
        };
      });
      if (customerId) {
        list = list.filter(
          (x) =>
            x.customerId.includes(String(customerId)) ||
            x.customerIdMasked.includes(String(customerId)),
        );
      }
      if (phone) {
        list = list.filter(
          (x) => x.phone.includes(String(phone)) || x.phoneMasked.includes(String(phone)),
        );
      }
      if (name) {
        list = list.filter((x) => (x.name || '').includes(String(name)));
      }
      if (oneId) {
        list = list.filter((x) => String((x as any).oneId || '').includes(String(oneId)));
      }
      if (center) {
        list = list.filter((x) => ((x as any).centers || []).includes(String(center)));
      }
      if (userType && userType !== '不限') {
        list = list.filter((x) => String((x as any).userType || '') === String(userType));
      }
      if (gender && gender !== '不限') {
        list = list.filter((x) => String(x.gender || '未知') === String(gender));
      }
      if (ageMin !== undefined && ageMin !== '') {
        list = list.filter((x) => (x.age ?? -1) >= Number(ageMin));
      }
      if (ageMax !== undefined && ageMax !== '') {
        list = list.filter((x) => (x.age ?? 999) <= Number(ageMax));
      }
      if (regionPath) {
        const paths = String(regionPath)
          .split('|')
          .map((s) => s.trim())
          .filter(Boolean);
        if (paths.length) {
          list = list.filter((x) => {
            const full = [x.province, x.city, x.district].filter(Boolean).join('/');
            return paths.some((p) => full.startsWith(p) || p.split('/').every((seg, i) => [x.province, x.city, x.district][i] === seg));
          });
        }
      }
      const keyList = [
        ...(tagKey ? [String(tagKey)] : []),
        ...(tagKeys
          ? String(tagKeys)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : []),
      ];
      if (keyList.length) {
        list = list.filter((x) =>
          keyList.every((k) => {
            const [g, t] = k.split('::');
            return (x.tagInstances || []).some((ti) => ti.group === g && ti.tag === t);
          }),
        );
      }
      return pageSlice(list, current, pageSize);
    },
  },
  {
    method: 'GET',
    path: '/api/customer-asset/customers/:id',
    handler: ({ pathParams }) => {
      const idx = customers.findIndex((c) => c.id === pathParams.id);
      const item = (idx >= 0 ? customers[idx] : customers[0]) as any;
      const storeTags = memberTagStore[item.id] || [];
      return {
        success: true,
        data: {
          ...item,
          oneId: item.oneId || mockOneId(idx >= 0 ? idx + 1 : 1),
          centers: item.centers?.length ? item.centers : seedCenters(idx >= 0 ? idx : 0),
          tagInstances: storeTags,
          customerIdFull: item.customerId,
          customTags: [
            { group: '基础属性', tags: ['VIP001会员'] },
            { group: '消费类', tags: ['近90天订单金额大于等于500'] },
            { group: '行为类', tags: ['近7天有登录'] },
          ],
          platformMembers: [
            {
              platform: '重庆文旅集团大会员',
              level: 'VIP001',
              memberId: '7b9477fee9b5c6c66648cf7ac5f7514b',
            },
            {
              platform: '惠游重庆',
              level: 'VIP002',
              memberId: 'a1b2c3d4e5f6789012345678abcdef01',
            },
            {
              platform: '国企优品',
              level: 'VIP003',
              memberId: 'c9d8e7f6a5b432109876543210fedcba',
            },
          ],
          marketingEvents: [
            {
              activityId: 'ACT202603',
              activityName: '中秋团圆礼遇触达',
              crowdName: '重宾粽礼意向客群',
              channel: '小程序发券',
              result: '成功',
              executedAt: '2026-07-08 10:00:00',
            },
            {
              activityId: 'ACT202607',
              activityName: '沉默大会员唤醒',
              crowdName: '惠游重庆新客礼遇',
              channel: '发优惠券',
              result: '成功',
              executedAt: '2026-07-05 09:30:00',
            },
            {
              activityId: 'ACT202605',
              activityName: '乐和乐都亲子年卡召回',
              crowdName: '亲子乐园年卡意向客',
              channel: '短信',
              result: '成功',
              executedAt: '2026-06-28 14:00:00',
            },
            {
              activityId: 'ACT202604',
              activityName: '高价值客户专属礼',
              crowdName: '国企优品高价值客户',
              channel: '企微发消息（二期）',
              result: '成功',
              executedAt: '2026-06-20 11:00:00',
            },
          ],
          dynamics: [
            {
              id: 'd1',
              time: '2026-07-12 08:15:00',
              type: '登录',
              content: '登录惠游重庆小程序',
            },
            {
              id: 'd2',
              time: '2026-07-11 18:00:00',
              type: '评价',
              content: '对主订单号 2109588294996295682 评分 5 分：体验很好',
            },
            {
              id: 'd3',
              time: '2026-07-10 12:05:00',
              type: '积分',
              content: '下单获得积分 +198',
            },
            {
              id: 'd4',
              time: '2026-07-10 12:00:00',
              type: '优惠券',
              content: '核销优惠券「召回券」（主订单号 2109588294996295682）',
            },
            {
              id: 'd5',
              time: '2026-07-10 09:10:00',
              type: '订单',
              content: '购买「金刀峡景区大门票」×1，金额 198 元，平台：金刀峡；使用优惠券：召回券',
            },
            {
              id: 'd6',
              time: '2026-07-08 10:00:00',
              type: '优惠券',
              content: '领取优惠券「节日满减券」',
              activityId: 'ACT202603',
              activityName: '中秋团圆礼遇触达',
            },
            {
              id: 'd6b',
              time: '2026-07-05 09:30:00',
              type: '优惠券',
              content: '领取优惠券「唤醒满减券」',
              activityId: 'ACT202607',
              activityName: '沉默大会员唤醒',
            },
            {
              id: 'd7',
              time: '2026-07-03 16:20:00',
              type: '加购',
              content: '加购「乐和乐都双主题乐园年卡」',
            },
            {
              id: 'd8',
              time: '2026-07-02 11:05:00',
              type: '浏览',
              content: '浏览「金刀峡景区大门票」详情',
            },
            {
              id: 'd9',
              time: '2026-07-01 10:00:00',
              type: '优惠券',
              content: '领取优惠券「新人券」',
            },
            {
              id: 'd10',
              time: '2026-06-20 09:00:00',
              type: '等级',
              content: '会员等级 VIP001 → VIP002（惠游重庆）',
            },
            {
              id: 'd11',
              time: '2026-06-15 20:00:00',
              type: '优惠券',
              content: '优惠券「景区门票满减」已过期',
            },
            {
              id: 'd12',
              time: '2026-06-10 14:30:00',
              type: '积分',
              content: '积分兑换消耗 −500',
            },
          ],
          orders: [
            {
              orderNo: '2109588294996295682',
              platform: '金刀峡',
              productName: '金刀峡景区大门票',
              amount: 198,
              status: '已完成',
              time: '2026-07-10 09:10:00',
              couponName: '召回券',
              reviewScore: 5,
              reviewContent: '体验很好',
            },
            {
              orderNo: '2109588294996295683',
              platform: '乐和乐都',
              productName: '乐和乐都双主题乐园年卡',
              amount: 699,
              status: '已完成',
              time: '2026-06-15 15:40:00',
            },
            {
              orderNo: '2109588294996295684',
              platform: '国企优品',
              productName: '重宾粽礼寻香蒲',
              amount: 128,
              status: '已完成',
              time: '2026-05-20 11:20:00',
              couponName: '新人券',
              reviewScore: 4,
              reviewContent: '包装精美',
            },
          ],
        },
      };
    },
  },
  {
    method: 'GET',
    path: '/api/customer-asset/crowds',
    handler: ({ params }) => {
      resolveAllCrowds();
      const {
        current = 1,
        pageSize = 20,
        keyword,
        type,
        catalog,
        onlyMine,
        creator,
        center,
        createdAtRange,
        calcStatus,
        currentUser = 'demo',
      } = params;
      let list = [...crowds];
      if (keyword) {
        list = list.filter((x) => x.name.includes(String(keyword)) || x.id.includes(String(keyword)));
      }
      if (creator) {
        list = list.filter((x) => x.creator.includes(String(creator)));
      }
      if (type && type !== '不限') {
        list = list.filter((x) => x.type === type);
      }
      if (catalog && catalog !== '所有') {
        list = list.filter((x) => x.catalog === catalog);
      }
      if (center) {
        list = list.filter((x) => (x.centers || []).includes(String(center)));
      }
      if (calcStatus && calcStatus !== '不限') {
        list = list.filter((x) => (x.calcStatus || 'success') === String(calcStatus));
      }
      if (createdAtRange) {
        const range = String(createdAtRange).split(',');
        if (range.length === 2) {
          const [from, to] = range;
          list = list.filter((x) => {
            const d = (x.createdAt || '').slice(0, 10);
            return d >= from && d <= to;
          });
        }
      }
      if (onlyMine === 'true' || onlyMine === '1') {
        list = list.filter((x) => x.creator === String(currentUser));
      }
      list.sort((a, b) => {
        const ka = a.updatedAt || a.createdAt || '';
        const kb = b.updatedAt || b.createdAt || '';
        return String(kb).localeCompare(String(ka));
      });
      return pageSlice(list, current, pageSize);
    },
  },
  {
    method: 'POST',
    path: '/api/customer-asset/crowds/estimate',
    handler: ({ data }) => {
      const body = (data || {}) as Record<string, any>;
      const { includeTags, excludeTags } = parseCrowdTagSets(body);
      if (!includeTags.length) {
        return { success: false, errorMessage: '请至少选择一个包含条件标签' };
      }
      if (crowdTagsOverlap(includeTags, excludeTags)) {
        return { success: false, errorMessage: '同一标签不能同时出现在包含与排除条件中' };
      }
      return {
        success: true,
        data: {
          count: estimateCrowdSize(includeTags, excludeTags),
          asOf: new Date().toISOString().slice(0, 19).replace('T', ' '),
        },
      };
    },
  },
  {
    method: 'POST',
    path: '/api/customer-asset/crowds',
    handler: ({ data }) => {
      const body = (data || {}) as Record<string, any>;
      const name = String(body.name || '').trim();
      if (!name) return { success: false, errorMessage: '请填写人群名称' };
      if (crowds.some((c) => c.name === name)) {
        return { success: false, errorMessage: '人群名称已存在，请换一个名称' };
      }
      const { includeTags, excludeTags } = parseCrowdTagSets(body);
      if (!includeTags.length) {
        return { success: false, errorMessage: '请至少在包含条件中选择一个标签' };
      }
      if (crowdTagsOverlap(includeTags, excludeTags)) {
        return { success: false, errorMessage: '同一标签不能同时出现在包含与排除条件中' };
      }
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const calc = beginCalculating();
      const crowd = {
        id: String(240000 + (Date.now() % 10000)),
        name,
        description: String(body.description || '').trim() || undefined,
        count: 0,
        type: body.type || '条件人群',
        creator: 'demo',
        source: '标签圈选',
        createdAt: ts,
        updatedAt: ts,
        syncStatus: '未同步',
        catalog: '文旅人群',
        canDelete: false,
        canCopy: false,
        centers: Array.isArray(body.centers) ? body.centers.map(String) : seedCenters(crowds.length),
        conditions: {},
        tags: includeTags,
        excludeTags,
        ...calc,
      };
      crowds = [crowd, ...crowds];
      persistCrowds();
      appendAudit('demo', '创建', `创建目标人群「${name}」`);
      return { success: true, data: crowd };
    },
  },
  {
    method: 'PUT',
    path: '/api/customer-asset/crowds/:id',
    handler: ({ pathParams, data }) => {
      const idx = crowds.findIndex((c) => c.id === pathParams.id);
      if (idx < 0) return { success: false, errorMessage: '人群不存在' };
      if (crowds[idx].calcStatus === 'calculating') {
        return { success: false, errorMessage: '计算中不可编辑' };
      }
      const body = (data || {}) as Record<string, any>;
      const name = String(body.name || '').trim();
      if (!name) return { success: false, errorMessage: '请填写人群名称' };
      if (crowds.some((c) => c.id !== pathParams.id && c.name === name)) {
        return { success: false, errorMessage: '人群名称已存在，请换一个名称' };
      }
      const { includeTags, excludeTags } = parseCrowdTagSets(body);
      if (!includeTags.length) {
        return { success: false, errorMessage: '请至少在包含条件中选择一个标签' };
      }
      if (crowdTagsOverlap(includeTags, excludeTags)) {
        return { success: false, errorMessage: '同一标签不能同时出现在包含与排除条件中' };
      }
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const calc = body.startCalc !== false ? beginCalculating() : {};
      crowds[idx] = {
        ...crowds[idx],
        name,
        description: String(body.description || '').trim() || undefined,
        type: body.type || crowds[idx].type,
        centers: Array.isArray(body.centers)
          ? body.centers.map(String)
          : crowds[idx].centers,
        conditions: {},
        tags: includeTags,
        excludeTags,
        updatedAt: ts,
        canDelete: false,
        canCopy: false,
        count: body.startCalc !== false ? 0 : crowds[idx].count,
        ...calc,
      };
      persistCrowds();
      appendAudit('demo', '编辑', `编辑目标人群「${name}」`);
      return { success: true, data: crowds[idx] };
    },
  },
  {
    method: 'DELETE',
    path: '/api/customer-asset/crowds/:id',
    handler: ({ pathParams }) => {
      const hit = crowds.find((c) => c.id === pathParams.id);
      if (!hit) return { success: false, errorMessage: '人群不存在' };
      if (hit.calcStatus === 'calculating') {
        return { success: false, errorMessage: '计算中不可删除' };
      }
      crowds = crowds.filter((c) => c.id !== pathParams.id);
      persistCrowds();
      return { success: true };
    },
  },
  {
    method: 'POST',
    path: '/api/customer-asset/crowds/:id/recalculate',
    handler: ({ pathParams }) => {
      const idx = crowds.findIndex((c) => c.id === pathParams.id);
      if (idx < 0) return { success: false, errorMessage: '人群不存在' };
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      crowds[idx] = {
        ...crowds[idx],
        ...beginCalculating(),
        count: 0,
        canDelete: false,
        canCopy: false,
        updatedAt: ts,
      };
      persistCrowds();
      return { success: true, data: crowds[idx] };
    },
  },
  {
    method: 'GET',
    path: '/api/customer-asset/crowds/:id',
    handler: ({ pathParams }) => {
      const item = crowds.find((c) => c.id === pathParams.id) || crowds[0];
      const includeTags = item.tags?.length ? item.tags : defaultCrowdTags(item.name);
      const excludeTags = Array.isArray(item.excludeTags) ? item.excludeTags : [];
      const fmt = (list: any[], joiner: string) =>
        list
          .map((t: any) => t?.tag || t?.name || '')
          .filter(Boolean)
          .map((n: string) => `「${n}」`)
          .join(joiner);
      const includePart = includeTags.length
        ? `包含（或）：${fmt(includeTags, ' 或 ')}`
        : '';
      const excludePart = excludeTags.length
        ? `排除（或）：${fmt(excludeTags, ' 或 ')}`
        : '';
      const conditionsText =
        [includePart, excludePart].filter(Boolean).join('；') || '标签圈选（演示）';
      return {
        success: true,
        data: {
          ...item,
          description:
            item.description ||
            CROWD_DESC_BY_ID[item.id] ||
            CROWD_DESC_FALLBACKS[0],
          tags: includeTags,
          includeTags,
          excludeTags,
          conditionsRaw: item.conditions || {},
          conditions: conditionsText,
          conditionGroups: summarizeDimFilters(item.conditions),
          members: customers.slice(0, 12).map((c, i) => ({
            id: c.id,
            oneId: mockOneId(i + 1),
            memberId: c.memberId,
            name: c.name || ['张三', '李四', '王五', '赵六', '钱七'][i % 5],
            phone: c.phone,
            phoneMasked: c.phoneMasked,
            centers: c.centers,
            source: i % 2 === 0 ? '包含条件命中' : excludeTags.length ? '差集后保留' : '标签圈选',
          })),
        },
      };
    },
  },
  {
    method: 'POST',
    path: '/api/customer-asset/crowds/sync',
    handler: () => ({ success: true }),
  },
  {
    method: 'GET',
    path: '/api/tag-center/person-tags',
    handler: () => {
      resolveAllTagRules();
      const map = new Map<
        string,
        {
          group: string;
          tag: string;
          count: number;
          ruleId?: string;
          ruleName?: string;
          description?: string;
          creator?: string;
          createdAt?: string;
          updatedAt?: string;
          lastRunAt?: string;
          centers?: string[];
          calcStatus?: string;
          calcError?: string;
          enabled?: boolean;
        }
      >();
      tagRules.forEach((r, idx) => {
        const key = `${r.targetTag.group}::${r.targetTag.tag}`;
        map.set(key, {
          group: r.targetTag.group,
          tag: r.targetTag.tag,
          count: r.lastRunCount || 0,
          ruleId: r.id,
          ruleName: r.name,
          description: r.description,
          creator: r.creator || 'demo',
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
          lastRunAt: r.lastRunAt,
          centers: r.centers?.length ? r.centers : seedCenters(idx),
          calcStatus: r.calcStatus || 'success',
          calcError: r.calcError,
          enabled: r.enabled,
        });
      });
      const counts: Record<string, number> = {};
      Object.values(memberTagStore).forEach((list) => {
        list.forEach((t) => {
          const key = `${t.group}::${t.tag}`;
          counts[key] = (counts[key] || 0) + 1;
        });
      });
      const data = Array.from(map.values()).map((row) => ({
        ...row,
        count:
          row.calcStatus === 'calculating' || row.calcStatus === 'failed'
            ? 0
            : counts[`${row.group}::${row.tag}`] || row.count || 0,
        centers: (row as any).centers || ['山城工惠'],
      }));
      Object.keys(counts).forEach((key, idx) => {
        if (!map.has(key)) {
          const [group, tag] = key.split('::');
          data.push({
            group,
            tag,
            count: counts[key],
            centers: seedCenters(idx),
            calcStatus: 'success',
            enabled: true,
          });
        }
      });
      return { success: true, data };
    },
  },
  {
    method: 'GET',
    path: '/api/tag-center/rules',
    handler: ({ params }) => {
      resolveAllTagRules();
      const { current = 1, pageSize = 10, keyword, enabled } = params;
      let list = [...tagRules].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
      if (keyword) {
        list = list.filter(
          (x) =>
            x.name.includes(String(keyword)) ||
            x.targetTag.tag.includes(String(keyword)) ||
            x.id.includes(String(keyword)),
        );
      }
      if (enabled === 'true') list = list.filter((x) => x.enabled);
      if (enabled === 'false') list = list.filter((x) => !x.enabled);
      return pageSlice(list, current, pageSize);
    },
  },
  {
    method: 'GET',
    path: '/api/tag-center/rules/:id',
    handler: ({ pathParams }) => {
      const item = tagRules.find((r) => r.id === pathParams.id);
      if (!item) return { success: false, errorMessage: '规则不存在' };
      return { success: true, data: item };
    },
  },
  {
    method: 'POST',
    path: '/api/tag-center/rules',
    handler: ({ data }) => {
      let body = data as any;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          body = {};
        }
      }
      body = body?.targetTag || body?.name ? body : body?.data || body || {};
      const targetTag = body.targetTag;
      const autoName = targetTag?.tag ? `${targetTag.tag}打标规则` : '';
      const name = String(body.name || autoName || '').trim();
      if (!name) return { success: false, errorMessage: '请填写规则名称' };
      if (!targetTag?.group || !targetTag?.tag) {
        return { success: false, errorMessage: '请选择目标标签' };
      }
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const calc = body.startCalc !== false ? beginCalculating() : { calcStatus: 'success' as const, calcApplied: true, enabled: true };
      const item = {
        id: `RULE${Date.now() % 100000}`,
        name,
        targetTag,
        description: body.description ? String(body.description) : undefined,
        conditions: body.conditions || {},
        centers: Array.isArray(body.centers) ? body.centers.map(String) : seedCenters(0),
        creator: body.creator || 'demo',
        createdAt: ts,
        updatedAt: ts,
        lastRunCount: 0,
        ...calc,
        enabled: calc.enabled === false ? false : body.enabled !== false,
      };
      tagRules = [item, ...tagRules];
      persistTagRules();
      return { success: true, data: item };
    },
  },
  {
    method: 'PUT',
    path: '/api/tag-center/rules/:id',
    handler: ({ pathParams, data }) => {
      const idx = tagRules.findIndex((r) => r.id === pathParams.id);
      if (idx < 0) return { success: false, errorMessage: '规则不存在' };
      const body = (data || {}) as any;
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const calc = body.startCalc ? beginCalculating() : {};
      tagRules[idx] = {
        ...tagRules[idx],
        ...body,
        id: tagRules[idx].id,
        targetTag: body.targetTag || tagRules[idx].targetTag,
        conditions: body.conditions ?? tagRules[idx].conditions,
        centers: Array.isArray(body.centers)
          ? body.centers.map(String)
          : tagRules[idx].centers || seedCenters(idx),
        updatedAt: ts,
        ...calc,
        lastRunCount: body.startCalc ? 0 : tagRules[idx].lastRunCount,
      };
      persistTagRules();
      return { success: true, data: tagRules[idx] };
    },
  },
  {
    method: 'DELETE',
    path: '/api/tag-center/rules/:id',
    handler: ({ pathParams }) => {
      tagRules = tagRules.filter((r) => r.id !== pathParams.id);
      persistTagRules();
      return { success: true };
    },
  },
  {
    method: 'POST',
    path: '/api/tag-center/rules/preview',
    handler: ({ data }) => {
      const body = data || {};
      const conditions = body.conditions || {};
      const centers = Array.isArray(body.centers) ? body.centers.map(String) : undefined;
      const count = estimateTagCount(conditions);
      return {
        success: true,
        data: { count, samples: samplesFromConditions(conditions, centers) },
      };
    },
  },
  {
    method: 'POST',
    path: '/api/tag-center/rules/apply',
    handler: ({ data }) => {
      const body = (data || {}) as any;
      if (!body.targetTag?.group || !body.targetTag?.tag) {
        return { success: false, errorMessage: '请选择目标标签' };
      }
      const result = applyTagsToMembers(
        body.targetTag,
        body.source || '一次性打标',
        body.conditions || {},
      );
      return { success: true, data: result };
    },
  },
  {
    method: 'POST',
    path: '/api/tag-center/rules/:id/run',
    handler: ({ pathParams }) => {
      const idx = tagRules.findIndex((r) => r.id === pathParams.id);
      if (idx < 0) return { success: false, errorMessage: '规则不存在' };
      const rule = tagRules[idx];
      tagRules[idx] = {
        ...rule,
        ...beginCalculating(),
        lastRunCount: 0,
        updatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      persistTagRules();
      return { success: true, data: { started: true, rule: tagRules[idx] } };
    },
  },
  {
    method: 'POST',
    path: '/api/tag-center/tags/create-crowd',
    handler: ({ data }) => {
      const body = (data || {}) as any;
      const group = body.group || '';
      const tag = body.tag || '';
      let count = 0;
      Object.values(memberTagStore).forEach((list) => {
        if (list.some((t) => t.group === group && t.tag === tag)) count += 1;
      });
      if (!count) count = estimateTagCount({});
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const crowd = {
        id: String(240000 + (Date.now() % 10000)),
        name: body.name || `标签「${tag}」人群`,
        count,
        type: '静态人群',
        creator: 'demo',
        source: body.ruleId ? '打标规则' : '人群标签',
        createdAt: ts,
        updatedAt: ts,
        syncStatus: '未同步',
        catalog: '文旅人群',
        canDelete: true,
        canCopy: true,
        centers: Array.isArray(body.centers) ? body.centers.map(String) : seedCenters(crowds.length),
      };
      crowds = [crowd, ...crowds];
      return { success: true, data: crowd };
    },
  },
  {
    method: 'GET',
    path: '/api/customer-asset/tags/shop',
    handler: ({ params }) => {
      const {
        current = 1,
        pageSize = 10,
        group,
        tagId,
        tagName,
        typeSearch,
        creatorSearch,
        createdStart,
        createdEnd,
        operateTypeSearch,
      } = params;
      let list = [...shopTags];
      if (group && group !== '全部') {
        list = list.filter((x) => x.group === group);
      }
      if (operateTypeSearch && operateTypeSearch !== '全部') {
        list = list.filter((x) => x.operateType === operateTypeSearch);
      }
      if (tagId) {
        list = list.filter((x) => x.id.includes(String(tagId)));
      }
      if (tagName) {
        list = list.filter((x) => x.name.includes(String(tagName)));
      }
      if (typeSearch) {
        list = list.filter((x) => x.type === typeSearch);
      }
      if (creatorSearch) {
        list = list.filter((x) => x.creator.includes(String(creatorSearch)));
      }
      if (createdStart) {
        list = list.filter((x) => x.createdAt >= String(createdStart));
      }
      if (createdEnd) {
        list = list.filter((x) => x.createdAt <= `${createdEnd} 23:59:59`);
      }
      return pageSlice(list, current, pageSize);
    },
  },
  {
    method: 'GET',
    path: '/api/customer-asset/tags/omnichannel',
    handler: ({ params }) => pageSlice(omniTags, params.current, params.pageSize),
  },
  {
    method: 'GET',
    path: '/api/customer-asset/tags/import',
    handler: ({ params }) => {
      const { current = 1, pageSize = 10, level } = params;
      const list = level ? importBatches.filter((x) => x.level === level) : importBatches;
      return pageSlice(list, current, pageSize);
    },
  },
  {
    method: 'GET',
    path: '/api/customer-asset/products/summary',
    handler: () => ({
      success: true,
      data: {
        productCount: 128,
        skuCount: 356,
        productTotal: 128,
        skuTotal: 356,
      },
    }),
  },
  {
    method: 'GET',
    path: '/api/customer-asset/products',
    handler: ({ params }) => pageSlice(products, params.current, params.pageSize),
  },
  {
    method: 'GET',
    path: '/api/customer-asset/product-tags',
    handler: ({ params }) => pageSlice(productTags, params.current, params.pageSize),
  },
  {
    method: 'GET',
    path: '/api/customer-asset/product-tagging-tasks',
    handler: ({ params }) => pageSlice(taggingTasks, params.current, params.pageSize),
  },
  {
    method: 'GET',
    path: '/api/system/users',
    handler: (ctx) => systemAdminHandlers.listUsers(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/users',
    handler: (ctx) => systemAdminHandlers.createUser(ctx),
  },
  {
    method: 'PUT',
    path: '/api/system/users/:id',
    handler: (ctx) => systemAdminHandlers.updateUser(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/users/:id/reset-password',
    handler: (ctx) => systemAdminHandlers.resetPassword(ctx),
  },
  {
    method: 'DELETE',
    path: '/api/system/users/:id',
    handler: (ctx) => systemAdminHandlers.deleteUser(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/users/:username/approver-options',
    handler: (ctx) => systemAdminHandlers.approverOptions(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/roles',
    handler: (ctx) => systemAdminHandlers.listRoles(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/roles',
    handler: (ctx) => systemAdminHandlers.createRole(ctx),
  },
  {
    method: 'PUT',
    path: '/api/system/roles/:id',
    handler: (ctx) => systemAdminHandlers.updateRole(ctx),
  },
  {
    method: 'DELETE',
    path: '/api/system/roles/:id',
    handler: (ctx) => systemAdminHandlers.deleteRole(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/roles/:id/copy',
    handler: (ctx) => systemAdminHandlers.copyRole(ctx),
  },

  {
    method: 'GET',
    path: '/api/system/menus',
    handler: () => systemAdminHandlers.getMenus(),
  },
  {
    method: 'POST',
    path: '/api/system/menus',
    handler: (ctx) => systemAdminHandlers.createMenu(ctx),
  },
  {
    method: 'PUT',
    path: '/api/system/menus/:key',
    handler: (ctx) => systemAdminHandlers.updateMenu(ctx),
  },
  {
    method: 'DELETE',
    path: '/api/system/menus/:key',
    handler: (ctx) => systemAdminHandlers.deleteMenu(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/menus/reset',
    handler: (ctx) => systemAdminHandlers.resetMenus(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/audit-logs',
    handler: (ctx) => systemAdminHandlers.listAudit(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/org/tree',
    handler: (ctx) => systemAdminHandlers.getOrgTree(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/org/nodes',
    handler: (ctx) => systemAdminHandlers.upsertOrg(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/org/nodes/:key/check-delete',
    handler: (ctx) => systemAdminHandlers.checkDeleteOrg(ctx),
  },
  {
    method: 'DELETE',
    path: '/api/system/org/nodes/:key',
    handler: (ctx) => systemAdminHandlers.deleteOrg(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/org/persons',
    handler: (ctx) => systemAdminHandlers.listOrgPersons(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/org/persons',
    handler: (ctx) => systemAdminHandlers.upsertOrgPerson(ctx),
  },
  {
    method: 'PUT',
    path: '/api/system/org/persons/:id',
    handler: (ctx) => systemAdminHandlers.upsertOrgPerson(ctx),
  },
  {
    method: 'DELETE',
    path: '/api/system/org/persons/:id',
    handler: (ctx) => systemAdminHandlers.deleteOrgPerson(ctx),
  },

  {
    method: 'GET',
    path: '/api/system/sms-signatures',
    handler: (ctx) => smsTemplateHandlers.listSignatures(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/sms-signatures/approved',
    handler: () => smsTemplateHandlers.listApprovedSignatures(),
  },
  {
    method: 'POST',
    path: '/api/system/sms-signatures',
    handler: (ctx) => smsTemplateHandlers.createSignature(ctx),
  },
  {
    method: 'PUT',
    path: '/api/system/sms-signatures/:id',
    handler: (ctx) => smsTemplateHandlers.updateSignature(ctx),
  },
  {
    method: 'DELETE',
    path: '/api/system/sms-signatures/:id',
    handler: (ctx) => smsTemplateHandlers.deleteSignature(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-signatures/:id/submit-approve',
    handler: (ctx) => smsTemplateHandlers.submitSignature(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-signatures/:id/approve',
    handler: (ctx) => smsTemplateHandlers.approveSignature(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-signatures/:id/reject',
    handler: (ctx) => smsTemplateHandlers.rejectSignature(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-signatures/:id/withdraw',
    handler: (ctx) => smsTemplateHandlers.withdrawSignature(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/sms-templates',
    handler: (ctx) => smsTemplateHandlers.listTemplates(ctx),
  },
  {
    method: 'GET',
    path: '/api/system/sms-templates/approved',
    handler: () => smsTemplateHandlers.listApprovedTemplates(),
  },
  {
    method: 'POST',
    path: '/api/system/sms-templates',
    handler: (ctx) => smsTemplateHandlers.createTemplate(ctx),
  },
  {
    method: 'PUT',
    path: '/api/system/sms-templates/:id',
    handler: (ctx) => smsTemplateHandlers.updateTemplate(ctx),
  },
  {
    method: 'DELETE',
    path: '/api/system/sms-templates/:id',
    handler: (ctx) => smsTemplateHandlers.deleteTemplate(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-templates/:id/submit-approve',
    handler: (ctx) => smsTemplateHandlers.submitTemplate(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-templates/:id/approve',
    handler: (ctx) => smsTemplateHandlers.approveTemplate(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-templates/:id/reject',
    handler: (ctx) => smsTemplateHandlers.rejectTemplate(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-templates/:id/withdraw',
    handler: (ctx) => smsTemplateHandlers.withdrawTemplate(ctx),
  },
  {
    method: 'POST',
    path: '/api/system/sms-templates/test-send',
    handler: (ctx) => smsTemplateHandlers.testSend(ctx),
  },

  {
    method: 'GET',
    path: '/api/crowd-marketing/coupons',
    handler: ({ params }) => {
      /** 画布发券节点：券库列表（ID / 名称 / 减免|折扣 / 有效期 / 库存） */
      const all = [
        {
          id: '2104816892049805314',
          name: '中秋满减券',
          type: '减免',
          validFrom: '2026-09-01 00:00:00',
          validTo: '2026-09-30 23:59:59',
          stock: 50000,
          tip: '满100减20',
          center: '文旅惠',
        },
        {
          id: '2104816892049805315',
          name: '暑期满减券',
          type: '减免',
          validFrom: '2026-07-01 00:00:00',
          validTo: '2026-08-31 23:59:59',
          stock: 32000,
          tip: '满100减20',
          center: '山城工惠',
        },
        {
          id: '2104816892049805316',
          name: '会员日折扣券',
          type: '折扣',
          validFrom: '2026-06-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 18000,
          tip: '9折',
          center: '长寿工惠',
        },
        {
          id: '2104816892049805317',
          name: '新客专享减免券',
          type: '减免',
          validFrom: '2026-01-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 8000,
          tip: '无门槛5元',
          center: '长寿工惠',
        },
        {
          id: '2104816892049805318',
          name: '国企优品品牌折扣券',
          type: '折扣',
          validFrom: '2026-06-10 00:00:00',
          validTo: '2026-06-30 23:59:59',
          stock: 12000,
          tip: '8.5折',
          center: '国企优品',
        },
        {
          id: '2104816892049805319',
          name: '品牌满减券',
          type: '减免',
          validFrom: '2026-06-01 00:00:00',
          validTo: '2026-07-31 23:59:59',
          stock: 25000,
          tip: '满200减30',
          center: '国企优品',
        },
        {
          id: '2104816892049805320',
          name: '酒店立减券',
          type: '减免',
          validFrom: '2026-05-01 00:00:00',
          validTo: '2026-10-31 23:59:59',
          stock: 9600,
          tip: '满300减50',
          center: '文旅惠',
        },
        {
          id: '2104816892049805321',
          name: '周末游折扣券',
          type: '折扣',
          validFrom: '2026-07-01 00:00:00',
          validTo: '2026-09-30 23:59:59',
          stock: 15000,
          tip: '9.5折',
          center: '文旅惠',
        },
      ];
      const center = params.center ? String(params.center) : '';
      const keyword = String(params.keyword || '').trim();
      const type = String(params.type || '').trim();
      let list = center ? all.filter((c) => c.center === center) : [...all];
      if (type && type !== '全部') list = list.filter((c) => c.type === type);
      if (keyword) {
        list = list.filter(
          (c) => c.id.includes(keyword) || c.name.includes(keyword),
        );
      }
      return { success: true, data: list };
    },
  },

  {
    method: 'GET',
    path: '/api/crowd-marketing/activities',
    handler: ({ params }) => {
      const {
        current = 1,
        pageSize = 10,
        catalog,
        keyword,
        status,
        creator,
        periodic,
        onlyPeriodic,
        onlyMine,
        pendingApprove,
        currentUser = 'demo',
        center,
        createdAtRange,
        executedAtRange,
      } = params;
      let list = [...activities];
      if (catalog && catalog !== '所有' && catalog !== '全部') {
        list = list.filter((x) => x.catalog === catalog);
      }
      if (keyword) {
        list = list.filter((x) => x.name.includes(String(keyword)));
      }
      if (status && status !== '全部') list = list.filter((x) => x.status === status);
      if (creator) list = list.filter((x) => x.creator.includes(String(creator)));
      if (center) list = list.filter((x) => (x.centers || []).includes(String(center)));
      if (periodic === '是') list = list.filter((x) => x.periodic);
      if (periodic === '否') list = list.filter((x) => !x.periodic);
      if (onlyPeriodic === 'true') list = list.filter((x) => x.periodic);
      if (onlyMine === 'true') {
        list = list.filter((x) => x.mine || x.creator === currentUser);
      }
      if (pendingApprove === 'true') {
        const me = String(currentUser || '');
        list = list.filter(
          (x) => x.status === '待审批' && String(x.approver || '') === me,
        );
      }
      const inRange = (value: string | undefined, rangeRaw?: unknown) => {
        if (!rangeRaw) return true;
        const range = Array.isArray(rangeRaw)
          ? rangeRaw.map(String)
          : String(rangeRaw).split(',');
        if (!range[0] || !range[1]) return true;
        const day = (value || '').slice(0, 10);
        if (!day) return false;
        return day >= range[0] && day <= range[1];
      };
      if (createdAtRange) list = list.filter((x) => inRange(x.createdAt, createdAtRange));
      if (executedAtRange) list = list.filter((x) => inRange(x.executedAt, executedAtRange));
      // 置顶优先；再按执行时间倒序，无执行时间用创建时间
      list.sort((a, b) => {
        const pin = Number(!!b.pinned) - Number(!!a.pinned);
        if (pin) return pin;
        const ka = a.executedAt || a.createdAt || '';
        const kb = b.executedAt || b.createdAt || '';
        return String(kb).localeCompare(String(ka));
      });
      return pageSliceMarketing(list, current, pageSize);
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities',
    handler: ({ data }) => {
      const body = (data || {}) as Record<string, any>;
      const name = String(body.name || '').trim();
      if (!name) return { success: false, errorMessage: '请填写活动名称' };
      if (activities.some((a) => a.name === name)) {
        return { success: false, errorMessage: '活动名称已存在，请换一个名称' };
      }
      const creator = String(body.currentUser || body.creator || 'demo');
      let approver = String(body.approver || body.approverId || '').trim();
      approver = approver.replace(/（自己）$/u, '').replace(/\(自己\)$/u, '');
      const err = validateActivityApprover(creator, approver);
      if (err) return { success: false, errorMessage: err };
      const templateId = String(body.template || 'blank').trim() || 'blank';
      const design = resolveTemplateDesign(templateId);
      const item: ActivityRow = {
        id: `ACT${Date.now() % 1000000}`,
        name,
        status: '草稿',
        catalog: body.category || body.catalog || '未分类',
        creator,
        createdAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
        periodic: !!body.periodic,
        mine: true,
        approver,
        canEdit: true,
        canDelete: true,
        pinned: false,
        centers: Array.isArray(body.centers) ? body.centers.map(String) : seedCenters(activities.length),
        templateId,
        nodes: design.nodes,
        edges: design.edges,
      };
      activities = [item, ...activities];
      appendAudit(creator, '创建活动', item.name);
      return { success: true, data: item };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/pin',
    handler: ({ pathParams }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      const pinned = !item.pinned;
      // 演示：同时只保留一条置顶
      if (pinned) {
        activities = activities.map((a) =>
          a.id === item.id ? { ...a, pinned: true } : { ...a, pinned: false },
        );
      } else {
        patchActivityRow(item.id, { pinned: false });
      }
      const next = findActivityRow(item.id);
      return { success: true, data: next };
    },
  },
  {
    method: 'GET',
    path: '/api/crowd-marketing/activities/:id',
    handler: ({ pathParams }) => {
      const item = findActivityRow(pathParams.id) || activities[0];
      const nodes =
        Array.isArray(item.nodes) && item.nodes.length
          ? item.nodes
          : resolveDesignNodes(item);
      // 用户已保存过画布时 edges 可能是 []（有意无连线），不得回落到种子默认连线
      const edges = Array.isArray(item.edges)
        ? item.edges
        : resolveDesignEdges(item) || undefined;
      return {
        success: true,
        data: {
          ...item,
          nodes,
          edges,
        },
      };
    },
  },
  {
    method: 'PUT',
    path: '/api/crowd-marketing/activities/:id',
    handler: ({ pathParams, data }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      const body = (data || {}) as any;
      if (!['草稿', '已驳回'].includes(item.status)) {
        return { success: false, errorMessage: `当前状态「${item.status}」不可修改活动信息` };
      }
      const name = String(body.name || '').trim();
      if (!name) return { success: false, errorMessage: '请填写活动名称' };
      if (activities.some((a) => a.id !== pathParams.id && a.name === name)) {
        return { success: false, errorMessage: '活动名称已存在，请换一个名称' };
      }
      const patched = patchActivityRow(item.id, {
        name,
        catalog: body.category || body.catalog || item.catalog,
        periodic: body.periodic !== undefined ? !!body.periodic : item.periodic,
        approver: body.approver !== undefined ? String(body.approver || '') : item.approver,
      });
      return { success: true, data: patched };
    },
  },
  {
    method: 'PUT',
    path: '/api/crowd-marketing/activities/:id/design',
    handler: ({ pathParams, data }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (!canEditActivityCanvas(item.status)) {
        return { success: false, errorMessage: `当前状态「${item.status}」画布只读，无法保存` };
      }
      const body = (data || {}) as any;
      const nodes = Array.isArray(body.nodes) ? body.nodes : [];
      const edges = Array.isArray(body.edges) ? body.edges : [];
      const patched = patchActivityRow(item.id, { nodes, edges });
      writeCanvasSnap(LS_ACTIVITY_CANVAS, item.id, { nodes, edges });
      return { success: true, data: { ...patched, nodes, edges } };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/submit-approve',
    handler: ({ pathParams }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (!['草稿', '已驳回'].includes(item.status)) {
        return { success: false, errorMessage: `当前状态「${item.status}」不可提交审批` };
      }
      if (!item.approver) return { success: false, errorMessage: '请先指定审批人' };
      return { success: true, data: patchActivityRow(item.id, { status: '待审批', canEdit: false }) };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/approve',
    handler: ({ pathParams, data, params }) => {
      const currentUser = String(data?.currentUser || params.currentUser || 'demo');
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (item.status !== '待审批') return { success: false, errorMessage: '仅待审批活动可通过' };
      if (String(item.approver || '') !== currentUser) {
        return { success: false, errorMessage: '仅指定审批人可通过' };
      }
      const patched = patchActivityRow(item.id, { status: '已通过', canEdit: true, canDelete: true });
      appendAudit(currentUser, '审批通过', item.name);
      return { success: true, data: patched };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/reject',
    handler: ({ pathParams, data, params }) => {
      const currentUser = String(data?.currentUser || params.currentUser || 'demo');
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (item.status !== '待审批') return { success: false, errorMessage: '仅待审批活动可驳回' };
      if (String(item.approver || '') !== currentUser) {
        return { success: false, errorMessage: '仅指定审批人可驳回' };
      }
      const patched = patchActivityRow(item.id, { status: '已驳回', canEdit: true, canDelete: true });
      appendAudit(currentUser, '审批驳回', item.name);
      return {
        success: true,
        data: patched,
        remark: data?.remark,
      };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/formal-run',
    handler: ({ pathParams, data }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      const actor = String((data as any)?.currentUser || 'demo');
      if (item.status === '已暂停') {
        const patched = patchActivityRow(item.id, {
          status: '进行中',
          canEdit: false,
          canDelete: false,
        });
        appendAudit(actor, '正式执行', `${item.name}（恢复）`);
        return { success: true, data: patched };
      }
      if (item.status !== '已通过') {
        return { success: false, errorMessage: '须审批通过后才能正式执行' };
      }
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const patched = patchActivityRow(item.id, {
        status: '进行中',
        executedAt: item.executedAt || ts,
        canEdit: false,
        canDelete: false,
      });
      appendAudit(actor, '正式执行', item.name);
      return { success: true, data: patched };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/pause',
    handler: ({ pathParams }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (item.status !== '进行中') return { success: false, errorMessage: '仅进行中的活动可暂停' };
      return {
        success: true,
        data: patchActivityRow(item.id, { status: '已暂停', canEdit: false, canDelete: false }),
      };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/invalidate-approve',
    handler: ({ pathParams }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (!['已通过', '进行中', '已暂停'].includes(item.status)) {
        return { success: true, data: item, changed: false };
      }
      return { success: true, data: patchActivityRow(item.id, { status: '草稿' }), changed: true };
    },
  },
  {
    method: 'GET',
    path: '/api/crowd-marketing/activities/:id/report',
    handler: ({ pathParams }) => {
      const item = findActivityRow(pathParams.id) || activities[0];
      const executed = isExecutedActivityStatus(item.status);
      if (!executed) {
        return {
          success: true,
          data: {
            id: item.id,
            name: item.name,
            status: item.status,
            executed: false,
            execStatus: '未执行',
          },
        };
      }
      {
        const summary = isSilentWake8(item)
          ? silentWake8ReportSummary(9600)
          : isFestivalCare4(item)
            ? festivalCare4ReportSummary(12840)
            : isBirthdayBlessing(item)
              ? birthdayBlessingReportSummary(2800)
              : fixedMonitorSummary({
                  entered: 12840,
                  triggerSuccess: 10211,
                  triggerFail: 329,
                  benefitIssued: 860,
                });
        const nodes = resolveReportNodes(
          item,
          isSilentWake8(item)
            ? { entered: 9600 }
            : isFestivalCare4(item)
              ? { entered: 12840 }
              : isBirthdayBlessing(item)
                ? { entered: 2800 }
                : {
                    entered: 12840,
                    reachSuccess: 10211,
                    reachFail: 329,
                    benefitIssued: 860,
                  },
        );
        return {
          success: true,
          data: {
            id: item.id,
            name: item.name,
            status: item.status,
            executed: true,
            execStatus: item.status === '进行中' ? '执行中' : '执行完成',
            startAt: '2026-07-20 10:00:00',
            endAt: '2026-07-20 12:30:00',
            summary,
            nodes,
            ...(isFestivalCare4(item) ? { reachBuckets: festivalCare4ReachBuckets(12840) } : {}),
          },
        };
      }
    },
  },
  {
    method: 'GET',
    path: '/api/customer-asset/tags/activity',
    handler: ({ params }) => {
      const { current = 1, pageSize = 10, group, keyword, syncSearch } = params;
      let list = [...activityTags];
      if (group && group !== '全部') list = list.filter((x) => x.group === group);
      if (keyword) list = list.filter((x) => x.name.includes(String(keyword)) || x.id.includes(String(keyword)));
      if (syncSearch && syncSearch !== '全部') list = list.filter((x) => x.syncStatus === syncSearch);
      return pageSlice(list, current, pageSize);
    },
  },
  {
    method: 'GET',
    path: '/api/crowd-marketing/templates/local',
    handler: ({ params }) => {
      const { current = 1, pageSize = 10, catalog, keyword, onlyMine, periodic, center } = params;
      let list = [...localTemplates];
      if (catalog && catalog !== '所有' && catalog !== '全部') {
        list = list.filter((x) => x.catalog === catalog);
      }
      if (keyword) {
        list = list.filter((x) => x.name.includes(String(keyword)));
      }
      if (periodic === '是') list = list.filter((x) => x.periodic);
      if (periodic === '否') list = list.filter((x) => !x.periodic);
      if (center) list = list.filter((x) => (x.centers || []).includes(String(center)));
      if (onlyMine === 'true') list = list.filter((x) => x.mine);
      // 更新时间倒序；无更新时间用创建时间（与活动列表「执行/创建」口径一致）
      list.sort((a, b) => {
        const ka = (a as any).updatedAt || a.createdAt || '';
        const kb = (b as any).updatedAt || b.createdAt || '';
        return String(kb).localeCompare(String(ka));
      });
      return pageSliceMarketing(list, current, pageSize);
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/templates/local',
    handler: ({ data }) => {
      const body = (data || {}) as Record<string, any>;
      const ts = new Date().toISOString().slice(0, 19).replace('T', ' ');
      const item = {
        id: `TPL${Date.now() % 100000}`,
        name: body.name || '未命名模板',
        catalog: body.catalog || '未分类',
        target: body.target || '全渠道会员',
        category: body.category || '促活',
        creator: String(body.currentUser || body.creator || 'demo'),
        createdAt: ts,
        updatedAt: ts,
        mine: true,
        periodic: !!body.periodic,
        centers: Array.isArray(body.centers)
          ? body.centers.map(String)
          : seedCenters(localTemplates.length),
      };
      localTemplates = [item, ...localTemplates];
      return { success: true, data: item };
    },
  },
  {
    method: 'DELETE',
    path: '/api/crowd-marketing/templates/local/:id',
    handler: ({ pathParams }) => {
      localTemplates = localTemplates.filter((t) => t.id !== pathParams.id);
      return { success: true };
    },
  },
  {
    method: 'GET',
    path: '/api/crowd-marketing/templates/local/:id',
    handler: ({ pathParams }) => {
      const item = localTemplates.find((t) => t.id === pathParams.id) || localTemplates[0];
      const isBirthdayTpl =
        item?.id === 'TPL_BIRTHDAY' || item?.name === '生日祝福';
      const savedNodes = Array.isArray(item?.nodes) ? item.nodes : null;
      const savedEdges = Array.isArray(item?.edges) ? item.edges : null;
      return {
        success: true,
        data: {
          ...item,
          nodes: savedNodes?.length
            ? savedNodes
            : isBirthdayTpl
              ? birthdayBlessingDesignNodes()
              : [
                  { id: 'n1', name: '开始', type: '开始' },
                  { id: 'n2', name: '人群', type: '人群' },
                  { id: 'n3', name: '触达', type: '触达' },
                  { id: 'n4', name: '结束', type: '结束' },
                ],
          // 已保存过（含空数组）原样返回；未保存才用模板默认边
          edges:
            savedEdges !== null
              ? savedEdges
              : isBirthdayTpl
                ? birthdayBlessingDesignEdges()
                : undefined,
        },
      };
    },
  },
  {
    method: 'PUT',
    path: '/api/crowd-marketing/templates/local/:id/design',
    handler: ({ pathParams, data }) => {
      const idx = localTemplates.findIndex((t) => t.id === pathParams.id);
      if (idx < 0) return { success: false, errorMessage: '模板不存在' };
      const body = (data || {}) as any;
      const nodes = Array.isArray(body.nodes) ? body.nodes : [];
      const edges = Array.isArray(body.edges) ? body.edges : [];
      localTemplates[idx] = {
        ...localTemplates[idx],
        nodes,
        edges,
        updatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      };
      writeCanvasSnap(LS_TEMPLATE_CANVAS, String(pathParams.id), { nodes, edges });
      return { success: true, data: localTemplates[idx] };
    },
  },
  {
    method: 'GET',
    path: '/api/crowd-marketing/node-records',
    handler: ({ params }) => {
      const { current = 1, pageSize = 10, activityName, status, periodic, startAtRange, center } =
        params;
      let list = [...activityExecRecords].sort((a, b) => (a.startAt < b.startAt ? 1 : -1));
      if (activityName) list = list.filter((x) => x.activityName.includes(String(activityName)));
      if (status && status !== '全部') list = list.filter((x) => x.status === status);
      if (periodic === '是') list = list.filter((x) => x.periodic);
      if (periodic === '否') list = list.filter((x) => !x.periodic);
      if (center) list = list.filter((x) => (x.centers || []).includes(String(center)));
      if (startAtRange) {
        const range = String(startAtRange).split(',');
        if (range.length === 2) {
          const [from, to] = range;
          list = list.filter((x) => {
            if (!x.startAt) return false;
            const d = x.startAt.slice(0, 10);
            return d >= from && d <= to;
          });
        }
      }
      return pageSliceMarketing(list, current, pageSize);
    },
  },
  {
    method: 'GET',
    path: '/api/crowd-marketing/node-records/:id/report',
    handler: ({ pathParams }) => {
      const item =
        activityExecRecords.find((r) => r.id === pathParams.id) || activityExecRecords[0];
      const canShow = ['成功', '失败', '部分成功', '执行中'].includes(item.status);
      if (!canShow) {
        return {
          success: true,
          data: {
            id: item.id,
            activityId: item.activityId,
            name: item.activityName,
            status: item.status,
            executed: false,
            execStatus: item.status,
            centers: item.centers,
          },
        };
      }
      const entered = item.targetCount;
      const reachSuccess = item.reachSuccess;
      const reachFail = item.reachFail;
      const summary = isSilentWake8(item)
        ? silentWake8ReportSummary(entered)
        : isFestivalCare4(item)
          ? festivalCare4ReportSummary(entered)
          : isBirthdayBlessing(item)
            ? birthdayBlessingReportSummary(entered)
          : fixedMonitorSummary({
              entered,
              triggerSuccess: reachSuccess,
              triggerFail: reachFail,
              benefitIssued: Math.floor(reachSuccess * 0.08),
            });
      return {
        success: true,
        data: {
          id: item.id,
          activityId: item.activityId,
          name: item.activityName,
          status: item.status,
          executed: true,
          execStatus: item.status === '执行中' ? '执行中' : '执行完成',
          startAt: item.startAt || '2026-07-20 10:00:00',
          endAt: item.endAt || (item.status === '执行中' ? '' : '2026-07-20 12:30:00'),
          centers: item.centers,
          summary,
          nodes: resolveReportNodes(item, { entered }),
          ...(isFestivalCare4(item) ? { reachBuckets: festivalCare4ReachBuckets(entered) } : {}),
        },
      };
    },
  },
  {
    method: 'GET',
    path: '/api/tag-center/person-tags/detail',
    handler: ({ params }) => {
      const group = String(params.group || '');
      const tag = String(params.tag || '');
      const rule = tagRules.find((r) => r.targetTag.group === group && r.targetTag.tag === tag);
      const count = rule?.lastRunCount || 128 + (group.length + tag.length) * 7;
      const centers = rule?.centers?.length ? rule.centers : seedCenters(group.length);
      const members = Array.from({ length: Math.min(count, 40) }, (_, i) => ({
        id: `tm${i + 1}`,
        oneId: mockOneId(i + 17),
        name: ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九'][i % 7],
        phoneMasked: `139****${String(2000 + i).slice(-4)}`,
        phone: `1390000${String(2000 + i).slice(-4)}`,
        centers: [centers[i % centers.length]],
        taggedAt: `2026-0${(i % 6) + 1}-${String(10 + (i % 15)).padStart(2, '0')} 11:${String(
          (i * 3) % 60,
        ).padStart(2, '0')}:00`,
      }));
      return {
        success: true,
        data: {
          group,
          tag,
          count,
          creator: rule?.creator || 'demo',
          createdAt: rule?.createdAt || '2026-03-12 10:00:00',
          updatedAt: rule?.updatedAt || rule?.lastRunAt || '2026-07-18 16:20:00',
          centers,
          ruleId: rule?.id,
          description: rule?.description || undefined,
          /** 有打标规则 → 规则打标；否则视为活动二次打标产生 */
          source: rule ? '规则打标' : '活动二次打标',
          members,
        },
      };
    },
  },
];

export function resolveDemoApi(input: {
  url?: string;
  method?: string;
  params?: Record<string, any>;
  data?: any;
}): any | null {
  const method = (input.method || 'GET').toUpperCase();
  const { pathname, query } = parseUrl(input.url);
  const params = { ...query, ...(input.params || {}) };

  for (const route of routes) {
    if (route.method !== method) {
      continue;
    }
    const pathParams = matchPath(pathname, route.path);
    if (pathParams === null) {
      continue;
    }
    return route.handler({ params, pathParams, data: input.data });
  }

  return null;
}
