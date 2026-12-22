/**
 * 打标规则：七维筛选（已下线「商品与供应商」「联票与策略」）；
 * 条件组内可选且 / 或，条件组之间固定为或；product / combo 仅兼容历史数据，新建不再展示。
 */

export type MemberTagInstance = {
  group: string;
  tag: string;
  source: string;
  /** 命中会员实际所属平台；标签列表平台列据此汇总 */
  centers?: string[];
  /** 打标时间（列表/详情按此倒序：最近在前） */
  taggedAt?: string;
};

/** 数值/日期比较 */
export type OpValue = {
  op?: string;
  value?: string | number;
  min?: number | string;
  max?: number | string;
};

/** 相对时间端点：以「现在」为基准，向前或向后推算；选「月」时可填落地日 */
export type RelativeTimeEndpoint = {
  direction: 'before' | 'after';
  amount?: number;
  unit: 'day' | 'month';
  /** 单位为月时：第几天（1–31），与两端同步 */
  dayOfMonth?: number;
  time: string;
};

/** 绝对 / 相对时间互斥值 */
export type DualModeTimeValue = {
  mode: 'absolute' | 'relative';
  absoluteRange?: [string, string];
  relative?: {
    start: RelativeTimeEndpoint;
    end: RelativeTimeEndpoint;
  };
};

/** 关键字关系查询（AI 助手 / 搜索） */
export type KeywordQueryValue = {
  logic: 'AND' | 'OR';
  keywords: string[];
};

/**
 * 主筛选项右侧绑定的「请选择汇总」：key 为汇总项，value 随汇总项类型变化
 * （数值项为 OpValue，时段多选为 string[]，时间类为 DualModeTimeValue）。
 */
export type BoundSummaryValue = {
  key?: string;
  value?: OpValue | string[] | DualModeTimeValue;
};

/** 行为维商品引用（浏览/加购弹窗） */
export type BehaviorProductRef = {
  id: string;
  name: string;
  [key: string]: unknown;
};

/** 会员维条件（弹窗扁平清单） */
export type MemberGroupFields = {
  gender?: string;
  birthday?: {
    mode: 'month' | 'monthDay';
    month?: number;
    monthDay?: string;
  };
  age?: OpValue;
  constellations?: string[];
  regionPath?: string[][];
  /** 省会：只选省级行政区，下拉值取 REGION_CASCADE 顶层 */
  provinces?: string[];
  registrationRange?: DualModeTimeValue;
  regChannelCode?: string;
  regChannelName?: string;
  memberIdentity?: string[];
  memberLevels?: string[];
  hasWecom?: string;
  /** 会员所属单位/公司（与储值卡维同口径） */
  memberCompany?: string;
  storedValueBalance?: OpValue;
  availablePoints?: OpValue;
  /** 兼容旧字段 */
  phone?: string;
  memberNo?: string;
  userType?: string[];
  regChannelCodes?: string[];
  birthDateRange?: [string, string];
};

/**
 * 商品维：原「订单」维里的商品组独立成维。
 * 决定命中哪些商品（商品名称 / ID / 类别 / 分类 / 供应商 / 商品标签 + 类别联动日期）。
 */
export type OrderProductGroupFields = {
  productName?: string[][];
  /** 商品名称关键字：包含匹配（LIKE %词%） */
  productNameKeyword?: string;
  productId?: string[][];
  productCategory?: string[];
  productClassify?: string[][];
  supplierId?: string[];
  productTags?: string[][];
  scenicPlayDateRange?: DualModeTimeValue;
  routePlayDateRange?: DualModeTimeValue;
  campingPlayDateRange?: DualModeTimeValue;
  checkInDateRange?: DualModeTimeValue;
};

export type OrderGroupFields = {
  orderStatus?: string[];
  createTimeRange?: DualModeTimeValue;
  payTimeRange?: DualModeTimeValue;
  refundApplyTimeRange?: DualModeTimeValue;
  orderSource?: string;
  thirdPartyPlatforms?: string[];
  orderAmount?: OpValue;
  orderAmountAfterRefund?: OpValue;
  storedValuePayAmount?: OpValue;
  pointsDeductAmount?: OpValue;
  orderDiscountAmount?: OpValue;
  buyQuantity?: OpValue;
  summaryOrderAmount?: OpValue;
  summaryOrderAmountAfterRefund?: OpValue;
  successRefundAmount?: OpValue;
  avgOrderAmount?: OpValue;
  avgOrderAmountAfterRefund?: OpValue;
  maxOrderAmount?: OpValue;
  maxOrderAmountAfterRefund?: OpValue;
  firstOrderTimeRange?: DualModeTimeValue;
  firstPayTimeRange?: DualModeTimeValue;
  lastOrderTimeRange?: DualModeTimeValue;
  lastPayTimeRange?: DualModeTimeValue;
  firstStoredValuePayTimeRange?: DualModeTimeValue;
  lastStoredValuePayTimeRange?: DualModeTimeValue;
  purchaseCount?: OpValue;
  payCount?: OpValue;
  purchaseOrderCount?: OpValue;
  payOrderCount?: OpValue;
  refundCount?: OpValue;
  storedValueShoppingAmount?: OpValue;
  /** 兼容旧规则字段（已从弹窗汇总清单移除） */
  purchaseItemCount?: OpValue;
  avgPurchaseItemCount?: OpValue;
  /** 兼容旧字段 */
  projectName?: string;
  playDateRange?: DualModeTimeValue | [string, string];
  amount?: OpValue;
};

export type ProductGroupFields = {
  projectName?: string;
  buyType?: string[];
  buyCompany?: string[];
  supplierId?: string;
  recentBuyApprox?: OpValue;
  /** 商品分类（一二三级联级，对齐管理端 category 树示意） */
  categoryPath?: string[][];
  productSaleStatuses?: string[];
  sessionNames?: string[];
};

export type ComboGroupFields = {
  projectName?: string;
  buyType?: string[];
  isPackageTicket?: string;
};

export type CampaignGroupFields = {
  visitTimeRange?: DualModeTimeValue;
  channelCodes?: string[];
  channelNames?: string[];
  specialNames?: string[];
  promoteTypes?: string[];
  campaignTags?: string[][];
  hasParticipated?: string;
  visitCount?: OpValue;
  participateCount?: OpValue;
  visitActivityCount?: OpValue;
  participateActivityCount?: OpValue;
  /** 兼容旧字段 */
  activityName?: string;
  activityType?: string[];
  activityStatus?: string[];
};

