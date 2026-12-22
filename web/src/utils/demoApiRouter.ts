import { systemAdminHandlers } from './systemAdminHandlers';
import { isPeriodicStartNode } from './activityPeriodic';
import { buildCopyActivityName, copyCanvasEdges, copyCanvasNodes } from './activityCopy';
import { validateStartWindow } from './activityStartWindow';
import { resolveSmsLibraryEntry, smsTemplateHandlers } from './smsTemplateStore';
import { localDate, localDateTime } from './localTime';
import { appendAudit, getApproverOptionsForCreator, validateActivityApprover } from './systemAdminStore';
import { isSameUser, userKeywordMatched } from './userDisplay';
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
  type DualModeTimeValue,
} from './tagRuleTypes';
import { MARKETING_CENTERS, migrateCenterName, mockOneId } from './centers';
import { DEMO_PRODUCT_IDS, demoHexId } from './demoIds';
import { listSmsSendTasks } from './smsSendDetailStore';
import { buildAnalyticsOverview } from './analyticsOverview';
import { PRODUCT_SKU_TOTALS } from './productSkuStats';
import { inferTagCenters } from '../components/Tagging/catalogs';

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

/** 标签 key 稳定哈希，保证列表/详情无规则时 centers 一致 */
const hashTagKey = (group: string, tag: string) => {
  const key = `${group}::${tag}`;
  let h = 0;
  for (let i = 0; i < key.length; i += 1) {
    h = (h + key.charCodeAt(i) * (i + 1)) % 997;
  }
  return h;
};

const migrateCentersList = (centers?: string[] | null): string[] =>
  (centers || []).map((c) => migrateCenterName(String(c))).filter(Boolean);

/**
 * 解析标签平台（与 person-tags 列表同口径）：
 * 1) 名称语义推断（如「文旅荟」「乐和乐都」）优先，避免种子下标错配；
 * 2) 否则有规则且规则带 centers → 用规则（并迁移旧名文旅惠→文旅荟）；
 * 3) 再否则 seedCenters（规则用下标，无规则用 key 哈希）。
 */
const resolvePersonTagCenters = (group: string, tag: string): string[] => {
  const inferred = inferTagCenters(tag);
  if (inferred?.length) return inferred;
  const ruleIdx = tagRules.findIndex(
    (r) => r.targetTag.group === group && r.targetTag.tag === tag,
  );
  if (ruleIdx >= 0) {
    const r = tagRules[ruleIdx];
    if (r.centers?.length) return migrateCentersList(r.centers);
    return seedCenters(ruleIdx);
  }
  return seedCenters(hashTagKey(group, tag));
};

/**
 * 详情成员平台：只能是标签平台的非空子集；多平台标签时定期产出「一人多平台」。
 */
const memberCentersSubset = (i: number, pool: string[]): string[] => {
  const p = (pool || []).map(String).filter(Boolean);
  if (!p.length) return [CENTER_SEED[0]];
  if (p.length === 1) return [p[0]];
  const mod = i % 5;
  if (mod === 0) return [...p];
  if (mod === 1) return [p[0], p[1]];
  if (mod === 2) return [p[0]];
  if (mod === 3) return [p[1]];
  return [p[p.length - 1]];
};

