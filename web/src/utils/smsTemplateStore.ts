/**
 * 短信签名 / 短信模板（可执行业务对象，localStorage 持久化）
 * 签名在「短信模板」页内 Tab 维护；模板必须测试通过后才可用于营销活动。
 */

import { appendAudit, validateActivityApprover } from './systemAdminStore';

/** 签名走人工审批（草稿/待审批/已通过/已驳回）；模板走测试发送（测试中/已通过/已驳回） */
export type SmsApproveStatus =
  | '草稿'
  | '待审批'
  | '测试中'
  | '已通过'
  | '已驳回';

const TPL_STATUSES: SmsApproveStatus[] = ['测试中', '已通过', '已驳回'];
const SIG_STATUSES: SmsApproveStatus[] = ['草稿', '待审批', '已通过', '已驳回'];

function normalizeTemplateStatus(raw?: string): SmsApproveStatus {
  // 旧口径（草稿 / 审核中 / 待审批 / 审核失败）统一迁移到测试口径
  if (raw === '已通过') return '已通过';
  if (raw === '已驳回' || raw === '审核失败') return '已驳回';
  if (TPL_STATUSES.includes(raw as SmsApproveStatus)) return raw as SmsApproveStatus;
  return '测试中';
}

function normalizeSignatureStatus(raw?: string): SmsApproveStatus {
  if (SIG_STATUSES.includes(raw as SmsApproveStatus)) return raw as SmsApproveStatus;
  if (raw === '审核中') return '待审批';
  if (raw === '审核失败') return '已驳回';
  return '草稿';
}

export type SmsSignature = {
  id: string;
  name: string;
  /** 业务备注，如所属平台 */
  remark?: string;
  status: SmsApproveStatus;
  creator: string;
  approver?: string;
  rejectReason?: string;
  createdAt: string;
  updatedAt: string;
};

export type SmsTemplateType = '营销类' | '通知类';

export type SmsTemplate = {
  id: string;
  name: string;
  templateType: SmsTemplateType;
  signatureId: string;
  content: string;
  unsubscribeR: boolean;
  /** 打开链接：开启后必须填写链接 + 渠道码，正文不允许再出现链接 */
  linkEnabled?: boolean;
  /** 短信内链接：展示在「拒收请回复 R」之前 */
  linkUrl?: string;
  /** 渠道码：标识短信入口来源，营销活动「发短信」节点只读带入 */
  channelCode?: string;
  /** 测试中 / 已通过 / 已驳回：只有「已通过」可在营销活动中使用 */
  status: SmsApproveStatus;
  creator: string;
  /** 测试手机号：新建与编辑时强制填写，模板内容会试发到该号码 */
  testPhone?: string;
  /** 测试结果：已通过为接收成功说明；已驳回为接口返回的错误信息（测试中为空） */
  testResult?: string;
  /** 测试完成时间（与 testResult 成对；测试中为空） */
  testedAt?: string;
  createdAt: string;
  updatedAt: string;
};

/**
 * 测试结果文案（统一口径）：
 * 已通过 → 测试手机号已收到短信、接口未返回错误信息；已驳回 → 接口返回的错误信息。
 * 测试中尚无结论，返回空串由列表显示「—」。
 */
export function buildTemplateTestResult(status?: string, testResult?: string): string {
  const text = String(testResult || '').trim();
  if (status === '已通过') return text || '测试手机号已收到短信，接口未返回错误信息';
  if (status === '已驳回') return text || '测试发送失败，请修改短信正文后重新测试';
  return '';
}

/** 老缓存是「审核意见」口径：只保留驳回原因，通过类文案丢弃后按新口径回填 */
function migrateLegacyTestResult(raw?: string): string {
  const text = String(raw || '').trim();
  if (!text || text.includes('审核通过')) return '';
  return text.replace(/^(审核失败|电信机审未通过)[:：]\s*/, '').trim();
}

const SIG_KEY = 'dmp-sms-signatures-v2';
const TPL_KEY = 'dmp-sms-templates-v2';
/** 已删除的种子模板 id：避免「老缓存补齐种子」把删掉的模板又加回来 */
const TPL_DELETED_KEY = 'dmp-sms-templates-deleted-v2';

const UNSUBSCRIBE_SUFFIX = '拒收请回复 R';

/** 国企优品 */
export const SIG_ID_GQYP = 'SIG-GQYP';
/** 文旅荟 */
export const SIG_ID_WLH = 'SIG-WLH';

const SEED_SIGNATURES: SmsSignature[] = [
  {
    id: SIG_ID_GQYP,
    name: '重庆旅游云信息科技',
    remark: '国企优品',
    status: '已通过',
    creator: 'demo',
    approver: 'demo',
    createdAt: '2026-09-01 10:00:00',
    updatedAt: '2026-09-01 10:00:00',
  },
  {
    id: SIG_ID_WLH,
    name: '重庆旅游云',
    remark: '文旅荟',
    status: '已通过',
    creator: 'demo',
    approver: 'demo',
    createdAt: '2026-09-01 10:00:00',
    updatedAt: '2026-09-01 10:00:00',
  },
];