/**
 * 营销活动历史 · 参加次数：最近 N 天/周/月 + 运算符 + 数值
 * （与画布「营销工具历史」节点同口径：N 取 1-16，周=7 天、月=30 天，默认最近 1 天）
 */
export type MarketingJoinCountValue = {
  recentAmount?: number;
  recentUnit?: 'day' | 'week' | 'month';
  op?: 'GTE' | 'LTE' | 'BETWEEN';
  value?: number;
  min?: number;
  max?: number;
};

/**
 * 营销活动历史维度：
 * 数据取自画布工具栏「营销工具历史」的已执行活动，三项条件相互独立
 */
export type MarketingHistoryGroupFields = {
  /** 已完成的营销活动（多选活动名称） */
  finishedActivities?: string[];
  /** 参加营销活动次数 */
  joinCount?: MarketingJoinCountValue;
  /** 最后一次参加营销活动（时间范围） */
  lastJoinTimeRange?: DualModeTimeValue;
};

export type CouponGroupFields = {
  couponNames?: string[];
  discountTypes?: string[];
  writeOffStatus?: string;
  expireTime?: DualModeTimeValue;
  receiveTimeRange?: DualModeTimeValue;
  specialNames?: string[];
  /** 兼容旧字段 */
  name?: string;
  discountType?: string;
  status?: string;
};

export type PointsGroupFields = {
  projectName?: string;
  /** 可用积分区间 */
  integralBalance?: OpValue;
  hasPointsAccount?: string;
  salesMethod?: string;
  pointsAction?: string;
};

export type StoredValueGroupFields = {
  operateTimeRange?: DualModeTimeValue;
  rechargeType?: string;
  operateTypes?: string[];
  memberCompany?: string;
  expireTimeRange?: DualModeTimeValue;
  latestRechargeRange?: DualModeTimeValue;
  earliestRechargeRange?: DualModeTimeValue;
  /** 兼容旧字段 */
  cardName?: string;
  cardType?: string[];
  status?: string[];
  balance?: OpValue;
  rechargeTypes?: string[];
  expiryTimeRange?: DualModeTimeValue | [string, string];
};

export type RepeatBrowseSameProductValue = {
  /** 商品可不选：不选即不限商品，只按「同一商品重复浏览」的次数口径筛 */
  products?: BehaviorProductRef[];
  count?: OpValue;
  /** 重复浏览的时间范围（与次数同一行） */
  timeRange?: DualModeTimeValue;
};

export type UserBehaviorGroupFields = {
  timeRange?: DualModeTimeValue;
  browseProducts?: BehaviorProductRef[];
  /** 同一商品重复浏览：商品选择 + 浏览次数运算 */
  repeatBrowseSameProduct?: RepeatBrowseSameProductValue;
  /** 关键页面区域浏览（灰度，暂未接入数据） */
  keyPageAreaBrowse?: boolean;
  /** 浏览商品详情绑定的时间范围（与商品选择同一行） */
  browseTimeRange?: DualModeTimeValue;
  cartProducts?: BehaviorProductRef[];
  cartTimeRange?: DualModeTimeValue;
  aiAssistantKeywords?: KeywordQueryValue;
  aiAssistantTimeRange?: DualModeTimeValue;
  searchKeywords?: KeywordQueryValue;
  searchTimeRange?: DualModeTimeValue;
  totalBrowseDuration?: OpValue;
  browseCount?: OpValue;
  avgBrowseDuration?: OpValue;
  maxBrowseDuration?: OpValue;
  browseProductCount?: OpValue;
  avgProductBrowseDuration?: OpValue;
  maxScrollDistance?: OpValue;
  totalVisitCount?: OpValue;
  totalStayDuration?: OpValue;
  /** 次均停留时长（秒） */
  avgStayDuration?: OpValue;
  totalVisitPageCount?: OpValue;
  /** 次均访问页面数量 */
  avgVisitPageCount?: OpValue;
  /** 偏好活跃时段：按小时切分的时段多选（值形如 `9-10`），无运算符 */
  preferredActivePeriods?: string[];
  /** 兼容旧字段 */
  behaviorActions?: string[];
  browsePages?: string[][];
  browseDuration?: OpValue;
};

/** UI 用：条件组已选筛选项；以 `__` 开头的键不计入筛选摘要 */
type WithFilterKeys<T> = T & {
  __keys?: string[];
  /** 该筛选项绑定的「请选择汇总」 */
  __summary?: BoundSummaryValue;
};

export type ConditionGroupMap = {
  member: WithFilterKeys<MemberGroupFields>;
  order: WithFilterKeys<OrderGroupFields>;
  orderProduct: WithFilterKeys<OrderProductGroupFields>;
  product: WithFilterKeys<ProductGroupFields>;
  combo: WithFilterKeys<ComboGroupFields>;
  campaign: WithFilterKeys<CampaignGroupFields>;
  marketingHistory: WithFilterKeys<MarketingHistoryGroupFields>;
  coupon: WithFilterKeys<CouponGroupFields>;
  points: WithFilterKeys<PointsGroupFields>;
  storedValue: WithFilterKeys<StoredValueGroupFields>;
  userBehavior: WithFilterKeys<UserBehaviorGroupFields>;
};

export type DimKey = keyof ConditionGroupMap;

export type DimConditions<K extends DimKey = DimKey> = {
  groups: ConditionGroupMap[K][];
};

/** 多维度之间的逻辑；默认且（历史；v2 以 groupLogic 为准） */
export type DimLogic = 'AND' | 'OR';

/** 条件组内 / 组间逻辑 */
export type LogicOp = 'AND' | 'OR';

/**
 * 单条筛选槽：弹窗勾选维+字段后挂值。
 * dim / fieldKey 未选时为空串（一般不保留空槽，由弹窗写入完整槽位）。
 */
export type TagRuleFilterSlot = {
  id: string;
  dim?: string;
  fieldKey?: string;
  /** 该筛选项的值（单字段 patch，如 { gender: '女' }） */
  values?: Record<string, unknown>;
};