const CHANNEL_CODE_SEED = ['CH_WX_OA', 'CH_WX_MP', 'CH_SMS', 'CH_H5', 'CH_APP', 'CH_OFFLINE'] as const;
const CHANNEL_NAME_SEED = [
  '山城工惠公众号',
  '长寿工惠小程序',
  '国企优品短信通道',
  '文旅荟 H5',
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

const memberTagStore: Record<
  string,
  { group: string; tag: string; source: string; centers?: string[]; taggedAt?: string }[]
> = {};

type SecondaryTagMeta = {
  group: '二次打标';
  tag: string;
  description?: string;
  centers: string[];
  creator: string;
  createdAt: string;
  updatedAt: string;
  activityName: string;
  count: number;
  memberIds?: string[];
  selectionToken?: string;
  excludeMemberIds?: string[];
};

const LS_SECONDARY_TAGS = 'dm_secondary_tags_v1';
const LS_SECONDARY_TAG_DELETED = 'dm_secondary_tags_deleted_v1';
const SECONDARY_TAG_SEEDS: SecondaryTagMeta[] = [
  {
    group: '二次打标',
    tag: '中秋短信触达成功人群',
    description: '中秋团圆礼遇触达活动中，短信成功送达的人员。',
    centers: ['文旅荟'],
    creator: 'demo',
    createdAt: '2026-10-12 10:20:00',
    updatedAt: '2026-10-12 10:20:00',
    activityName: '中秋团圆礼遇触达',
    count: 1860,
  },
  {
    group: '二次打标',
    tag: '会员日优惠券已发放人群',
    description: '国企优品会员日促销活动中，已成功发放会员日折扣券的人员。',
    centers: ['国企优品'],
    creator: 'WangSiyi',
    createdAt: '2026-10-16 14:05:00',
    updatedAt: '2026-10-16 14:05:00',
    activityName: '国企优品会员日促销',
    count: 920,
  },
  {
    group: '二次打标',
    tag: '沉默会员短信未送达',
    description: '沉默大会员唤醒活动中，短信发送失败或未送达的人员。',
    centers: ['长寿工惠', '山城工惠'],
    creator: 'demo',
    createdAt: '2026-10-20 09:40:00',
    updatedAt: '2026-10-20 09:40:00',
    activityName: '沉默大会员唤醒',
    count: 138,
  },
];
const secondaryTagDeleted = new Set(
  loadPersistedJson<string[]>(LS_SECONDARY_TAG_DELETED, []).map((tag) => String(tag)),
);
let secondaryTags: SecondaryTagMeta[] = loadPersistedJson(LS_SECONDARY_TAGS, []);
SECONDARY_TAG_SEEDS.forEach((seed) => {
  if (!secondaryTagDeleted.has(seed.tag) && !secondaryTags.some((item) => item.tag === seed.tag)) {
    secondaryTags.push(seed);
  }
});
const persistSecondaryTags = () => savePersistedJson(LS_SECONDARY_TAGS, secondaryTags);
const persistSecondaryTagDeleted = () =>
  savePersistedJson(LS_SECONDARY_TAG_DELETED, Array.from(secondaryTagDeleted));
if (secondaryTags.length) persistSecondaryTags();

type SelectionSession = {
  token: string;
  activityId: string;
  reachId?: string;
  filters: Record<string, any>;
  totalCount: number;
  excludeMemberIds: string[];
  createdAt: string;
};
const selectionSessions = new Map<string, SelectionSession>();
let selectionSequence = 0;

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

const persistTagRules = () => savePersistedJson(LS_TAG_RULES, tagRules);

const resolveTagRule = (rule: (typeof tagRules)[number]) =>
  resolveCalcFields(rule, (draft) => {
    const legacyCenters = draft.centers?.length
      ? draft.centers
      : inferTagCenters(draft.targetTag.tag) || [];
    const result = applyTagsToMembers(
      draft.targetTag,
      `规则:${draft.name}`,
      draft.conditions,
      undefined,
      legacyCenters,
    );
    const ts = localDateTime();
    return {
      ...draft,
      centers: result.centers,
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

function mergeMemberTag(
  id: string,
  inst: { group: string; tag: string; source: string; centers?: string[]; taggedAt?: string },
) {
  const prev = memberTagStore[id] || [];
  const key = `${inst.group}::${inst.tag}`;
  const next = prev.filter((t) => `${t.group}::${t.tag}` !== key);
  next.push({
    ...inst,
    taggedAt:
      inst.taggedAt ||
      localDateTime(),
  });
  memberTagStore[id] = next;
}

/** 按条件组匹配会员：组内平台取可命中会员，组间固定「或」并按会员去重。与正式打标同口径。 */
function matchMembersByGroups(
  conditions: Record<string, any>,
  legacyCenters?: string[],
  countOverride?: number,
) {
  const rawGroups = Array.isArray(conditions.ruleGroups) ? conditions.ruleGroups : [];
  const activeGroups = rawGroups.filter((group: any) =>
    (group.filters || []).some((filter: any) => filter?.dim && filter?.fieldKey),
  );
  const groups = activeGroups.length
    ? activeGroups
    : rawGroups.length
      ? []
      : [{ id: 'legacy-group', centers: legacyCenters || [], filters: [] }];
  const matchedMembers = new Map<string, string[]>();
  groups.forEach((group: any, groupIndex: number) => {
    const centers = Array.isArray(group.centers)
      ? group.centers.map(String).filter(Boolean)
      : (legacyCenters || []).map(String).filter(Boolean);
    if (!centers.length) return;
    const eligible = customers.filter((customer) =>
      (customer.centers || []).some((center) => centers.includes(center)),
    );
    if (!eligible.length) return;
    const groupCount = Math.max(
      1,
      Math.min(
        eligible.length,
        countOverride ?? estimateTagCount({
          ...conditions,
          groupLogic: 'OR',
          ruleGroups: [group],
        }),
      ),
    );
    // 将 Demo 命中样本分散到各组选中平台；组间固定 OR，按会员去重。
    const start = (groupIndex * 7) % eligible.length;
    for (let i = 0; i < groupCount; i += 1) {
      const customer = eligible[(start + i) % eligible.length];
      const scopedCenters = (customer.centers || []).filter((center) => centers.includes(center));
      matchedMembers.set(
        customer.id,
        Array.from(new Set([...(matchedMembers.get(customer.id) || []), ...scopedCenters])),
      );
    }
  });
  return matchedMembers;
}

function applyTagsToMembers(
  targetTag: { group: string; tag: string },
  source: string,
  conditions: Record<string, any>,
  countOverride?: number,
  legacyCenters?: string[],
) {
  // 重算覆盖旧命中，确保改平台后旧平台会员不残留该标签。
  Object.keys(memberTagStore).forEach((memberId) => {
    memberTagStore[memberId] = (memberTagStore[memberId] || []).filter(
      (item) => item.group !== targetTag.group || item.tag !== targetTag.tag,
    );
  });
  const matchedMembers = matchMembersByGroups(conditions, legacyCenters, countOverride);
  const taggedAt = localDateTime();

  matchedMembers.forEach((centers, id) => {
    mergeMemberTag(id, {
      ...targetTag,
      source,
      centers,
      taggedAt,
    });
  });
  const memberCenters = Array.from(
    new Set(Array.from(matchedMembers.values()).flatMap((centers) => centers)),
  );
  return {
    count: countOverride ?? matchedMembers.size,
    ids: Array.from(matchedMembers.keys()),
    centers: memberCenters,
  };
}

function seedAppliedRuleMembers() {
  tagRules.forEach((rule, index) => {
    if (!rule.calcApplied || !rule.lastRunCount) return;
    const exists = Object.values(memberTagStore).some((list) =>
      list.some((item) => item.group === rule.targetTag.group && item.tag === rule.targetTag.tag),
    );
    if (exists) return;
    const centers = rule.centers?.length
      ? rule.centers
      : resolvePersonTagCenters(rule.targetTag.group, rule.targetTag.tag) || [seedCenters(index)[0]];
    const normalized = normalizeTagRuleConditions(rule.conditions);
    const migrated = withPlatformScopes(normalized, centers);
    applyTagsToMembers(
      rule.targetTag,
      `规则:${rule.name}`,
      migrated,
      undefined,
      centers,
    );
  });
}

function withPlatformScopes(conditions: Record<string, any>, centers: string[]) {
  return {
    ...conditions,
    groupLogic: 'OR',
    dimLogic: 'OR',
    ruleGroups: (conditions.ruleGroups || []).map((group: any) => ({
      ...group,
      centers: Array.isArray(group.centers) && group.centers.length ? group.centers : [...centers],
    })),
  };
}

seedAppliedRuleMembers();

function matchedMemberCenters(group: string, tag: string, scopeCenters?: string[]): string[] {
  const centers = new Set<string>();
  Object.entries(memberTagStore).forEach(([memberId, instances]) => {
    const hit = instances.find((item) => item.group === group && item.tag === tag);
    if (!hit) return;
    const customer = customers.find((row) => row.id === memberId);
    (hit.centers?.length ? hit.centers : customer?.centers || []).forEach((center) => centers.add(center));
  });
  const list = Array.from(centers);
  // 平台列口径：实际命中会员的平台 ∩ 规则第二步所选平台 → 至少 0 个，最多等于所选平台数
  const scope = (scopeCenters || []).map(String).filter(Boolean);
  return scope.length ? list.filter((center) => scope.includes(center)) : list;
}

/**
 * 规则第二步（条件组）所选平台并集；老规则没有组级平台时退回规则级平台。
 * 列表 / 详情的「平台」列以此为上界。
 */
function ruleScopeCenters(rule?: {
  conditions?: Record<string, any>;
  centers?: string[];
}): string[] {
  if (!rule) return [];
  const groups = Array.isArray(rule.conditions?.ruleGroups) ? rule.conditions.ruleGroups : [];
  const groupCenters = Array.from(
    new Set<string>(
      groups.flatMap((group: any) =>
        Array.isArray(group?.centers) ? group.centers.map(String).filter(Boolean) : [],
      ),
    ),
  );
  return groupCenters.length ? groupCenters : (rule.centers || []).map(String).filter(Boolean);
}

/** 相对时间：过去 N 天（含今天） */
function relativePastDays(days: number): DualModeTimeValue {
  return {
    mode: 'relative',
    relative: {
      start: { direction: 'before', amount: days, unit: 'day', time: '00:00:00' },
      end: { direction: 'before', amount: 0, unit: 'day', time: '23:59:59' },
    },
  };
}

/** 相对时间：过去 N 个月（含今天） */
function relativePastMonths(months: number): DualModeTimeValue {
  return {
    mode: 'relative',
    relative: {
      start: {
        direction: 'before',
        amount: months,
        unit: 'month',
        dayOfMonth: 1,
        time: '00:00:00',
      },
      end: { direction: 'before', amount: 0, unit: 'day', time: '23:59:59' },
    },
  };
}

/** 相对时间：未来 N 天内（即将到期） */
function relativeNextDays(days: number): DualModeTimeValue {
  return {
    mode: 'relative',
    relative: {
      start: { direction: 'after', amount: 0, unit: 'day', time: '00:00:00' },
      end: { direction: 'after', amount: days, unit: 'day', time: '23:59:59' },
    },
  };
}

function emptyRuleDims(partial: Record<string, any> = {}) {
  return {
    member: { groups: [{}] },
    order: { groups: [{}] },
    product: { groups: [{}] },
    combo: { groups: [{}] },
    campaign: { groups: [{}] },
    coupon: { groups: [{}] },
    points: { groups: [{}] },
    storedValue: { groups: [{}] },
    userBehavior: { groups: [{}] },
    ...partial,
  };
}

/** 多维/多组条件默认组间「且」（emptyRuleDims 迁成 ruleGroups 后默认 OR） */
function andRuleDims(partial: Record<string, any> = {}) {
  return {
    ...emptyRuleDims(partial),
    groupLogic: 'AND' as const,
    dimLogic: 'AND' as const,
  };
}

/** 注册地区：重庆市全部示意叶子（Cascader SHOW_CHILD 需叶子路径） */
const REGION_CHONGQING_LEAVES: string[][] = [
  ['重庆市', '渝中区', '解放碑街道'],
  ['重庆市', '渝中区', '上清寺街道'],
  ['重庆市', '江北区', '观音桥街道'],
  ['重庆市', '江北区', '华新街街道'],
  ['重庆市', '南岸区', '南坪街道'],
  ['重庆市', '南岸区', '弹子石街道'],
];

/** 注册地区：川 / 渝 / 贵示意叶子 */
const REGION_CHUAN_YU_GUI_LEAVES: string[][] = [
  ...REGION_CHONGQING_LEAVES,
  ['四川省', '成都市', '武侯区'],
  ['四川省', '成都市', '锦江区'],
  ['贵州省', '贵阳市', '南明区'],
  ['贵州省', '贵阳市', '云岩区'],
];

/**
 * 种子打标规则与标签语义对齐（每次加载覆盖同 id / 同 targetTag 的条件）。
 * 【约束】「已购 A 未购 B」类差集：Demo 条件无负向「未购买」算子，条件只配已购侧，描述中注明未购侧。
 */
function syncSeedTagRules() {
  type SeedDef = {
    id: string;
    name: string;
    targetTag: { group: string; tag: string };
    description: string;
    conditions: Record<string, any>;
    centers?: string[];
    creator?: string;
    lastRunCount?: number;
    createdAt?: string;
  };

  const defs: SeedDef[] = [
    {
      id: 'RULE001',
      name: '近90天订单金额大于等于500打标规则',
      targetTag: { group: '消费类', tag: '近90天订单金额大于等于500' },
      description: '近 90 天订单成交金额大于等于 500',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'summaryOrderAmount'],
              createTimeRange: relativePastDays(90),
              summaryOrderAmount: { op: 'GREATER_THAN_OR_EQUAL', value: 500 },
            },
          ],
        },
      }),
      lastRunCount: 18,
    },
    {
      id: 'RULE002',
      name: '领取过召回券未核销打标规则',
      targetTag: { group: '消费类', tag: '领取过召回券未核销' },
      description: '领取召回券且核销状态为未核销',
      conditions: emptyRuleDims({
        coupon: {
          groups: [
            {
              __keys: ['couponNames', 'writeOffStatus'],
              couponNames: ['召回券'],
              writeOffStatus: '未核销',
            },
          ],
        },
      }),
      creator: 'WangSiyi',
      lastRunCount: 12,
    },
    {
      id: 'RULE003',
      name: '近7天登录次数大于3次打标规则',
      targetTag: { group: '行为类', tag: '近7天登录次数大于3次' },
      description: '近 7 天总访问次数大于 3（按天去重）',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['timeRange', 'totalVisitCount'],
              timeRange: relativePastDays(7),
              totalVisitCount: { op: 'GREATER_THAN', value: 3 },
            },
          ],
        },
      }),
      lastRunCount: 26,
    },
    {
      id: 'RULE004',
      name: '优品卡余额大于100打标规则',
      targetTag: { group: '消费类', tag: '优品卡余额大于100' },
      description: '储值卡余额大于 100（会员维可用余额）',
      conditions: emptyRuleDims({
        member: {
          groups: [
            {
              __keys: ['storedValueBalance'],
              storedValueBalance: { op: 'GREATER_THAN', value: 100 },
            },
          ],
        },
      }),
      creator: 'JiangYajuan',
      lastRunCount: 9,
    },
    {
      id: 'RULE005',
      name: '端午重宾粽礼意向打标规则',
      targetTag: { group: '节日', tag: '端午重宾粽礼意向' },
      description: '浏览或加购重宾粽礼相关商品（端午场景）',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['browseProducts', 'cartProducts'],
              browseProducts: [{ id: 'p1', name: '重宾粽礼寻香蒲' }],
              cartProducts: [{ id: 'p1', name: '重宾粽礼寻香蒲' }],
            },
          ],
        },
      }),
      lastRunCount: 15,
    },
    {
      id: 'RULE006',
      name: 'VIP001会员打标规则',
      targetTag: { group: '基础属性', tag: 'VIP001会员' },
      description: '会员等级为雾都新手（示意 VIP001）',
      conditions: emptyRuleDims({
        member: {
          groups: [{ __keys: ['memberLevels'], memberLevels: ['雾都新手'] }],
        },
      }),
      creator: 'WangSiyi',
      lastRunCount: 42,
    },
    {
      id: 'RULE007',
      name: '生日祝福打标规则',
      targetTag: { group: '关怀类', tag: '生日祝福' },
      description: '会员生日按月份圈选（示意当月关怀）',
      conditions: emptyRuleDims({
        member: {
          groups: [{ __keys: ['birthday'], birthday: { mode: 'month', month: 9 } }],
        },
      }),
      creator: 'customer',
      lastRunCount: 28,
      createdAt: '2026-09-20 09:00:00',
    },
    {
      id: 'RULE008',
      name: '优惠券即将到期打标规则',
      targetTag: { group: '活动类', tag: '优惠券即将到期' },
      description: '持有未核销且未来 7 天内到期的优惠券',
      conditions: emptyRuleDims({
        coupon: {
          groups: [
            {
              __keys: ['writeOffStatus', 'expireTime'],
              writeOffStatus: '未核销',
              expireTime: relativeNextDays(7),
            },
          ],
        },
      }),
      centers: ['长寿工惠', '山城工惠', '文旅荟'],
      lastRunCount: 48,
      createdAt: '2026-10-20 11:00:00',
    },
    // —— 图中新增：消费类 ——
    {
      id: 'RULE009',
      name: '近一年购买过乐和乐都门票打标规则',
      targetTag: { group: '消费类', tag: '近一年购买过乐和乐都门票' },
      description: '近一年内购买过乐和乐都门票',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '乐和乐都',
            },
          ],
        },
      }),
      lastRunCount: 36,
    },
    {
      id: 'RULE010',
      name: '近一年有亲子类产品购买打标规则',
      targetTag: { group: '消费类', tag: '近一年有亲子类产品购买' },
      description: '近一年有亲子类产品购买记录（如动物园、乐园亲子票）',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '亲子',
            },
          ],
        },
      }),
      lastRunCount: 32,
    },
    {
      id: 'RULE011',
      name: '近一年金刀峡溪降未购阿依河漂流打标规则',
      targetTag: { group: '消费类', tag: '近一年金刀峡溪降未购阿依河漂流' },
      description:
        '近一年购买过金刀峡溪降（Demo 无「未购买」负向算子，条件配已购溪降；正式差集待确认）',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '金刀峡溪降',
            },
          ],
        },
      }),
      lastRunCount: 22,
    },
    {
      id: 'RULE012',
      name: '近一年阿依河漂流未购金刀峡溪降打标规则',
      targetTag: { group: '消费类', tag: '近一年阿依河漂流未购金刀峡溪降' },
      description:
        '近一年购买过阿依河漂流（Demo 无「未购买」负向算子，条件配已购漂流；正式差集待确认）',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '阿依河漂流',
            },
          ],
        },
      }),
      lastRunCount: 20,
    },
    {
      id: 'RULE013',
      name: '近一年购买过温泉或水世界打标规则',
      targetTag: { group: '消费类', tag: '近一年购买过温泉或水世界' },
      description: '近一年内购买过温泉或水世界产品',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '温泉',
            },
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '水世界',
            },
          ],
        },
      }),
      lastRunCount: 28,
    },
    {
      id: 'RULE014',
      name: '近两月优品值到账且有消费打标规则',
      targetTag: { group: '消费类', tag: '近两月优品值到账且有消费' },
      description: '最近两个月有优品值（储值）充值到账，且有消费操作',
      conditions: andRuleDims({
        storedValue: {
          groups: [
            {
              __keys: ['operateTimeRange', 'rechargeType'],
              operateTimeRange: relativePastMonths(2),
              rechargeType: '充值',
            },
            {
              __keys: ['operateTimeRange', 'operateTypes'],
              operateTimeRange: relativePastMonths(2),
              operateTypes: ['消费'],
            },
          ],
        },
      }),
      lastRunCount: 24,
    },
    {
      id: 'RULE015',
      name: '文旅荟有酒店类订单打标规则',
      targetTag: { group: '消费类', tag: '文旅荟有酒店类订单' },
      description:
        '文旅荟平台下有酒店类订单（订单来源仅线上/线下，平台用标签 centers 圈定）',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['productCategory'],
              productCategory: ['酒店类'],
            },
          ],
        },
      }),
      centers: ['文旅荟'],
      lastRunCount: 30,
    },
    {
      id: 'RULE016',
      name: '购乐和乐都门票未购金刀峡门票打标规则',
      targetTag: { group: '消费类', tag: '购乐和乐都门票未购金刀峡门票' },
      description:
        '买过乐和乐都门票（Demo 无「未购买」负向算子，条件配已购乐和乐都；正式差集待确认）',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['productNameKeyword'],
              productNameKeyword: '乐和乐都',
            },
          ],
        },
      }),
      lastRunCount: 26,
    },
    {
      id: 'RULE017',
      name: '近一年购水乐园或温泉门票打标规则',
      targetTag: { group: '消费类', tag: '近一年购水乐园或温泉门票' },
      description: '近一年买过水乐园或者温泉类门票',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '水世界',
            },
            {
              __keys: ['createTimeRange', 'productNameKeyword'],
              createTimeRange: relativePastMonths(12),
              productNameKeyword: '温泉',
            },
          ],
        },
      }),
      lastRunCount: 27,
    },
    {
      id: 'RULE018',
      name: '近一年订单数大于2且登录文旅荟且川渝贵打标规则',
      targetTag: { group: '消费类', tag: '近一年订单数大于2且登录文旅荟且川渝贵' },
      description:
        '近一年订单数大于 2，且近一年访问过小程序，且注册地区为川/渝/贵；标签平台限定文旅荟',
      conditions: andRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'purchaseOrderCount'],
              createTimeRange: relativePastMonths(12),
              purchaseOrderCount: { op: 'GREATER_THAN', value: 2 },
            },
          ],
        },
        userBehavior: {
          groups: [
            {
              __keys: ['timeRange'],
              timeRange: relativePastMonths(12),
            },
          ],
        },
        member: {
          groups: [
            {
              __keys: ['regionPath'],
              regionPath: REGION_CHUAN_YU_GUI_LEAVES,
            },
          ],
        },
      }),
      centers: ['文旅荟'],
      lastRunCount: 19,
    },
    // —— 图中新增：行为类 ——
    {
      id: 'RULE019',
      name: '近一年登录小程序且积分大于10打标规则',
      targetTag: { group: '行为类', tag: '近一年登录小程序且积分大于10' },
      description: '近一年内有访问小程序，且当前可用积分大于 10（组间且）',
      conditions: andRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['timeRange'],
              timeRange: relativePastMonths(12),
            },
          ],
        },
        member: {
          groups: [
            {
              __keys: ['availablePoints'],
              availablePoints: { op: 'GREATER_THAN', value: 10 },
            },
          ],
        },
      }),
      lastRunCount: 40,
    },
    {
      id: 'RULE020',
      name: '注册后一年内登录过小程序打标规则',
      targetTag: { group: '行为类', tag: '注册后一年内登录过小程序' },
      description: '注册时间在近一年内，且同期有访问小程序（组间且）',
      conditions: andRuleDims({
        member: {
          groups: [
            {
              __keys: ['registrationRange'],
              registrationRange: relativePastMonths(12),
            },
          ],
        },
        userBehavior: {
          groups: [
            {
              __keys: ['timeRange'],
              timeRange: relativePastMonths(12),
            },
          ],
        },
      }),
      lastRunCount: 35,
    },
    {
      id: 'RULE021',
      name: '近三个月浏览过景区或酒店打标规则',
      targetTag: { group: '行为类', tag: '近三个月浏览过景区或酒店' },
      description: '近三个月浏览过景区门票或酒店住宿相关商品详情（组内或）',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['timeRange', 'browseProducts'],
              timeRange: relativePastMonths(3),
              browseProducts: [
                { id: 'scenic_ticket', name: '景区门票详情' },
                { id: 'hotel_stay', name: '酒店住宿详情' },
              ],
            },
          ],
        },
      }),
      lastRunCount: 33,
    },
    {
      id: 'RULE022',
      name: '近30天登录过文旅荟打标规则',
      targetTag: { group: '行为类', tag: '近30天登录过文旅荟' },
      description: '近 90 天访问过小程序；标签平台限定文旅荟',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['timeRange'],
              timeRange: relativePastDays(30),
            },
          ],
        },
      }),
      centers: ['文旅荟'],
      lastRunCount: 45,
    },
    // —— 图中新增：活动类 / 基础属性 ——
    {
      id: 'RULE023',
      name: '参与过音乐节端午龙舟新春许愿打标规则',
      targetTag: { group: '活动类', tag: '参与过音乐节端午龙舟新春许愿' },
      description: '参与过音乐节、端午龙舟赛、新春许愿等过往专题（是否参与=是）',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['specialNames', 'hasParticipated'],
              specialNames: ['山城音乐节', '端午龙舟赛', '新春许愿'],
              hasParticipated: '是',
            },
          ],
        },
      }),
      lastRunCount: 29,
    },
    {
      id: 'RULE024',
      name: '家庭或情侣标签用户打标规则',
      targetTag: { group: '基础属性', tag: '家庭或情侣标签用户' },
      description: '订单商品标签命中「亲子家庭」或「情侣出行」客群（组间或）',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['productTags'],
              productTags: [['客群适配', '亲子家庭']],
            },
            {
              __keys: ['productTags'],
              productTags: [['客群适配', '情侣出行']],
            },
          ],
        },
      }),
      lastRunCount: 21,
    },
    {
      id: 'RULE025',
      name: '年龄18至35岁且注册重庆打标规则',
      targetTag: { group: '基础属性', tag: '年龄18至35岁且注册重庆' },
      description: '年龄 18～35 岁且注册地区为重庆（组内且）',
      conditions: emptyRuleDims({
        member: {
          groups: [
            {
              __keys: ['age', 'regionPath'],
              age: { op: 'BETWEEN', min: 18, max: 35 },
              regionPath: REGION_CHONGQING_LEAVES,
            },
          ],
        },
      }),
      lastRunCount: 38,
    },
    // —— 原目录补齐 ——
    {
      id: 'RULE026',
      name: '近7天有登录打标规则',
      targetTag: { group: '行为类', tag: '近7天有登录' },
      description: '近 7 天存在登录行为',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [{ __keys: ['timeRange'], timeRange: relativePastDays(7) }],
        },
      }),
      lastRunCount: 50,
    },
    {
      id: 'RULE027',
      name: '浏览过景区门票详情打标规则',
      targetTag: { group: '行为类', tag: '浏览过景区门票详情' },
      description: '浏览页面包含景区门票详情',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['browseProducts'],
              browseProducts: [{ id: 'scenic_ticket', name: '景区门票详情' }],
            },
          ],
        },
      }),
      lastRunCount: 31,
    },
    {
      id: 'RULE028',
      name: '加购过乐园年卡打标规则',
      targetTag: { group: '行为类', tag: '加购过乐园年卡' },
      description: '加购商品包含乐和乐都双主题乐园年卡',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['cartProducts'],
              cartProducts: [{ id: 'lehe_year', name: '乐和乐都双主题乐园年卡' }],
            },
          ],
        },
      }),
      lastRunCount: 17,
    },
    {
      id: 'RULE029',
      name: '分享过五一活动页打标规则',
      targetTag: { group: '行为类', tag: '分享过五一活动页' },
      description: '分享活动包含五一活动分享页',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['specialNames', 'hasParticipated'],
              specialNames: ['五一活动分享页'],
              hasParticipated: '是',
            },
          ],
        },
      }),
      lastRunCount: 14,
    },
    {
      id: 'RULE030',
      name: '近30天下单次数大于等于2打标规则',
      targetTag: { group: '消费类', tag: '近30天下单次数大于等于2' },
      description: '近 90 天下单次数大于等于 2',
      conditions: emptyRuleDims({
        order: {
          groups: [
            {
              __keys: ['createTimeRange', 'purchaseOrderCount'],
              createTimeRange: relativePastDays(30),
              purchaseOrderCount: { op: 'GREATER_THAN_OR_EQUAL', value: 2 },
            },
          ],
        },
      }),
      lastRunCount: 23,
    },
    {
      id: 'RULE031',
      name: '优惠券使用数量大于等于2打标规则',
      targetTag: { group: '消费类', tag: '优惠券使用数量大于等于2' },
      description:
        '优惠券核销状态为已核销（Demo 无「使用张数」算子，用已核销近似「使用过」）',
      conditions: emptyRuleDims({
        coupon: {
          groups: [
            {
              __keys: ['writeOffStatus'],
              writeOffStatus: '已核销',
            },
          ],
        },
      }),
      lastRunCount: 16,
    },
    {
      id: 'RULE032',
      name: '可用积分大于等于1000打标规则',
      targetTag: { group: '消费类', tag: '可用积分大于等于1000' },
      description: '可用积分余额大于等于 1000',
      conditions: emptyRuleDims({
        member: {
          groups: [
            {
              __keys: ['availablePoints'],
              availablePoints: { op: 'GREATER_THAN_OR_EQUAL', value: 1000 },
            },
          ],
        },
      }),
      lastRunCount: 11,
    },
    {
      id: 'RULE033',
      name: '参与过金刀峡暑期专题打标规则',
      targetTag: { group: '活动类', tag: '参与过金刀峡暑期专题' },
      description: '参与专题名称含金刀峡暑期亲子专题',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['specialNames', 'hasParticipated'],
              specialNames: ['金刀峡暑期亲子专题'],
              hasParticipated: '是',
            },
          ],
        },
      }),
      lastRunCount: 18,
    },
    {
      id: 'RULE034',
      name: '参与过国企优品会员日打标规则',
      targetTag: { group: '活动类', tag: '参与过国企优品会员日' },
      description: '参与专题名称含国企优品会员日投放',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['specialNames', 'hasParticipated'],
              specialNames: ['国企优品会员日投放'],
              hasParticipated: '是',
            },
          ],
        },
      }),
      lastRunCount: 15,
    },
    {
      id: 'RULE035',
      name: '触达渠道含小程序打标规则',
      targetTag: { group: '活动类', tag: '触达渠道含小程序' },
      description: '专题活动标签「触达渠道 / 小程序」',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['campaignTags'],
              campaignTags: [['触达渠道', '小程序']],
            },
          ],
        },
      }),
      lastRunCount: 44,
    },
    {
      id: 'RULE036',
      name: '专题状态为进行中打标规则',
      targetTag: { group: '活动类', tag: '专题状态为进行中' },
      description: '专题状态为进行中',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['activityStatus'],
              activityStatus: ['进行中'],
            },
          ],
        },
      }),
      lastRunCount: 25,
    },
    {
      id: 'RULE037',
      name: '领取过会员日专属券打标规则',
      targetTag: { group: '活动类', tag: '领取过会员日专属券' },
      description: '领取优惠券名称含会员日专属券',
      conditions: emptyRuleDims({
        coupon: {
          groups: [
            {
              __keys: ['couponNames'],
              couponNames: ['会员日专属券'],
            },
          ],
        },
      }),
      lastRunCount: 13,
    },
    {
      id: 'RULE038',
      name: '中秋联票关注打标规则',
      targetTag: { group: '节日', tag: '中秋联票关注' },
      description: '关注或浏览中秋景区联票相关专题',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['specialNames'],
              specialNames: ['中秋景区联票节'],
            },
          ],
        },
      }),
      lastRunCount: 12,
    },
    {
      id: 'RULE039',
      name: '春节出游意向打标规则',
      targetTag: { group: '节日', tag: '春节出游意向' },
      description: '浏览线路/乐园类目且发生在春节出行意向场景',
      conditions: emptyRuleDims({
        userBehavior: {
          groups: [
            {
              __keys: ['browseProducts'],
              browseProducts: [{ id: 'spring_tour', name: '春节出游线路' }],
            },
          ],
        },
      }),
      lastRunCount: 10,
    },
    {
      id: 'RULE040',
      name: '五一活动分享未下单打标规则',
      targetTag: { group: '节日', tag: '五一活动分享未下单' },
      description: '分享过五一活动页且近 90 天无成交订单（演示按专题参与圈选）',
      conditions: emptyRuleDims({
        campaign: {
          groups: [
            {
              __keys: ['specialNames', 'hasParticipated'],
              specialNames: ['五一活动分享页'],
              hasParticipated: '是',
            },
          ],
        },
      }),
      lastRunCount: 9,
    },
    {
      id: 'RULE041',
      name: 'VIP002会员打标规则',
      targetTag: { group: '基础属性', tag: 'VIP002会员' },
      description: '会员等级为山城达人（示意 VIP002）',
      conditions: emptyRuleDims({
        member: {
          groups: [{ __keys: ['memberLevels'], memberLevels: ['山城达人'] }],
        },
      }),
      lastRunCount: 34,
    },
    {
      id: 'RULE042',
      name: '性别为女打标规则',
      targetTag: { group: '基础属性', tag: '性别为女' },
      description: '性别等于女',
      conditions: emptyRuleDims({
        member: {
          groups: [{ __keys: ['gender'], gender: '女' }],
        },
      }),
      lastRunCount: 55,
    },
    {
      id: 'RULE043',
      name: '年龄25至35岁打标规则',
      targetTag: { group: '基础属性', tag: '年龄25至35岁' },
      description: '年龄介于 25 至 35 岁',
      conditions: emptyRuleDims({
        member: {
          groups: [
            {
              __keys: ['age'],
              age: { op: 'BETWEEN', min: 25, max: 35 },
            },
          ],
        },
      }),
      lastRunCount: 41,
    },
    {
      id: 'RULE044',
      name: '注册地区为重庆打标规则',
      targetTag: { group: '基础属性', tag: '注册地区为重庆' },
      description: '注册省市区包含重庆',
      conditions: emptyRuleDims({
        member: {
          groups: [
            {
              __keys: ['regionPath'],
              regionPath: REGION_CHONGQING_LEAVES,
            },
          ],
        },
      }),
      lastRunCount: 60,
    },
  ];

  let changed = false;
  defs.forEach((def, i) => {
    const conditions = normalizeTagRuleConditions(def.conditions);
    const demoCount = def.lastRunCount ?? Math.max(8, estimateTagCount(conditions));
    const centers = migrateCentersList(
      def.centers?.length
        ? def.centers
        : inferTagCenters(def.targetTag.tag) ?? seedCenters(i),
    );
    const idx = tagRules.findIndex(
      (r) =>
        r.id === def.id ||
        (r.targetTag?.group === def.targetTag.group && r.targetTag?.tag === def.targetTag.tag),
    );
    const base = {
      id: def.id,
      name: def.name,
      targetTag: def.targetTag,
      description: def.description,
      conditions,
      centers,
      enabled: true,
      creator: def.creator || 'demo',
      createdAt: def.createdAt || `2026-08-${String((i % 27) + 1).padStart(2, '0')} 10:00:00`,
      updatedAt: '2026-10-22 14:00:00',
      lastRunCount: demoCount,
      lastRunAt: '2026-10-22 14:00:00',
      calcStatus: 'success' as const,
      calcApplied: true,
    };
    if (idx >= 0) {
      tagRules[idx] = { ...tagRules[idx], ...base };
    } else {
      tagRules.push(base);
    }
    changed = true;
    /** 种子打标时间：规则序号越大越新，便于列表「最近 3 个」与详情倒序演示 */
    const day = Math.min(22, 1 + Math.floor(i / 2));
    const taggedAt = `2026-10-${String(day).padStart(2, '0')} ${String(8 + (i % 12)).padStart(2, '0')}:${String(
      (i * 7) % 60,
    ).padStart(2, '0')}:00`;
    Array.from({ length: demoCount }, (_, j) => `c${j + 1}`).forEach((id) =>
      mergeMemberTag(id, {
        group: def.targetTag.group,
        tag: def.targetTag.tag,
        source: `规则:${def.name}`,
        taggedAt,
      }),
    );
  });
  if (changed) persistTagRules();
}

