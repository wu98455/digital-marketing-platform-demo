import type { ActiveDimKey, DimKey } from '@/utils/tagRuleTypes';
import { DIM_LABELS } from '@/utils/tagRuleTypes';

export type FilterOption = { key: string; label: string; disabled?: boolean; gray?: boolean };

/** 订单维弹窗分组：商品 / 订单（汇总项统一挂到每个筛选项右侧「请选择汇总」） */
export type OrderFilterSection = {
  key: 'product' | 'orderBiz';
  label: string;
  items: FilterOption[];
};

/** 商品分组筛选项（订单维内的子分组；商品标签批量打标会单独成「商品」维度） */
export const ORDER_PRODUCT_FILTERS: FilterOption[] = [
  { key: 'productName', label: '商品名称' },
  { key: 'productNameKeyword', label: '商品名称关键字' },
  { key: 'productId', label: '商品ID' },
  { key: 'productCategory', label: '商品类别' },
  { key: 'productClassify', label: '商品分类' },
  { key: 'supplierId', label: '供应商' },
  { key: 'productTags', label: '商品标签' },
];

/**
 * 订单维 · 弹窗分组清单（商品 / 订单）；汇总分类不再单独成组，
 * 改为挂到商品、订单每个筛选项右侧的「请选择汇总」
 */
export const ORDER_FILTER_SECTIONS: OrderFilterSection[] = [
  {
    key: 'product',
    label: '商品',
    items: ORDER_PRODUCT_FILTERS,
  },
  {
    key: 'orderBiz',
    label: '订单',
    items: [
      { key: 'orderStatus', label: '订单状态' },
      { key: 'createTimeRange', label: '下单时间' },
      { key: 'payTimeRange', label: '付款时间' },
      { key: 'refundApplyTimeRange', label: '退款申请时间' },
      { key: 'orderSource', label: '订单来源' },
      { key: 'thirdPartyPlatforms', label: '订单第三方平台' },
      { key: 'orderAmount', label: '订单金额' },
      { key: 'orderAmountAfterRefund', label: '订单金额（扣除退款）' },
      { key: 'storedValuePayAmount', label: '储值卡支付金额' },
      { key: 'pointsDeductAmount', label: '积分抵扣金额' },
      { key: 'orderDiscountAmount', label: '订单优惠金额' },
      { key: 'buyQuantity', label: '购买数量' },
    ],
  },
];

/** 订单维 · 汇总项（挂在商品 / 订单每个筛选项右侧「请选择汇总」） */
export const ORDER_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'summaryOrderAmount', label: '订单金额' },
  { key: 'summaryOrderAmountAfterRefund', label: '订单金额(扣除退款)' },
  { key: 'successRefundAmount', label: '成功退款金额' },
  { key: 'avgOrderAmount', label: '平均每次订单金额' },
  { key: 'avgOrderAmountAfterRefund', label: '平均每次订单金额(扣除退款)' },
  { key: 'maxOrderAmount', label: '单笔订单最大订单金额' },
  { key: 'maxOrderAmountAfterRefund', label: '单笔订单最大订单金额(扣除退款)' },
  { key: 'firstOrderTimeRange', label: '第一次下单时间' },
  { key: 'firstPayTimeRange', label: '第一次支付时间' },
  { key: 'lastOrderTimeRange', label: '最后一次下单时间' },
  { key: 'lastPayTimeRange', label: '最后一次支付时间' },
  { key: 'firstStoredValuePayTimeRange', label: '第一次使用储值卡支付时间' },
  { key: 'lastStoredValuePayTimeRange', label: '最后一次使用储值卡支付时间' },
  { key: 'purchaseCount', label: '购买次数' },
  { key: 'payCount', label: '支付次数' },
  { key: 'purchaseOrderCount', label: '购买订单数' },
  { key: 'payOrderCount', label: '支付订单数' },
  { key: 'refundCount', label: '退款次数' },
  { key: 'storedValueShoppingAmount', label: '储值卡购物金额' },
];

