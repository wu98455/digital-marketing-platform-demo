/**
 * 短信发送明细（任务汇总 · 营销活动普通短信）
 * Demo 数据模拟运营商 API 回传字段；正式环境由运营商接口对接返回。
 */

export type SmsSendStatus = '发送成功' | '部分成功' | '发送失败' | '发送中';

export type SmsSendTaskRow = {
  id: string;
  /** 短信正文（含签名）— 运营商回传 */
  content: string;
  /** 发送时间 — 运营商回传 */
  sentAt: string;
  /** 发送状态 — 运营商回传 */
  status: SmsSendStatus;
  /** 单条折算计费条数 — 运营商回传 */
  billingUnits: number;
  /** 发出计费条合计 — 运营商回传 */
  smsSentCount: number;
  /** 成功计费条 — 运营商回传 */
  smsSuccessCount: number;
  /** 目标号码数 — 运营商回传 */
  phoneCount: number;
  /** 有效号码数 — 运营商回传 */
  validPhoneCount: number;
  /** 成功号码数 — 运营商回传 */
  successPhoneCount: number;
  /** 关联营销活动（平台侧关联，非运营商字段） */
  activityName: string;
  /** 固定普通短信（一期过滤用，列表不展示） */
  channel: 'normal';
};

const SEED: SmsSendTaskRow[] = [
  {
    id: 'SMS-T-001',
    content:
      '【重庆旅游云信息科技】尊敬的会员，您有一张景区门票优惠券待领取，点击链接立即领取，数量有限先到先得！拒收请回复R',
    sentAt: '2026-08-30 17:37:53',
    status: '发送成功',
    billingUnits: 2,
    smsSentCount: 1386,
    smsSuccessCount: 1256,
    phoneCount: 693,
    validPhoneCount: 693,
    successPhoneCount: 628,
    activityName: '中秋景区惠民专场',
    channel: 'normal',
  },
  {
    id: 'SMS-T-002',
    content:
      '【重庆旅游云】温馨提示：您的会员储值卡已充值成功，当前可用余额请登录小程序查看。祝您出行愉快！',
    sentAt: '2026-08-29 10:15:44',
    status: '发送成功',
    billingUnits: 1,
    smsSentCount: 420,
    smsSuccessCount: 412,
    phoneCount: 420,
    validPhoneCount: 420,
    successPhoneCount: 412,
    activityName: '储值卡充值关怀',
    channel: 'normal',
  },
  {
    id: 'SMS-T-003',
    content:
      '【重庆旅游云信息科技】生日快乐！专属生日礼遇已到账，酒店连住立减券限本月使用，详情见小程序「我的卡券」。拒收请回复R',
    sentAt: '2026-08-28 09:20:18',
    status: '部分成功',
    billingUnits: 2,
    smsSentCount: 880,
    smsSuccessCount: 760,
    phoneCount: 450,
    validPhoneCount: 440,
    successPhoneCount: 380,
    activityName: '会员生日礼遇',
    channel: 'normal',
  },
  {
    id: 'SMS-T-004',
    content:
      '【重庆旅游云】国庆线路精选已上线，周末双人套餐限时砍价中，打开小程序参与即可。拒收请回复R',
    sentAt: '2026-08-27 14:40:05',
    status: '发送成功',
    billingUnits: 1,
    smsSentCount: 1200,
    smsSuccessCount: 1188,
    phoneCount: 1200,
    validPhoneCount: 1200,
    successPhoneCount: 1188,
    activityName: '国庆线路精选推广',
    channel: 'normal',
  },
  {
    id: 'SMS-T-005',
    content:
      '【重庆旅游云信息科技】您关注的露营营地今晚有空位提醒，可前往小程序预约。数量有限，约满即止。',
    sentAt: '2026-08-26 18:30:22',
    status: '发送失败',
    billingUnits: 1,
    smsSentCount: 96,
    smsSuccessCount: 0,
    phoneCount: 100,
    validPhoneCount: 96,
    successPhoneCount: 0,
    activityName: '露营空位提醒',
    channel: 'normal',
  },
  {
    id: 'SMS-T-006',
    content:
      '【重庆旅游云】亲爱的用户，您有未使用的景区联票，有效期将至，请尽快预约出行。拒收请回复R',
    sentAt: '2026-08-25 11:45:30',
    status: '发送成功',
    billingUnits: 1,
    smsSentCount: 356,
    smsSuccessCount: 350,
    phoneCount: 360,
    validPhoneCount: 356,
    successPhoneCount: 350,
    activityName: '联票到期提醒',
    channel: 'normal',
  },
  {
    id: 'SMS-T-007',
    content:
      '【重庆旅游云信息科技】周末踏青专场开启：门票满减+酒店连住优惠，点击小程序立即选购。拒收请回复R',
    sentAt: '2026-08-24 09:05:11',
    status: '部分成功',
    billingUnits: 2,
    smsSentCount: 2100,
    smsSuccessCount: 1890,
    phoneCount: 1080,
    validPhoneCount: 1050,
    successPhoneCount: 945,
    activityName: '周末踏青专场',
    channel: 'normal',
  },
  {
    id: 'SMS-T-008',
    content:
      '【重庆旅游云】您的砍价订单即将到期，差一步即可成团，打开小程序继续邀请好友吧！',
    sentAt: '2026-09-20 16:10:00',
    status: '发送中',
    billingUnits: 1,
    smsSentCount: 0,
    smsSuccessCount: 0,
    phoneCount: 220,
    validPhoneCount: 218,
    successPhoneCount: 0,
    activityName: '砍价催成团',
    channel: 'normal',
  },
  {
    id: 'SMS-T-009',
    content:
      '【重庆旅游云信息科技】新客专享：首单景区门票立减，限今日下单。详情见小程序首页弹窗。拒收请回复R',
    sentAt: '2026-09-18 13:40:02',
    status: '发送成功',
    billingUnits: 1,
    smsSentCount: 640,
    smsSuccessCount: 632,
    phoneCount: 650,
    validPhoneCount: 640,
    successPhoneCount: 632,
    activityName: '新客首单立减',
    channel: 'normal',
  },
  {
    id: 'SMS-T-010',
    content:
      '【重庆旅游云】酒店连住焕新：连住两晚享加赠早餐，活动仅限本周。拒收请回复R',
    sentAt: '2026-09-15 10:20:33',
    status: '发送成功',
    billingUnits: 1,
    smsSentCount: 512,
    smsSuccessCount: 508,
    phoneCount: 520,
    validPhoneCount: 512,
    successPhoneCount: 508,
    activityName: '酒店连住焕新',
    channel: 'normal',
  },
];