syncSeedTagRules();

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
    const ts = localDateTime();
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
  group: ['惠游重庆', '国企优品', '文旅荟', '重庆文旅集团大会员'][i % 4],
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
  platform: ['全部平台', '文旅荟', '惠游重庆'][i % 3],
  store: ['乐和乐都旗舰店', '惠游重庆', '--'][i % 3],
  group: ['惠游重庆', '国企优品', '文旅荟', '重庆文旅集团大会员'][i % 4],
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

const ACTIVITY_STATUSES = ['草稿', '待审批', '已通过', '进行中', '已结束', '已驳回'] as const;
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

/**
 * 运行结果指标口径：按触达方式区分
 * - sms-no-link：短信未带短链，访问/参与/下单无法归因，均显示 --
 * - sms-link：短信带短链，访问=点链接、参与=点击后有交互、下单=点链接且下单
 * - coupon：访问小程序 / 核销 / 订单人数 / 订单金额
 * - points / recharge：访问小程序 / 订单人数 / 订单金额
 * - generic：未指定时的旧口径（选人/触发/访问/参与/下单）
 * - multi-reach：多触达混排，全部触达按人去重合计，各触达 tab 用自身口径
 */
type ReportProfile =
  | 'sms-no-link'
  | 'sms-link'
  | 'coupon'
  | 'points'
  | 'recharge'
  | 'generic'
  | 'multi-reach';

type ActivityRow = {
  id: string;
  name: string;
  status: string;
  catalog: string;
  creator: string;
  createdAt: string;
  /** 正式运行时间；未运行则为空 */
  executedAt?: string;
  /** 运行结束时间；首页趋势图按「开始~结束」的覆盖日期计入面积图 */
  endAt?: string;
  periodic: boolean;
  mine: boolean;
  approver: string;
  canEdit: boolean;
  canDelete: boolean;
  pinned: boolean;
  centers: string[];
  /** 运行结果指标口径；不填按 generic 处理，避免影响历史活动 */
  reportProfile?: ReportProfile;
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

/** 沉默大会员唤醒（ACT202607）：开始 → 选人 → 发短信 → 小程序发券 → 结束 */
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

/** 多人群去重短信触达（ACT202630）：开始 → 5 选人 → 去重(5 路) → 各发短信 → 结束 */
function isMultiPickDedupeSms(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (!item) return false;
  const id = item.id || item.activityId || '';
  const name = item.name || item.activityName || '';
  return id === 'ACT202630' || name === '多人群去重短信触达';
}

/** 优惠券到期提醒短信（ACT202631 草稿副本 / ACT202632 进行中）：周期扫描即将到期券 → 发短信（月≤3 / 7天≤1） */
function isCouponExpirySms(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (!item) return false;
  const id = item.id || item.activityId || '';
  const name = item.name || item.activityName || '';
  return (
    id === 'ACT202631' ||
    id === 'ACT202632' ||
    name === '优惠券到期提醒短信' ||
    name === '优惠券到期提醒短信-1'
  );
}

/** 全触达方式演示活动（ACT_REPORT_ALL_REACH）：选人后并行 5 种触达，用于对照各触达方式的运行结果口径 */
const ALL_REACH_DEMO_ID = 'ACT_REPORT_ALL_REACH';
const ALL_REACH_DEMO_NAME = '全触达方式综合营销';

function isAllReachDemo(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (!item) return false;
  const id = item.id || item.activityId || '';
  const name = item.name || item.activityName || '';
  return id === ALL_REACH_DEMO_ID || name === ALL_REACH_DEMO_NAME;
}

/** 七触达演示活动（ACT_REPORT_MULTI7）：覆盖带链接 / 无链接的短信与订阅消息，以及发券、积分、充值 */
const MULTI7_DEMO_ID = 'ACT_REPORT_MULTI7';
const MULTI7_DEMO_NAME = '初冬会员权益焕新';

function isMulti7Demo(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (!item) return false;
  const id = item.id || item.activityId || '';
  const name = item.name || item.activityName || '';
  return id === MULTI7_DEMO_ID || name === MULTI7_DEMO_NAME;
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
    { id: 'n1', name: '开始', type: '开始', config: '即时运行', x: 80, y: startY },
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
      name: '小程序发券',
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

/** 五路选人标签组合（现有人群标签库）+ 去重输出名 */
const MULTI_PICK_DEDUPE_BRANCHES = [
  {
    pickId: 'p1',
    audienceNodeName: '高活复购客群',
    tagKeys: '行为类::近7天登录次数大于3次,消费类::近30天下单次数大于等于2',
    tagLogic: 'and',
    outputName: '高价值优先通路',
    smsKey: 'A',
    reachName: '高价值唤醒短信',
  },
  {
    pickId: 'p2',
    audienceNodeName: '召回待核销客群',
    tagKeys: '消费类::领取过召回券未核销,行为类::近7天有登录',
    tagLogic: 'and',
    outputName: '召回优先通路',
    smsKey: 'B',
    reachName: '召回催核销短信',
  },
  {
    pickId: 'p3',
    audienceNodeName: '暑期亲子意向',
    tagKeys: '活动类::参与过金刀峡暑期专题,行为类::加购过乐园年卡',
    tagLogic: 'or',
    outputName: '亲子优先通路',
    smsKey: 'A',
    reachName: '亲子乐园短信',
  },
  {
    pickId: 'p4',
    audienceNodeName: '节假日出游意向',
    tagKeys: '节日::春节出游意向,节日::五一活动分享未下单',
    tagLogic: 'or',
    outputName: '节日优先通路',
    smsKey: 'B',
    reachName: '节日出游短信',
  },
  {
    pickId: 'p5',
    audienceNodeName: '重庆银卡女会员',
    tagKeys: '基础属性::VIP002会员,基础属性::性别为女,基础属性::注册地区为重庆',
    tagLogic: 'and',
    outputName: '银卡女会员通路',
    smsKey: 'C',
    reachName: '银卡女会员短信',
  },
] as const;

function multiPickDedupeSmsDesignNodes(): DesignNode[] {
  const aid = 'ACT202630';
  const rowGap = 120;
  const pickY0 = 40;
  const midY = pickY0 + ((MULTI_PICK_DEDUPE_BRANCHES.length - 1) * rowGap) / 2;
  const xStart = 60;
  const xPick = 260;
  const xDedupe = 520;
  const xStub = 740;
  const xSms = 980;
  const xEnd = 1220;

  const start: DesignNode = {
    id: 'n1',
    name: '开始',
    type: '开始',
    config: '即时运行',
    meta: { execMode: 'immediate' },
    x: xStart,
    y: midY,
  };

  const picks: DesignNode[] = MULTI_PICK_DEDUPE_BRANCHES.map((b, i) => {
    const first = b.tagKeys.split(',')[0] || '';
    const tagGroup = first.split('::')[0] || '';
    return {
      id: b.pickId,
      name: '选人',
      type: '人群',
      config: b.audienceNodeName,
      meta: {
        audienceSource: 'tag',
        audienceNodeName: b.audienceNodeName,
        tagKeys: b.tagKeys,
        tagKey: first,
        tagGroup,
        tagName: b.audienceNodeName,
        tagLogic: b.tagLogic,
        audienceCenters: '长寿工惠,山城工惠',
      },
      x: xPick,
      y: pickY0 + i * rowGap,
    };
  });

  const dedupePriorityJson = JSON.stringify(
    MULTI_PICK_DEDUPE_BRANCHES.map((b) => ({
      sourceId: b.pickId,
      sourceType: '人群',
      sourceName: b.audienceNodeName,
      outputName: b.outputName,
    })),
  );

  const dedupe: DesignNode = {
    id: 'dedupe1',
    name: '去重',
    type: '处理',
    config: `优先级去重（手机号/OneID）· ${MULTI_PICK_DEDUPE_BRANCHES.length} 路`,
    meta: { dedupePriorityJson },
    x: xDedupe,
    y: midY,
  };

  const stubs: DesignNode[] = MULTI_PICK_DEDUPE_BRANCHES.map((b, i) => ({
    id: `n_br_dedupe1_${i}`,
    name: b.outputName,
    type: '处理',
    config: '',
    meta: { branchOf: 'dedupe1', branchStub: '1' },
    x: xStub,
    y: pickY0 + i * rowGap,
  }));

  const smsNodes: DesignNode[] = MULTI_PICK_DEDUPE_BRANCHES.map((b, i) => {
    const sms = resolveSmsLibraryEntry(b.smsKey);
    const smsContent =
      sms?.content ||
      '【重庆旅游云】专属优惠已到账，打开小程序查看详情。拒收请回复 R';
    const nodeId = `sms${i + 1}`;
    const reachId = buildReachId(aid, nodeId);
    return {
      id: nodeId,
      name: '发短信',
      type: '触达',
      config: smsContent,
      meta: {
        reachName: b.reachName,
        reachId,
        baseBatchKey: reachId,
        smsChannel: 'normal',
        smsTemplateKey: b.smsKey,
        smsContent,
        smsMaxSend: '2',
      },
      x: xSms,
      y: pickY0 + i * rowGap,
    };
  });

  const end: DesignNode = {
    id: 'end1',
    name: '结束',
    type: '结束',
    config: '完成',
    x: xEnd,
    y: midY,
  };

  return [start, ...picks, dedupe, ...stubs, ...smsNodes, end];
}

function multiPickDedupeSmsDesignEdges(): DesignEdge[] {
  const link = (from: string, to: string) => ({
    id: `e_${from}_${to}`,
    source: from,
    target: to,
    sourceSide: 'right',
    targetSide: 'left',
  });
  const edges: DesignEdge[] = [];
  MULTI_PICK_DEDUPE_BRANCHES.forEach((b, i) => {
    edges.push(link('n1', b.pickId));
    edges.push(link(b.pickId, 'dedupe1'));
    const stubId = `n_br_dedupe1_${i}`;
    const smsId = `sms${i + 1}`;
    edges.push(link('dedupe1', stubId));
    edges.push(link(stubId, smsId));
    edges.push(link(smsId, 'end1'));
  });
  return edges;
}

function couponExpirySmsDesignNodes(activityId?: string): DesignNode[] {
  const aid = String(activityId || 'ACT202632').trim() || 'ACT202632';
  const sms = resolveSmsLibraryEntry('B');
  const smsContent =
    sms?.content ||
    '【重庆旅游云】您的优惠券即将到期，打开小程序「我的卡券」尽快使用。拒收请回复 R';
  const reachId = buildReachId(aid, 'n3');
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
        rangeStart: '2026-10-01 00:00:00',
        rangeEnd: '2026-12-31 23:59:59',
      },
      x: 80,
      y: 160,
    },
    {
      id: 'n2',
      name: '选人',
      type: '人群',
      config: '优惠券即将到期',
      meta: {
        audienceSource: 'tag',
        audienceNodeName: '优惠券即将到期',
        tagKeys: '活动类::优惠券即将到期',
        tagKey: '活动类::优惠券即将到期',
        tagGroup: '活动类',
        tagName: '优惠券即将到期',
        tagLogic: 'or',
        audienceCenters: '长寿工惠,山城工惠',
      },
      x: 300,
      y: 150,
    },
    {
      id: 'n3',
      name: '发短信',
      type: '触达',
      config: smsContent,
      meta: {
        reachName: '券到期提醒',
        reachId,
        baseBatchKey: reachId,
        smsChannel: 'normal',
        smsTemplateKey: 'B',
        smsContent,
        smsMaxSend: '3',
        /** Demo：频控口径写在 meta，正式由触达引擎运行 */
        smsMonthMax: '3',
        smsCooldownDays: '7',
        smsFreqNote: '自然月同一用户最多发3次；7天内同一用户只发1次',
      },
      x: 540,
      y: 150,
    },
    {
      id: 'n4',
      name: '结束',
      type: '结束',
      config: '完成',
      x: 780,
      y: 160,
    },
  ];
}

function couponExpirySmsDesignEdges(): DesignEdge[] {
  return [
    { id: 'e-ce-1', source: 'n1', target: 'n2', sourceSide: 'right', targetSide: 'left' },
    { id: 'e-ce-2', source: 'n2', target: 'n3', sourceSide: 'right', targetSide: 'left' },
    { id: 'e-ce-3', source: 'n3', target: 'n4', sourceSide: 'right', targetSide: 'left' },
  ];
}

function resolveDesignNodes(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (isFestivalCare4(item)) return festivalCare4DesignNodes();
  if (isAllReachDemo(item)) return allReachDemoDesignNodes();
  if (isMulti7Demo(item)) return multi7DemoDesignNodes();
  if (isSilentWake8(item)) return silentWake8DesignNodes();
  if (isBirthdayBlessing(item)) return birthdayBlessingDesignNodes();
  if (isMultiPickDedupeSms(item)) return multiPickDedupeSmsDesignNodes();
  if (isCouponExpirySms(item)) {
    return couponExpirySmsDesignNodes(item?.id || item?.activityId);
  }
  return defaultDesignNodes();
}