/** 订单维汇总单位（金额元、次数次、订单数单） */
export const ORDER_SUMMARY_UNITS: Record<string, string> = {
  summaryOrderAmount: '元',
  summaryOrderAmountAfterRefund: '元',
  successRefundAmount: '元',
  avgOrderAmount: '元',
  avgOrderAmountAfterRefund: '元',
  maxOrderAmount: '元',
  maxOrderAmountAfterRefund: '元',
  storedValueShoppingAmount: '元',
  purchaseCount: '次',
  payCount: '次',
  refundCount: '次',
  purchaseOrderCount: '单',
  payOrderCount: '单',
};

/** 订单维汇总中的时间类项：选中后右侧显示时间范围选择器 */
export const ORDER_SUMMARY_TIME_KEYS = [
  'firstOrderTimeRange',
  'firstPayTimeRange',
  'lastOrderTimeRange',
  'lastPayTimeRange',
  'firstStoredValuePayTimeRange',
  'lastStoredValuePayTimeRange',
];

/** 专题活动维 · 上方扁平筛选项（弹窗不分组；汇总项挂到筛选项右侧） */
export const CAMPAIGN_BASE_FILTERS: FilterOption[] = [
  { key: 'visitTimeRange', label: '访问时间' },
  { key: 'channelCodes', label: '渠道编码' },
  { key: 'channelNames', label: '渠道名称' },
  { key: 'specialNames', label: '专题名称' },
  { key: 'promoteTypes', label: '推广类型' },
  { key: 'campaignTags', label: '活动标签' },
  { key: 'hasParticipated', label: '是否参与' },
  { key: 'activityStatus', label: '专题状态' },
];

/** 专题活动维 · 汇总项（挂在 访问时间/渠道编码/渠道名称/专题名称/推广类型/活动标签/是否参与 右侧） */
export const CAMPAIGN_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'visitCount', label: '访问次数' },
  { key: 'participateCount', label: '参与次数' },
  { key: 'visitActivityCount', label: '访问活动的数量' },
  { key: 'participateActivityCount', label: '参与活动的数量' },
];

/** 专题活动维汇总单位 */
export const CAMPAIGN_SUMMARY_UNITS: Record<string, string> = {
  visitCount: '次',
  participateCount: '次',
  visitActivityCount: '个',
  participateActivityCount: '个',
};

/** 营销活动历史维 · 筛选项（对齐画布「营销工具历史」三项） */
export const MARKETING_HISTORY_FILTERS: FilterOption[] = [
  { key: 'finishedActivities', label: '已完成的营销活动' },
  { key: 'joinCount', label: '营销活动次数' },
  { key: 'lastJoinTimeRange', label: '最后一次参加营销活动' },
];

/** 储值卡维 · 上方扁平筛选项（弹窗不分组） */
export const STORED_VALUE_BASE_FILTERS: FilterOption[] = [
  { key: 'operateTimeRange', label: '操作时间' },
  { key: 'rechargeType', label: '充值类型' },
  { key: 'operateTypes', label: '操作类型' },
  { key: 'memberCompany', label: '会员单位' },
  { key: 'expireTimeRange', label: '到期时间' },
];

/** 储值卡维 · 汇总类 */
export const STORED_VALUE_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'latestRechargeRange', label: '最近充值时间' },
  { key: 'earliestRechargeRange', label: '最早充值时间' },
];

/** 用户行为维 · 上方扁平筛选项（弹窗不分组；timeRange 展示名「访问小程序」） */
export const USER_BEHAVIOR_BASE_FILTERS: FilterOption[] = [
  { key: 'timeRange', label: '访问小程序' },
  { key: 'browseProducts', label: '浏览商品详情' },
  { key: 'repeatBrowseSameProduct', label: '同一商品重复浏览' },
  { key: 'cartProducts', label: '加购' },
  { key: 'aiAssistantKeywords', label: '使用AI助手' },
  { key: 'searchKeywords', label: '搜索' },
  { key: 'keyPageAreaBrowse', label: '关键页面浏览', disabled: true, gray: true },
];

