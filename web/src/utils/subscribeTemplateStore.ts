/**
 * 订阅消息模板（Demo）
 *
 * 底座的定位：
 * - 微信小程序后台「我的模板」里的模板，由开发同事改造好后登记在底座；
 * - 各营销工具都调底座接口读取这份模板清单，平台侧不直连微信、也不能自建模板；
 * - 平台的做法是「新建模板」：先从底座清单里选一条模板（带出标题、订阅类型、关键词名称），
 *   再填本次要下发的字段值，保存即定稿、不提供编辑；要改只能删除后重新新建。
 * - 同一模板 ID 允许新建多条（同一微信模板在不同活动用不同文案），共用同一个 priTmplId。
 */
import { localDateTime } from './localTime';

export const SUBSCRIBE_PLATFORMS = ['文旅荟', '国企优品', '山城工惠', '长寿工惠'] as const;
export type SubscribePlatform = (typeof SUBSCRIBE_PLATFORMS)[number];

/** 订阅消息模板类型：微信侧只有一次性订阅与长期性订阅 */
export const SUBSCRIBE_TEMPLATE_TYPES = ['一次性订阅', '长期性订阅'] as const;
export type SubscribeTemplateType = (typeof SUBSCRIBE_TEMPLATE_TYPES)[number];

/** 模板关键词：key 为微信模板字段名（thing1 / amount2 …），label 为中文名，value 为字段值 */
export type SubscribeField = {
  key: string;
  label: string;
  value: string;
};

/** 平台模板在底座侧的状态：正常 / 不可用（底座已查不到该模板） */
export type SubscribeTemplateStatus = 'normal' | 'invalid';

/** 平台模板：选用的底座模板信息 + 本次下发内容 */
export type SubscribeTemplate = {
  id: string;
  platform: SubscribePlatform;
  /** 平台标签：同一模板 ID 派生多条时用于区分，平台内唯一 */
  label: string;
  /** 微信模板标题，按微信后台原文填写 */
  title: string;
  /** 微信模板 ID（priTmplId） */
  templateId: string;
  type: SubscribeTemplateType;
  fields: SubscribeField[];
  /** 点击卡片是否跳转小程序指定页面；关闭时微信会落到小程序首页 */
  jumpEnabled: boolean;
  /** 小程序页面路径，如 pages/coupon/detail?couponId=889 */
  pagePath?: string;
  /** 渠道码，随 page 的 query 带入，用于归因 */
  channelCode?: string;
  /** 引用该模板的营销活动名称（Demo 预置；正式环境由底座按活动节点反查） */
  usedByActivities: string[];
  creator: string;
  createdAt: string;
  /** 最近一次「校验状态」的结果，未校验过的老数据按 normal 处理 */
  status?: SubscribeTemplateStatus;
  /** 最近一次校验时间 */
  lastCheckedAt?: string;
};

/** 常用小程序页面：落地页填错是静默失败，优先让运营选 */
export const SUBSCRIBE_PAGE_OPTIONS = [
  { label: '活动详情 pages/activity/detail', value: 'pages/activity/detail' },
  { label: '卡券详情 pages/coupon/detail', value: 'pages/coupon/detail' },
  { label: '我的卡包 pages/coupon/list', value: 'pages/coupon/list' },
  { label: '积分商城 pages/points/mall', value: 'pages/points/mall' },
  { label: '订单详情 pages/order/detail', value: 'pages/order/detail' },
  { label: '会员中心 pages/member/index', value: 'pages/member/index' },
];

/** 关键词录入辅助：微信关键词只有这几种类型，后面的数字只是序号 */
export const SUBSCRIBE_KEY_PRESETS = [
  { value: 'thing1', label: 'thing1 · 短文本' },
  { value: 'thing2', label: 'thing2 · 短文本' },
  { value: 'thing3', label: 'thing3 · 短文本' },
  { value: 'amount1', label: 'amount1 · 金额' },
  { value: 'amount2', label: 'amount2 · 金额' },
  { value: 'date1', label: 'date1 · 日期' },
  { value: 'date2', label: 'date2 · 日期' },
  { value: 'date3', label: 'date3 · 日期' },
  { value: 'character_string1', label: 'character_string1 · 编号' },
  { value: 'phrase1', label: 'phrase1 · 汉字' },
];