/** 条件组：组内 filters 共用一个 conditionLogic */
export type TagRuleBuilderGroup = {
  id: string;
  conditionLogic: LogicOp;
  filters: TagRuleFilterSlot[];
  /** 组级适用平台：未设时兼容旧规则，由所属标签规则的平台范围迁移填充 */
  centers?: string[];
};

export type TagRuleConditions = {
  /** v2：条件组构建器 */
  version?: 1 | 2;
  /** 条件组之间：且 / 或（v2；默认或） */
  groupLogic?: LogicOp;
  /** 条件组列表（可跨维） */
  ruleGroups?: TagRuleBuilderGroup[];
  /**
   * 维度与维度之间：且 / 或（历史；normalize 时若无 groupLogic 则回填）
   * @deprecated 请用 groupLogic
   */
  dimLogic?: DimLogic;
} & {
  [K in DimKey]: DimConditions<K>;
};

let _ruleUid = 0;
export function newRuleId(prefix: string) {
  _ruleUid += 1;
  return `${prefix}_${Date.now().toString(36)}_${_ruleUid}`;
}

export function emptyFilterSlot(): TagRuleFilterSlot {
  return { id: newRuleId('f'), dim: '', fieldKey: '', values: {} };
}

export function emptyBuilderGroup(): TagRuleBuilderGroup {
  return {
    id: newRuleId('g'),
    conditionLogic: 'AND',
    filters: [],
  };
}

export type PreviewSample = {
  id: string;
  memberId: string;
  name: string;
  phoneMasked: string;
  oneId?: string;
  centers?: string[];
  source: string;
};

export type TagRule = {
  id: string;
  name: string;
  targetTag: { group: string; tag: string };
  /** 标签描述（新建/编辑时填写） */
  description?: string;
  conditions: TagRuleConditions;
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
};

export const CONDITION_OPS = [
  { label: '等于', value: 'EQUAL' },
  { label: '不等于', value: 'NOT_EQUAL' },
  { label: '大于', value: 'GREATER_THAN' },
  { label: '大于等于', value: 'GREATER_THAN_OR_EQUAL' },
  { label: '小于', value: 'LESS_THAN' },
  { label: '小于等于', value: 'LESS_THAN_OR_EQUAL' },
  { label: '介于', value: 'BETWEEN' },
];

/** 商品类别 projectCategory 字典 152（扁平，用于订单/商品「产品类型」） */
export const PRODUCT_CATEGORY_OPTIONS = [
  { label: '酒店类', value: '152001' },
  { label: '电商类', value: '152002' },
  { label: '景区类', value: '152003' },
  { label: '线路类', value: '152004' },
  { label: '露营类', value: '152005' },
];

/** 订单状态 03b */
export const ORDER_STATUS_OPTIONS = [
  { label: '待支付', value: '012001' },
  { label: '待收货/待使用', value: '012002' },
  { label: '已完成', value: '012003' },
  { label: '取消交易', value: '012005' },
  { label: '退款中', value: '012006' },
  { label: '已退单', value: '012007' },
  { label: '待核销', value: '012008' },
  { label: '待评价', value: '012010' },
  { label: '待发货/待确认', value: '012011' },
];

/** 平台营销活动状态 25700x（管理端 platform/marketing/activity） */
export const CAMPAIGN_STATUS_OPTIONS = [
  { label: '待发布', value: '257001' },
  { label: '待启用', value: '257002' },
  { label: '启用', value: '257003' },
  { label: '停用', value: '257004' },
  { label: '已结束', value: '257005' },
  { label: '已废弃', value: '257006' },
];

/** 平台营销活动类型 25600x */
export const CAMPAIGN_TYPE_OPTIONS = [
  { label: '促销优惠类', value: '256001' },
  { label: '会员专属类', value: '256002' },
  { label: '互动营销类', value: '256003' },
  { label: '主题类', value: '256004' },
  { label: '节日类', value: '256005' },
  { label: '拉新类', value: '256006' },
  { label: '推广类', value: '256007' },
];

/**
 * 微信专栏·专题类型 specialType（管理端 columnOpt/tableList.vue）
 * 截图「添加专题」四选一
 */
export const SPECIAL_TYPE_OPTIONS = [
  { label: '项目专题', value: '027001' },
  { label: '优惠券专题', value: '027002' },
  { label: '营销活动专题', value: '027003' },
  { label: '内容专题', value: '027004' },
];

/**
 * 微信专栏·专题模式 specialMode（字典 pid=029）
 * 新建弹窗按专题类型过滤；打标筛选给全量中文名
 * 截图营销活动专题下含「专项福利」；「业务板块模式」现网仓库未见，Demo 保留便于对照截图
 */
export const SPECIAL_MODE_OPTIONS = [
  { label: '自定义模式', value: '029001' },
  { label: '标准模式', value: '029002' },
  { label: '导航模式', value: '029003' },
  { label: '砍价活动', value: '029004' },
  { label: '活动模式', value: '029005' },
  { label: '商品模式', value: '029006' },
  { label: '营销内容', value: '029007' },
  { label: '专项福利', value: '029008' },
  { label: '业务板块模式', value: '029009' },
];

export const CARD_TYPE_OPTIONS = [
  { label: '通用卡', value: '197001' },
  { label: '专属卡', value: '197002' },
  { label: '其他', value: '197003' },
];

/** 储值卡状态 19800x（prepaidCard） */
export const CARD_STATUS_OPTIONS = [
  { label: '进行中', value: '198001' },
  { label: '待启用', value: '198002' },
  { label: '待开始', value: '198003' },
  { label: '停用', value: '198004' },
  { label: '已过期', value: '198005' },
];

export const BROWSE_PAGE_OPTIONS = [
  '首页',
  '商品列表页',
  '商品详情页',
  '活动专题页',
  '优惠券中心',
  '积分商城',
  '个人中心',
  '购物车页',
].map((v) => ({ label: v, value: v }));

/** 浏览页面联级（对齐小程序 pageName / 业务层级） */
export type CascadeOption = { label: string; value: string; children?: CascadeOption[] };