/**
 * 浏览商品详情汇总（与 browseProducts 绑定，不进弹窗独立勾选；
 * 写在浏览商品控件右侧，均可空；运算符为单选 Select）
 */
export const USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'totalBrowseDuration', label: '总浏览时长' },
  { key: 'browseCount', label: '浏览次数' },
  { key: 'avgBrowseDuration', label: '次均浏览时长' },
  { key: 'maxBrowseDuration', label: '单次最大浏览时长' },
  { key: 'browseProductCount', label: '浏览商品数量' },
  { key: 'avgProductBrowseDuration', label: '商品平均浏览时长' },
  { key: 'maxScrollDistance', label: '单次最大滑动距离' },
];

/**
 * 访问小程序汇总（与 timeRange/访问小程序绑定，不进弹窗独立勾选；
 * 写在访问小程序时间控件右侧，均可空；运算符为单选 Select）
 */
export const USER_BEHAVIOR_VISIT_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'totalVisitCount', label: '总访问次数' },
  { key: 'totalStayDuration', label: '总停留时间' },
  { key: 'avgStayDuration', label: '次均停留时长' },
  { key: 'totalVisitPageCount', label: '总访问页面数量' },
  { key: 'avgVisitPageCount', label: '次均访问页面数量' },
  { key: 'preferredActivePeriods', label: '偏好活跃时段' },
];

/** 行为维汇总单位（有单位的都标在数值后；无单位不标） */
export const USER_BEHAVIOR_SUMMARY_UNITS: Record<string, string> = {  totalVisitCount: '次',
  totalStayDuration: '秒',
  avgStayDuration: '秒',
  totalVisitPageCount: '个',
  avgVisitPageCount: '个',
  browseCount: '次',
  totalBrowseDuration: '秒',
  avgBrowseDuration: '秒',
  maxBrowseDuration: '秒',
  browseProductCount: '个',
  avgProductBrowseDuration: '秒',
  maxScrollDistance: 'px',
};

/** 无运算符的汇总项：选值即可（偏好活跃时段 = 按小时切分的时段多选） */
export const USER_BEHAVIOR_SUMMARY_NO_OP_KEYS = ['preferredActivePeriods'];

/** 偏好活跃时段可选值：0点-1点 … 23点-24点，value 形如 `9-10` */
export const ACTIVE_PERIOD_OPTIONS = Array.from({ length: 24 }, (_, i) => ({
  label: `${i}点-${i + 1}点`,
  value: `${i}-${i + 1}`,
}));

/** @deprecated 汇总已绑主筛选项，弹窗不再单独列出 */
export const USER_BEHAVIOR_SUMMARY_FILTERS: FilterOption[] = [];

export const USER_BEHAVIOR_BROWSE_SUMMARY_KEYS = USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS.map(
  (i) => i.key,
);
export const USER_BEHAVIOR_VISIT_SUMMARY_KEYS = USER_BEHAVIOR_VISIT_SUMMARY_FILTERS.map(
  (i) => i.key,
);

/**
 * 各维度可选筛选项（不含行为动作的联动附属字段；
 * 不含已下线 product/combo/points；已按数仓「不支撑清单」剔除无源字段）。
 */