const SEED_TEMPLATES: SmsTemplate[] = [
  {
    id: 'A',
    name: '模板A',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '中秋快乐！团圆月饼礼盒限时满减，精选中秋伴手礼打开小程序立即选购。',
    unsubscribeR: true,
    status: '已通过',
    creator: 'demo',
    testPhone: '13800001111',
    testResult: '测试手机号 138****1111 已收到短信，接口未返回错误信息',
    testedAt: '2026-09-01 10:05:00',
    createdAt: '2026-09-01 10:05:00',
    updatedAt: '2026-09-01 10:05:00',
  },
  {
    id: 'B',
    name: '模板B',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '中秋佳节至，会员专享月饼券已到账，到店/小程序核销享优惠。详情见活动页。',
    unsubscribeR: true,
    status: '已通过',
    creator: 'demo',
    testPhone: '13800002222',
    testResult: '测试手机号 138****2222 已收到短信，接口未返回错误信息',
    testedAt: '2026-09-01 10:06:00',
    createdAt: '2026-09-01 10:06:00',
    updatedAt: '2026-09-01 10:06:00',
  },
  {
    id: 'C',
    name: '生日关怀',
    templateType: '通知类',
    signatureId: SIG_ID_WLH,
    content:
      '生日快乐！专属生日礼遇已到账，酒店连住立减券限本月使用，详情见小程序「我的卡券」。',
    unsubscribeR: true,
    status: '已通过',
    creator: 'demo',
    testPhone: '13800003333',
    testResult: '测试手机号 138****3333 已收到短信，接口未返回错误信息',
    testedAt: '2026-09-20 10:00:00',
    createdAt: '2026-09-20 10:00:00',
    updatedAt: '2026-09-20 10:00:00',
  },
  {
    id: 'D',
    name: '测试驳回示例',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '限时特惠！点击链接领取超值礼包，数量有限先到先得。',
    unsubscribeR: true,
    status: '已驳回',
    creator: 'demo',
    testPhone: '13800004444',
    testResult: '状态报告 M2:0045：含未报备链接，通道拦截（err=链接拦截）',
    testedAt: '2026-10-10 09:12:00',
    createdAt: '2026-10-10 09:00:00',
    updatedAt: '2026-10-10 09:12:00',
  },
  {
    id: 'F',
    name: '违禁词驳回示例',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '全网最低价！国庆专享礼包免费领取，错过再等一年。',
    unsubscribeR: true,
    status: '已驳回',
    creator: 'demo',
    testPhone: '13800006666',
    testResult: '状态报告 M2:0045：命中营销违禁词「全网最低」，通道拦截（err=违禁词拦截）',
    testedAt: '2026-10-15 14:20:00',
    createdAt: '2026-10-15 14:10:00',
    updatedAt: '2026-10-15 14:20:00',
  },
  {
    id: 'E',
    name: '十一预热',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '十一黄金周预热开启，景区联票提前订享早鸟价，打开小程序查看详情。',
    unsubscribeR: true,
    status: '测试中',
    creator: 'demo',
    testPhone: '13800005555',
    createdAt: '2026-10-28 09:30:00',
    updatedAt: '2026-10-28 09:30:00',
  },
  {
    id: 'L',
    name: '带链模板·已通过',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '会员日专享礼遇已开启，打开链接查看你的专属权益，数量有限先到先得。',
    unsubscribeR: true,
    linkEnabled: true,
    linkUrl: 'https://m.cqlyy.com/s/hy',
    channelCode: 'HY-LINK01',
    status: '已通过',
    creator: 'demo',
    testPhone: '13800007777',
    testResult: '测试手机号 138****7777 已收到短信，接口未返回错误信息',
    testedAt: '2026-10-20 15:20:00',
    createdAt: '2026-10-20 15:20:00',
    updatedAt: '2026-10-20 15:20:00',
  },
  {
    id: 'M',
    name: '带链模板·测试中',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '秋季会员回馈已上线，打开链接领取你的专属福利，本周内有效。',
    unsubscribeR: true,
    linkEnabled: true,
    linkUrl: 'https://m.cqlyy.com/s/autumn',
    channelCode: 'AUTUMN01',
    status: '测试中',
    creator: 'demo',
    testPhone: '13800008888',
    createdAt: '2026-11-02 16:40:00',
    updatedAt: '2026-11-02 16:40:00',
  },
  {
    id: 'N',
    name: '带链模板·已驳回',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '会员日专享礼遇已开启，打开链接查看你的专属权益。',
    unsubscribeR: true,
    linkEnabled: true,
    linkUrl: 'https://m.cqlyy.com/s/vip',
    channelCode: 'VIP2026',
    status: '已驳回',
    creator: 'demo',
    testPhone: '13800009999',
    testResult: '状态报告 M2:0045：链接域名未在通道报备，通道拦截（err=链接拦截）',
    testedAt: '2026-11-01 11:05:00',
    createdAt: '2026-11-01 10:50:00',
    updatedAt: '2026-11-01 11:05:00',
  },
];

let sigMem: SmsSignature[] | null = null;
let tplMem: SmsTemplate[] | null = null;