export const BROWSE_PAGE_CASCADE: CascadeOption[] = [
  { label: '首页', value: '首页' },
  {
    label: '商品',
    value: '商品',
    children: [
      {
        label: '景区',
        value: '景区',
        children: [
          { label: '景区列表', value: '景区列表' },
          { label: '商品详情', value: '商品详情' },
        ],
      },
      {
        label: '酒店',
        value: '酒店',
        children: [
          { label: '酒店列表', value: '酒店列表' },
          { label: '商品详情', value: '商品详情' },
        ],
      },
      {
        label: '线路',
        value: '线路',
        children: [
          { label: '线路列表', value: '线路列表' },
          { label: '商品详情', value: '商品详情' },
        ],
      },
      {
        label: '电商',
        value: '电商',
        children: [{ label: '商品详情', value: '商品详情' }],
      },
    ],
  },
  {
    label: '活动',
    value: '活动',
    children: [
      { label: '活动专题页', value: '活动专题页' },
      { label: '五一活动分享页', value: '五一活动分享页' },
    ],
  },
  {
    label: '交易',
    value: '交易',
    children: [
      { label: '填写订单', value: '填写订单' },
      { label: '我的订单', value: '我的订单' },
      { label: '订单详情', value: '订单详情' },
      { label: '购物车', value: '购物车' },
    ],
  },
  {
    label: '个人中心',
    value: '个人中心',
    children: [
      { label: '常用人员', value: '常用人员' },
      { label: '搜索', value: '搜索' },
    ],
  },
  {
    label: '门店',
    value: '门店',
    children: [{ label: '门店详情', value: '门店详情' }],
  },
];

/** 加购商品联级：品类 → 商品名 */
export const CART_PRODUCT_CASCADE: CascadeOption[] = [
  {
    label: '景区类',
    value: '景区类',
    children: [
      { label: '金刀峡景区大门票', value: '金刀峡景区大门票' },
      { label: '重庆国际马戏城门票', value: '重庆国际马戏城门票' },
      { label: '乐和乐都双主题乐园年卡', value: '乐和乐都双主题乐园年卡' },
    ],
  },
  {
    label: '酒店类',
    value: '酒店类',
    children: [
      { label: '统景两江假日酒店', value: '统景两江假日酒店' },
      { label: '黄金游轮豪华标间', value: '黄金游轮豪华标间' },
      { label: '两江假日温泉房', value: '两江假日温泉房' },
    ],
  },
  {
    label: '线路类',
    value: '线路类',
    children: [
      { label: '川西小环线4天3晚', value: '川西小环线4天3晚' },
      { label: '抚仙湖旅居大巴6日游', value: '抚仙湖旅居大巴6日游' },
      { label: '长江奇迹神龙架航次', value: '长江奇迹神龙架航次' },
    ],
  },
  {
    label: '露营类',
    value: '露营类',
    children: [{ label: '露营套餐体验营', value: '露营套餐体验营' }],
  },
  {
    label: '电商类',
    value: '电商类',
    children: [
      { label: '重宾粽礼寻香蒲', value: '重宾粽礼寻香蒲' },
      { label: '千年金山红纪念茶', value: '千年金山红纪念茶' },
      { label: '天友百特轻酸奶', value: '天友百特轻酸奶' },
    ],
  },
];

/** 分享活动联级：活动类型 → 活动名 */
export const SHARE_ACTIVITY_CASCADE: CascadeOption[] = [
  {
    label: '节日活动',
    value: '节日活动',
    children: [
      { label: '五一活动分享页', value: '五一活动分享页' },
      { label: '国庆出游专题', value: '国庆出游专题' },
      { label: '中秋景区联票节', value: '中秋景区联票节' },
    ],
  },
  {
    label: '会员活动',
    value: '会员活动',
    children: [
      { label: '会员日专场', value: '会员日专场' },
      { label: '新客有礼专场', value: '新客有礼专场' },
    ],
  },
  {
    label: '促销活动',
    value: '促销活动',
    children: [
      { label: '暑期特惠推广活动', value: '暑期特惠推广活动' },
      { label: '周末打卡活动', value: '周末打卡活动' },
    ],
  },
];

export const CART_PRODUCT_OPTIONS = [
  '统景两江假日酒店',
  '黄金游轮豪华标间',
  '重宾粽礼寻香蒲',
  '两江假日温泉房',
  '金刀峡景区大门票',
  '乐和乐都双主题乐园年卡',
  '露营套餐体验营',
  '川西小环线4天3晚',
].map((v) => ({ label: v, value: v }));

export const SHARE_ACTIVITY_OPTIONS = [
  '暑期特惠推广活动',
  '周末打卡活动',
  '会员日专场',
  '新客有礼专场',
  '国庆出游专题',
].map((v) => ({ label: v, value: v }));

/** —— 以下为 DWD 可加项 Mock 枚举（只追加，不改既有常量）—— */

export const REG_CHANNEL_OPTIONS = [
  '小程序自然流量',
  '短信投放',
  '线下扫码',
  '渠道推广-五一专题',
  '渠道推广-会员日',
].map((v) => ({ label: v, value: v }));

export const ENTER_WAY_OPTIONS = ['自主注册', '后台录入', '批量导入', '渠道同步'].map((v) => ({
  label: v,
  value: v,
}));

export const CONSTELLATION_OPTIONS = [
  '白羊座',
  '金牛座',
  '双子座',
  '巨蟹座',
  '狮子座',
  '处女座',
  '天秤座',
  '天蝎座',
  '射手座',
  '摩羯座',
  '水瓶座',
  '双鱼座',
].map((v) => ({ label: v, value: v }));

export const MEMBER_LEVEL_OPTIONS = [
  '雾都新手',
  '山城达人',
  '巴渝银卡',
  '两江金卡',
  '渝中黑钻',
].map((v) => ({ label: v, value: v }));

export const COUPON_DISCOUNT_TYPE_OPTIONS = ['满减', '折扣', '兑换', '立减'].map((v) => ({
  label: v,
  value: v,
}));

export const COUPON_WRITE_OFF_OPTIONS = ['未核销', '已核销', '部分核销'].map((v) => ({
  label: v,
  value: v,
}));