function resolveDesignEdges(item?: { id?: string; name?: string; activityId?: string; activityName?: string } | null) {
  if (isFestivalCare4(item)) return festivalCare4DesignEdges();
  if (isAllReachDemo(item)) return allReachDemoDesignEdges();
  if (isMulti7Demo(item)) return multi7DemoDesignEdges();
  if (isBirthdayBlessing(item)) return birthdayBlessingDesignEdges();
  if (isMultiPickDedupeSms(item)) return multiPickDedupeSmsDesignEdges();
  if (isCouponExpirySms(item)) return couponExpirySmsDesignEdges();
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

/**
 * 按活动标识稳定浮动转化率：同一活动每次读取结果一致，不同活动之间存在差异。
 * 浮动幅度为基准值的 ±20%，避免出现过高或过低的失真比例。
 */
function rateWithJitter(base: number, key: string): number {
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  const ratio = (hash % 1000) / 1000;
  return base * (1 + (ratio - 0.5) * 0.4);
}

/**
 * 运行结果固定监测（与画布节点解耦，口径对齐打标规则）：
 * - 触达成功/失败：触达方式是否发送成功（短信 / 小程序发券 / 加积分）
 * - 访问：短信链接是否点击（对齐专题「访问」）
 * - 参与：点击后页面有交互（对齐专题「是否参与」）
 * - 转化：点击链接并完成支付的人数（不含取消订单 / 未支付，退款计入）
 */
function fixedMonitorSummary(input: {
  entered: number;
  triggerSuccess: number;
  triggerFail: number;
  benefitIssued?: number;
  /** 活动标识：用于按活动稳定浮动各层转化率 */
  seed?: string;
}) {
  const { entered, triggerSuccess, triggerFail, benefitIssued = 0, seed = '' } = input;
  const visitUsers = Math.floor(triggerSuccess * rateWithJitter(0.42, `${seed}:visit`));
  const participateUsers = Math.floor(visitUsers * rateWithJitter(0.55, `${seed}:participate`));
  // 转化 = 点链接并完成支付，与参与并列：直接按访问人数取比率，不要求先参与。
  const orderUsers = Math.floor(visitUsers * rateWithJitter(0.18, `${seed}:order`));
  return {
    entered,
    /** 触达成功（渠道发送成功） */
    reachSuccess: triggerSuccess,
    reachFail: triggerFail,
    visitUsers,
    participateUsers,
    orderUsers,
    benefitIssued,
    hasConvert: false,
  };
}

/**
 * 运行结果统计窗口：所有触达方式统一为活动开始后 30 天，均从活动开始时间（executedAt）起算。
 */
const REPORT_WINDOW_DAYS: Record<string, number> = {
  'sms-no-link': 30,
  'sms-link': 30,
  coupon: 30,
  points: 30,
  recharge: 30,
  generic: 30,
  'multi-reach': 30,
};

function shiftDate(date: string, days: number) {
  const d = new Date(`${String(date).slice(0, 10)}T00:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 时间戳加减分钟，格式保持 YYYY-MM-DD HH:mm:ss */
function shiftDateTime(ts: string, minutes: number) {
  const d = new Date(String(ts).replace(' ', 'T'));
  d.setMinutes(d.getMinutes() + minutes);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

type ReportWindow = {
  days: number;
  start: string;
  end: string;
  /** 例：活动开始后 30 天内（2026-09-15 ~ 2026-10-15） */
  label: string;
  /** 窗口是否已结束 */
  closed: boolean;
};

function buildReportWindow(profile: string, startedAt?: string): ReportWindow {
  const start = String(startedAt || '').slice(0, 10) || '2026-07-20';
  const days = REPORT_WINDOW_DAYS[profile] ?? 30;
  const end = shiftDate(start, days);
  const today = localDate();
  return {
    days,
    start,
    end,
    label: `活动开始后 ${days} 天内（${start} ~ ${end}）`,
    closed: end < today,
  };
}

/**
 * 按触达类型构造运行结果汇总。
 * 金额口径：订单人数 × 人均单数 × 客单价，保证「金额 ÷ 单数 = 客单价」自洽。
 */
function profileReportSummary(
  profile: ReportProfile,
  entered: number,
  reachSuccess: number,
  reachFail: number,
  seed = '',
) {
  const base = {
    entered,
    reachSuccess,
    reachFail,
    visitUsers: null as number | null,
    participateUsers: null as number | null,
    writeOffUsers: null as number | null,
    orderUsers: null as number | null,
    orderCount: null as number | null,
    orderAmount: null as number | null,
  };
  if (profile === 'sms-no-link') {
    /** 无短链：访问 / 参与 / 转化均无法归因，页面显示 -- */
    return base;
  }
  if (profile === 'coupon' || profile === 'points' || profile === 'recharge') {
    /** 小程序内触达（发券 / 加积分 / 充值）：没有链接可归因，只统计触达成功与失败 */
    return base;
  }
  if (profile === 'sms-link') {
    const visitUsers = Math.floor(reachSuccess * rateWithJitter(0.42, `${seed}:visit`));
    const participateUsers = Math.floor(
      visitUsers * rateWithJitter(0.55, `${seed}:participate`),
    );
    /** 转化 = 点链接并完成支付，与参与并列，互不包含 */
    const orderUsers = Math.floor(visitUsers * rateWithJitter(0.18, `${seed}:order`));
    return { ...base, visitUsers, participateUsers, orderUsers };
  }
  return null;
}

/** 单触达活动的运行节点明细（开始 → 选人 → 触达 → 结束） */
function singleReachReportNodes(
  profile: ReportProfile,
  entered: number,
  reachSuccess: number,
  reachFail: number,
  reachNameOverride?: string,
) {
  const reachName =
    reachNameOverride ||
    (profile === 'coupon'
      ? '小程序发券'
      : profile === 'points'
        ? '加积分'
        : profile === 'recharge'
          ? '充值'
          : '发短信');
  return [
    { id: '1', nodeName: '开始', nodeType: '开始', entered: 0, success: 0, failed: 0, duration: '-' },
    { id: '2', nodeName: '选人', nodeType: '人群', entered, success: entered, failed: 0, duration: '28s' },
    {
      id: '3',
      nodeName: reachName,
      nodeType: '触达',
      entered,
      success: reachSuccess,
      failed: reachFail,
      duration: '3m',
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

/** 全触达演示活动的 5 条触达分支：人数比例合计 1，成功率按触达方式区分 */
const ALL_REACH_DEMO_BRANCHES: Array<{
  key: string;
  name: string;
  profile: ReportProfile;
  ratio: number;
  okRate: number;
}> = [
  { key: 'n3a', name: '礼遇短信（含短链）', profile: 'sms-link', ratio: 0.35, okRate: 0.93 },
  { key: 'n3b', name: '关怀短信（无短链）', profile: 'sms-no-link', ratio: 0.2, okRate: 0.96 },
  { key: 'n3c', name: '文旅荟满减券', profile: 'coupon', ratio: 0.18, okRate: 0.95 },
  { key: 'n3d', name: '积分回馈', profile: 'points', ratio: 0.16, okRate: 0.98 },
  { key: 'n3e', name: '充值权益', profile: 'recharge', ratio: 0.11, okRate: 0.97 },
];

/** 各分支的人数与触达结果，桶、节点、汇总三处共用同一份数字 */
function allReachDemoBranchRows(entered = 16000) {
  return ALL_REACH_DEMO_BRANCHES.map((branch) => {
    const reachId = buildReachId(ALL_REACH_DEMO_ID, branch.key);
    const branchEntered = Math.floor(entered * branch.ratio);
    const reachSuccess = Math.floor(branchEntered * branch.okRate);
    return {
      ...branch,
      reachId,
      branchEntered,
      reachSuccess,
      reachFail: branchEntered - reachSuccess,
    };
  });
}

/** 全部触达：各分支成功合计按人去重（同一人可能被多个触达命中），略低于分支之和 */
function allReachDemoSummary(entered = 16000) {
  const rows = allReachDemoBranchRows(entered);
  const okSum = rows.reduce((sum, row) => sum + row.reachSuccess, 0);
  const reachSuccess = Math.floor(okSum * 0.97);
  return fixedMonitorSummary({
    entered,
    triggerSuccess: reachSuccess,
    triggerFail: entered - reachSuccess,
    seed: ALL_REACH_DEMO_ID,
  });
}

/** 5 种触达各自成桶：每种方式用自己的口径算访问 / 参与 / 核销 / 下单 */
function allReachDemoBuckets(entered = 16000) {
  return allReachDemoBranchRows(entered).map((row) => ({
    id: row.reachId,
    name: row.name,
    channel:
      row.profile === 'coupon'
        ? '小程序发券'
        : row.profile === 'points'
          ? '加积分'
          : row.profile === 'recharge'
            ? '充值'
            : '发短信',
    profile: row.profile,
    summary:
      profileReportSummary(
        row.profile,
        row.branchEntered,
        row.reachSuccess,
        row.reachFail,
        row.reachId,
      ) ||
      fixedMonitorSummary({
        entered: row.branchEntered,
        triggerSuccess: row.reachSuccess,
        triggerFail: row.reachFail,
        seed: row.reachId,
      }),
    nodes: singleReachReportNodes(
      row.profile,
      row.branchEntered,
      row.reachSuccess,
      row.reachFail,
    ),
  }));
}

/** 运行节点明细：开始 → 选人 → 5 个并行触达 → 结束 */
function allReachDemoReportNodes(entered = 16000) {
  const rows = allReachDemoBranchRows(entered);
  const summary = allReachDemoSummary(entered);
  return [
    { id: '1', nodeName: '开始', nodeType: '开始', entered: 0, success: 0, failed: 0, duration: '-' },
    { id: '2', nodeName: '选人', nodeType: '人群', entered, success: entered, failed: 0, duration: '36s' },
    ...rows.map((row) => ({
      id: row.key,
      nodeName: row.name,
      nodeType: '触达',
      entered: row.branchEntered,
      success: row.reachSuccess,
      failed: row.reachFail,
      duration: row.profile === 'coupon' ? '4m' : '2m',
    })),
    {
      id: '4',
      nodeName: '结束',
      nodeType: '结束',
      entered: summary.reachSuccess,
      success: summary.reachSuccess,
      failed: 0,
      duration: '1s',
    },
  ];
}

/**
 * 七触达演示活动的抽样分桶：同一母池按比例切成 7 份，各走一种触达，
 * 避免同一人被多条链路重复触达。ratio 合计为 1。
 */
const MULTI7_DEMO_ENTERED = 12000;
const MULTI7_DEMO_BRANCHES: Array<{
  key: string;
  sampleKey: string;
  /** 画布节点名（触达方式） */
  channel: string;
  /** 触达名称 */
  name: string;
  profile: ReportProfile;
  ratio: number;
  okRate: number;
}> = [
  { key: 'n4a', sampleKey: 'n3a', channel: '发短信', name: '初冬礼遇短信（含短链）', profile: 'sms-link', ratio: 0.3, okRate: 0.93 },
  { key: 'n4b', sampleKey: 'n3b', channel: '发短信', name: '会员提醒短信（无短链）', profile: 'sms-no-link', ratio: 0.15, okRate: 0.96 },
  { key: 'n4c', sampleKey: 'n3c', channel: '订阅消息推送', name: '行程提醒订阅（含链接）', profile: 'sms-link', ratio: 0.18, okRate: 0.94 },
  { key: 'n4d', sampleKey: 'n3d', channel: '订阅消息推送', name: '权益到账订阅（无链接）', profile: 'sms-no-link', ratio: 0.12, okRate: 0.97 },
  { key: 'n4e', sampleKey: 'n3e', channel: '小程序发券', name: '初冬满减券', profile: 'coupon', ratio: 0.12, okRate: 0.95 },
  { key: 'n4f', sampleKey: 'n3f', channel: '加积分', name: '积分回馈', profile: 'points', ratio: 0.08, okRate: 0.98 },
  { key: 'n4g', sampleKey: 'n3g', channel: '充值', name: '充值加赠', profile: 'recharge', ratio: 0.05, okRate: 0.97 },
];

function multi7DemoBranchRows(entered = MULTI7_DEMO_ENTERED) {
  return MULTI7_DEMO_BRANCHES.map((branch) => {
    const reachId = buildReachId(MULTI7_DEMO_ID, branch.key);
    const branchEntered = Math.floor(entered * branch.ratio);
    const reachSuccess = Math.floor(branchEntered * branch.okRate);
    return {
      ...branch,
      reachId,
      branchEntered,
      reachSuccess,
      reachFail: branchEntered - reachSuccess,
    };
  });
}

/** 全部触达：各分支成功按人去重（同一人可能同时被短信与订阅消息命中），略低于分支之和 */
function multi7DemoSummary(entered = MULTI7_DEMO_ENTERED) {
  const rows = multi7DemoBranchRows(entered);
  const okSum = rows.reduce((sum, row) => sum + row.reachSuccess, 0);
  const reachSuccess = Math.floor(okSum * 0.97);
  return fixedMonitorSummary({
    entered,
    triggerSuccess: reachSuccess,
    triggerFail: entered - reachSuccess,
    seed: MULTI7_DEMO_ID,
  });
}

/** 7 个触达各自成桶：带链接看访问 / 参与 / 转化，其余只看触达成功与失败 */
function multi7DemoBuckets(entered = MULTI7_DEMO_ENTERED) {
  return multi7DemoBranchRows(entered).map((row) => ({
    id: row.reachId,
    name: row.name,
    channel: row.channel,
    profile: row.profile,
    summary:
      profileReportSummary(
        row.profile,
        row.branchEntered,
        row.reachSuccess,
        row.reachFail,
        row.reachId,
      ) ||
      fixedMonitorSummary({
        entered: row.branchEntered,
        triggerSuccess: row.reachSuccess,
        triggerFail: row.reachFail,
        seed: row.reachId,
      }),
    nodes: singleReachReportNodes(
      row.profile,
      row.branchEntered,
      row.reachSuccess,
      row.reachFail,
      row.channel,
    ),
  }));
}

/** 运行节点明细：开始 → 选人 → 7 个抽样 → 7 个触达 → 结束 */
function multi7DemoReportNodes(entered = MULTI7_DEMO_ENTERED) {
  const rows = multi7DemoBranchRows(entered);
  const summary = multi7DemoSummary(entered);
  return [
    { id: '1', nodeName: '开始', nodeType: '开始', entered: 0, success: 0, failed: 0, duration: '-' },
    { id: '2', nodeName: '选人', nodeType: '人群', entered, success: entered, failed: 0, duration: '42s' },
    ...rows.map((row) => ({
      id: row.sampleKey,
      nodeName: '随机抽取',
      nodeType: '处理',
      entered: row.branchEntered,
      success: row.branchEntered,
      failed: 0,
      duration: '1s',
    })),
    ...rows.map((row) => ({
      id: row.key,
      nodeName: row.name,
      nodeType: '触达',
      entered: row.branchEntered,
      success: row.reachSuccess,
      failed: row.reachFail,
      duration:
        row.profile === 'coupon' ? '4m' : row.profile === 'points' || row.profile === 'recharge' ? '3m' : '2m',
    })),
    {
      id: '5',
      nodeName: '结束',
      nodeType: '结束',
      entered: summary.reachSuccess,
      success: summary.reachSuccess,
      failed: 0,
      duration: '1s',
    },
  ];
}

/** 节日关怀：按触达名称/触达 ID 分桶的运行结果（无多触达则报告可不返回） */
function festivalCare4ReachBuckets(entered = 12840) {
  const a = festivalCare4BranchMetrics(entered, 0.6, 0.94, 0.28);
  const b = festivalCare4BranchMetrics(entered, 0.4, 0.93, 0.26);
  const aid = 'ACT202603';
  /** 短信触达节点：短信口径（访问链接 / 参与 / 下单） */
  const smsBucket = (
    reachId: string,
    name: string,
    m: ReturnType<typeof festivalCare4BranchMetrics>,
  ) => ({
    id: reachId,
    name,
    channel: '发短信',
    profile: 'sms-link' as const,
    summary: fixedMonitorSummary({
      entered: m.entered,
      triggerSuccess: m.smsOk,
      triggerFail: m.smsFail,
      benefitIssued: m.couponOk,
      seed: `${aid}:${reachId}`,
    }),
    nodes: [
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
        id: `${reachId}_end`,
        nodeName: '结束',
        nodeType: '结束',
        entered: m.smsOk,
        success: m.smsOk,
        failed: 0,
        duration: '1s',
      },
    ],
  });
  /** 发券触达节点：优惠券口径（访问小程序 / 核销 / 订单人数 / 订单金额） */
  const couponBucket = (
    reachId: string,
    name: string,
    m: ReturnType<typeof festivalCare4BranchMetrics>,
  ) => {
    const metrics = festivalCare4CouponMetrics(m);
    return {
      id: reachId,
      name,
      profile: 'coupon' as const,
      summary: {
        entered: m.convertFail,
        reachSuccess: m.couponOk,
        reachFail: m.couponFail,
        visitUsers: metrics.visitUsers,
        participateUsers: null,
        writeOffUsers: metrics.writeOffUsers,
        orderUsers: metrics.orderUsers,
        orderCount: metrics.orderCount,
        orderAmount: metrics.orderAmount,
        benefitIssued: m.couponOk,
      },
      nodes: [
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
          entered: m.couponOk,
          success: m.couponOk,
          failed: 0,
          duration: '1s',
        },
      ],
    };
  };
  return [
    smsBucket(buildReachId(aid, 'n4a'), '礼遇长短信', a),
    couponBucket(buildReachId(aid, 'n7a'), '礼遇发券', a),
    smsBucket(buildReachId(aid, 'n4b'), '简讯短短信', b),
    couponBucket(buildReachId(aid, 'n7b'), '简讯发券', b),
  ];
}

/** 节日关怀：发券节点（优惠券口径）演示指标，订单金额 = 订单数 × 客单价 128 */
function festivalCare4CouponMetrics(m: ReturnType<typeof festivalCare4BranchMetrics>) {
  const visitUsers = Math.floor(m.couponOk * 0.34);
  const writeOffUsers = Math.floor(visitUsers * 0.45);
  const orderUsers = Math.floor(visitUsers * 0.28);
  const orderCount = Math.floor(orderUsers * 1.25);
  return { visitUsers, writeOffUsers, orderUsers, orderCount, orderAmount: orderCount * 128 };
}

/** 节日关怀：固定监测汇总（不与「是否购买」等节点挂钩） */
function festivalCare4ReportSummary(entered = 12840) {
  const a = festivalCare4BranchMetrics(entered, 0.6, 0.94, 0.28);
  const b = festivalCare4BranchMetrics(entered, 0.4, 0.93, 0.26);
  const ca = festivalCare4CouponMetrics(a);
  const cb = festivalCare4CouponMetrics(b);
  /** 各短信节点先各自取整再求和，避免「全部触达」比两个 Tab 相加多/少 1 人 */
  const sa = fixedMonitorSummary({
    entered: a.entered,
    triggerSuccess: a.smsOk,
    triggerFail: a.smsFail,
    benefitIssued: a.couponOk,
    seed: 'ACT202603:reachA',
  });
  const sb = fixedMonitorSummary({
    entered: b.entered,
    triggerSuccess: b.smsOk,
    triggerFail: b.smsFail,
    benefitIssued: b.couponOk,
    seed: 'ACT202603:reachB',
  });
  const sms = {
    ...sa,
    entered,
    reachSuccess: sa.reachSuccess + sb.reachSuccess,
    reachFail: sa.reachFail + sb.reachFail,
    visitUsers: (sa.visitUsers || 0) + (sb.visitUsers || 0),
    participateUsers: (sa.participateUsers || 0) + (sb.participateUsers || 0),
    orderUsers: (sa.orderUsers || 0) + (sb.orderUsers || 0),
    benefitIssued: (sa.benefitIssued || 0) + (sb.benefitIssued || 0),
  };
  return {
    ...sms,
    /**
     * 全部触达的「触达成功 / 失败」按人去重，不把各节点相加：
     * 发券节点的人群是「短信成功但未转化」的子集，同一人被短信 + 发券各命中一次也会被重复计数，
     * 相加会出现「触达成功 + 失败 > 选人人数」。此处取短信成功率（= 至少一个节点成功的人数）。
     */
    reachSuccess: a.smsOk + b.smsOk,
    reachFail: a.smsFail + b.smsFail,
    /** 全部触达 tab 第二行：优惠券统计结果（两个发券节点合计） */
    couponVisitUsers: ca.visitUsers + cb.visitUsers,
    couponWriteOffUsers: ca.writeOffUsers + cb.writeOffUsers,
    couponOrderUsers: ca.orderUsers + cb.orderUsers,
    couponOrderCount: ca.orderCount + cb.orderCount,
    couponOrderAmount: ca.orderAmount + cb.orderAmount,
  };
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
      nodeName: '小程序发券',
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
  const coupon = nodes.find((n) => n.nodeName === '小程序发券');
  return fixedMonitorSummary({
    entered,
    triggerSuccess: sms?.success ?? 0,
    triggerFail: sms?.failed ?? 0,
    benefitIssued: coupon?.success ?? 0,
    seed: 'silent-wake-8',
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
    seed: 'birthday-blessing',
  });
}

/**
 * 通用（短信带短链）活动的固定指标：按活动 ID 稳定散列。
 * 同一活动在首页、运行结果、运行记录三处读到同一组数字，避免「每行都是 10,211」或两页两套数。
 * 演示区间：选人 4,200 ~ 11,080 人，短信送达率 86% ~ 94%。
 */
function genericActivityStats(id: string) {
  let h = 7;
  for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) % 100000;
  const entered = 4200 + (h % 9) * 860;
  const okRate = 0.86 + (Math.floor(h / 7) % 9) / 100;
  const reachSuccess = Math.floor(entered * okRate);
  return { entered, reachSuccess, reachFail: entered - reachSuccess };
}

/** 首页活动表与活动运行结果共用同一套报告汇总，保证转化人数 = 下单人数。 */
function activityReportMetrics(item: {
  id?: string;
  name?: string;
  activityId?: string;
  activityName?: string;
  reportProfile?: ReportProfile;
}) {
  /** 单触达演示活动：首页与运行结果共用同一份口径，避免两处数字打架 */
  const profile = item.reportProfile || 'generic';
  if (isAllReachDemo(item)) {
    return { summary: allReachDemoSummary(), reachBuckets: allReachDemoBuckets() };
  }
  if (isMulti7Demo(item)) {
    return { summary: multi7DemoSummary(), reachBuckets: multi7DemoBuckets() };
  }
  if (profile !== 'generic' && profile !== 'multi-reach') {
    const stats = REPORT_PROFILE_SEEDS[item.id || ''] || {
      entered: 12840,
      reachSuccess: 10211,
      reachFail: 329,
    };
    return {
      summary:
        profileReportSummary(
          profile,
          stats.entered,
          stats.reachSuccess,
          stats.reachFail,
          item.id || profile,
        ) ||
        fixedMonitorSummary({
          entered: stats.entered,
          triggerSuccess: stats.reachSuccess,
          triggerFail: stats.reachFail,
          seed: item.id || profile,
        }),
      reachBuckets: undefined,
    };
  }
  const summary = isSilentWake8(item)
    ? silentWake8ReportSummary(9600)
    : isFestivalCare4(item)
      ? festivalCare4ReportSummary(12840)
      : isBirthdayBlessing(item)
        ? birthdayBlessingReportSummary(2800)
        : (() => {
            const stats = genericActivityStats(item.id || 'generic');
            return fixedMonitorSummary({
              entered: stats.entered,
              triggerSuccess: stats.reachSuccess,
              triggerFail: stats.reachFail,
              benefitIssued: Math.floor(stats.reachSuccess * 0.08),
              seed: item.id || 'generic',
            });
          })();
  return {
    summary,
    reachBuckets: isFestivalCare4(item) ? festivalCare4ReachBuckets(12840) : undefined,
  };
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
  if (isAllReachDemo(item)) return allReachDemoReportNodes(input?.entered ?? 16000);
  if (isMulti7Demo(item)) return multi7DemoReportNodes(input?.entered ?? MULTI7_DEMO_ENTERED);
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

function buildApprovalMatrixCanvas(activityId: string): CanvasSnap {
  const smsContent =
    resolveSmsLibraryEntry('A')?.content ||
    '【重庆旅游云】专属优惠已到账，打开小程序查看详情。拒收请回复 R';
  const smsReachId = buildReachId(activityId, 'n3');
  const couponReachId = buildReachId(activityId, 'n4');
  const link = (source: string, target: string): DesignEdge => ({
    id: `e_${activityId}_${source}_${target}`,
    source,
    target,
    sourceSide: 'right',
    targetSide: 'left',
  });

  return {
    nodes: [
      {
        id: 'n1',
        name: '开始',
        type: '开始',
        config: '即时运行',
        meta: { execMode: 'immediate' },
        x: 100,
        y: 160,
      },
      {
        id: 'n2',
        name: '选人',
        type: '人群',
        config: '人群标签：审批矩阵目标人群',
        meta: {
          audienceSource: 'tag',
          tagKey: '行为类::审批矩阵目标人群',
          tagKeys: '行为类::审批矩阵目标人群',
          tagGroup: '行为类',
          tagName: '审批矩阵目标人群',
          audienceCenters: '长寿工惠,山城工惠',
        },
        x: 320,
        y: 160,
      },
      {
        id: 'n3',
        name: '发短信',
        type: '触达',
        config: smsContent,
        meta: {
          reachName: '审批矩阵短信',
          reachId: smsReachId,
          baseBatchKey: smsReachId,
          smsChannel: 'normal',
          smsTemplateKey: 'A',
          smsContent,
          smsMaxSend: '2',
        },
        x: 540,
        y: 160,
      },
      {
        id: 'n4',
        name: '小程序发券',
        type: '触达',
        config: '发券·会员日折扣券 ×1',
        meta: {
          reachName: '审批矩阵发券',
          reachId: couponReachId,
          baseBatchKey: couponReachId,
          couponId: '2104816892049805316',
          couponIds: '2104816892049805316',
          couponName: '会员日折扣券',
          couponNames: '会员日折扣券',
          couponCount: '1',
        },
        x: 760,
        y: 160,
      },
      {
        id: 'n5',
        name: '结束',
        type: '结束',
        config: '完成',
        x: 980,
        y: 160,
      },
    ],
    edges: [link('n1', 'n2'), link('n2', 'n3'), link('n3', 'n4'), link('n4', 'n5')],
  };
}

function recentActivityTimestamp(daysAgo: number, hour = 10, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(hour)}:${pad(minute)}:00`;
}

/** 单触达演示活动：开始 → 选人 → 一个触达 → 结束 */
function singleReachCanvas(
  activityId: string,
  reach: {
    name: string;
    config: string;
    audience: string;
    meta?: Record<string, any>;
  },
): CanvasSnap {
  const reachId = buildReachId(activityId, 'n3');
  const link = (source: string, target: string): DesignEdge => ({
    id: `e_${activityId}_${source}_${target}`,
    source,
    target,
    sourceSide: 'right',
    targetSide: 'left',
  });
  return {
    nodes: [
      {
        id: 'n1',
        name: '开始',
        type: '开始',
        config: '即时运行',
        meta: { execMode: 'immediate' },
        x: 100,
        y: 160,
      },
      {
        id: 'n2',
        name: '选人',
        type: '人群',
        config: reach.audience,
        meta: {
          audienceSource: 'tag',
          tagGroup: '行为类',
          tagName: reach.audience,
          tagKey: `行为类::${reach.audience}`,
          tagKeys: `行为类::${reach.audience}`,
        },
        x: 320,
        y: 160,
      },
      {
        id: 'n3',
        name: reach.name,
        type: '触达',
        config: reach.config,
        meta: { reachId, reachName: reach.config, ...(reach.meta || {}) },
        x: 560,
        y: 160,
      },
      { id: 'n4', name: '结束', type: '结束', config: '完成', x: 800, y: 160 },
    ],
    edges: [link('n1', 'n2'), link('n2', 'n3'), link('n3', 'n4')],
  };
}

/** 全触达演示活动的画布：开始 → 选人 → 并行 5 个触达 → 结束 */
function allReachDemoDesignNodes(): DesignNode[] {
  const rows = allReachDemoBranchRows();
  const middleY = 280;
  const reachMeta = (profile: ReportProfile, reachId: string, reachName: string) => {
    if (profile === 'coupon') {
      return { reachId, reachName, couponId: 'CP20261010001', couponIds: 'CP20261010001', couponCount: '1' };
    }
    if (profile === 'points' || profile === 'recharge') {
      return { reachId, reachName, points: '200' };
    }
    return profile === 'sms-link'
      ? {
          reachId,
          reachName,
          smsChannel: 'link',
          smsTemplateKey: 'B',
          smsContent: '【重庆旅游云】会员专享礼遇已到账，点击链接立即查看。拒收请回复 R',
          smsLinkUrl: 'https://m.cqlyy.com/act/all-reach',
        }
      : {
          reachId,
          reachName,
          smsChannel: 'normal',
          smsTemplateKey: 'A',
          smsContent: '【重庆旅游云】本月会员专属礼遇已到账，请留意后续推送。拒收请回复 R',
          smsLinkUrl: '',
        };
  };
  return [
    { id: 'n1', name: '开始', type: '开始', config: '即时运行', meta: { execMode: 'immediate' }, x: 80, y: middleY },
    {
      id: 'n2',
      name: '选人',
      type: '人群',
      config: '全平台活跃会员',
      meta: {
        audienceSource: 'tag',
        tagGroup: '行为类',
        tagName: '全平台活跃会员',
        tagKey: '行为类::全平台活跃会员',
        tagKeys: '行为类::全平台活跃会员',
      },
      x: 260,
      y: middleY,
    },
    ...rows.map((row, index) => ({
      id: row.key,
      name:
        row.profile === 'coupon'
          ? '小程序发券'
          : row.profile === 'points'
            ? '加积分'
            : row.profile === 'recharge'
              ? '充值'
              : '发短信',
      type: '触达',
      config: row.name,
      meta: reachMeta(row.profile, row.reachId, row.name),
      x: 480,
      y: 20 + index * 120,
    })),
    { id: 'n4', name: '结束', type: '结束', config: '完成', x: 700, y: middleY },
  ];
}

function allReachDemoDesignEdges(): DesignEdge[] {
  const rows = allReachDemoBranchRows();
  return [
    { id: `e_${ALL_REACH_DEMO_ID}_n1_n2`, source: 'n1', target: 'n2', sourceSide: 'right', targetSide: 'left' },
    ...rows.map((row) => ({
      id: `e_${ALL_REACH_DEMO_ID}_n2_${row.key}`,
      source: 'n2',
      target: row.key,
      sourceSide: 'right',
      targetSide: 'left',
    })),
    ...rows.map((row) => ({
      id: `e_${ALL_REACH_DEMO_ID}_${row.key}_n4`,
      source: row.key,
      target: 'n4',
      sourceSide: 'right',
      targetSide: 'left',
    })),
  ];
}

/** 七触达活动：开始 → 选人 → 7 路抽样 → 7 个触达 → 结束 */
const MULTI7_SMS_LINK =
  '【重庆旅游云】初冬会员权益已到账：满 300 减 60，温泉与山景民宿再享立减。点击链接查看到账权益与可用券。拒收请回复 R';
const MULTI7_SMS_PLAIN =
  '【重庆旅游云】初冬会员权益已备好，优惠券与出行指南请在小程序「我的卡包」查看。拒收请回复 R';

function multi7DemoDesignNodes(): DesignNode[] {
  const rows = multi7DemoBranchRows();
  const middleY = 380;
  const reachMeta = (row: (typeof rows)[number]) => {
    if (row.profile === 'coupon') {
      return {
        reachId: row.reachId,
        reachName: row.name,
        baseBatchKey: row.reachId,
        couponId: 'CP20261113001',
        couponIds: 'CP20261113001',
        couponName: '初冬满减券',
        couponNames: '初冬满减券',
        couponCount: '1',
      };
    }
    if (row.profile === 'points' || row.profile === 'recharge') {
      return { reachId: row.reachId, reachName: row.name, baseBatchKey: row.reachId, points: '200' };
    }
    if (row.channel === '订阅消息推送') {
      const linked = row.profile === 'sms-link';
      return {
        reachId: row.reachId,
        reachName: row.name,
        baseBatchKey: row.reachId,
        subscribePlatform: '文旅荟',
        subscribeTemplateId: linked ? 'sub-wlh-coupon' : 'sub-wlh-benefit',
        subscribeTemplateName: linked ? '卡券到账通知' : '会员权益变更通知',
      };
    }
    const linked = row.profile === 'sms-link';
    return {
      reachId: row.reachId,
      reachName: row.name,
      baseBatchKey: row.reachId,
      smsChannel: linked ? 'link' : 'normal',
      smsTemplateKey: linked ? 'B' : 'A',
      smsContent: linked ? MULTI7_SMS_LINK : MULTI7_SMS_PLAIN,
      smsLinkUrl: linked ? 'https://m.cqlyy.com/act/winter-benefit-2026' : '',
    };
  };
  return [
    { id: 'n1', name: '开始', type: '开始', config: '即时运行', meta: { execMode: 'immediate' }, x: 80, y: middleY },
    {
      id: 'n2',
      name: '选人',
      type: '人群',
      config: '初冬活跃会员',
      meta: {
        audienceSource: 'tag',
        tagGroup: '行为类',
        tagName: '初冬活跃会员',
        tagKey: '行为类::初冬活跃会员',
        tagKeys: '行为类::初冬活跃会员',
        audienceCenters: '文旅荟,国企优品,山城工惠,长寿工惠',
      },
      x: 260,
      y: middleY,
    },
    ...rows.map((row, index) => ({
      id: row.sampleKey,
      name: '随机抽取',
      type: '处理',
      config: `按比例抽取 ${Math.round(row.ratio * 100)}%`,
      meta: { sampleMode: 'ratio', sampleRatio: String(Math.round(row.ratio * 100)) },
      x: 440,
      y: 20 + index * 120,
    })),
    ...rows.map((row, index) => ({
      id: row.key,
      name: row.channel,
      type: '触达',
      config: row.name,
      meta: reachMeta(row),
      x: 640,
      y: 20 + index * 120,
    })),
    { id: 'n5', name: '结束', type: '结束', config: '完成', x: 860, y: middleY },
  ];
}

function multi7DemoDesignEdges(): DesignEdge[] {
  const rows = multi7DemoBranchRows();
  return [
    { id: `e_${MULTI7_DEMO_ID}_n1_n2`, source: 'n1', target: 'n2', sourceSide: 'right', targetSide: 'left' },
    ...rows.map((row) => ({
      id: `e_${MULTI7_DEMO_ID}_n2_${row.sampleKey}`,
      source: 'n2',
      target: row.sampleKey,
      sourceSide: 'right',
      targetSide: 'left',
    })),
    ...rows.map((row) => ({
      id: `e_${MULTI7_DEMO_ID}_${row.sampleKey}_${row.key}`,
      source: row.sampleKey,
      target: row.key,
      sourceSide: 'right',
      targetSide: 'left',
    })),
    ...rows.map((row) => ({
      id: `e_${MULTI7_DEMO_ID}_${row.key}_n5`,
      source: row.key,
      target: 'n5',
      sourceSide: 'right',
      targetSide: 'left',
    })),
  ];
}

/** 4 个单触达演示活动的运行结果基数（选人 / 触达成功 / 触达失败） */
const REPORT_PROFILE_SEEDS: Record<
  string,
  { entered: number; reachSuccess: number; reachFail: number }
> = {
  ACT_REPORT_SMS_NOLINK: { entered: 12860, reachSuccess: 12214, reachFail: 646 },
  ACT_REPORT_COUPON: { entered: 8420, reachSuccess: 8031, reachFail: 389 },
  ACT_REPORT_POINTS: { entered: 6780, reachSuccess: 6463, reachFail: 317 },
  ACT_REPORT_RECHARGE: { entered: 5240, reachSuccess: 5036, reachFail: 204 },
};

let activities: ActivityRow[] = Array.from({ length: 16 }).map((_, i) => {
  const status = ACTIVITY_STATUSES[i % ACTIVITY_STATUSES.length];
  const creator = APPROVER_POOL[i % 3];
  const approver = APPROVER_POOL[(i + 1) % 3];
  const createdAt = `2026-0${(i % 6) + 1}-${String(10 + (i % 15)).padStart(2, '0')} 10:00:00`;
  const executed =
    status === '进行中' || status === '已结束'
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
    canDelete: status !== '进行中',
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
  /** 多人群去重短信触达：草稿，五选人→去重→五短信→结束 */
  if (!activities.some((a) => a.id === 'ACT202630' || a.name === '多人群去重短信触达')) {
    activities.unshift({
      id: 'ACT202630',
      name: '多人群去重短信触达',
      status: '草稿',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-10-20 10:00:00',
      periodic: false,
      mine: true,
      approver: 'WangSiyi',
      canEdit: true,
      canDelete: true,
      pinned: false,
      centers: seedCenters(3),
    });
  }
  /** 优惠券到期提醒：原草稿改名为「…-1」，状态仍草稿；另增进行中正本 */
  {
    const draftCe = activities.find((a) => a.id === 'ACT202631');
    if (draftCe) {
      draftCe.name = '优惠券到期提醒短信-1';
      // 状态保持原样（种子为草稿）
    } else if (!activities.some((a) => a.name === '优惠券到期提醒短信-1')) {
      activities.unshift({
        id: 'ACT202631',
        name: '优惠券到期提醒短信-1',
        status: '草稿',
        catalog: '文旅营销',
        creator: 'demo',
        createdAt: '2026-10-20 11:00:00',
        periodic: true,
        mine: true,
        approver: 'WangSiyi',
        canEdit: true,
        canDelete: true,
        pinned: false,
        centers: seedCenters(4),
      });
    }
    if (!activities.some((a) => a.id === 'ACT202632' || a.name === '优惠券到期提醒短信')) {
      activities.unshift({
        id: 'ACT202632',
        name: '优惠券到期提醒短信',
        status: '进行中',
        catalog: '文旅营销',
        creator: 'demo',
        createdAt: '2026-10-20 11:00:00',
        executedAt: '2026-10-22 10:00:00',
        periodic: true,
        mine: true,
        approver: 'WangSiyi',
        canEdit: false,
        canDelete: false,
        pinned: false,
        centers: seedCenters(4),
      });
    }
  }
  /** 已结束活动的真实记录样例：首页趋势图按各自起止时间铺平顶色块，四段互不重叠便于对照。 */
  const recentTrendActivitySeeds: ActivityRow[] = [
    {
      id: 'ACT_TREND_DEMO_1',
      name: '文旅荟会员回访活动',
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: recentActivityTimestamp(9, 9, 0),
      executedAt: recentActivityTimestamp(8, 10, 0),
      endAt: recentActivityTimestamp(5, 13, 30),
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['文旅荟'],
    },
    {
      id: 'ACT_TREND_DEMO_2',
      name: '国企优品会员日触达',
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: recentActivityTimestamp(15, 9, 0),
      executedAt: recentActivityTimestamp(14, 10, 0),
      endAt: recentActivityTimestamp(12, 18, 0),
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['国企优品', '山城工惠'],
    },
    {
      id: 'ACT_TREND_DEMO_3',
      name: '山城工惠秋日权益活动',
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: recentActivityTimestamp(13, 10, 0),
      executedAt: recentActivityTimestamp(13, 15, 0),
      endAt: recentActivityTimestamp(10, 9, 0),
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['山城工惠'],
    },
    {
      id: 'ACT_TREND_DEMO_4',
      name: '长寿工惠活跃会员召回',
      status: '进行中',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: recentActivityTimestamp(2, 9, 0),
      executedAt: recentActivityTimestamp(2, 10, 0),
      periodic: true,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: false,
      pinned: false,
      centers: ['长寿工惠'],
    },
  ];
  recentTrendActivitySeeds.forEach((activity) => {
    if (!activities.some((existing) => existing.id === activity.id)) activities.unshift(activity);
  });

  /** 已结束活动必须有运行时间 */
  activities.forEach((a) => {
    if (a.status === '已结束' && !a.executedAt) {
      a.executedAt = a.createdAt?.replace('10:00:00', '09:30:00') || '2026-07-08 10:00:00';
    }
  });
  /** 审批矩阵演示：补齐本人/非本人 × 六种状态中缺失的三个单元 */
  const approvalMatrixActivities: ActivityRow[] = [
    {
      id: 'ACT_MATRIX_SELF_REJECTED',
      name: '审批矩阵-本人已驳回',
      status: '已驳回',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-10-23 09:00:00',
      periodic: false,
      mine: true,
      approver: 'WangSiyi',
      canEdit: true,
      canDelete: true,
      pinned: false,
      centers: ['长寿工惠', '山城工惠'],
      ...buildApprovalMatrixCanvas('ACT_MATRIX_SELF_REJECTED'),
    },
    {
      id: 'ACT_MATRIX_OTHER_APPROVED',
      name: '审批矩阵-非本人已通过',
      status: '已通过',
      catalog: '文旅营销',
      creator: 'WangSiyi',
      createdAt: '2026-10-23 10:00:00',
      executedAt: '2026-10-24 09:30:00',
      periodic: false,
      mine: false,
      approver: 'JiangYajuan',
      canEdit: true,
      canDelete: true,
      pinned: false,
      centers: ['长寿工惠', '山城工惠'],
      ...buildApprovalMatrixCanvas('ACT_MATRIX_OTHER_APPROVED'),
    },
    {
      id: 'ACT_MATRIX_OTHER_REJECTED',
      name: '审批矩阵-非本人已驳回',
      status: '已驳回',
      catalog: '文旅营销',
      creator: 'JiangYajuan',
      createdAt: '2026-10-23 11:00:00',
      periodic: false,
      mine: false,
      approver: 'WangSiyi',
      canEdit: true,
      canDelete: true,
      pinned: false,
      centers: ['长寿工惠', '山城工惠'],
      ...buildApprovalMatrixCanvas('ACT_MATRIX_OTHER_REJECTED'),
    },
    {
      id: 'ACT_MATRIX_SELF_APPROVED',
      name: '审批矩阵-本人已通过',
      status: '已通过',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-10-24 09:00:00',
      executedAt: '2026-10-25 09:30:00',
      periodic: false,
      mine: true,
      approver: 'WangSiyi',
      canEdit: true,
      canDelete: true,
      pinned: false,
      centers: ['长寿工惠', '山城工惠'],
      ...buildApprovalMatrixCanvas('ACT_MATRIX_SELF_APPROVED'),
    },
  ];
  approvalMatrixActivities.forEach((activity) => {
    if (!activities.some((existing) => existing.id === activity.id)) {
      activities.push(activity);
    }
  });

  /**
   * 4 个单触达「已结束」活动：用于演示不同触达方式的运行结果口径
   * 1) 短信（无短链）：访问/参与/转化无法归因 → --，窗口 30 天
   * 2) 优惠券：访问小程序 / 核销 / 订单人数 / 订单金额，窗口 30 天
   * 3) 积分：访问小程序 / 订单人数 / 订单金额，窗口 30 天
   * 4) 充值：访问小程序 / 订单人数 / 订单金额，窗口 30 天
   */
  const reportProfileSeeds: ActivityRow[] = [
    {
      id: 'ACT_REPORT_SMS_NOLINK',
      name: '会员关怀短信触达（无短链）',
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-07-18 09:00:00',
      executedAt: '2026-07-20 10:00:00',
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['文旅荟', '长寿工惠'],
      reportProfile: 'sms-no-link',
      ...singleReachCanvas('ACT_REPORT_SMS_NOLINK', {
        name: '发短信',
        config: '会员关怀·无短链',
        audience: '近90天沉默会员',
        meta: {
          smsChannel: 'normal',
          smsTemplateKey: 'A',
          smsContent: '【重庆旅游云】本月会员专属礼遇已到账，请留意后续推送。拒收请回复 R',
          smsLinkUrl: '',
          smsChannelCode: '',
        },
      }),
    },
    {
      id: 'ACT_REPORT_COUPON',
      name: '文旅荟优惠券专享',
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-09-12 10:00:00',
      executedAt: '2026-09-15 10:00:00',
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['文旅荟'],
      reportProfile: 'coupon',
      ...singleReachCanvas('ACT_REPORT_COUPON', {
        name: '小程序发券',
        config: '文旅荟满减券',
        audience: '文旅荟高活跃会员',
        meta: {
          couponId: 'CP20260915001',
          couponIds: 'CP20260915001',
          couponCount: '1',
        },
      }),
    },
    {
      id: 'ACT_REPORT_POINTS',
      name: '文旅荟积分回馈',
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-09-19 10:00:00',
      executedAt: '2026-09-22 10:00:00',
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['文旅荟'],
      reportProfile: 'points',
      ...singleReachCanvas('ACT_REPORT_POINTS', {
        name: '加积分',
        config: '赠送 200 积分',
        audience: '文旅荟积分会员',
        meta: { points: '200' },
      }),
    },
    {
      id: 'ACT_REPORT_RECHARGE',
      name: '国企优品充值权益',
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-09-25 10:00:00',
      executedAt: '2026-09-28 10:00:00',
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['国企优品', '山城工惠'],
      reportProfile: 'recharge',
      ...singleReachCanvas('ACT_REPORT_RECHARGE', {
        name: '充值',
        config: '充值 200 优品值',
        audience: '国企优品沉睡会员',
        meta: { points: '200' },
      }),
    },
    {
      id: ALL_REACH_DEMO_ID,
      name: ALL_REACH_DEMO_NAME,
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-10-08 10:00:00',
      executedAt: '2026-10-10 10:00:00',
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['文旅荟', '国企优品', '山城工惠', '长寿工惠'],
      reportProfile: 'multi-reach',
      nodes: allReachDemoDesignNodes(),
      edges: allReachDemoDesignEdges(),
    },
    {
      id: MULTI7_DEMO_ID,
      name: MULTI7_DEMO_NAME,
      status: '已结束',
      catalog: '文旅营销',
      creator: 'demo',
      createdAt: '2026-11-11 15:20:00',
      executedAt: '2026-11-13 09:30:00',
      endAt: '2026-11-15 18:00:00',
      periodic: false,
      mine: true,
      approver: 'demo',
      canEdit: false,
      canDelete: true,
      pinned: false,
      centers: ['文旅荟', '国企优品', '山城工惠', '长寿工惠'],
      reportProfile: 'multi-reach',
      nodes: multi7DemoDesignNodes(),
      edges: multi7DemoDesignEdges(),
    },
  ];
  reportProfileSeeds.forEach((activity) => {
    if (!activities.some((existing) => existing.id === activity.id)) {
      activities.unshift(activity);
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
    endAt: a.endAt,
    periodic: a.periodic,
    createdAt: a.createdAt,
    pinned: a.pinned,
    creator: a.creator,
  }));
}

function findActivityRow(id: string) {
  return activities.find((a) => a.id === id);
}

/**
 * 生成不重复的活动 ID。
 * 原实现 `Date.now() % 1000000` 在同毫秒内连续建/复制会撞号，
 * 撞号后列表出现重复主键、画布快照互相覆盖，故此处探测占用后再取号。
 */
function nextActivityId() {
  const base = Date.now();
  for (let i = 0; i < 1000; i += 1) {
    const id = `ACT${(base + i) % 1000000}`;
    if (!activities.some((a) => a.id === id)) return id;
  }
  return `ACT${(base + 1000) % 1000000}`;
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
  return !['待审批', '进行中', '已结束'].includes(String(status || ''));
}

function isExecutedActivityStatus(status: string) {
  return ['进行中', '已结束'].includes(status);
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
    remark: '生日前 3 天发送祝福短信 + 生日券',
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
    remark: [
      '新客入园后 24 小时内推送欢迎礼包',
      '复购满 2 次触发游轮升舱券',
      '生日当月专属关怀触达',
      '连续 90 天未到店自动召回',
    ][i % 4],
    centers: seedCenters(i),
  })),
];