/** 本机时间字符串（列表展示「创建时间 / 审核时间」用，避免 UTC 差 8 小时） */
function nowStr() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(
    d.getMinutes(),
  )}:${p(d.getSeconds())}`;
}

function canUseStorage() {
  return typeof localStorage !== 'undefined';
}

function readJson<T>(key: string, fallback: T): T {
  if (!canUseStorage()) return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
}

/** 模板变更事件：同页新建 / 测试出结果 / 编辑 / 删除后，订阅方（画布节点下拉）立即刷新 */
const SMS_TPL_CHANGED_EVENT = 'dmp:sms-templates-changed';
/** 跨标签页同步用的时间戳键：storage 事件只在其它标签页触发 */
const TPL_UPDATED_KEY = 'dmp-sms-templates-updated-at';

function broadcastTemplatesChanged() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(TPL_UPDATED_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
  try {
    window.dispatchEvent(new Event(SMS_TPL_CHANGED_EVENT));
  } catch {
    /* ignore */
  }
}

/**
 * 订阅短信模板变更：本页写入与其它标签页写入都会回调。
 * 其它标签页改动时先丢弃本页内存缓存（tplMem），保证随后读取到最新模板。
 */
export function subscribeSmsTemplateChanges(handler: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onLocal = () => handler();
  const onStorage = (e: StorageEvent) => {
    if (e.key && e.key !== TPL_KEY && e.key !== TPL_UPDATED_KEY) return;
    tplMem = null;
    handler();
  };
  window.addEventListener(SMS_TPL_CHANGED_EVENT, onLocal);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(SMS_TPL_CHANGED_EVENT, onLocal);
    window.removeEventListener('storage', onStorage);
  };
}

export function getSmsSignatures(): SmsSignature[] {
  if (!sigMem) {
    const raw = readJson<any[]>(SIG_KEY, SEED_SIGNATURES.map((s) => ({ ...s })));
    sigMem = (Array.isArray(raw) ? raw : [])
      .filter((s) => s && typeof s === 'object' && s.id && s.name)
      .map((s) => ({
        id: String(s.id),
        name: String(s.name || ''),
        remark: s.remark ? String(s.remark) : undefined,
        status: normalizeSignatureStatus(s.status),
        creator: String(s.creator || 'demo'),
        approver: s.approver ? String(s.approver) : undefined,
        rejectReason: s.rejectReason ? String(s.rejectReason) : undefined,
        createdAt: String(s.createdAt || nowStr()),
        updatedAt: String(s.updatedAt || nowStr()),
      }));
    if (!sigMem.length) {
      sigMem = SEED_SIGNATURES.map((s) => ({ ...s }));
    } else {
      let patched = false;
      for (const seed of SEED_SIGNATURES) {
        const idx = sigMem.findIndex((s) => s.id === seed.id);
        if (idx < 0) {
          sigMem = [...sigMem, { ...seed }];
          patched = true;
        } else if (!sigMem[idx].remark && seed.remark) {
          sigMem = sigMem.map((s, i) => (i === idx ? { ...s, remark: seed.remark } : s));
          patched = true;
        }
      }
      const next = sigMem.filter((s) => s.id !== 'SIG-WLY' && s.name !== '文旅荟');
      if (next.length !== sigMem.length) {
        sigMem = next;
        patched = true;
      }
      if (patched) writeJson(SIG_KEY, sigMem);
    }
  }
  return sigMem;
}

export function saveSmsSignatures(list: SmsSignature[]) {
  sigMem = Array.isArray(list) ? list : [];
  writeJson(SIG_KEY, sigMem);
}

export function getSmsTemplates(): SmsTemplate[] {
  if (!tplMem) {
    const raw = readJson<any[]>(TPL_KEY, SEED_TEMPLATES.map((t) => ({ ...t })));
    tplMem = (Array.isArray(raw) ? raw : [])
      .filter((t) => t && typeof t === 'object' && t.id && t.name)
      .map((t) => {
        const status = normalizeTemplateStatus(t.status);
        // 老缓存没有测试结果/时间：按状态回填（已有结论才补，避免给测试中造出假时间）
        const hasVerdict = status === '已通过' || status === '已驳回';
        const testedAt = t.testedAt
          ? String(t.testedAt)
          : hasVerdict
            ? String(t.updatedAt || t.createdAt || nowStr())
            : undefined;
        const legacyResult = migrateLegacyTestResult(t.testResult || t.auditOpinion || t.rejectReason);
        const testResult = legacyResult || (hasVerdict ? buildTemplateTestResult(status) : undefined);
        return {
          id: String(t.id),
          name: String(t.name || ''),
          templateType: t.templateType === '通知类' ? '通知类' : '营销类',
          signatureId: String(
            t.signatureId === 'SIG-WLY' ? SIG_ID_WLH : t.signatureId || SIG_ID_WLH,
          ),
          content: String(t.content || ''),
          unsubscribeR: !!t.unsubscribeR,
          linkEnabled: !!t.linkEnabled,
          linkUrl: t.linkUrl ? String(t.linkUrl) : undefined,
          channelCode: t.channelCode ? String(t.channelCode) : undefined,
          status,
          creator: String(t.creator || 'demo'),
          testPhone: t.testPhone ? String(t.testPhone) : undefined,
          testResult,
          testedAt,
          createdAt: String(t.createdAt || nowStr()),
          updatedAt: String(t.updatedAt || nowStr()),
        };
      });
    const deletedSeeds = new Set(
      (readJson<string[]>(TPL_DELETED_KEY, []) || []).map((x) => String(x)),
    );
    // 首次使用（无缓存、也没删过任何种子）才铺种子数据
    if (!tplMem.length && !deletedSeeds.size) {
      tplMem = SEED_TEMPLATES.map((t) => ({ ...t }));
    }
    let patched = false;
    // 老缓存补齐种子模板（跳过用户已删除的种子）
    for (const seed of SEED_TEMPLATES) {
      if (deletedSeeds.has(seed.id)) continue;
      const hit: SmsTemplate | undefined = tplMem.find(
        (t) => t.id === seed.id || t.name === seed.name,
      );
      if (!hit) {
        tplMem = [...tplMem, { ...seed }];
        patched = true;
        continue;
      }
      // 老缓存补齐测试手机号；「机审失败示例」改名到测试口径；D 的旧驳回文案改成状态报告口径
      const fillPhone = !hit.testPhone && seed.testPhone;
      const rename = hit.id === 'D' && hit.name === '机审失败示例';
      // 带链模板 L 改名到「带链模板·已通过」，与测试中/已驳回两条示例对齐
      const renameLink = hit.id === 'L' && hit.name === '会员日带链模板';
      const fixOldResult =
        hit.id === 'D' && /高风险用语/.test(String(hit.testResult || ''));
      if (fillPhone || rename || renameLink || fixOldResult) {
        tplMem = tplMem.map((t): SmsTemplate =>
          t.id === hit.id
            ? {
                ...t,
                ...(fillPhone ? { testPhone: seed.testPhone } : {}),
                ...(rename || renameLink ? { name: seed.name } : {}),
                ...(fixOldResult ? { testResult: seed.testResult } : {}),
              }
            : t,
        );
        patched = true;
      }
    }
    // 迁移旧状态文案
    const migrated = tplMem.map((t) => {
      const status = normalizeTemplateStatus(t.status);
      return status === t.status ? t : { ...t, status };
    });
    if (migrated.some((t, i) => t.status !== tplMem![i].status)) {
      tplMem = migrated;
      patched = true;
    }
    if (patched) writeJson(TPL_KEY, tplMem);
  }
  return tplMem;
}

export function saveSmsTemplates(list: SmsTemplate[]) {
  tplMem = Array.isArray(list) ? list : [];
  writeJson(TPL_KEY, tplMem);
  broadcastTemplatesChanged();
}

export function findSmsSignature(id: string) {
  return getSmsSignatures().find((s) => s.id === id);
}

export function findSmsTemplate(id: string) {
  return getSmsTemplates().find((t) => t.id === id);
}

export function getApprovedSignatures() {
  return getSmsSignatures().filter((s) => s.status === '已通过');
}

export function getApprovedTemplates() {
  return getSmsTemplates().filter((t) => t.status === '已通过');
}

/** 正文中的链接：https:// www. 或 域名.后缀 形式（链接只能通过「打开链接」填写） */
const CONTENT_LINK_RE =
  /(https?:\/\/|www\.)|((?:[a-z0-9-]+\.)+(?:com|cn|net|org|top|vip|cc|xyz|site|link|shop|club|ly)(?:[/:]|\b))/i;

/** 正文是否含链接（正文不允许填链接，须走「打开链接」） */
export function contentHasLink(text: string): boolean {
  return CONTENT_LINK_RE.test(String(text || ''));
}

/** 链接格式：必须以 http(s):// 开头，不含空格 */
export function isValidSmsLink(url: string): boolean {
  return /^https?:\/\/[^\s]+$/i.test(String(url || '').trim());
}

/** 渠道码：4–20 位字母/数字/下划线/短横线，统一转大写 */
export function normalizeChannelCode(code?: string): string {
  return String(code || '')
    .trim()
    .toUpperCase();
}

export function isValidChannelCode(code: string): boolean {
  return /^[A-Z0-9_-]{4,20}$/.test(normalizeChannelCode(code));
}

/** 拼发送预览全文（链接插在「拒收请回复 R」之前） */
export function buildSmsPreviewText(
  content: string,
  signatureName: string,
  unsubscribeR: boolean,
  linkUrl?: string,
): string {
  const body = String(content || '').trim();
  const sig = String(signatureName || '').trim();
  const head = sig ? `【${sig}】` : '';
  const link = String(linkUrl || '').trim();
  let text = `${head}${body}`;
  if (link) text = `${text} ${link}`;
  if (unsubscribeR && !text.includes(UNSUBSCRIBE_SUFFIX)) {
    text = link ? `${text} ${UNSUBSCRIBE_SUFFIX}` : `${text}${UNSUBSCRIBE_SUFFIX}`;
  }
  return text;
}

/** 单条上限 70 字；超出后按每 67 字一条计费 */
export function calcSmsBilling(charCount: number): { chars: number; segments: number } {
  const chars = Math.max(0, Math.floor(Number(charCount) || 0));
  if (chars <= 0) return { chars: 0, segments: 0 };
  if (chars <= 70) return { chars, segments: 1 };
  return { chars, segments: Math.ceil(chars / 67) };
}

export function isValidCnMobile(phone: string): boolean {
  return /^1[3-9]\d{9}$/.test(String(phone || '').trim());
}

export function previewForTemplate(tpl: SmsTemplate): string {
  const sig = findSmsSignature(tpl.signatureId);
  return buildSmsPreviewText(
    tpl.content,
    sig?.name || '',
    tpl.unsubscribeR,
    tpl.linkEnabled ? tpl.linkUrl : undefined,
  );
}

/** 画布解析：按模板 id 取展示正文 */
export function resolveSmsLibraryEntry(templateKey?: string): {
  id: string;
  name: string;
  content: string;
} | null {
  const key = templateKey || 'A';
  const tpl = findSmsTemplate(key);
  if (!tpl || tpl.status !== '已通过') {
    const approved = getApprovedTemplates();
    const hit = approved.find((t) => t.id === key) || approved[0];
    if (!hit) return null;
    return { id: hit.id, name: hit.name, content: previewForTemplate(hit) };
  }
  return { id: tpl.id, name: tpl.name, content: previewForTemplate(tpl) };
}

function pageSlice<T>(list: T[], current: string | number = 1, pageSize: string | number = 10) {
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

type Ctx = {
  params?: Record<string, any>;
  pathParams?: Record<string, string>;
  data?: any;
};

function normalizeBody(data: any): Record<string, any> {
  if (!data) return {};
  if (typeof data === 'string') {
    try {
      const parsed = JSON.parse(data);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
  return typeof data === 'object' ? data : {};
}

const SIG_EDITABLE: SmsApproveStatus[] = ['草稿', '已驳回'];
/** 仅「已驳回」可修改并重新测试（已通过只读；测试中等待结果） */
const TPL_EDITABLE: SmsApproveStatus[] = ['已驳回'];

/**
 * 接口状态码（对齐《IT融合短信平台短信发送接口 v4.2.3》第 4 章「状态码示例」）：
 * 200 请求成功；9001 接口参数错误；9005 模板签名验证失败；9006 余额不足；9100/9101 发送过快。
 * 内容是否送达以状态报告（2.3）为准：status=DELIVRD 成功，其他为失败，err 为原因。
 */
export const SMS_API_CODES: Record<string, string> = {
  '200': '请求成功',
  '9999': '服务器内部错误',
  '9001': '接口参数错误',
  '9002': '请求头错误',
  '9003': 'sign 验签失败',
  '9004': '用户不是可用状态',
  '9005': '模板签名验证失败',
  '9006': '用户余额不足',
  '9100': '请求发送过快',
  '9101': '发送频率超过限制',
  '9102': '请求超过有效期',
};

/** 文档 2.3.3 状态报告示例中的失败状态码（status 非 DELIVRD 即发送失败） */
const REPORT_FAIL_STATUS = 'M2:0045';

/** 文档未定义内容拦截规则：按运营商常见口径模拟「未报备链接 / 营销违禁词」两类拦截 */
const SMS_RISK_WORDS = ['最优惠', '免费领取', '限时特惠', '秒杀', '中奖', '全网最低', '点击领取'];

/**
 * 模拟测试下发的内容校验，返回接口错误信息（空串 = 通过）：
 * 前置校验失败返回 9001 等接口状态码；通道拦截按状态报告口径返回 M2:0045 + err 原因。
 */
export function checkSmsContent(
  content: string,
  opts: { templateType?: SmsTemplateType; unsubscribeR?: boolean; linkUrl?: string } = {},
): string {
  const text = String(content || '').trim();
  if (!text) return `9001 ${SMS_API_CODES['9001']}：短信内容为空`;
  // 文档 2.1.2：content 长度上限 800
  if (text.length > 800) {
    return `9001 ${SMS_API_CODES['9001']}：短信内容 ${text.length} 字，超过通道上限 800 字`;
  }
  if (opts.templateType === '营销类' && opts.unsubscribeR === false) {
    return `9001 ${SMS_API_CODES['9001']}：营销类短信未带退订回复（拒收请回复 R）`;
  }
  // 链接必须走「打开链接」报备：正文内直接写链接、或未报备就引导点击，都按链接拦截处理
  const declared = String(opts.linkUrl || '').trim();
  if (/(https?:\/\/|www\.)/i.test(text)) {
    return `状态报告 ${REPORT_FAIL_STATUS}：正文含未报备链接，通道拦截（err=链接拦截）`;
  }
  if (!declared && /(点击链接|点击领取)/i.test(text)) {
    return `状态报告 ${REPORT_FAIL_STATUS}：含未报备链接，通道拦截（err=链接拦截）`;
  }
  const hit = SMS_RISK_WORDS.find((w) => text.includes(w));
  if (hit) {
    return `状态报告 ${REPORT_FAIL_STATUS}：命中营销违禁词「${hit}」，通道拦截（err=违禁词拦截）`;
  }
  return '';
}

function maskPhone(phone?: string): string {
  const p = String(phone || '').trim();
  if (!/^1[3-9]\d{9}$/.test(p)) return '测试手机号';
  return `${p.slice(0, 3)}****${p.slice(-4)}`;
}

/** Demo：模拟向测试手机号试发并异步回写结果（约 2.2s） */
function scheduleTemplateTest(templateId: string) {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => {
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === templateId);
    if (idx < 0) return;
    const cur = list[idx];
    if (cur.status !== '测试中') return;
    const at = nowStr();
    const error = checkSmsContent(cur.content, {
      templateType: cur.templateType,
      unsubscribeR: cur.unsubscribeR,
      linkUrl: cur.linkEnabled ? cur.linkUrl : undefined,
    });
    const next: SmsTemplate = {
      ...cur,
      status: error ? '已驳回' : '已通过',
      testResult:
        error ||
        `状态报告 DELIVRD：测试手机号 ${maskPhone(cur.testPhone)} 已收到短信，接口返回 200 ${SMS_API_CODES['200']}`,
      testedAt: at,
      updatedAt: at,
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
  }, 2200);
}

/** 模板名称全局唯一（同活动名口径）：忽略首尾空格与英文大小写；编辑时排除自身 */
function findTemplateByName(name: string, excludeId?: string) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return undefined;
  return getSmsTemplates().find(
    (t) => t.id !== excludeId && String(t.name || '').trim().toLowerCase() === key,
  );
}

/** 名称重复时的统一提示文案 */
export function templateNameTakenMessage(name: string) {
  return `模板名称「${String(name || '').trim()}」已存在，请换一个名称`;
}

export const smsTemplateHandlers = {
  listSignatures({ params = {} }: Ctx) {
    let list = [...getSmsSignatures()];
    const {
      keyword,
      status,
      pendingApprove,
      currentUser = 'demo',
      current = 1,
      pageSize = 10,
    } = params;
    if (keyword) {
      const k = String(keyword);
      list = list.filter((s) => s.name.includes(k) || s.id.includes(k));
    }
    if (status && status !== '全部') list = list.filter((s) => s.status === status);
    if (pendingApprove === 'true' || pendingApprove === true) {
      const me = String(currentUser || '');
      list = list.filter((s) => s.status === '待审批' && String(s.approver || '') === me);
    }
    return pageSlice(list, current, pageSize);
  },

  listApprovedSignatures() {
    return { success: true, data: getApprovedSignatures() };
  },

  createSignature({ data }: Ctx) {
    const body = normalizeBody(data) as Partial<SmsSignature> & {
      actor?: string;
      submit?: boolean;
    };
    const name = String(body.name || '').trim();
    if (!name) return { success: false, errorMessage: '请填写签名' };
    if (name.length < 2 || name.length > 30) {
      return { success: false, errorMessage: '签名长度需为 2–30 个字' };
    }
    const actor = String(body.actor || body.creator || 'demo');
    const submit = !!body.submit;
    if (submit) {
      const err = validateActivityApprover(actor, String(body.approver || ''));
      if (err) return { success: false, errorMessage: err };
    }
    const at = nowStr();
    const rawId = String(body.id || '').trim().toUpperCase();
    const id = rawId || `SIG-${Date.now().toString(36).toUpperCase()}`;
    if (getSmsSignatures().some((s) => s.id === id)) {
      return { success: false, errorMessage: '签名 ID 已存在，请刷新后重试' };
    }
    const remark = String(body.remark || '').trim() || undefined;
    const row: SmsSignature = {
      id,
      name,
      remark,
      status: submit ? '待审批' : '草稿',
      creator: actor,
      approver: submit ? String(body.approver) : undefined,
      createdAt: at,
      updatedAt: at,
    };
    saveSmsSignatures([row, ...getSmsSignatures()]);
    appendAudit(actor, submit ? '提交短信签名审批' : '新建短信签名', row.name);
    return { success: true, data: row };
  },

  updateSignature({ pathParams, data }: Ctx) {
    const id = pathParams?.id;
    const list = getSmsSignatures();
    const idx = list.findIndex((s) => s.id === id);
    if (idx < 0) return { success: false, errorMessage: '签名不存在' };
    const cur = list[idx];
    if (!SIG_EDITABLE.includes(cur.status)) {
      return { success: false, errorMessage: `当前状态「${cur.status}」不可修改` };
    }
    const body = normalizeBody(data) as Partial<SmsSignature> & { actor?: string };
    const name = String(body.name ?? cur.name).trim();
    if (!name) return { success: false, errorMessage: '请填写签名' };
    const remark =
      body.remark !== undefined ? String(body.remark || '').trim() || undefined : cur.remark;
    const next: SmsSignature = {
      ...cur,
      name,
      remark,
      status: '草稿',
      rejectReason: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsSignatures(copy);
    appendAudit(body.actor || 'demo', '修改短信签名', next.name);
    return { success: true, data: next };
  },

  deleteSignature({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const id = pathParams?.id;
    const list = getSmsSignatures();
    const cur = list.find((s) => s.id === id);
    if (!cur) return { success: false, errorMessage: '签名不存在' };
    if (!SIG_EDITABLE.includes(cur.status)) {
      return { success: false, errorMessage: `当前状态「${cur.status}」不可删除` };
    }
    const used = getSmsTemplates().some((t) => t.signatureId === id && t.status !== '草稿');
    if (used) return { success: false, errorMessage: '签名已被模板引用，无法删除' };
    saveSmsSignatures(list.filter((s) => s.id !== id));
    appendAudit(String(body.actor || 'demo'), '删除短信签名', cur.name);
    return { success: true };
  },

  submitSignature({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const id = pathParams?.id;
    const list = getSmsSignatures();
    const idx = list.findIndex((s) => s.id === id);
    if (idx < 0) return { success: false, errorMessage: '签名不存在' };
    const cur = list[idx];
    if (!SIG_EDITABLE.includes(cur.status)) {
      return { success: false, errorMessage: `当前状态「${cur.status}」不可提交审批` };
    }
    const actor = String(body.actor || cur.creator || 'demo');
    const approver = String(body.approver || cur.approver || '');
    const err = validateActivityApprover(actor, approver);
    if (err) return { success: false, errorMessage: err };
    const next = { ...cur, status: '待审批' as const, approver, updatedAt: nowStr() };
    const copy = [...list];
    copy[idx] = next;
    saveSmsSignatures(copy);
    appendAudit(actor, '提交短信签名审批', next.name);
    return { success: true, data: next };
  },

  approveSignature({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const currentUser = String(body.currentUser || body.actor || 'demo');
    const list = getSmsSignatures();
    const idx = list.findIndex((s) => s.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '签名不存在' };
    const cur = list[idx];
    if (cur.status !== '待审批') return { success: false, errorMessage: '仅待审批可通过' };
    if (String(cur.approver || '') !== currentUser) {
      return { success: false, errorMessage: '仅指定审批人可通过' };
    }
    const next = {
      ...cur,
      status: '已通过' as const,
      rejectReason: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsSignatures(copy);
    appendAudit(currentUser, '短信签名审批通过', next.name);
    return { success: true, data: next };
  },

  rejectSignature({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const currentUser = String(body.currentUser || body.actor || 'demo');
    const list = getSmsSignatures();
    const idx = list.findIndex((s) => s.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '签名不存在' };
    const cur = list[idx];
    if (cur.status !== '待审批') return { success: false, errorMessage: '仅待审批可驳回' };
    if (String(cur.approver || '') !== currentUser) {
      return { success: false, errorMessage: '仅指定审批人可驳回' };
    }
    const next = {
      ...cur,
      status: '已驳回' as const,
      rejectReason: String(body.rejectReason || '').trim() || undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsSignatures(copy);
    appendAudit(currentUser, '短信签名审批驳回', next.name);
    return { success: true, data: next };
  },

  withdrawSignature({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const list = getSmsSignatures();
    const idx = list.findIndex((s) => s.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '签名不存在' };
    const cur = list[idx];
    if (cur.status !== '待审批') return { success: false, errorMessage: '仅待审批可撤回' };
    const actor = String(body.actor || 'demo');
    if (cur.creator !== actor) return { success: false, errorMessage: '仅创建人可撤回' };
    const next = { ...cur, status: '草稿' as const, updatedAt: nowStr() };
    const copy = [...list];
    copy[idx] = next;
    saveSmsSignatures(copy);
    appendAudit(actor, '撤回短信签名审批', next.name);
    return { success: true, data: next };
  },

  listTemplates({ params = {} }: Ctx) {
    let list = [...getSmsTemplates()];
    const {
      keyword,
      name,
      status,
      templateType,
      pendingApprove,
      currentUser = 'demo',
      current = 1,
      pageSize = 10,
    } = params;
    const kw = String(keyword || name || '').trim();
    if (kw) {
      list = list.filter((t) => t.name.includes(kw) || t.id.includes(kw) || t.content.includes(kw));
    }
    if (status && status !== '全部') list = list.filter((t) => t.status === status);
    if (templateType && templateType !== '全部') {
      list = list.filter((t) => t.templateType === templateType);
    }
    const enriched = list.map((t) => {
      try {
        return {
          ...t,
          signatureName: findSmsSignature(t.signatureId)?.name || '',
          preview: previewForTemplate(t),
        };
      } catch {
        return {
          ...t,
          signatureName: '',
          preview: t.content || '',
        };
      }
    });
    return pageSlice(enriched, current, pageSize);
  },

  listApprovedTemplates() {
    try {
      const data = getApprovedTemplates().map((t) => ({
        ...t,
        signatureName: findSmsSignature(t.signatureId)?.name || '',
        preview: previewForTemplate(t),
      }));
      return { success: true, data };
    } catch {
      return { success: true, data: [] };
    }
  },

  createTemplate({ data }: Ctx) {
    const body = normalizeBody(data) as Partial<SmsTemplate> & {
      actor?: string;
      templateName?: string;
    };
    const name = String(body.name || body.templateName || '').trim();
    const content = String(body.content || '').trim();
    const signatureId = String(body.signatureId || '').trim();
    const testPhone = String(body.testPhone || '').trim();
    if (!name) return { success: false, errorMessage: '请填写模板名称' };
    if (name.length > 30) return { success: false, errorMessage: '模板名称不超过 30 字' };
    if (findTemplateByName(name)) {
      return { success: false, errorMessage: templateNameTakenMessage(name) };
    }
    if (!content) return { success: false, errorMessage: '请填写短信正文' };
    if (contentHasLink(content)) {
      return { success: false, errorMessage: '短信正文不能包含链接，请打开「打开链接」开关单独填写' };
    }
    const linkEnabled = !!body.linkEnabled;
    const linkUrl = linkEnabled ? String(body.linkUrl || '').trim() : undefined;
    const channelCode = linkEnabled ? normalizeChannelCode(body.channelCode) : undefined;
    if (linkEnabled) {
      if (!linkUrl) return { success: false, errorMessage: '已打开链接，请填写链接' };
      if (!isValidSmsLink(linkUrl)) {
        return { success: false, errorMessage: '链接需以 http:// 或 https:// 开头，且不能含空格' };
      }
      if (!channelCode) return { success: false, errorMessage: '已打开链接，请填写渠道码' };
      if (!isValidChannelCode(channelCode)) {
        return { success: false, errorMessage: '渠道码为 4–20 位字母、数字、下划线或短横线' };
      }
    }
    if (!signatureId) return { success: false, errorMessage: '请选择短信签名' };
    const sig = findSmsSignature(signatureId);
    if (!sig || sig.status !== '已通过') {
      return { success: false, errorMessage: '请选择已通过的短信签名' };
    }
    if (!isValidCnMobile(testPhone)) {
      return { success: false, errorMessage: '请填写正确的 11 位测试手机号' };
    }
    const actor = String(body.actor || body.creator || 'demo');
    const at = nowStr();
    const templateType: SmsTemplateType =
      body.templateType === '通知类' ? '通知类' : '营销类';
    const unsubscribeR =
      body.unsubscribeR === undefined ? templateType === '营销类' : !!body.unsubscribeR;
    const row: SmsTemplate = {
      id: `T${Date.now().toString(36).toUpperCase()}`,
      name,
      templateType,
      signatureId,
      content,
      unsubscribeR,
      linkEnabled,
      linkUrl,
      channelCode,
      status: '测试中',
      creator: actor,
      testPhone,
      createdAt: at,
      updatedAt: at,
    };
    saveSmsTemplates([row, ...getSmsTemplates()]);
    scheduleTemplateTest(row.id);
    appendAudit(actor, '新建短信模板并提交测试', `${row.name}（${maskPhone(testPhone)}）`);
    return {
      success: true,
      data: { ...row, signatureName: sig.name, preview: previewForTemplate(row) },
    };
  },

  updateTemplate({ pathParams, data }: Ctx) {
    const id = pathParams?.id;
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === id);
    if (idx < 0) return { success: false, errorMessage: '模板不存在' };
    const cur = list[idx];
    if (!TPL_EDITABLE.includes(cur.status)) {
      return { success: false, errorMessage: `当前状态「${cur.status}」不可修改` };
    }
    const body = normalizeBody(data) as Partial<SmsTemplate> & {
      actor?: string;
      templateName?: string;
    };
    const name = String(body.name || body.templateName || cur.name).trim();
    const content = String(body.content ?? cur.content).trim();
    const signatureId = String(body.signatureId ?? cur.signatureId).trim();
    const testPhone = String(body.testPhone ?? cur.testPhone ?? '').trim();
    if (!name) return { success: false, errorMessage: '请填写模板名称' };
    if (name.length > 30) return { success: false, errorMessage: '模板名称不超过 30 字' };
    if (findTemplateByName(name, cur.id)) {
      return { success: false, errorMessage: templateNameTakenMessage(name) };
    }
    if (!content) return { success: false, errorMessage: '请填写短信正文' };
    if (contentHasLink(content)) {
      return { success: false, errorMessage: '短信正文不能包含链接，请打开「打开链接」开关单独填写' };
    }
    const linkEnabled = body.linkEnabled === undefined ? !!cur.linkEnabled : !!body.linkEnabled;
    const linkUrl = linkEnabled
      ? String(body.linkUrl ?? cur.linkUrl ?? '').trim()
      : undefined;
    const channelCode = linkEnabled
      ? normalizeChannelCode(body.channelCode ?? cur.channelCode)
      : undefined;
    if (linkEnabled) {
      if (!linkUrl) return { success: false, errorMessage: '已打开链接，请填写链接' };
      if (!isValidSmsLink(linkUrl)) {
        return { success: false, errorMessage: '链接需以 http:// 或 https:// 开头，且不能含空格' };
      }
      if (!channelCode) return { success: false, errorMessage: '已打开链接，请填写渠道码' };
      if (!isValidChannelCode(channelCode)) {
        return { success: false, errorMessage: '渠道码为 4–20 位字母、数字、下划线或短横线' };
      }
    }
    if (!isValidCnMobile(testPhone)) {
      return { success: false, errorMessage: '请填写正确的 11 位测试手机号' };
    }
    const sig = findSmsSignature(signatureId);
    if (!sig || sig.status !== '已通过') {
      return { success: false, errorMessage: '请选择已通过的短信签名' };
    }
    const templateType: SmsTemplateType =
      body.templateType === '通知类'
        ? '通知类'
        : body.templateType === '营销类'
          ? '营销类'
          : cur.templateType;
    const next: SmsTemplate = {
      ...cur,
      name,
      content,
      signatureId,
      templateType,
      unsubscribeR:
        body.unsubscribeR === undefined ? cur.unsubscribeR : !!body.unsubscribeR,
      linkEnabled,
      linkUrl,
      channelCode,
      testPhone,
      // 编辑后必须重新测试：回到测试中，等接口结果回写
      status: '测试中',
      testResult: undefined,
      testedAt: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
    scheduleTemplateTest(next.id);
    appendAudit(body.actor || 'demo', '修改短信模板并提交测试', `${next.name}（${maskPhone(testPhone)}）`);
    return {
      success: true,
      data: { ...next, signatureName: sig.name, preview: previewForTemplate(next) },
    };
  },

  /** 任何状态都可删除（前端二次确认并提示被营销活动占用的情况） */
  deleteTemplate({ pathParams, data }: Ctx) {
    const id = pathParams?.id;
    const list = getSmsTemplates();
    const cur = list.find((t) => t.id === id);
    if (!cur) return { success: false, errorMessage: '模板不存在' };
    saveSmsTemplates(list.filter((t) => t.id !== id));
    // 删的是种子模板时记一笔，避免下次读取又被补回来
    if (SEED_TEMPLATES.some((s) => s.id === cur.id)) {
      const deleted = readJson<string[]>(TPL_DELETED_KEY, []) || [];
      if (!deleted.includes(cur.id)) writeJson(TPL_DELETED_KEY, [...deleted, cur.id]);
    }
    appendAudit(data?.actor || 'demo', '删除短信模板', cur.name);
    return { success: true };
  },

  /** 重新测试（已驳回 / 测试中可再次发起）：清空结果回到测试中 */
  submitTemplate({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '模板不存在' };
    const cur = list[idx];
    if (cur.status === '已通过') {
      return { success: false, errorMessage: '已通过测试的模板无需重新测试' };
    }
    const sig = findSmsSignature(cur.signatureId);
    if (!sig || sig.status !== '已通过') {
      return { success: false, errorMessage: '请先选择已通过的短信签名' };
    }
    if (!isValidCnMobile(String(cur.testPhone || ''))) {
      return { success: false, errorMessage: '请先填写测试手机号' };
    }
    const actor = String(body.actor || cur.creator || 'demo');
    const next: SmsTemplate = {
      ...cur,
      status: '测试中',
      testResult: undefined,
      testedAt: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
    scheduleTemplateTest(next.id);
    appendAudit(actor, '短信模板重新测试', `${next.name}（${maskPhone(next.testPhone)}）`);
    return { success: true, data: next };
  },

  /** Demo：向测试手机号「发送」当前预览内容（不真实下发通道） */
  testSend({ data }: Ctx) {
    const body = normalizeBody(data);
    const phone = String(body.phone || '').trim();
    if (!isValidCnMobile(phone)) {
      return { success: false, errorMessage: '请输入正确的 11 位手机号' };
    }
    const content = String(body.content || '').trim();
    if (!content) {
      return { success: false, errorMessage: '请先填写短信正文' };
    }
    const error = checkSmsContent(content);
    if (error) return { success: false, errorMessage: error };
    const billing = calcSmsBilling(content.length);
    const actor = String(body.actor || 'demo');
    const tplName = String(body.templateName || '').trim();
    appendAudit(
      actor,
      '短信模板测试发送',
      `${tplName ? `「${tplName}」` : ''}→ ${maskPhone(phone)}（${billing.chars} 字 / ${billing.segments} 条）`,
    );
    return {
      success: true,
      data: {
        phone,
        chars: billing.chars,
        segments: billing.segments,
        preview: content,
      },
    };
  },
};