export const REGION_CASCADE: CascadeOption[] = [
  {
    label: '重庆市',
    value: '重庆市',
    children: [
      {
        label: '渝中区',
        value: '渝中区',
        children: [
          { label: '解放碑街道', value: '解放碑街道' },
          { label: '上清寺街道', value: '上清寺街道' },
        ],
      },
      {
        label: '江北区',
        value: '江北区',
        children: [
          { label: '观音桥街道', value: '观音桥街道' },
          { label: '华新街街道', value: '华新街街道' },
        ],
      },
      {
        label: '南岸区',
        value: '南岸区',
        children: [
          { label: '南坪街道', value: '南坪街道' },
          { label: '弹子石街道', value: '弹子石街道' },
        ],
      },
    ],
  },
  {
    label: '四川省',
    value: '四川省',
    children: [
      {
        label: '成都市',
        value: '成都市',
        children: [
          { label: '武侯区', value: '武侯区' },
          { label: '锦江区', value: '锦江区' },
        ],
      },
    ],
  },
  {
    label: '贵州省',
    value: '贵州省',
    children: [
      {
        label: '贵阳市',
        value: '贵阳市',
        children: [
          { label: '南明区', value: '南明区' },
          { label: '云岩区', value: '云岩区' },
        ],
      },
    ],
  },
];

/** 省会筛选项：只取地区级联的省级节点（省 / 直辖市） */
export const REGION_PROVINCE_OPTIONS = REGION_CASCADE.map((item) => ({
  label: item.label,
  value: item.value,
}));

export const PAY_TYPE_OPTIONS = ['微信支付', '支付宝', '储值卡', '线下支付', '其它'].map((v) => ({
  label: v,
  value: v,
}));

export const PAY_STATUS_OPTIONS = ['未支付', '已支付', '支付中', '已关闭'].map((v) => ({
  label: v,
  value: v,
}));

export const VERIFICATION_STATUS_OPTIONS = [
  { label: '未核销', value: '132001' },
  { label: '已核销', value: '132002' },
  { label: '部分核销', value: '132003' },
];

export const STORE_OPTIONS = ['解放碑旗舰店', '观音桥体验店', '南坪门店', '景区自营点'].map(
  (v) => ({ label: v, value: v }),
);

/**
 * 商品分类联级（示意树：一级对齐字典152类别，二/三级对齐管理端 category 树常见文旅结构）
 * 生产应对接 GET /manager/category/table（categoryId + categoryName）
 */
export const PRODUCT_CATEGORY_PATH_CASCADE: CascadeOption[] = [
  {
    label: '景区类',
    value: '景区类',
    children: [
      {
        label: '景区门票',
        value: '景区门票',
        children: [
          { label: '成人票', value: '成人票' },
          { label: '儿童票', value: '儿童票' },
          { label: '亲子票', value: '亲子票' },
          { label: '联票', value: '联票' },
        ],
      },
      {
        label: '乐园/温泉',
        value: '乐园/温泉',
        children: [
          { label: '乐园门票', value: '乐园门票' },
          { label: '温泉票', value: '温泉票' },
          { label: '水世界', value: '水世界' },
        ],
      },
      {
        label: '漂流/溪降',
        value: '漂流/溪降',
        children: [
          { label: '漂流票', value: '漂流票' },
          { label: '溪降票', value: '溪降票' },
        ],
      },
    ],
  },
  {
    label: '酒店类',
    value: '酒店类',
    children: [
      {
        label: '酒店住宿',
        value: '酒店住宿',
        children: [
          { label: '标准间', value: '标准间' },
          { label: '大床房', value: '大床房' },
          { label: '套房', value: '套房' },
        ],
      },
      {
        label: '民宿',
        value: '民宿',
        children: [{ label: '整套房源', value: '整套房源' }],
      },
    ],
  },
  {
    label: '线路类',
    value: '线路类',
    children: [
      {
        label: '一日游',
        value: '一日游',
        children: [
          { label: '精品线路', value: '精品线路' },
          { label: '亲子线路', value: '亲子线路' },
        ],
      },
      {
        label: '多日游',
        value: '多日游',
        children: [{ label: '跟团游', value: '跟团游' }],
      },
    ],
  },
  {
    label: '电商类',
    value: '电商类',
    children: [
      {
        label: '文创特产',
        value: '文创特产',
        children: [
          { label: '文创周边', value: '文创周边' },
          { label: '本地特产', value: '本地特产' },
        ],
      },
      {
        label: '优品商城',
        value: '优品商城',
        children: [{ label: '日用百货', value: '日用百货' }],
      },
    ],
  },
  {
    label: '露营类',
    value: '露营类',
    children: [
      {
        label: '露营体验',
        value: '露营体验',
        children: [
          { label: '露营套餐', value: '露营套餐' },
          { label: '营地门票', value: '营地门票' },
        ],
      },
    ],
  },
];

export const PRODUCT_SALE_STATUS_OPTIONS = ['在售', '停售', '售罄'].map((v) => ({
  label: v,
  value: v,
}));

export const SESSION_NAME_OPTIONS = ['早场', '午场', '晚场', '全日通', '日历价'].map((v) => ({
  label: v,
  value: v,
}));

export const APP_TYPE_OPTIONS = ['主小程序', '景区小程序', '企业专属'].map((v) => ({
  label: v,
  value: v,
}));

export const SPECIAL_PRODUCT_OPTIONS = [
  '金刀峡景区大门票',
  '乐和乐都双主题乐园年卡',
  '川西小环线4天3晚',
  '重宾粽礼寻香蒲',
].map((v) => ({ label: v, value: v }));

export const REACH_WAY_OPTIONS = ['短信', '订阅消息', '海报扫码', '社群'].map((v) => ({
  label: v,
  value: v,
}));

export const CHANNEL_LINK_TYPE_OPTIONS = [
  { label: '产品', value: 'product' },
  { label: '专题', value: 'special' },
];

/** 行为/登录渠道（展示中文，value 保留业务码便于对接） */
export const CHANNEL_CODE_OPTIONS = [
  { label: '五一专题投放', value: 'C001' },
  { label: '会员日投放', value: 'C002' },
  { label: '国庆专题投放', value: 'C003' },
  { label: '微信入口', value: 'ENTER_WX' },
  { label: '短信入口', value: 'ENTER_SMS' },
];

export const COUPON_USE_STATUS_OPTIONS = ['未使用', '已使用', '已过期'].map((v) => ({
  label: v,
  value: v,
}));

export const COUPON_RECEIVE_TYPE_OPTIONS = ['主动领取', '系统发放', '活动赠送', '兑换码'].map(
  (v) => ({ label: v, value: v }),
);

export const RECHARGE_TYPE_OPTIONS = ['充值', '扣减'].map((v) => ({ label: v, value: v }));