hydrateCanvasesFromStorage();

type ExecRecord = {
  id: string;
  activityId: string;
  activityName: string;
  reportProfile?: ReportProfile;
  periodic: boolean;
  /** latest = 活动最近一次运行（与运行结果同源）；previous = 历史某次运行（按本条自身口径） */
  variant: 'latest' | 'previous';
  status: string;
  startAt: string;
  endAt: string;
  targetCount: number;
  reachSuccess: number;
  reachFail: number;
  centers: string[];
};

/**
 * 运行记录：直接取自真实活动（已进入运行态且有运行时间），
 * 目标 / 触达成功 / 触达失败与活动运行结果同源（activityReportMetrics），
 * 避免同一活动在「运行记录」与「运行结果」出现两套人数。
 */
const activityExecRecords: ExecRecord[] = (() => {
  const executed = activities.filter(
    (a) => a.executedAt && ['进行中', '已结束'].includes(a.status),
  );
  const rows: ExecRecord[] = executed.map((activity, i) => {
    const summary = activityReportMetrics(activity).summary as any;
    const running = activity.status === '进行中';
    const startAt = String(activity.executedAt);
    return {
      id: `AER${i + 1}`,
      activityId: activity.id,
      activityName: activity.name,
      reportProfile: activity.reportProfile,
      periodic: Boolean(activity.periodic),
      variant: 'latest',
      status: running ? '运行中' : '成功',
      startAt,
      endAt: running ? '' : shiftDateTime(startAt, 40),
      targetCount: summary.entered,
      reachSuccess: summary.reachSuccess,
      reachFail: summary.reachFail,
      centers: activity.centers || [],
    };
  });
  /**
   * 周期活动补一条「上一次运行」记录，用于演示失败 / 部分成功状态。
   * 该次运行与最近一次不是同一批结果，因此单列 variant=previous，报告页按这条自身的人数展示。
   */
  const previousSeeds: Array<{ id: string; status: string; okRate: number }> = [
    { id: 'ACT202604', status: '失败', okRate: 0 },
    { id: 'ACT202609', status: '部分成功', okRate: 0.86 },
  ];
  previousSeeds.forEach((seed, idx) => {
    const activity = executed.find((a) => a.id === seed.id);
    if (!activity) return;
    const { entered } = genericActivityStats(activity.id);
    const reachSuccess = Math.floor(entered * seed.okRate);
    const startAt = shiftDateTime(String(activity.executedAt), -6 * 24 * 60);
    rows.push({
      id: `AER2${idx + 1}`,
      activityId: activity.id,
      activityName: activity.name,
      reportProfile: activity.reportProfile,
      periodic: Boolean(activity.periodic),
      variant: 'previous',
      status: seed.status,
      startAt,
      endAt: shiftDateTime(startAt, 12),
      targetCount: entered,
      reachSuccess,
      reachFail: entered - reachSuccess,
      centers: activity.centers || [],
    });
  });
  return rows.sort((a, b) => (a.startAt < b.startAt ? 1 : -1));
})();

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
    handler: ({ params }) => {
      const overview = buildAnalyticsOverview(
        String(params.centers || ''),
        String(params.salesRange || params.range || 'month'),
        String(params.topRange || params.range || 'week'),
        String(params.assetRange || 'month'),
        String(params.memberCenters || params.centers || ''),
        getActivitySourceForAnalytics(),
        String(params.activityCreator || ''),
        String(params.channelRange || 'month'),
        String(params.productRange || 'month'),
      );
      /**
       * 首页「营销活动」只展示含短信触达节点的活动：
       * - 无短信节点的活动（仅发券 / 积分 / 充值）整行剔除；
       * - 单短信节点活动：一行，指标取该活动运行结果；
       * - 多短信节点活动（如中秋团圆礼遇触达）：父行为各短信节点之和，子行为各短信节点。
       */
      const sumOrNull = (list: any[], key: string) =>
        list.some((x) => x[key] == null) ? null : list.reduce((s, x) => s + (x[key] || 0), 0);
      overview.topActivities = overview.topActivities
        .map((row) => {
          const [activityId] = row.id.split('::');
          const activity = findActivityRow(activityId);
          if (!activity) return row;
          const profile = (activity.reportProfile || 'generic') as ReportProfile;
          /** 发券 / 积分 / 充值 三类没有短信节点，不在首页展示 */
          if (profile === 'coupon' || profile === 'points' || profile === 'recharge') return null;
          const reportMetrics = activityReportMetrics(activity);
          /** 分桶里只保留短信节点（coupon 分桶为发券节点；订阅消息、积分、充值不进短信榜单） */
          const smsBuckets = (reportMetrics.reachBuckets || []).filter(
            (bucket) =>
              (bucket.profile === 'sms-link' || bucket.profile === 'sms-no-link') &&
              (!bucket.channel || bucket.channel === '发短信'),
          );
          const summary = smsBuckets[0]?.summary || reportMetrics.summary;
          if (smsBuckets.length > 1) {
            const children = smsBuckets.map((bucket) => ({
              id: `${activity.id}::${bucket.id}`,
              name: bucket.name,
              status: row.status,
              /** 触达人数取该节点触达成功人数，与运行结果同口径 */
              reachUsers: bucket.summary.reachSuccess ?? 0,
              visitUsers: bucket.summary.visitUsers ?? null,
              participateUsers: bucket.summary.participateUsers ?? null,
              convertUsers: bucket.summary.orderUsers ?? null,
              channel: '短信',
              activityTime: row.activityTime,
            }));
            return {
              ...row,
              reachUsers: children.reduce((s, x) => s + x.reachUsers, 0),
              visitUsers: sumOrNull(children, 'visitUsers'),
              participateUsers: sumOrNull(children, 'participateUsers'),
              convertUsers: sumOrNull(children, 'convertUsers'),
              children,
            } as any;
          }
          return {
            ...row,
            reachUsers: summary.reachSuccess ?? row.reachUsers,
            /** 与运行结果同源；无法归因（短信无短链）时为 null，首页显示 -- */
            visitUsers: summary.visitUsers ?? null,
            participateUsers: summary.participateUsers ?? null,
            convertUsers: summary.orderUsers ?? null,
          } as any;
        })
        .filter(Boolean) as typeof overview.topActivities;
      return { success: true, data: overview };
    },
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
              touchStatus: '已触达',
              visited: '是',
              participated: '是',
              converted: '是',
              executedAt: '2026-07-08 10:00:00',
            },
            {
              activityId: 'ACT202607',
              activityName: '沉默大会员唤醒',
              crowdName: '惠游重庆新客礼遇',
              channel: '小程序发券',
              result: '成功',
              touchStatus: '已触达',
              visited: '是',
              participated: '否',
              converted: '否',
              executedAt: '2026-07-05 09:30:00',
            },
            {
              activityId: 'ACT202605',
              activityName: '乐和乐都亲子年卡召回',
              crowdName: '亲子乐园年卡意向客',
              channel: '短信',
              result: '成功',
              touchStatus: '已触达',
              visited: '否',
              participated: '否',
              converted: '否',
              executedAt: '2026-06-28 14:00:00',
            },
            {
              activityId: 'ACT202604',
              activityName: '高价值客户专属礼',
              crowdName: '国企优品高价值客户',
              channel: '订阅消息推送',
              result: '成功',
              touchStatus: '未触达',
              visited: '否',
              participated: '否',
              converted: '否',
              executedAt: '2026-06-20 11:00:00',
            },
          ],
          dynamics: [
            {
              id: 'd1',
              time: '2026-10-28 08:15:00',
              type: '登录',
              content: '登录惠游重庆小程序',
            },
            {
              id: 'd2',
              time: '2026-10-27 18:00:00',
              type: '评价',
              content: '对主订单号 2109588294996295682 评分 5 分：体验很好',
            },
            {
              id: 'd3',
              time: '2026-10-26 12:05:00',
              type: '积分',
              content: '下单获得积分 +198',
            },
            {
              id: 'd4',
              time: '2026-10-26 12:00:00',
              type: '优惠券',
              content: '核销优惠券「召回券」（主订单号 2109588294996295682）',
            },
            {
              id: 'd5',
              time: '2026-10-25 09:10:00',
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
              time: '2026-10-25 09:10:00',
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
        list = list.filter((x) => userKeywordMatched(x.creator, String(creator)));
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
        list = list.filter((x) => isSameUser(x.creator, String(currentUser)));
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
          asOf: localDateTime(),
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
      const ts = localDateTime();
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
      const ts = localDateTime();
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
      const ts = localDateTime();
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
    method: 'POST',
    path: '/api/crowd-marketing/selection-sessions',
    handler: ({ data }) => {
      const body = data || {};
      const token = `sel_${Date.now().toString(36)}_${(++selectionSequence).toString(36)}`;
      const session: SelectionSession = {
        token,
        activityId: String(body.activityId || ''),
        reachId: body.reachId ? String(body.reachId) : undefined,
        filters: body.filters && typeof body.filters === 'object' ? body.filters : {},
        totalCount: Math.max(0, Number(body.totalCount) || 0),
        excludeMemberIds: [],
        createdAt: new Date().toISOString(),
      };
      selectionSessions.set(token, session);
      return { success: true, data: session };
    },
  },
  {
    method: 'PATCH',
    path: '/api/crowd-marketing/selection-sessions/:token',
    handler: ({ pathParams, data }) => {
      const token = String(pathParams?.token || '');
      const session = selectionSessions.get(token);
      if (!session) return { success: false, errorMessage: '选择状态已失效，请重新全选' };
      const excludeMemberIds: string[] = Array.isArray(data?.excludeMemberIds)
        ? Array.from(new Set(data.excludeMemberIds.map((value: unknown) => String(value))))
        : [];
      session.excludeMemberIds = excludeMemberIds;
      return {
        success: true,
        data: {
          token: session.token,
          totalCount: session.totalCount,
          excludeMemberIds: session.excludeMemberIds,
          selectedCount: Math.max(0, session.totalCount - session.excludeMemberIds.length),
        },
      };
    },
  },
  {
    method: 'POST',
    path: '/api/tag-center/secondary-tags',
    handler: ({ data }) => {
      const body = data || {};
      const tag = String(body.tag || '').trim();
      const selectionToken = String(body.selectionToken || '').trim();
      const selection = selectionToken ? selectionSessions.get(selectionToken) : undefined;
      if (selectionToken && !selection) {
        return { success: false, errorMessage: '选择状态已失效，请重新全选' };
      }
      const excludeMemberIds: string[] = Array.isArray(body.excludeMemberIds)
        ? Array.from(new Set(body.excludeMemberIds.map((value: unknown) => String(value))))
        : selection?.excludeMemberIds || [];
      const activityName = String(
        body.activityName || (selection?.activityId ? `活动 ${selection.activityId}` : ''),
      ).trim() || '营销活动';
      const creator = String(body.creator || 'demo').trim() || 'demo';
      const now = String(body.createdAt || localDateTime());
      if (!tag) return { success: false, errorMessage: '请填写标签名称' };
      if (secondaryTags.some((item) => item.tag === tag)) {
        return { success: false, errorMessage: '标签名称已存在，请换一个名称' };
      }
      const item: SecondaryTagMeta = {
        group: '二次打标',
        tag,
        description: String(body.description || '').trim() || undefined,
        centers: migrateCentersList(body.centers).length
          ? migrateCentersList(body.centers)
          : [MARKETING_CENTERS[0]],
        creator,
        createdAt: now,
        updatedAt: now,
        activityName,
        count: selection
          ? Math.max(0, selection.totalCount - excludeMemberIds.length)
          : Number(body.count) || 0,
        memberIds: selectionToken
          ? undefined
          : Array.isArray(body.memberIds)
            ? body.memberIds.map(String)
            : undefined,
        selectionToken: selectionToken || undefined,
        excludeMemberIds: selectionToken ? excludeMemberIds : undefined,
      };
      secondaryTags = [item, ...secondaryTags];
      persistSecondaryTags();
      return { success: true, data: item };
    },
  },
  {
    /** 给已勾选会员打上「已存在的」二次打标标签（不新建标签） */
    method: 'POST',
    path: '/api/tag-center/secondary-tags/apply',
    handler: ({ data }) => {
      const body = data || {};
      const tag = String(body.tag || '').trim();
      if (!tag) return { success: false, errorMessage: '请选择二次打标标签' };
      const item = secondaryTags.find((x) => x.tag === tag);
      if (!item) return { success: false, errorMessage: '二次打标标签不存在' };
      const selectionToken = String(body.selectionToken || '').trim();
      const selection = selectionToken ? selectionSessions.get(selectionToken) : undefined;
      const excludeMemberIds: string[] = Array.isArray(body.excludeMemberIds)
        ? Array.from(new Set(body.excludeMemberIds.map((value: unknown) => String(value))))
        : item.excludeMemberIds || [];
      const memberIds: string[] | undefined = Array.isArray(body.memberIds)
        ? Array.from(new Set<string>(body.memberIds.map((value: unknown) => String(value))))
        : undefined;
      const delta = memberIds?.length
        ? memberIds.filter((id) => !(item.memberIds || []).includes(id)).length
        : selection
          ? Math.max(0, selection.totalCount - excludeMemberIds.length)
          : Number(body.count) || 0;
      const mergedIds = memberIds?.length
        ? Array.from(new Set([...(item.memberIds || []), ...memberIds]))
        : item.memberIds;
      const nextCenters = Array.from(
        new Set([...(item.centers || []), ...migrateCentersList(body.centers)]),
      );
      const next: SecondaryTagMeta = {
        ...item,
        centers: nextCenters.length ? nextCenters : item.centers,
        count: (item.count || 0) + delta,
        memberIds: mergedIds,
        updatedAt: localDateTime(),
      };
      secondaryTags = secondaryTags.map((x) => (x.tag === tag ? next : x));
      persistSecondaryTags();
      return { success: true, data: next };
    },
  },
  {
    method: 'PUT',
    path: '/api/tag-center/secondary-tags',
    handler: ({ data }) => {
      const body = data || {};
      const currentTag = String(body.currentTag || '').trim();
      const nextTag = String(body.tag || currentTag).trim();
      const item = secondaryTags.find((x) => x.tag === currentTag);
      if (!item) return { success: false, errorMessage: '二次打标标签不存在' };
      if (!nextTag) return { success: false, errorMessage: '请填写标签名称' };
      if (secondaryTags.some((x) => x.tag === nextTag && x.tag !== currentTag)) {
        return { success: false, errorMessage: '标签名称已存在，请换一个名称' };
      }
      const next = { ...item, tag: nextTag, description: String(body.description || '').trim() || undefined };
      secondaryTags = secondaryTags.map((x) => (x.tag === currentTag ? next : x));
      persistSecondaryTags();
      return { success: true, data: next };
    },
  },
  {
    method: 'DELETE',
    path: '/api/tag-center/secondary-tags',
    handler: ({ data }) => {
      const tag = String(data?.tag || '').trim();
      const before = secondaryTags.length;
      secondaryTags = secondaryTags.filter((x) => x.tag !== tag);
      if (secondaryTags.length === before) {
        return { success: false, errorMessage: '二次打标标签不存在' };
      }
      if (SECONDARY_TAG_SEEDS.some((seed) => seed.tag === tag)) {
        secondaryTagDeleted.add(tag);
        persistSecondaryTagDeleted();
      }
      persistSecondaryTags();
      return { success: true };
    },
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
          scopeCenters?: string[];
          calcStatus?: string;
          calcError?: string;
          enabled?: boolean;
          marketingCount?: number;
        }
      >();
      tagRules.forEach((r) => {
        const key = `${r.targetTag.group}::${r.targetTag.tag}`;
        const ruleScope = ruleScopeCenters(r);
        const scopeCenters: string[] = ruleScope.length
          ? ruleScope
          : resolvePersonTagCenters(r.targetTag.group, r.targetTag.tag);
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
          centers: matchedMemberCenters(r.targetTag.group, r.targetTag.tag, scopeCenters),
          scopeCenters,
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
      /** 营销次数：营销活动画布「选人」引用该标签的次数（无引用时给稳定示例值） */
      const marketingRefs: Record<string, number> = {};
      const bumpRefs = (raw?: unknown) => {
        String(raw || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .forEach((k) => {
            marketingRefs[k] = (marketingRefs[k] || 0) + 1;
          });
      };
      activities.forEach((a: any) => {
        bumpRefs(a.tagKeys);
        (Array.isArray(a.nodes) && a.nodes.length ? a.nodes : resolveDesignNodes(a)).forEach(
          (n: any) => bumpRefs(n?.meta?.tagKeys),
        );
      });
      const marketingCountOf = (key: string) => {
        if (marketingRefs[key]) return marketingRefs[key];
        let h = 0;
        for (let i = 0; i < key.length; i += 1) h = (h * 31 + key.charCodeAt(i)) % 997;
        return h % 8;
      };
      const data = Array.from(map.values()).map((row) => ({
        ...row,
        count:
          row.calcStatus === 'calculating' || row.calcStatus === 'failed'
            ? 0
            : counts[`${row.group}::${row.tag}`] ?? 0,
        marketingCount: marketingCountOf(`${row.group}::${row.tag}`),
        centers: row.centers || [],
      }));
      secondaryTags.forEach((item) => {
        data.push({
          group: item.group,
          tag: item.tag,
          count: item.count,
          marketingCount: marketingCountOf(`${item.group}::${item.tag}`),
          description: item.description,
          creator: item.creator,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          centers: item.centers,
          calcStatus: 'success',
          enabled: true,
        });
      });
      Object.keys(counts).forEach((key) => {
        if (!map.has(key)) {
          const [group, tag] = key.split('::');
          data.push({
            group,
            tag,
            count: counts[key],
            marketingCount: marketingCountOf(`${group}::${tag}`),
            centers: matchedMemberCenters(group, tag),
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
      list = list.map((rule) => {
        const groupCenters = Array.from(
          new Set((rule.conditions.ruleGroups || []).flatMap((group) => group.centers || [])),
        );
        return {
          ...rule,
          centers: groupCenters.length
            ? groupCenters
            : rule.centers?.length
              ? rule.centers
              : resolvePersonTagCenters(rule.targetTag.group, rule.targetTag.tag),
        };
      });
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
      const ts = localDateTime();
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
      const ts = localDateTime();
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
      let body: any = data || {};
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          body = {};
        }
      }
      const conditions = body.conditions || {};
      const centers = Array.isArray(body.centers) ? body.centers.map(String) : undefined;
      // 与正式计算同口径（组内匹配 + 组间按会员去重），保证第三步人数与列表覆盖人数一致
      const count = matchMembersByGroups(conditions, centers).size;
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
        undefined,
        Array.isArray(body.centers) ? body.centers.map(String) : [],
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
        updatedAt: localDateTime(),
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
      const ts = localDateTime();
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
        list = list.filter((x) => userKeywordMatched(x.creator, String(creatorSearch)));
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
        productCount: PRODUCT_SKU_TOTALS.productCount,
        skuCount: PRODUCT_SKU_TOTALS.skuCount,
        productTotal: PRODUCT_SKU_TOTALS.productCount,
        skuTotal: PRODUCT_SKU_TOTALS.skuCount,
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
    /** 删除前查询占用情况：哪些营销活动的「发短信」节点用了该模板 */
    method: 'GET',
    path: '/api/system/sms-templates/:id/usage',
    handler: ({ pathParams }) => {
      const id = String(pathParams?.id || '');
      const used = activities
        .map((act) => ({
          act,
          nodes:
            Array.isArray(act.nodes) && act.nodes.length ? act.nodes : resolveDesignNodes(act),
        }))
        .filter(({ nodes }) =>
          ((nodes || []) as Array<{ meta?: Record<string, any> }>).some(
            (n) => String(n?.meta?.smsTemplateKey || '') === id,
          ),
        )
        .map(({ act }) => ({ id: act.id, name: act.name, status: act.status }));
      return { success: true, data: used };
    },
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
          id: '2104816892049805301',
          name: '全平台通用满减券',
          type: '减免',
          validFrom: '2026-01-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 60000,
          tip: '满100减10',
          center: '通用券',
        },
        {
          id: '2104816892049805302',
          name: '全平台通用折扣券',
          type: '折扣',
          validFrom: '2026-01-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 40000,
          tip: '95折',
          center: '通用券',
        },
        {
          id: '2104816892049805314',
          name: '中秋满减券',
          type: '减免',
          validFrom: '2026-09-01 00:00:00',
          validTo: '2026-09-30 23:59:59',
          stock: 50000,
          tip: '满100减20',
          center: '文旅荟',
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
          id: '2104816892049805322',
          name: '通用会员礼遇券',
          type: '减免',
          validFrom: '2026-03-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 30000,
          tip: '满200减20',
          center: '通用券',
        },
        {
          id: '2104816892049805323',
          name: '国企优品品牌折扣券',
          type: '折扣',
          validFrom: '2026-06-10 00:00:00',
          validTo: '2026-06-30 23:59:59',
          stock: 12000,
          tip: '8.5折',
          center: '国企优品',
        },
        {
          id: '2104816892049805324',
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
          center: '文旅荟',
        },
        {
          id: '2104816892049805321',
          name: '周末游折扣券',
          type: '折扣',
          validFrom: '2026-07-01 00:00:00',
          validTo: '2026-09-30 23:59:59',
          stock: 15000,
          tip: '9.5折',
          center: '文旅荟',
        },
      ];
      const expanded = [
        ...all,
        ...Array.from({ length: 7 }, (_, i) => ({
          id: `210481689204980536${i}`,
          name: `通用平台礼遇券${i + 1}`,
          type: i % 2 === 0 ? '减免' : '折扣',
          validFrom: '2026-01-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 20000 + i * 1000,
          tip: i % 2 === 0 ? '满100减10' : '95折',
          center: '通用券',
        })),
        ...Array.from({ length: 17 }, (_, i) => ({
          id: `21048168920498054${String(i).padStart(2, '0')}`,
          name: `文旅荟会员专享券${i + 1}`,
          type: i % 2 === 0 ? '减免' : '折扣',
          validFrom: '2026-01-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 9000 + i * 1000,
          tip: i % 2 === 0 ? '满200减20' : '9折',
          center: '文旅荟',
        })),
        ...Array.from({ length: 28 }, (_, i) => ({
          id: `21048168920498055${String(i).padStart(2, '0')}`,
          name: `国企优品品牌券${i + 1}`,
          type: i % 2 === 0 ? '折扣' : '减免',
          validFrom: '2026-01-01 00:00:00',
          validTo: '2026-12-31 23:59:59',
          stock: 7000 + i * 800,
          tip: i % 2 === 0 ? '85折' : '满300减30',
          center: '国企优品',
        })),
      ];
      const center = params.center ? String(params.center) : '';
      const keyword = String(params.keyword || '').trim();
      const type = String(params.type || '').trim();
      let list = center ? expanded.filter((c) => c.center === center) : [...expanded];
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
      // 「周期活动」取开始节点运行方式（周期性运行），随画布实时变化
      list = list.map((x) => ({
        ...x,
        periodic: isPeriodicStartNode(
          Array.isArray(x.nodes) && x.nodes.length ? x.nodes : resolveDesignNodes(x),
        ),
      }));
      if (catalog && catalog !== '所有' && catalog !== '全部') {
        list = list.filter((x) => x.catalog === catalog);
      }
      if (keyword) {
        list = list.filter((x) => x.name.includes(String(keyword)));
      }
      if (status && status !== '全部') list = list.filter((x) => x.status === status);
      if (creator) list = list.filter((x) => userKeywordMatched(x.creator, creator));
      if (center) list = list.filter((x) => (x.centers || []).includes(String(center)));
      if (periodic === '是') list = list.filter((x) => x.periodic);
      if (periodic === '否') list = list.filter((x) => !x.periodic);
      if (onlyPeriodic === 'true') list = list.filter((x) => x.periodic);
      if (onlyMine === 'true') {
        list = list.filter((x) => x.mine || isSameUser(x.creator, currentUser));
      }
      if (pendingApprove === 'true') {
        list = list.filter(
          (x) => x.status === '待审批' && isSameUser(x.approver, currentUser),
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
      // 置顶优先；再按运行时间倒序，无运行时间用创建时间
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
        id: nextActivityId(),
        name,
        status: '草稿',
        catalog: body.category || body.catalog || '未分类',
        creator,
        createdAt: localDateTime(),
        periodic: isPeriodicStartNode(design.nodes),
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
    path: '/api/crowd-marketing/activities/:id/copy',
    handler: ({ pathParams, data }) => {
      const source = findActivityRow(pathParams.id);
      if (!source) return { success: false, errorMessage: '活动不存在' };
      const body = (data || {}) as Record<string, any>;
      const creator = String(body.currentUser || body.creator || 'demo');
      // 审批人沿用源活动；若源审批人不在当前组织可选范围内，取组织内首项
      const options = getApproverOptionsForCreator(creator);
      let approver = String(source.approver || '').trim();
      if (!options.includes(approver)) approver = options[0] || '';
      const err = validateActivityApprover(creator, approver);
      if (err) return { success: false, errorMessage: err };

      const newId = nextActivityId();
      const name = buildCopyActivityName(
        source.name,
        activities.map((a) => a.name),
      );
      // 画布整体复制；触达身份按新活动 ID 重算，避免批次键与源活动串号
      const nodes = copyCanvasNodes(
        Array.isArray(source.nodes) && source.nodes.length
          ? source.nodes
          : resolveDesignNodes(source),
        newId,
      );
      const edges = copyCanvasEdges(
        Array.isArray(source.edges) && source.edges.length
          ? source.edges
          : resolveDesignEdges(source) || [],
      );
      const item: ActivityRow = {
        id: newId,
        name,
        status: '草稿',
        catalog: source.catalog,
        creator,
        createdAt: localDateTime(),
        periodic: isPeriodicStartNode(nodes),
        mine: true,
        approver,
        canEdit: true,
        canDelete: true,
        pinned: false,
        centers: source.centers,
        templateId: source.templateId,
        nodes,
        edges,
      };
      activities = [item, ...activities];
      writeCanvasSnap(LS_ACTIVITY_CANVAS, item.id, { nodes, edges });
      appendAudit(creator, '复制活动', `${source.name} → ${item.name}`);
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
      if (!isSameUser(item.approver, currentUser)) {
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
      if (!isSameUser(item.approver, currentUser)) {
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
      if (item.status !== '已通过') {
        return { success: false, errorMessage: '须审批通过后才能正式运行' };
      }
      /** 正式运行前校验开始节点的时间范围 */
      const nodes = Array.isArray(item.nodes) && item.nodes.length
        ? item.nodes
        : resolveDesignNodes(item);
      const windowCheck = validateStartWindow(nodes);
      if (!windowCheck.ok) return { success: false, errorMessage: windowCheck.message };
      const ts = localDateTime();
      const patched = patchActivityRow(item.id, {
        status: '进行中',
        executedAt: item.executedAt || ts,
        canEdit: false,
        canDelete: false,
      });
      appendAudit(actor, '正式运行', item.name);
      return { success: true, data: patched };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/terminate',
    handler: ({ pathParams, data }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (item.status !== '进行中') {
        return { success: false, errorMessage: '仅进行中的活动可终止运行' };
      }
      const actor = String((data as any)?.currentUser || 'demo');
      const patched = patchActivityRow(item.id, {
        status: '已结束',
        canEdit: false,
        canDelete: true,
      });
      appendAudit(actor, '终止运行', item.name);
      return { success: true, data: patched };
    },
  },
  {
    method: 'POST',
    path: '/api/crowd-marketing/activities/:id/invalidate-approve',
    handler: ({ pathParams }) => {
      const item = findActivityRow(pathParams.id);
      if (!item) return { success: false, errorMessage: '活动不存在' };
      if (!['已通过', '进行中'].includes(item.status)) {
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
            execStatus: '未运行',
          },
        };
      }
      const profile = item.reportProfile || 'generic';
      /** 全触达演示活动：一次运行覆盖 5 种触达，全部触达 + 5 个触达 Tab */
      if (isAllReachDemo(item)) {
        const startAt = item.executedAt || '2026-10-10 10:00:00';
        return {
          success: true,
          data: {
            id: item.id,
            name: item.name,
            status: item.status,
            executed: true,
            execStatus: '运行完成',
            startAt,
            endAt: shiftDateTime(startAt, 52),
            centers: item.centers,
            reportProfile: 'multi-reach',
            reportWindow: buildReportWindow('multi-reach', startAt),
            summary: allReachDemoSummary(),
            nodes: allReachDemoReportNodes(),
            reachBuckets: allReachDemoBuckets(),
          },
        };
      }
      if (isMulti7Demo(item)) {
        const startAt = item.executedAt || '2026-11-13 09:30:00';
        return {
          success: true,
          data: {
            id: item.id,
            name: item.name,
            status: item.status,
            executed: true,
            execStatus: '运行完成',
            startAt,
            endAt: shiftDateTime(startAt, 66),
            centers: item.centers,
            reportProfile: 'multi-reach',
            reportWindow: buildReportWindow('multi-reach', startAt),
            summary: multi7DemoSummary(),
            nodes: multi7DemoReportNodes(),
            reachBuckets: multi7DemoBuckets(),
          },
        };
      }
      if (profile !== 'generic' && profile !== 'multi-reach') {
        const stats = REPORT_PROFILE_SEEDS[item.id] || {
          entered: 12840,
          reachSuccess: 10211,
          reachFail: 329,
        };
        const startAt = item.executedAt || '2026-07-20 10:00:00';
        return {
          success: true,
          data: {
            id: item.id,
            name: item.name,
            status: item.status,
            executed: true,
            execStatus: '运行完成',
            startAt,
            endAt: shiftDateTime(startAt, 35),
            centers: item.centers,
            reportProfile: profile,
            reportWindow: buildReportWindow(profile, startAt),
            summary: profileReportSummary(
              profile,
              stats.entered,
              stats.reachSuccess,
              stats.reachFail,
              item.id,
            ),
            nodes: singleReachReportNodes(
              profile,
              stats.entered,
              stats.reachSuccess,
              stats.reachFail,
            ),
          },
        };
      }
      {
        const reportMetrics = activityReportMetrics(item);
        const summary = reportMetrics.summary;
        const genericStats = genericActivityStats(item.id || 'generic');
        const nodes = resolveReportNodes(
          item,
          isSilentWake8(item)
            ? { entered: 9600 }
            : isFestivalCare4(item)
              ? { entered: 12840 }
              : isBirthdayBlessing(item)
                ? { entered: 2800 }
                : {
                    entered: genericStats.entered,
                    reachSuccess: genericStats.reachSuccess,
                    reachFail: genericStats.reachFail,
                    benefitIssued: Math.floor(genericStats.reachSuccess * 0.08),
                  },
        );
        const startAt = item.executedAt || '2026-07-20 10:00:00';
        return {
          success: true,
          data: {
            id: item.id,
            name: item.name,
            status: item.status,
            executed: true,
            execStatus: item.status === '进行中' ? '运行中' : '运行完成',
            startAt,
            endAt: shiftDateTime(startAt, 150),
            /**
             * 多触达混排活动（短信 + 发券）：全部触达 tab 展示各节点成功/失败合计 + 优惠券统计，
             * 各触达 tab 按自身方式口径（短信 / 优惠券）；统计窗口统一为活动开始后 30 天。
             */
            reportProfile: isFestivalCare4(item) ? 'multi-reach' : 'generic',
            reportWindow: buildReportWindow('generic', startAt),
            summary,
            nodes,
            ...(reportMetrics.reachBuckets ? { reachBuckets: reportMetrics.reachBuckets } : {}),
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
      // 更新时间倒序；无更新时间用创建时间（与活动列表「运行/创建」口径一致）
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
      const ts = localDateTime();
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
        remark: body.remark || '',
        centers: Array.isArray(body.centers)
          ? body.centers.map(String)
          : seedCenters(localTemplates.length),
      };
      localTemplates = [item, ...localTemplates];
      return { success: true, data: item };
    },
  },
  {
    method: 'PUT',
    path: '/api/crowd-marketing/templates/local/:id',
    handler: ({ pathParams, data }) => {
      const idx = localTemplates.findIndex((t) => t.id === pathParams.id);
      if (idx < 0) return { success: false, errorMessage: '模板不存在' };
      const body = (data || {}) as Record<string, any>;
      const ts = localDateTime();
      localTemplates[idx] = {
        ...localTemplates[idx],
        ...(body.name ? { name: body.name } : {}),
        ...(body.catalog ? { catalog: body.catalog } : {}),
        ...(body.remark !== undefined ? { remark: body.remark || '' } : {}),
        updatedAt: ts,
      };
      return { success: true, data: localTemplates[idx] };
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
        updatedAt: localDateTime(),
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
      const canShow = ['成功', '失败', '部分成功', '运行中'].includes(item.status);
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
      /** 口径：活动配置的触达方式；中秋这类混排活动固定按多触达展示 */
      const profile: ReportProfile =
        item.reportProfile || (isFestivalCare4(item) ? 'multi-reach' : 'generic');
      /** 只有券 / 积分 / 充值 / 短链短信这类单通道口径才有专属汇总 */
      const channelProfile: ReportProfile | null =
        profile === 'generic' || profile === 'multi-reach' ? null : profile;
      /**
       * latest（活动最近一次运行）直接复用活动运行结果的汇总，两页同数；
       * previous（历史某次运行）按这条记录自身的人数算，不与最近一次混用。
       */
      const summary =
        item.variant === 'latest'
          ? activityReportMetrics({
              id: item.activityId,
              name: item.activityName,
              reportProfile: item.reportProfile,
            }).summary
          : channelProfile
            ? profileReportSummary(
                channelProfile,
                entered,
                reachSuccess,
                reachFail,
                item.activityId || item.id,
              )
            : fixedMonitorSummary({
                entered,
                triggerSuccess: reachSuccess,
                triggerFail: reachFail,
                benefitIssued: Math.floor(reachSuccess * 0.08),
                seed: item.activityId || item.id || 'run-record',
              });
      return {
        success: true,
        data: {
          id: item.id,
          activityId: item.activityId,
          name: item.activityName,
          status: item.status,
          executed: true,
          execStatus: item.status === '运行中' ? '运行中' : '运行完成',
          startAt: item.startAt || '2026-07-20 10:00:00',
          endAt: item.endAt || (item.status === '运行中' ? '' : '2026-07-20 12:30:00'),
          centers: item.centers,
          reportProfile: profile,
          reportWindow: buildReportWindow(profile, item.startAt || '2026-07-20 10:00:00'),
          summary,
          nodes: resolveReportNodes(item, { entered }),
          ...(isFestivalCare4(item)
            ? { reachBuckets: festivalCare4ReachBuckets(entered) }
            : isAllReachDemo(item)
              ? { reachBuckets: allReachDemoBuckets(entered) }
              : isMulti7Demo(item)
                ? { reachBuckets: multi7DemoBuckets(entered) }
                : {}),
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
      const secondary = secondaryTags.find((item) => item.group === group && item.tag === tag);
      const rule = tagRules.find((r) => r.targetTag.group === group && r.targetTag.tag === tag);
      const ruleMembers = rule
        ? Object.entries(memberTagStore).flatMap(([memberId, instances]) => {
            const instance = instances.find((item) => item.group === group && item.tag === tag);
            if (!instance) return [];
            const customer = customers.find((row) => row.id === memberId);
            if (!customer) return [];
            return [{
              id: customer.id,
              oneId: `OID20260812${String(Number(customer.id.replace(/\D/g, '')) || 1).padStart(4, '0')}`,
              name: customer.name || '—',
              phoneMasked: customer.phoneMasked,
              phone: customer.phone,
              centers: instance.centers?.length ? instance.centers : customer.centers || [],
              taggedAt: instance.taggedAt || '',
            }];
          })
        : [];
      const count = secondary?.count ?? (rule ? ruleMembers.length : 128 + (group.length + tag.length) * 7);
      /** 规则标签详情的平台取实际命中会员；二次打标延续活动记录平台口径 */
      const centers = secondary?.centers?.length
        ? secondary.centers
        : rule
          ? matchedMemberCenters(group, tag, ruleScopeCenters(rule))
          : resolvePersonTagCenters(group, tag);
      const names = ['张三', '李四', '王五', '赵六', '钱七', '孙八', '周九'];
      const members: {
        id: string;
        oneId: string;
        name: string;
        phoneMasked: string;
        phone: string;
        centers: string[];
        taggedAt: string;
      }[] = rule ? ruleMembers : [];
      if (!rule) {
        /** 二次打标保持原有演示明细样式。 */
        if (centers.length >= 2) {
          members.push({
            id: 'tm-multi-demo',
            oneId: mockOneId(2010),
            name: '演示双平台',
            phoneMasked: '139****2010',
            phone: '13900002010',
            centers: [...centers],
            taggedAt: '2026-07-18 10:20:00',
          });
        }
        const rest = Math.min(count, 40) - members.length;
        for (let i = 0; i < Math.max(rest, 0); i += 1) {
          const phoneTail = String(2100 + i).slice(-4);
          members.push({
            id: `tm${i + 1}`,
            oneId: mockOneId(i + 17),
            name: names[i % names.length],
            phoneMasked: `139****${phoneTail}`,
            phone: `1390000${phoneTail}`,
            centers: memberCentersSubset(i, centers),
            taggedAt: `2026-0${(i % 6) + 1}-${String(10 + (i % 15)).padStart(2, '0')} 11:${String(
              (i * 3) % 60,
            ).padStart(2, '0')}:00`,
          });
        }
      }
      return {
        success: true,
        data: {
          group,
          tag,
          count,
          creator: secondary?.creator || rule?.creator || 'demo',
          createdAt: secondary?.createdAt || rule?.createdAt || '2026-03-12 10:00:00',
          updatedAt:
            secondary?.updatedAt || rule?.updatedAt || rule?.lastRunAt || '2026-07-18 16:20:00',
          centers,
          ruleId: secondary ? undefined : rule?.id,
          description: secondary?.description || rule?.description || undefined,
          /** 二次打标来源必须带出活动名称 */
          source: secondary
            ? `${secondary.activityName}的二次打标`
            : rule
              ? '规则打标'
              : '活动二次打标',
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