/** 不含已下线 / 无清单维（如 points）；Cascader 只取此表 */
export const DIM_FILTER_CATALOG: Partial<Record<ActiveDimKey, FilterOption[]>> = {
  member: [
    { key: 'gender', label: '性别' },
    { key: 'birthday', label: '生日' },
    { key: 'age', label: '年龄' },
    { key: 'constellations', label: '星座' },
    { key: 'regionPath', label: '地区' },
    { key: 'provinces', label: '省会' },
    { key: 'registrationRange', label: '注册时间' },
    { key: 'regChannelCode', label: '注册渠道编码' },
    { key: 'regChannelName', label: '注册渠道名称' },
    { key: 'memberIdentity', label: '会员身份' },
    { key: 'memberLevels', label: '会员等级' },
    { key: 'hasWecom', label: '是否添加企微' },
    { key: 'memberCompany', label: '会员单位' },
    { key: 'storedValueBalance', label: '储值卡余额' },
    { key: 'availablePoints', label: '可用积分' },
  ],
  order: ORDER_FILTER_SECTIONS.flatMap((s) => s.items),
  orderProduct: [...ORDER_PRODUCT_FILTERS],
  campaign: [...CAMPAIGN_BASE_FILTERS],
  marketingHistory: [...MARKETING_HISTORY_FILTERS],
  coupon: [
    { key: 'couponNames', label: '券名称' },
    { key: 'discountTypes', label: '券类型' },
    { key: 'writeOffStatus', label: '是否核销' },
    { key: 'expireTime', label: '到期时间' },
    { key: 'receiveTimeRange', label: '领取时间' },
    { key: 'specialNames', label: '专题名称' },
  ],
  storedValue: [
    ...STORED_VALUE_BASE_FILTERS,
    ...STORED_VALUE_SUMMARY_FILTERS,
  ],
  userBehavior: [...USER_BEHAVIOR_BASE_FILTERS],
};

/** 商品类别联动附属字段（不进弹窗清单；各类别各自独立时间区间） */
export const ORDER_PRODUCT_CATEGORY_LINKED_KEYS = [
  'scenicPlayDateRange',
  'routePlayDateRange',
  'campingPlayDateRange',
  'checkInDateRange',
] as const;

export function getGroupKeys(g: Record<string, unknown> | undefined): string[] {
  if (!g) return [];
  if (Array.isArray(g.__keys)) return (g.__keys as string[]).filter(Boolean);
  return Object.keys(g).filter((k) => {
    if (k.startsWith('__')) return false;
    const v = g[k];
    if (v === undefined || v === null || v === '') return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object') return Object.keys(v as object).length > 0;
    return true;
  });
}

export function labelOfFilter(dim: ActiveDimKey | DimKey, key: string): string {
  const bundle = [...PRODUCT_BEHAVIOR_FILTERS, ...PRODUCT_ORDER_FILTERS].find((x) => x.key === key);
  if (bundle) return bundle.label;
  const list = DIM_FILTER_CATALOG[dim as ActiveDimKey];
  const hit = list?.find((x) => x.key === key);
  if (hit) return hit.label;
  if (dim === 'userBehavior') {
    const bound =
      USER_BEHAVIOR_VISIT_SUMMARY_FILTERS.find((x) => x.key === key) ||
      USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS.find((x) => x.key === key);
    if (bound) return bound.label;
  }
  if (dim === 'campaign') {
    const bound = CAMPAIGN_SUMMARY_FILTERS.find((x) => x.key === key);
    if (bound) return bound.label;
  }
  if (dim === 'order' || dim === 'orderProduct') {
    const bound = ORDER_SUMMARY_FILTERS.find((x) => x.key === key);
    if (bound) return bound.label;
  }
  return key;
}

/** Cascader：一级=维度，二级=该维筛选项（扁平，不升三级） */
export type FilterCascaderOption = {
  value: string;
  label: string;
  children?: { value: string; label: string }[];
};

export function buildFilterCascaderOptions(): FilterCascaderOption[] {
  const catalog = DIM_FILTER_CATALOG as Partial<Record<ActiveDimKey, FilterOption[]>>;
  const dimOrder: ActiveDimKey[] = [
    'userBehavior',
    'member',
    'order',
    'orderProduct',
    'campaign',
    'marketingHistory',
    'coupon',
    'storedValue',
  ];
  return dimOrder
    .filter((dim) => catalog[dim]?.length)
    .map((dim) => ({
      value: dim,
      label: DIM_LABELS[dim] || dim,
      children: (catalog[dim] || []).map((f) => ({
        value: f.key,
        label: f.label,
      })),
    }));
}

/* ------------------------------------------------------------------ *
 * 商品标签 · 批量打标（按规则）—— 三个维度各一个组合条件
 *   商品行为 · 浏览商品：时间范围 + 商品 + 汇总
 *   商品订单 · 订单数量：时间范围 + 会员单位 + 商品 + 汇总
 * ------------------------------------------------------------------ */