export const RECHARGE_OPERATION_TYPE_OPTIONS = ['消费', '退款回退', '后台调整', '过期清零'].map(
  (v) => ({ label: v, value: v }),
);

export const CONSUME_CHANNEL_OPTIONS = ['线上商城', '线下门店', '景区闸机'].map((v) => ({
  label: v,
  value: v,
}));

export const VISIT_CHANNEL_CASCADE: CascadeOption[] = [
  {
    label: '投放渠道',
    value: '投放渠道',
    children: [
      { label: '五一专题投放', value: '五一专题投放' },
      { label: '会员日投放', value: '会员日投放' },
    ],
  },
  {
    label: '自然访问',
    value: '自然访问',
    children: [{ label: '首页入口', value: '首页入口' }],
  },
];

export const JOIN_SPECIAL_CASCADE: CascadeOption[] = [
  {
    label: '国庆出游专题',
    value: '国庆出游专题',
    children: [
      { label: '门票分类', value: '门票分类' },
      { label: '酒店分类', value: '酒店分类' },
    ],
  },
  {
    label: '会员日专场',
    value: '会员日专场',
    children: [
      { label: '积分兑换区', value: '积分兑换区' },
      { label: '专属价区', value: '专属价区' },
    ],
  },
];

/** 当前可配置维度（不含已下线的 product / combo / points） */
export type ActiveDimKey = Exclude<DimKey, 'product' | 'combo' | 'points'>;

export const DIM_LABELS: Record<ActiveDimKey, string> = {
  userBehavior: '用户行为',
  member: '会员',
  order: '订单',
  orderProduct: '商品',
  campaign: '专题活动',
  marketingHistory: '营销活动历史',
  coupon: '优惠券',
  storedValue: '储值卡',
};

/** 历史维度文案（摘要/兼容） */
export const LEGACY_DIM_LABELS: Record<'product' | 'combo' | 'points', string> = {
  product: '商品与供应商',
  combo: '联票与策略',
  points: '积分商城',
};

export const DIM_KEYS = Object.keys(DIM_LABELS) as ActiveDimKey[];

export function emptyGroup<K extends DimKey>(_key: K): ConditionGroupMap[K] {
  return { __keys: [] } as ConditionGroupMap[K];
}

export function emptyTagRuleConditions(): TagRuleConditions {
  return {
    version: 2,
    groupLogic: 'OR',
    dimLogic: 'OR',
    ruleGroups: [emptyBuilderGroup()],
    member: { groups: [emptyGroup('member')] },
    order: { groups: [emptyGroup('order')] },
    orderProduct: { groups: [emptyGroup('orderProduct')] },
    product: { groups: [emptyGroup('product')] },
    combo: { groups: [emptyGroup('combo')] },
    campaign: { groups: [emptyGroup('campaign')] },
    marketingHistory: { groups: [emptyGroup('marketingHistory')] },
    coupon: { groups: [emptyGroup('coupon')] },
    points: { groups: [emptyGroup('points')] },
    storedValue: { groups: [emptyGroup('storedValue')] },
    userBehavior: { groups: [emptyGroup('userBehavior')] },
  };
}

export function filledCount(obj: Record<string, unknown> | undefined): number {
  if (!obj) return 0;
  return Object.entries(obj).filter(([k, v]) => {
    if (k.startsWith('__')) return false;
    if (v === undefined || v === null || v === '') return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'object') return filledCount(v as Record<string, unknown>) > 0;
    return true;
  }).length;
}

/** 槽位是否已填有效值 */
export function filterSlotFilled(slot?: TagRuleFilterSlot): boolean {
  if (!slot?.dim || !slot?.fieldKey) return false;
  const v = slot.values?.[slot.fieldKey];
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'object') return filledCount(v as Record<string, unknown>) > 0;
  return true;
}

function estimateFromRuleGroups(groups: TagRuleBuilderGroup[]): number {
  let n = 160;
  const activeGroups = groups.filter((g) => (g.filters || []).some(filterSlotFilled));
  if (!activeGroups.length) return Math.max(3, Math.min(500, n));
  activeGroups.forEach((g) => {
    const cnt = (g.filters || []).filter(filterSlotFilled).length;
    const best = Math.max(0.2, 1 - cnt * 0.08);
    n = Math.floor(n * best * (1 + Math.max(0, cnt - 1) * 0.06));
  });
  return Math.max(3, Math.min(500, n));
}

export function estimateCount(conditions?: TagRuleConditions | Record<string, unknown>): number {
  const c = normalizeTagRuleConditions(conditions);
  if (c.ruleGroups?.length) {
    return estimateFromRuleGroups(c.ruleGroups);
  }
  let n = 160;
  (Object.keys(emptyTagRuleConditions()) as DimKey[]).forEach((dim) => {
    const groups = c[dim]?.groups || [];
    const active = groups.filter((g) => filledCount(g as Record<string, unknown>) > 0);
    if (!active.length) return;
    let best = 0.35;
    active.forEach((g) => {
      const cnt = filledCount(g as Record<string, unknown>);
      best = Math.max(best, Math.max(0.2, 1 - cnt * 0.08));
    });
    n = Math.floor(n * best * (1 + (active.length - 1) * 0.12));
  });
  return Math.max(3, Math.min(500, n));
}

/** 根据条件生成演示「来源」文案 */
export function describeConditionSources(
  conditions?: TagRuleConditions | Record<string, unknown>,
): string[] {
  const labels: Record<string, string> = {
    ...DIM_LABELS,
    ...LEGACY_DIM_LABELS,
  };
  const c = normalizeTagRuleConditions(conditions);
  if (c.ruleGroups?.length) {
    const out: string[] = [];
    c.ruleGroups.forEach((g, i) => {
      const slots = (g.filters || []).filter(filterSlotFilled);
      if (!slots.length) return;
      const keys = slots.slice(0, 2).map((s) => {
        const dimLabel = labels[s.dim || ''] || s.dim || '';
        return `${dimLabel}.${s.fieldKey}`;
      });
      out.push(`条件组${i + 1}(${keys.join('/')})`);
    });
    return out.length ? out : ['未配置条件'];
  }
  const out: string[] = [];
  (Object.keys(labels) as DimKey[]).forEach((dim) => {
    const groups = c[dim]?.groups || [];
    groups.forEach((g, i) => {
      const keys = Object.keys(g as object).filter((k) => {
        if (k.startsWith('__')) return false;
        const v = (g as Record<string, unknown>)[k];
        if (v === undefined || v === null || v === '') return false;
        if (Array.isArray(v)) return v.length > 0;
        return true;
      });
      if (!keys.length) return;
      out.push(`${labels[dim]}·条件组${i + 1}(${keys.slice(0, 2).join('/')})`);
    });
  });
  return out.length ? out : ['未配置条件'];
}