/** 关键词类型对应的中文名建议，选了 key 后带出 */
export const SUBSCRIBE_KEY_LABEL_HINT: Record<string, string> = {
  thing: '文本内容',
  amount: '金额',
  date: '时间',
  time: '时间',
  phrase: '状态',
  number: '数字',
  character_string: '编号',
};

/* ------------------------------------------------------------------ */
/* 字段类型与校验                                                       */
/* ------------------------------------------------------------------ */

/** thing1 → thing；character_string2 → character_string */
export function subscribeFieldBase(key: string): string {
  const k = String(key || '').trim().toLowerCase();
  const m = /^([a-z_]+?)\d+$/.exec(k) || /^([a-z_]+)$/.exec(k);
  return m ? m[1] : k;
}

/** 微信关键词格式：小写字母/下划线 + 一位序号，如 thing1、character_string2 */
export function isValidSubscribeFieldKey(key: string): boolean {
  return /^[a-z_]{2,20}\d$/.test(String(key || '').trim());
}

type FieldRule = {
  max: number;
  hint: string;
  pattern?: RegExp;
  patternHint?: string;
};

const FIELD_RULES: Record<string, FieldRule> = {
  thing: { max: 20, hint: '最多 20 个字，不能换行' },
  phrase: { max: 5, hint: '最多 5 个汉字' },
  amount: {
    max: 12,
    hint: '纯数字，最多两位小数（不要带「元」等单位）',
    pattern: /^\d+(\.\d{1,2})?$/,
    patternHint: '金额只能是数字，最多两位小数，如 50.00',
  },
  number: { max: 32, hint: '纯数字', pattern: /^\d+$/, patternHint: '只能是数字' },
  date: {
    max: 20,
    hint: '如 2026-11-20 或 2026-11-20 10:00:00',
    pattern: /^\d{4}[-/年]\d{1,2}[-/月]\d{1,2}日?([ T]\d{1,2}:\d{2}(:\d{2})?)?$/,
    patternHint: '日期格式应为 2026-11-20 或 2026-11-20 10:00:00',
  },
  time: {
    max: 20,
    hint: '如 10:00 或 10:00:00',
    pattern: /^\d{1,2}:\d{2}(:\d{2})?$/,
    patternHint: '时间格式应为 10:00 或 10:00:00',
  },
  character_string: {
    max: 32,
    hint: '字母、数字或 _ - . ，最多 32 位',
    pattern: /^[A-Za-z0-9_\-.]+$/,
    patternHint: '编号只能包含字母、数字、下划线、短横线或点',
  },
};

export function subscribeFieldRule(key: string): FieldRule {
  return FIELD_RULES[subscribeFieldBase(key)] || { max: 20, hint: '最多 20 个字' };
}

/** 按字段后缀校验值，返回 null 表示通过。微信侧格式不符会直接返回 47003 */
export function validateSubscribeFieldValue(key: string, value: string): string | null {
  const v = String(value ?? '').trim();
  const rule = subscribeFieldRule(key);
  if (!v) return '请填写该字段的值';
  if (/[\r\n]/.test(value)) return '不能包含换行';
  if (rule.max && v.length > rule.max) return `最多 ${rule.max} 个字，当前 ${v.length} 个字`;
  if (rule.pattern && !rule.pattern.test(v)) return rule.patternHint || '格式不正确';
  return null;
}

