import type { ActiveDimKey, DimKey } from '@/utils/tagRuleTypes';

export type FilterOption = { key: string; label: string };

/** 订单维弹窗分组：商品 / 订单 / 汇总 */
export type OrderFilterSection = {
  key: 'product' | 'orderBiz' | 'summary';
  label: string;
  items: FilterOption[];
};

/**
 * 订单维 · 弹窗分组清单（商品 / 订单 / 汇总）
 */
export const ORDER_FILTER_SECTIONS: OrderFilterSection[] = [
  {
    key: 'product',
    label: '商品',
    items: [
      { key: 'productName', label: '商品名称' },
      { key: 'productId', label: '商品ID' },
      { key: 'productCategory', label: '商品类别' },
      { key: 'productClassify', label: '商品分类' },
      { key: 'supplierId', label: '供应商' },
      { key: 'productTags', label: '商品标签' },
    ],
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
  {
    key: 'summary',
    label: '汇总',
    items: [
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
      { key: 'purchaseCount', label: '购买次数' },
      { key: 'payCount', label: '支付次数' },
      { key: 'purchaseOrderCount', label: '购买订单数' },
      { key: 'payOrderCount', label: '支付订单数' },
      { key: 'purchaseItemCount', label: '购买件数' },
      { key: 'avgPurchaseItemCount', label: '平均每次购买件数' },
      { key: 'refundCount', label: '退款次数' },
      { key: 'storedValueShoppingAmount', label: '储值卡购物金额' },
    ],
  },
];

/** 专题活动维 · 上方扁平筛选项（弹窗不分组） */
export const CAMPAIGN_BASE_FILTERS: FilterOption[] = [
  { key: 'visitTimeRange', label: '访问时间' },
  { key: 'channelCodes', label: '渠道编码' },
  { key: 'channelNames', label: '渠道名称' },
  { key: 'specialNames', label: '专题名称' },
  { key: 'promoteTypes', label: '推广类型' },
  { key: 'campaignTags', label: '活动标签' },
  { key: 'hasParticipated', label: '是否参与' },
];

/** 专题活动维 · 汇总类 */
export const CAMPAIGN_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'visitCount', label: '访问次数' },
  { key: 'participateCount', label: '参与次数' },
  { key: 'visitActivityCount', label: '访问活动的数量' },
  { key: 'participateActivityCount', label: '参与活动的数量' },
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

/** 用户行为维 · 上方扁平筛选项（弹窗不分组） */
export const USER_BEHAVIOR_BASE_FILTERS: FilterOption[] = [
  { key: 'timeRange', label: '时间范围' },
  { key: 'browseProducts', label: '浏览商品详情' },
  { key: 'cartProducts', label: '加购' },
  { key: 'aiAssistantKeywords', label: '使用AI助手' },
  { key: 'searchKeywords', label: '搜索' },
];

/** 浏览商品详情汇总（须已选「浏览商品详情」） */
export const USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'totalBrowseDuration', label: '总浏览时长' },
  { key: 'browseCount', label: '浏览次数' },
  { key: 'avgBrowseDuration', label: '次均浏览时长' },
  { key: 'maxBrowseDuration', label: '单次最大浏览时长' },
  { key: 'browseProductCount', label: '浏览商品数量' },
  { key: 'avgProductBrowseDuration', label: '商品平均浏览时长' },
  { key: 'maxScrollDistance', label: '单次最大滑动距离' },
];

/** 访问小程序汇总（须已选「时间范围」；访问次数按天去重） */
export const USER_BEHAVIOR_VISIT_SUMMARY_FILTERS: FilterOption[] = [
  { key: 'totalVisitCount', label: '总访问次数' },
  { key: 'totalStayDuration', label: '总停留时长' },
  { key: 'totalVisitPageCount', label: '总访问页面数量' },
];

/** 用户行为维 · 汇总类（浏览商品详情汇总 + 访问小程序汇总） */
export const USER_BEHAVIOR_SUMMARY_FILTERS: FilterOption[] = [
  ...USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS,
  ...USER_BEHAVIOR_VISIT_SUMMARY_FILTERS,
];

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
export const DIM_FILTER_CATALOG: Record<ActiveDimKey, FilterOption[]> = {
  member: [
    { key: 'gender', label: '性别' },
    { key: 'birthday', label: '生日' },
    { key: 'age', label: '年龄' },
    { key: 'constellations', label: '星座' },
    { key: 'regionPath', label: '地区' },
    { key: 'registrationRange', label: '注册时间' },
    { key: 'regChannelCode', label: '注册渠道编码' },
    { key: 'regChannelName', label: '注册渠道名称' },
    { key: 'memberIdentity', label: '会员身份' },
    { key: 'memberLevels', label: '会员等级' },
    { key: 'hasWecom', label: '是否添加企微' },
    { key: 'storedValueBalance', label: '储值卡余额' },
    { key: 'availablePoints', label: '可用积分' },
  ],
  order: ORDER_FILTER_SECTIONS.flatMap((s) => s.items),
  campaign: [
    ...CAMPAIGN_BASE_FILTERS,
    ...CAMPAIGN_SUMMARY_FILTERS,
  ],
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
  userBehavior: [
    ...USER_BEHAVIOR_BASE_FILTERS,
    ...USER_BEHAVIOR_SUMMARY_FILTERS,
  ],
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
  const list = (DIM_FILTER_CATALOG as Record<string, FilterOption[]>)[dim];
  return list?.find((x) => x.key === key)?.label || key;
}