function inDateRange(value: string, range?: string | string[]) {
  if (!range) return true;
  const parts = Array.isArray(range) ? range : String(range).split(',');
  if (parts.length < 2 || !parts[0]) return true;
  const day = value.slice(0, 10);
  return day >= parts[0] && day <= parts[1];
}

export function listSmsSendTasks(params: Record<string, any> = {}) {
  const { current = 1, pageSize = 10, content, activityName, status, sentAtRange } = params;

  let list = SEED.filter((r) => r.channel === 'normal');

  if (content) {
    const q = String(content).trim();
    list = list.filter((r) => r.content.includes(q));
  }
  if (activityName) {
    const q = String(activityName).trim();
    list = list.filter((r) => r.activityName.includes(q));
  }
  if (status) {
    const statuses = Array.isArray(status) ? status : String(status).split(',').filter(Boolean);
    if (statuses.length) list = list.filter((r) => statuses.includes(r.status));
  }
  if (sentAtRange) list = list.filter((r) => inDateRange(r.sentAt, sentAtRange));

  list = [...list].sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1));

  const cur = Number(current) || 1;
  const size = Number(pageSize) || 10;
  const start = (cur - 1) * size;
  return {
    success: true,
    data: list.slice(start, start + size),
    total: list.length,
  };
}

/** 导出用：同筛选、不分页（上限 2000） */
export function listSmsSendTasksForExport(params: Record<string, any> = {}) {
  const res = listSmsSendTasks({ ...params, current: 1, pageSize: 2000 });
  return res.data as SmsSendTaskRow[];
}