export function nowStr() {
  // 用本地时间，避免 UTC 与本地时间混排导致新建标签排序靠后
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
    d.getMinutes(),
  )}:${p(d.getSeconds())}`;
}

export function tagKeyOf(group: string, tag: string) {
  return `${group}::${tag}`;
}

export function samplesFromConditions(
  conditions?: TagRuleConditions | Record<string, unknown>,
  centers?: string[],
): PreviewSample[] {
  const count = Math.min(5, estimateCount(conditions));
  const sources = describeConditionSources(conditions);
  const sourceStr = sources.join('；');
  const names = ['张三', '李四', '王五', '赵六', '钱七'];
  const centerList = centers?.length ? centers : ['山城工惠'];
  return Array.from({ length: count }, (_, i) => ({
    id: `c${i + 1}`,
    memberId: `M${10000 + i}`,
    name: names[i] || `会员${i + 1}`,
    phoneMasked: `138****${String(1000 + i).slice(-4)}`,
    oneId: `OID20260812${String(i + 1).padStart(4, '0')}`,
    centers: [centerList[i % centerList.length]],
    source: sourceStr,
  }));
}

/** 预览 SQL 清单：按条件组 / 维度汇总已填筛选（供专业人士查看） */
export function summarizeDimFilters(
  conditions?: TagRuleConditions | Record<string, unknown>,
): { dim: string; summary: string }[] {
  const labels: Record<string, string> = {
    userBehavior: '用户行为（浏览/加购/分享等）',
    member: '会员',
    order: '订单（含支付/退款）',
    product: LEGACY_DIM_LABELS.product,
    combo: LEGACY_DIM_LABELS.combo,
    campaign: '活动与专题',
    marketingHistory: '营销活动历史',
    coupon: '优惠券',
    points: '积分商城',
    storedValue: '优品/储值卡',
  };
  const c = normalizeTagRuleConditions(conditions);
  if (c.ruleGroups?.some((g) => (g.filters || []).some(filterSlotFilled))) {
    return c.ruleGroups
      .map((g, i) => {
        const slots = (g.filters || []).filter(filterSlotFilled);
        if (!slots.length) return null;
        const innerOp = g.conditionLogic === 'OR' ? '或' : '且';
        const text = slots
          .map((s) => {
            const v = s.values?.[s.fieldKey!];
            return `${labels[s.dim!] || s.dim}.${s.fieldKey}=${
              Array.isArray(v) ? v.join('/') : JSON.stringify(v)
            }`;
          })
          .join(` ${innerOp} `);
        return { dim: `条件组${i + 1}`, summary: text };
      })
      .filter(Boolean) as { dim: string; summary: string }[];
  }
  const rows: { dim: string; summary: string }[] = [];
  (Object.keys(labels) as DimKey[]).forEach((dim) => {
    const groups = c[dim]?.groups || [];
    const parts: string[] = [];
    groups.forEach((g, i) => {
      const entries = Object.entries(g as Record<string, unknown>).filter(([k, v]) => {
        if (k.startsWith('__')) return false;
        if (v === undefined || v === null || v === '') return false;
        if (Array.isArray(v)) return v.length > 0;
        if (typeof v === 'object') return filledCount(v as Record<string, unknown>) > 0;
        return true;
      });
      if (!entries.length) return;
      const text = entries
        .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join('/') : JSON.stringify(v)}`)
        .join('，');
      parts.push(`组${i + 1}：${text}`);
    });
    if (parts.length) rows.push({ dim: labels[dim], summary: parts.join('；') });
  });
  return rows.length ? rows : [{ dim: '（未配置）', summary: '尚未勾选维度筛选条件' }];
}

export function hasAnyDimCondition(
  conditions?: TagRuleConditions | Record<string, unknown> | null,
): boolean {
  const c = normalizeTagRuleConditions(conditions);
  if (c.ruleGroups?.some((g) => (g.filters || []).some(filterSlotFilled))) return true;
  return DIM_KEYS.some((dim) =>
    (c[dim]?.groups || []).some((g) => filledCount(g as Record<string, unknown>) > 0),
  );
}

/** 商品维筛选项（原挂在订单维「商品」组，现已独立成维） */
export const ORDER_PRODUCT_FIELD_KEYS = [
  'productName',
  'productNameKeyword',
  'productId',
  'productCategory',
  'productClassify',
  'supplierId',
  'productTags',
  'scenicPlayDateRange',
  'routePlayDateRange',
  'campingPlayDateRange',
  'checkInDateRange',
];

export function isOrderProductFieldKey(key?: string): boolean {
  return !!key && ORDER_PRODUCT_FIELD_KEYS.includes(key);
}

/** 旧规则里商品条件存于订单维：读入时改写为商品维，避免编辑页认不出字段 */
function remapLegacyOrderProductSlots(groups: TagRuleBuilderGroup[]): TagRuleBuilderGroup[] {
  return groups.map((g) => ({
    ...g,
    filters: (g.filters || []).map((f) =>
      f.dim === 'order' && isOrderProductFieldKey(f.fieldKey) ? { ...f, dim: 'orderProduct' } : f,
    ),
  }));
}

function normalizeRuleGroups(rawGroups: unknown, groupLogic: LogicOp): TagRuleBuilderGroup[] {
  if (!Array.isArray(rawGroups) || !rawGroups.length) {
    return [emptyBuilderGroup()];
  }
  return rawGroups.map((g: any) => {
    const filters: TagRuleFilterSlot[] = Array.isArray(g?.filters)
      ? g.filters
          .map((f: any) => ({
            id: typeof f?.id === 'string' ? f.id : newRuleId('f'),
            dim: f?.dim || '',
            fieldKey: f?.fieldKey || '',
            values:
              f?.values && typeof f.values === 'object' && !Array.isArray(f.values)
                ? { ...f.values }
                : {},
          }))
          .filter((f: TagRuleFilterSlot) => !!(f.dim && f.fieldKey))
      : [];
    return {
      id: typeof g?.id === 'string' ? g.id : newRuleId('g'),
      conditionLogic: g?.conditionLogic === 'OR' ? 'OR' : 'AND',
      filters,
      ...(Array.isArray(g?.centers) ? { centers: g.centers.map(String).filter(Boolean) } : {}),
    };
  });
}