/** 商品行为维可选筛选项（仅「浏览商品」一个组合条件） */
export const PRODUCT_BEHAVIOR_FILTERS: FilterOption[] = [
  { key: 'browseBundle', label: '浏览商品' },
];

/** 商品订单维可选筛选项（仅「订单数量」一个组合条件） */
export const PRODUCT_ORDER_FILTERS: FilterOption[] = [
  { key: 'orderCountBundle', label: '订单数量' },
];

/** 组合条件的汇总项：label 为名称，note 为括号内备注，unit 为数值单位 */
export type SummaryOption = { key: string; label: string; note?: string; unit: string };

/** 商品行为 · 浏览商品 · 请选择汇总 */
export const PRODUCT_BEHAVIOR_SUMMARY_OPTIONS: SummaryOption[] = [
  { key: 'browseUserCount', label: '浏览人数', unit: '人' },
  {
    key: 'sessionDistinctBrowseCount',
    label: '会话内去重浏览次数',
    note: '1 个 session 内同一商品浏览多次算 1 次',
    unit: '次',
  },
  {
    key: 'avgStayDurationPerSessionBrowse',
    label: '次均停留时长',
    note: '分母用会话内去重浏览次数',
    unit: '秒',
  },
  { key: 'sessionDistinctCartCount', label: '会话内去重加购次数', unit: '次' },
  { key: 'serviceConsultCount', label: '客服咨询次数', unit: '次' },
  { key: 'sessionDistinctPaidCount', label: '会话内去重支付次数', unit: '次' },
  {
    key: 'cartConversionRate',
    label: '加购转化率',
    note: '会话内去重加购次数 / 会话内去重浏览次数',
    unit: '%',
  },
  {
    key: 'payConversionRate',
    label: '支付转化率',
    note: '会话内去重支付次数 / 会话内去重浏览次数',
    unit: '%',
  },
];

/** 商品订单 · 订单数量 · 请选择汇总 */
export const PRODUCT_ORDER_SUMMARY_OPTIONS: SummaryOption[] = [
  {
    key: 'paidOrderCount',
    label: '成交订单数',
    note: '含全部退款、部分退款订单，不含取消支付订单',
    unit: '单',
  },
  { key: 'refundOrderCount', label: '退款订单数', note: '含全部退款、部分退款订单', unit: '单' },
  { key: 'orderRefundRate', label: '订单退款率', note: '退款订单数 / 成交订单数', unit: '%' },
  {
    key: 'paidOrderAmount',
    label: '成交金额',
    note: '含全部退款、部分退款订单，不含取消支付订单',
    unit: '元',
  },
  { key: 'refundAmount', label: '退款金额', note: '含全部退款、部分退款订单', unit: '元' },
  { key: 'amountRefundRate', label: '金额退款率', note: '退款金额 / 成交金额', unit: '%' },
  {
    key: 'paidItemCount',
    label: '成交件数',
    note: '含全部退款、部分退款订单，不含取消支付订单',
    unit: '件',
  },
  { key: 'avgItemPerOrder', label: '平均每单成交件数', note: '成交件数 / 成交订单数', unit: '件' },
  {
    key: 'repeatBuyerCount',
    label: '复购用户数',
    note: '选择周期内一个用户多次下单；含部分退订单，不含全部退、取消支付订单',
    unit: '人',
  },
  {
    key: 'paidBuyerCount',
    label: '成交用户数',
    note: '含部分退订单，不含全部退、取消支付订单',
    unit: '人',
  },
  { key: 'repeatBuyRate', label: '复购率', note: '复购用户数 / 成交用户数', unit: '%' },
  {
    key: 'validOrderCount',
    label: '有效订单数',
    note: '含部分退款订单，不含取消支付、全部退款订单',
    unit: '单',
  },
  {
    key: 'validOrderAmount',
    label: '有效订单金额',
    note: '含部分退款订单，不含取消支付、全部退款订单',
    unit: '元',
  },
];