/** 页面路径：只接受小程序内路径，挡掉外链、空格、# 等静默失败写法 */
export function isValidSubscribePagePath(path: string): boolean {
  const p = String(path || '').trim();
  if (!p) return false;
  if (/^https?:\/\//i.test(p)) return false;
  if (/[\s#]/.test(p)) return false;
  return /^\/?pages\/[\w\-/]+(\?[\w\-.~%&=:]*)?$/.test(p);
}

export function normalizeSubscribePagePath(path: string): string {
  return String(path || '').trim().replace(/^\/+/, '');
}

/** 渠道码：与短信模板同口径 */
export function isValidSubscribeChannelCode(code: string): boolean {
  return /^[A-Za-z0-9_-]{4,20}$/.test(String(code || '').trim());
}

/** 模板 ID：微信 priTmplId 为字母数字串，这里只做宽松校验 */
export function isValidSubscribeTemplateId(id: string): boolean {
  return /^[A-Za-z0-9_-]{10,64}$/.test(String(id || '').trim());
}

/* ------------------------------------------------------------------ */
/* 存储                                                                 */
/* ------------------------------------------------------------------ */

const LS_SUBSCRIBE_TEMPLATES = 'LS_SUBSCRIBE_TEMPLATES_V3';

const f = (key: string, label: string, value: string): SubscribeField => ({ key, label, value });

/** 预置的平台模板（不含校验状态，运行时统一按「正常 + 已校验」补齐） */
const SEED_TEMPLATE_RAW: Omit<SubscribeTemplate, 'status' | 'lastCheckedAt'>[] = [
  {
    id: 'sub-wlh-coupon',
    platform: '文旅荟',
    label: '卡券到账-春日踏青',
    title: '卡券到账通知',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuG',
    type: '一次性订阅',
    fields: [
      f('thing1', '卡券名称', '仙女山门票立减券'),
      f('amount2', '卡券金额', '50.00'),
      f('thing3', '温馨提示', '卡券已到账，请到卡包查看'),
      f('date4', '有效期', '2026-12-31'),
    ],
    jumpEnabled: true,
    pagePath: 'pages/coupon/detail?couponId=889&ch=WX_ACT01',
    channelCode: 'WX_ACT01',
    usedByActivities: ['春日踏青抽好礼'],
    creator: '张敏',
    createdAt: '2026-10-28 09:12:00',
  },
  {
    id: 'sub-wlh-benefit',
    platform: '文旅荟',
    label: '会员升级-黄金会员',
    title: '会员权益变更通知',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuH',
    type: '一次性订阅',
    fields: [
      f('thing1', '权益名称', '文旅荟黄金会员'),
      f('thing2', '变更内容', '会员等级已升级，权益即刻生效'),
      f('date3', '生效时间', '2026-11-20 10:00:00'),
    ],
    jumpEnabled: false,
    usedByActivities: ['黄金会员专享'],
    creator: '张敏',
    createdAt: '2026-10-30 15:40:00',
  },
  {
    id: 'sub-gqyp-order',
    platform: '国企优品',
    label: '发货通知-红茶礼盒',
    title: '订单发货通知',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuI',
    type: '一次性订阅',
    fields: [
      f('thing1', '商品名称', '武隆高山红茶礼盒'),
      f('character_string2', '订单编号', 'GQ202611120001'),
      f('date3', '发货时间', '2026-11-12 16:30:00'),
    ],
    jumpEnabled: true,
    pagePath: 'pages/order/detail?orderCode=GQ202611120001&ch=GQ_ORDER',
    channelCode: 'GQ_ORDER',
    usedByActivities: ['国企优品年货节'],
    creator: '李伟',
    createdAt: '2026-10-25 11:05:00',
  },
  {
    id: 'sub-gqyp-points',
    platform: '国企优品',
    label: '优品值到账-日常',
    title: '优品值到账通知',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuJ',
    type: '一次性订阅',
    fields: [
      f('amount1', '到账优品值', '100.00'),
      f('date2', '到账时间', '2026-11-12 10:20:00'),
      f('thing3', '温馨提示', '优品值已到账，可在小程序内抵扣使用'),
    ],
    jumpEnabled: false,
    usedByActivities: [],
    creator: '李伟',
    createdAt: '2026-10-26 14:20:00',
  },
  {
    id: 'sub-scgh-points',
    platform: '山城工惠',
    label: '积分到账-日常',
    title: '积分到账通知',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuK',
    type: '一次性订阅',
    fields: [
      f('amount1', '积分数量', '200.00'),
      f('date2', '到账时间', '2026-11-12 09:00:00'),
      f('thing3', '温馨提示', '积分已到账，可在积分商城兑换权益'),
    ],
    jumpEnabled: true,
    pagePath: 'pages/points/mall?ch=SC_POINTS',
    channelCode: 'SC_POINTS',
    usedByActivities: ['积分翻倍月'],
    creator: '王芳',
    createdAt: '2026-10-22 10:30:00',
  },
  {
    id: 'sub-scgh-birthday',
    platform: '山城工惠',
    label: '生日礼遇-长期',
    title: '生日礼遇通知',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuL',
    type: '长期性订阅',
    fields: [
      f('thing1', '会员昵称', '山城会员'),
      f('thing2', '礼遇内容', '生日快乐，专属礼包已放入卡包'),
      f('date3', '领取截止', '2026-11-30 23:59:59'),
    ],
    jumpEnabled: false,
    usedByActivities: [],
    creator: '王芳',
    createdAt: '2026-10-24 16:10:00',
  },
  {
    id: 'sub-csgh-expire',
    platform: '长寿工惠',
    label: '券到期提醒-门票券',
    title: '优惠券到期提醒',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuM',
    type: '一次性订阅',
    fields: [
      f('thing1', '卡券名称', '长寿湖景区门票立减券'),
      f('date2', '到期时间', '2026-11-30 23:59:59'),
      f('thing3', '温馨提示', '优惠券即将过期，请尽快使用'),
    ],
    jumpEnabled: true,
    pagePath: 'pages/coupon/list?ch=CS_EXPIRE',
    channelCode: 'CS_EXPIRE',
    usedByActivities: ['长寿湖门票促销'],
    creator: '陈静',
    createdAt: '2026-10-20 09:40:00',
  },
  {
    id: 'sub-csgh-prize',
    platform: '长寿工惠',
    label: '中奖通知-踏青抽奖',
    title: '活动中奖通知',
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuN',
    type: '一次性订阅',
    fields: [
      f('thing1', '活动名称', '春日踏青抽好礼'),
      f('thing2', '奖品名称', '长寿湖门票 2 张'),
      f('thing3', '领奖须知', '请在 7 日内到小程序卡包领取'),
    ],
    jumpEnabled: true,
    pagePath: 'pages/activity/detail?activityId=1024&ch=CS_LOTTERY',
    channelCode: 'CS_LOTTERY',
    usedByActivities: ['春日踏青抽好礼'],
    creator: '陈静',
    createdAt: '2026-10-21 13:15:00',
  },
];

const SEED_LAST_CHECKED = '2026-11-21 16:10:00';

const buildSeedTemplates = (): SubscribeTemplate[] =>
  SEED_TEMPLATE_RAW.map((item) => ({
    ...item,
    status: 'normal' as const,
    lastCheckedAt: SEED_LAST_CHECKED,
  }));

let memory: SubscribeTemplate[] | null = null;

function persist() {
  try {
    window.localStorage.setItem(LS_SUBSCRIBE_TEMPLATES, JSON.stringify(memory || []));
  } catch {
    /* 忽略写入失败 */
  }
}

export function getSubscribeTemplates(): SubscribeTemplate[] {
  if (memory) return memory;
  try {
    const raw = window.localStorage.getItem(LS_SUBSCRIBE_TEMPLATES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        memory = parsed;
        return memory;
      }
    }
  } catch {
    /* 解析失败回退预置 */
  }
  memory = buildSeedTemplates();
  persist();
  return memory;
}

export function listSubscribeTemplates(platform?: string): SubscribeTemplate[] {
  const list = getSubscribeTemplates();
  const filtered = platform ? list.filter((t) => t.platform === platform) : list;
  return filtered.slice().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function getSubscribeTemplate(id: string): SubscribeTemplate | undefined {
  return getSubscribeTemplates().find((t) => t.id === id);
}

/** 导入平台模板：标签必填且平台内唯一；字段值与跳转由调用方先行校验 */
export function addSubscribeTemplate(tpl: SubscribeTemplate): { ok: boolean; message?: string } {
  const list = getSubscribeTemplates();
  const label = String(tpl.label || '').trim();
  if (!label) return { ok: false, message: '请填写模板标签' };
  if (
    list.some(
      (t) => t.platform === tpl.platform && t.label.trim().toLowerCase() === label.toLowerCase(),
    )
  ) {
    return { ok: false, message: `标签「${label}」在当前平台已存在，请换一个` };
  }
  memory = [{ ...tpl, label, fields: tpl.fields.map((item) => ({ ...item })) }, ...list];
  persist();
  return { ok: true };
}

export function deleteSubscribeTemplate(id: string): boolean {
  const list = getSubscribeTemplates();
  const next = list.filter((t) => t.id !== id);
  if (next.length === list.length) return false;
  memory = next;
  persist();
  return true;
}

/** 关键词摘要：列表「关键字」列 */
export function subscribeKeywords(tpl: SubscribeTemplate): string {
  return tpl.fields.map((item) => item.label).join('、');
}

/** 消息预览：把关键词的值按「字段名 + 字段值」渲染成订阅消息卡片 */
export function subscribeMessageLines(
  tpl?: SubscribeTemplate | null,
): { label: string; value: string }[] {
  if (!tpl) return [];
  return tpl.fields.map((item) => ({ label: item.label, value: item.value }));
}

/** 单行摘要：节点卡片 / 选择器回显 */
export function subscribeTemplateSummary(tpl?: SubscribeTemplate | null): string {
  if (!tpl) return '';
  return tpl.label || tpl.title;
}

/** 跳转摘要：列表小字 / 查看页 */
export function subscribeJumpSummary(tpl?: SubscribeTemplate | null): string {
  if (!tpl) return '';
  if (!tpl.jumpEnabled || !tpl.pagePath) return '未配置跳转，点击进入小程序首页';
  return tpl.channelCode ? `${tpl.pagePath}（渠道码 ${tpl.channelCode}）` : tpl.pagePath;
}

/** 导入时组装平台模板 */
export function buildSubscribeTemplate(params: {
  platform: SubscribePlatform;
  label: string;
  title: string;
  templateId: string;
  type: SubscribeTemplateType;
  fields: SubscribeField[];
  jumpEnabled: boolean;
  pagePath?: string;
  channelCode?: string;
  creator: string;
}): SubscribeTemplate {
  const now = localDateTime();
  const {
    platform,
    label,
    title,
    templateId,
    type,
    fields,
    jumpEnabled,
    pagePath,
    channelCode,
    creator,
  } = params;
  return {
    id: `sub-${platform}-${String(templateId).slice(-6)}-${Date.now().toString(36)}`,
    platform,
    label: String(label || '').trim(),
    title: String(title || '').trim(),
    templateId: String(templateId || '').trim(),
    type,
    fields: fields.map((item) => ({
      key: String(item.key || '').trim(),
      label: String(item.label || '').trim(),
      value: String(item.value || '').trim(),
    })),
    jumpEnabled: !!jumpEnabled,
    pagePath: jumpEnabled ? normalizeSubscribePagePath(pagePath || '') : undefined,
    channelCode: jumpEnabled ? String(channelCode || '').trim() : undefined,
    usedByActivities: [],
    creator,
    createdAt: now,
    status: 'normal',
    lastCheckedAt: now,
  };
}

/* ------------------------------------------------------------------ */
/* 演示数据：仅用于「填入演示数据」，与真实接口无关                        */
/* ------------------------------------------------------------------ */

export type SubscribeDemoPreset = {
  templateId: string;
  title: string;
  type: SubscribeTemplateType;
  label: string;
  fields: SubscribeField[];
  jumpEnabled: boolean;
  pagePath: string;
  channelCode: string;
};

const DEMO_PRESETS: Record<SubscribePlatform, SubscribeDemoPreset> = {
  文旅荟: {
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuP',
    title: '景区门票预订成功通知',
    type: '一次性订阅',
    label: '门票预订-仙女山',
    fields: [
      f('thing1', '景区名称', '武隆仙女山景区'),
      f('date2', '游玩日期', '2026-11-20'),
      f('thing3', '取票方式', '凭身份证入园，无需换票'),
    ],
    jumpEnabled: true,
    pagePath: 'pages/activity/detail?activityId=1024&ch=WX_TICKET',
    channelCode: 'WX_TICKET',
  },
  国企优品: {
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuR',
    title: '订单退款通知',
    type: '一次性订阅',
    label: '退款通知-五常大米',
    fields: [
      f('thing1', '商品名称', '东北五常大米 5kg'),
      f('amount2', '退款金额', '128.00'),
      f('thing3', '温馨提示', '退款已原路返回，请注意查收'),
    ],
    jumpEnabled: true,
    pagePath: 'pages/order/detail?orderCode=GQ202611120002&ch=GQ_REFUND',
    channelCode: 'GQ_REFUND',
  },
  山城工惠: {
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuS',
    title: '积分兑换成功通知',
    type: '一次性订阅',
    label: '积分兑换-星巴克',
    fields: [
      f('thing1', '兑换商品', '星巴克中杯券'),
      f('amount2', '消耗积分', '300.00'),
      f('date3', '兑换时间', '2026-11-12 11:00:00'),
    ],
    jumpEnabled: false,
    pagePath: '',
    channelCode: '',
  },
  长寿工惠: {
    templateId: 'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuT',
    title: '会员等级变更通知',
    type: '长期性订阅',
    label: '会员升级-金卡',
    fields: [
      f('thing1', '会员昵称', '长寿会员'),
      f('thing2', '变更内容', '会员等级已升级为金卡'),
      f('date3', '生效时间', '2026-11-01 00:00:00'),
    ],
    jumpEnabled: false,
    pagePath: '',
    channelCode: '',
  },
};

/** 演示填充：返回一份可编辑的模板信息，标签自动避重 */
export function subscribeDemoPreset(platform: SubscribePlatform): SubscribeDemoPreset {
  const base = DEMO_PRESETS[platform];
  const exist = new Set(getSubscribeTemplates().map((t) => `${t.platform}|${t.label}`));
  let label = base.label;
  let n = 2;
  while (exist.has(`${platform}|${label}`)) {
    label = `${base.label}-${n}`;
    n += 1;
  }
  return { ...base, label, fields: base.fields.map((item) => ({ ...item })) };
}

/* ------------------------------------------------------------------ */
/* 模板查询（Demo）：按模板 ID 读取微信模板结构                          */
/* ------------------------------------------------------------------ */

/**
 * 导入时由模板带出的信息：标题、订阅类型、关键词名称都属于微信模板本身，
 * 平台不能改；运营只负责填每个关键词的下发内容。
 */
export type SubscribeTemplateBrief = {
  templateId: string;
  title: string;
  type: SubscribeTemplateType;
  fields: { key: string; label: string }[];
};

/** 已知模板库：Demo 命中即返回模板真实结构；正式环境由底座代理微信接口查询 */
const BRIEF_LIBRARY: SubscribeTemplateBrief[] = [
  ...buildSeedTemplates(),
  ...Object.values(DEMO_PRESETS).map((preset) => ({
    templateId: preset.templateId,
    title: preset.title,
    type: preset.type,
    fields: preset.fields,
  })),
].map((item) => ({
  templateId: item.templateId,
  title: item.title,
  type: item.type,
  fields: item.fields.map((field) => ({ key: field.key, label: field.label })),
}));

/** 模板库里没有的 ID：按平台给一份通用结构，避免 Demo 卡住 */
const GENERIC_BRIEFS: Record<
  SubscribePlatform,
  { title: string; type: SubscribeTemplateType; fields: { key: string; label: string }[] }
> = {
  文旅荟: {
    title: '卡券到账通知',
    type: '一次性订阅',
    fields: [
      { key: 'thing1', label: '卡券名称' },
      { key: 'amount2', label: '卡券金额' },
      { key: 'date3', label: '有效期' },
    ],
  },
  国企优品: {
    title: '订单状态通知',
    type: '一次性订阅',
    fields: [
      { key: 'thing1', label: '商品名称' },
      { key: 'character_string2', label: '订单编号' },
      { key: 'date3', label: '更新时间' },
    ],
  },
  山城工惠: {
    title: '积分变动通知',
    type: '一次性订阅',
    fields: [
      { key: 'amount1', label: '积分数量' },
      { key: 'thing2', label: '变动说明' },
      { key: 'date3', label: '到账时间' },
    ],
  },
  长寿工惠: {
    title: '会员权益通知',
    type: '长期性订阅',
    fields: [
      { key: 'thing1', label: '会员昵称' },
      { key: 'thing2', label: '权益内容' },
      { key: 'date3', label: '生效时间' },
    ],
  },
};

/* ------------------------------------------------------------------ */
/* 底座模板清单：微信后台的模板由开发同事改造后登记在底座               */
/* ------------------------------------------------------------------ */

/**
 * 底座模板：微信后台「我的模板」里已经改造好的结构（标题、类型、关键词），
 * 由开发同事登记到底座。各营销工具统一调底座接口读取这份清单，
 * 平台侧不直连微信、也不能自建模板，只能选用后再填本次下发内容。
 */
export type SubscribeBaseTemplate = {
  id: string;
  platform: SubscribePlatform;
  title: string;
  type: SubscribeTemplateType;
  templateId: string;
  fields: { key: string; label: string }[];
  /** 底座最近一次同步时间 */
  syncedAt: string;
};

const baseTpl = (
  platform: SubscribePlatform,
  title: string,
  templateId: string,
  type: SubscribeTemplateType,
  fields: [string, string][],
  syncedAt: string,
): SubscribeBaseTemplate => ({
  id: `base-${templateId.slice(-4)}`,
  platform,
  title,
  templateId,
  type,
  fields: fields.map(([key, label]) => ({ key, label })),
  syncedAt,
});

const BASE_TEMPLATES: SubscribeBaseTemplate[] = [
  baseTpl(
    '文旅荟',
    '卡券到账通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuG',
    '一次性订阅',
    [
      ['thing1', '卡券名称'],
      ['amount2', '卡券金额'],
      ['thing3', '温馨提示'],
      ['date4', '有效期'],
    ],
    '2026-11-18 10:20:00',
  ),
  baseTpl(
    '文旅荟',
    '会员权益变更通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuH',
    '一次性订阅',
    [
      ['thing1', '权益名称'],
      ['thing2', '变更内容'],
      ['date3', '生效时间'],
    ],
    '2026-11-18 10:20:00',
  ),
  baseTpl(
    '文旅荟',
    '景区门票预订成功通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuP',
    '一次性订阅',
    [
      ['thing1', '景区名称'],
      ['date2', '游玩日期'],
      ['thing3', '取票方式'],
    ],
    '2026-11-19 09:05:00',
  ),
  baseTpl(
    '文旅荟',
    '活动开始提醒',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuU',
    '一次性订阅',
    [
      ['thing1', '活动名称'],
      ['date2', '开始时间'],
      ['thing3', '参与方式'],
    ],
    '2026-11-19 09:05:00',
  ),
  baseTpl(
    '国企优品',
    '订单发货通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuI',
    '一次性订阅',
    [
      ['thing1', '商品名称'],
      ['character_string2', '订单编号'],
      ['date3', '发货时间'],
    ],
    '2026-11-17 16:40:00',
  ),
  baseTpl(
    '国企优品',
    '优品值到账通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuJ',
    '一次性订阅',
    [
      ['amount1', '到账优品值'],
      ['date2', '到账时间'],
      ['thing3', '温馨提示'],
    ],
    '2026-11-17 16:40:00',
  ),
  baseTpl(
    '国企优品',
    '订单退款通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuR',
    '一次性订阅',
    [
      ['thing1', '商品名称'],
      ['amount2', '退款金额'],
      ['thing3', '温馨提示'],
    ],
    '2026-11-20 11:15:00',
  ),
  baseTpl(
    '山城工惠',
    '积分到账通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuK',
    '一次性订阅',
    [
      ['amount1', '积分数量'],
      ['date2', '到账时间'],
      ['thing3', '温馨提示'],
    ],
    '2026-11-16 14:00:00',
  ),
  baseTpl(
    '山城工惠',
    '积分兑换成功通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuS',
    '一次性订阅',
    [
      ['thing1', '兑换商品'],
      ['amount2', '消耗积分'],
      ['date3', '兑换时间'],
    ],
    '2026-11-20 11:15:00',
  ),
  // 山城工惠「生日礼遇通知」已在底座侧删除：平台里的「生日礼遇-长期」用它，
  // 点「校验状态」后会被标记为「不可用」，用于演示已删除模板的校验结果。
  baseTpl(
    '长寿工惠',
    '优惠券到期提醒',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuM',
    '一次性订阅',
    [
      ['thing1', '卡券名称'],
      ['date2', '到期时间'],
      ['thing3', '温馨提示'],
    ],
    '2026-11-15 09:30:00',
  ),
  baseTpl(
    '长寿工惠',
    '活动中奖通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuN',
    '一次性订阅',
    [
      ['thing1', '活动名称'],
      ['thing2', '奖品名称'],
      ['thing3', '领奖须知'],
    ],
    '2026-11-15 09:30:00',
  ),
  baseTpl(
    '长寿工惠',
    '会员等级变更通知',
    'hKf3dN9q7XbL2mQaRt5vYc8WzJp4sEuT',
    '长期性订阅',
    [
      ['thing1', '会员昵称'],
      ['thing2', '变更内容'],
      ['date3', '生效时间'],
    ],
    '2026-11-21 15:50:00',
  ),
];

/** 底座模板清单（同步读取，用于弹窗首屏） */
export function listBaseTemplates(platform?: string): SubscribeBaseTemplate[] {
  const list = platform ? BASE_TEMPLATES.filter((t) => t.platform === platform) : BASE_TEMPLATES;
  return list.map((item) => ({ ...item, fields: item.fields.map((f) => ({ ...f })) }));
}

/** 调底座接口拉取模板清单（Demo 延迟模拟；正式环境替换为底座同步接口） */
export function fetchBaseTemplates(platform?: string): Promise<SubscribeBaseTemplate[]> {
  return new Promise((resolve) => {
    setTimeout(() => resolve(listBaseTemplates(platform)), 450);
  });
}

/* ------------------------------------------------------------------ */
/* 校验状态：调底座接口再同步一次，比对模板是否还在                       */
/* ------------------------------------------------------------------ */

/** 老数据没有 status，按「正常」处理 */
export function subscribeStatusOf(tpl?: SubscribeTemplate | null): SubscribeTemplateStatus {
  return tpl?.status === 'invalid' ? 'invalid' : 'normal';
}

export function subscribeStatusLabel(tpl?: SubscribeTemplate | null): string {
  return subscribeStatusOf(tpl) === 'invalid' ? '不可用' : '正常';
}

/** 画布只能选用状态正常的模板 */
export function listUsableSubscribeTemplates(platform?: string): SubscribeTemplate[] {
  return listSubscribeTemplates(platform).filter((tpl) => subscribeStatusOf(tpl) === 'normal');
}

export type SubscribeStatusCheckResult = {
  /** 本次参与校验的模板条数 */
  total: number;
  valid: number;
  invalid: number;
  invalidLabels: string[];
  checkedAt: string;
};

/**
 * 校验状态：调底座接口重新同步一次模板清单，
 * 平台模板的模板 ID 在清单里查不到（微信后台已删除 / 底座已下线）即标记为「不可用」。
 * Demo 用 700ms 延迟模拟接口；正式环境替换为底座同步接口的返回结果比对。
 */
export function checkSubscribeTemplates(platform?: string): Promise<SubscribeStatusCheckResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const baseIds = new Set(BASE_TEMPLATES.map((item) => item.templateId));
      const checkedAt = localDateTime();
      const invalidLabels: string[] = [];
      let total = 0;
      memory = getSubscribeTemplates().map((tpl) => {
        if (platform && tpl.platform !== platform) return tpl;
        total += 1;
        const stillExists = baseIds.has(tpl.templateId);
        if (!stillExists) invalidLabels.push(tpl.label || tpl.title);
        return { ...tpl, status: stillExists ? 'normal' : 'invalid', lastCheckedAt: checkedAt };
      });
      persist();
      resolve({
        total,
        valid: total - invalidLabels.length,
        invalid: invalidLabels.length,
        invalidLabels,
        checkedAt,
      });
    }, 700);
  });
}

/**
 * 按模板 ID 读取微信模板结构（Demo 模拟）。
 * 正式环境应替换为底座接口，由底座带 AppID/Secret 调微信侧查询；
 * 这里用固定延迟模拟请求，命中模板库返回真实结构，否则回退平台通用结构。
 */
export function fetchSubscribeTemplateBrief(
  templateId: string,
  platform: SubscribePlatform,
): Promise<SubscribeTemplateBrief> {
  const id = String(templateId || '').trim();
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (!isValidSubscribeTemplateId(id)) {
        reject(new Error('模板 ID 格式不对，请从微信后台重新复制'));
        return;
      }
      const hit = BRIEF_LIBRARY.find((item) => item.templateId === id);
      const fallback = GENERIC_BRIEFS[platform];
      const base: SubscribeTemplateBrief = hit || {
        templateId: id,
        title: fallback.title,
        type: fallback.type,
        fields: fallback.fields,
      };
      resolve({
        templateId: id,
        title: base.title,
        type: base.type,
        fields: base.fields.map((item) => ({ ...item })),
      });
    }, 600);
  });
}