/** 旧按维分桶 → ruleGroups */
function migrateDimBucketsToRuleGroups(
  base: TagRuleConditions,
  groupLogic: LogicOp,
): TagRuleBuilderGroup[] {
  const groups: TagRuleBuilderGroup[] = [];
  const dimOrder = [
    ...DIM_KEYS,
    ...(Object.keys(LEGACY_DIM_LABELS) as DimKey[]),
  ];
  dimOrder.forEach((dim) => {
    const packs = base[dim]?.groups || [];
    packs.forEach((pack, packIndex) => {
      const raw = pack as Record<string, unknown>;
      const keys = Array.isArray(raw.__keys)
        ? (raw.__keys as string[]).filter(Boolean)
        : Object.keys(raw).filter((k) => {
            if (k.startsWith('__')) return false;
            const v = raw[k];
            if (v === undefined || v === null || v === '') return false;
            if (Array.isArray(v)) return v.length > 0;
            if (typeof v === 'object') return filledCount(v as Record<string, unknown>) > 0;
            return true;
          });
      if (!keys.length) return;
      groups.push({
        id: `mig_g_${dim}_${packIndex}`,
        conditionLogic: 'AND',
        filters: keys.map((fieldKey) => ({
          id: `mig_f_${dim}_${packIndex}_${fieldKey}`,
          dim,
          fieldKey,
          values: { [fieldKey]: raw[fieldKey] },
        })),
      });
    });
  });
  return groups.length ? groups : [emptyBuilderGroup()];
}

/**
 * 兼容：v2 ruleGroups、旧按维分桶、曾存过的扁平 groups[]。
 * 统一产出带 ruleGroups 的结构。
 */
export function normalizeTagRuleConditions(
  conditions?: TagRuleConditions | Record<string, unknown> | null,
): TagRuleConditions {
  if (!conditions || typeof conditions !== 'object') return emptyTagRuleConditions();
  const raw = conditions as Record<string, unknown>;

  const resolveGroupLogic = (): LogicOp => {
    if (raw.groupLogic === 'AND' || raw.groupLogic === 'OR') return raw.groupLogic;
    if (raw.dimLogic === 'AND' || raw.dimLogic === 'OR') return raw.dimLogic;
    return 'OR';
  };

  // 已是 v2 ruleGroups
  if (Array.isArray(raw.ruleGroups)) {
    const groupLogic = resolveGroupLogic();
    const base = emptyTagRuleConditions();
    base.version = 2;
    base.groupLogic = groupLogic;
    base.dimLogic = groupLogic;
    base.ruleGroups = remapLegacyOrderProductSlots(normalizeRuleGroups(raw.ruleGroups, groupLogic));
    // 仍拷贝维桶（若有）便于兼容读
    DIM_KEYS.forEach((dim) => {
      const d = raw[dim] as DimConditions<typeof dim> | undefined;
      if (d?.groups?.length) {
        base[dim] = { groups: d.groups.map((g) => ({ ...(g as object) })) as any };
      }
    });
    return base;
  }

  // 更早的扁平 groups[]（items）
  if (Array.isArray(raw.groups)) {
    const base = emptyTagRuleConditions();
    const groupLogic = resolveGroupLogic();
    base.groupLogic = groupLogic;
    base.dimLogic = groupLogic;
    (raw.groups as { items?: { dim: DimKey; field: string; value?: unknown }[]; conditionLogic?: string }[]).forEach(
      (g) => {
        const filters: TagRuleFilterSlot[] = (g.items || [])
          .filter((it) => it?.dim && it?.field)
          .map((it) => ({
            id: newRuleId('f'),
            dim: it.dim,
            fieldKey: it.field,
            values: { [it.field]: it.value },
          }));
        if (!filters.length) return;
        base.ruleGroups = base.ruleGroups || [];
        // 去掉默认空组
        if (
          base.ruleGroups.length === 1 &&
          !(base.ruleGroups[0].filters || []).some(filterSlotFilled)
        ) {
          base.ruleGroups = [];
        }
        base.ruleGroups.push({
          id: newRuleId('g'),
          conditionLogic: g.conditionLogic === 'OR' ? 'OR' : 'AND',
          filters,
        });
      },
    );
    if (!base.ruleGroups?.length) base.ruleGroups = [emptyBuilderGroup()];
    base.ruleGroups = remapLegacyOrderProductSlots(base.ruleGroups);
    return base;
  }

  // 旧按维分桶 → 迁成 ruleGroups
  const base = emptyTagRuleConditions();
  const groupLogic = resolveGroupLogic();
  base.groupLogic = groupLogic;
  base.dimLogic = groupLogic;
  DIM_KEYS.forEach((dim) => {
    const d = raw[dim] as DimConditions<typeof dim> | undefined;
    if (d?.groups?.length) {
      base[dim] = { groups: d.groups.map((g) => ({ ...(g as object) })) as any };
    }
  });
  // 兼容：会员·账户类型曾为单选 string
  base.member.groups = base.member.groups.map((g) => {
    const ut = (g as { userType?: string | string[] }).userType;
    if (typeof ut === 'string' && ut) {
      return { ...g, userType: [ut] };
    }
    return g;
  });
  base.ruleGroups = remapLegacyOrderProductSlots(migrateDimBucketsToRuleGroups(base, groupLogic));
  base.version = 2;
  return base;
}

export function formatConditionsReadable(
  conditions?: TagRuleConditions | Record<string, unknown> | string | null,
): string {
  if (typeof conditions === 'string') return conditions.trim() || '未配置维度筛选';
  const rows = summarizeDimFilters(conditions || undefined);
  if (rows.length === 1 && rows[0].dim === '（未配置）') return '未配置维度筛选';
  return rows.map((r) => `（${r.dim}）${r.summary}`).join('  且  ');
}
