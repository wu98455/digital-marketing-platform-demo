/**
 * 短信签名 / 短信模板（可执行业务对象，localStorage 持久化）
 * 签名在「短信模板」页内 Tab 维护；画布仅消费已通过模板。
 */

import { appendAudit, validateActivityApprover } from './systemAdminStore';

/** 签名仍用人审（待审批/已驳回）；模板走电信机审（审核中/审核失败） */
export type SmsApproveStatus =
  | '草稿'
  | '待审批'
  | '审核中'
  | '已通过'
  | '已驳回'
  | '审核失败';

const TPL_STATUSES: SmsApproveStatus[] = ['草稿', '审核中', '已通过', '审核失败'];
const SIG_STATUSES: SmsApproveStatus[] = ['草稿', '待审批', '已通过', '已驳回'];

function normalizeTemplateStatus(raw?: string): SmsApproveStatus {
  if (raw === '待审批') return '审核中';
  if (raw === '已驳回') return '审核失败';
  if (TPL_STATUSES.includes(raw as SmsApproveStatus)) return raw as SmsApproveStatus;
  return '草稿';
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
  status: SmsApproveStatus;
  creator: string;
  approver?: string;
  rejectReason?: string;
  createdAt: string;
  updatedAt: string;
};

const SIG_KEY = 'dmp-sms-signatures-v2';
const TPL_KEY = 'dmp-sms-templates-v2';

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
    approver: 'demo',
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
    approver: 'demo',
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
    approver: 'demo',
    createdAt: '2026-09-20 10:00:00',
    updatedAt: '2026-09-20 10:00:00',
  },
  {
    id: 'D',
    name: '机审失败示例',
    templateType: '营销类',
    signatureId: SIG_ID_WLH,
    content: '限时特惠！点击链接领取超值礼包，数量有限先到先得。',
    unsubscribeR: true,
    status: '审核失败',
    creator: 'demo',
    rejectReason: '电信机审未通过：疑似诱导点击（演示）',
    createdAt: '2026-10-10 09:00:00',
    updatedAt: '2026-10-10 09:12:00',
  },
];

let sigMem: SmsSignature[] | null = null;
let tplMem: SmsTemplate[] | null = null;

function nowStr() {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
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
      const next = sigMem.filter((s) => s.id !== 'SIG-WLY' && s.name !== '文旅惠');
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
      .map((t) => ({
        id: String(t.id),
        name: String(t.name || ''),
        templateType: t.templateType === '通知类' ? '通知类' : '营销类',
        signatureId: String(
          t.signatureId === 'SIG-WLY' ? SIG_ID_WLH : t.signatureId || SIG_ID_WLH,
        ),
        content: String(t.content || ''),
        unsubscribeR: !!t.unsubscribeR,
        status: normalizeTemplateStatus(t.status),
        creator: String(t.creator || 'demo'),
        approver: t.approver ? String(t.approver) : undefined,
        rejectReason: t.rejectReason ? String(t.rejectReason) : undefined,
        createdAt: String(t.createdAt || nowStr()),
        updatedAt: String(t.updatedAt || nowStr()),
      }));
    if (!tplMem.length) tplMem = SEED_TEMPLATES.map((t) => ({ ...t }));
    let patched = false;
    // 老缓存补齐种子模板
    for (const seed of SEED_TEMPLATES) {
      if (!tplMem.some((t) => t.id === seed.id || t.name === seed.name)) {
        tplMem = [...tplMem, { ...seed }];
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

/** 拼发送预览全文 */
export function buildSmsPreviewText(
  content: string,
  signatureName: string,
  unsubscribeR: boolean,
): string {
  const body = String(content || '').trim();
  const sig = String(signatureName || '').trim();
  const head = sig ? `【${sig}】` : '';
  let text = `${head}${body}`;
  if (unsubscribeR && !text.includes(UNSUBSCRIBE_SUFFIX)) {
    text = `${text}${UNSUBSCRIBE_SUFFIX}`;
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
  return buildSmsPreviewText(tpl.content, sig?.name || '', tpl.unsubscribeR);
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
const TPL_EDITABLE: SmsApproveStatus[] = ['草稿', '审核失败', '已驳回'];

/** Demo：模拟电信机审异步回写（约 2.5s 后通过） */
function scheduleTelecomAutoReview(templateId: string) {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => {
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === templateId);
    if (idx < 0) return;
    const cur = list[idx];
    if (cur.status !== '审核中') return;
    const next: SmsTemplate = {
      ...cur,
      status: '已通过',
      rejectReason: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
  }, 2500);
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
      submit?: boolean;
      templateName?: string;
    };
    const name = String(body.name || body.templateName || '').trim();
    const content = String(body.content || '').trim();
    const signatureId = String(body.signatureId || '').trim();
    if (!name) return { success: false, errorMessage: '请填写模板名称' };
    if (name.length > 30) return { success: false, errorMessage: '模板名称不超过 30 字' };
    if (!content) return { success: false, errorMessage: '请填写短信正文' };
    if (!signatureId) return { success: false, errorMessage: '请选择短信签名' };
    const sig = findSmsSignature(signatureId);
    if (!sig || sig.status !== '已通过') {
      return { success: false, errorMessage: '请选择已通过的短信签名' };
    }
    const actor = String(body.actor || body.creator || 'demo');
    const submit = !!body.submit;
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
      status: submit ? '审核中' : '草稿',
      creator: actor,
      createdAt: at,
      updatedAt: at,
    };
    saveSmsTemplates([row, ...getSmsTemplates()]);
    if (submit) scheduleTelecomAutoReview(row.id);
    appendAudit(actor, submit ? '提交短信模板电信审核' : '新建短信模板', row.name);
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
    if (!name) return { success: false, errorMessage: '请填写模板名称' };
    if (!content) return { success: false, errorMessage: '请填写短信正文' };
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
      status: '草稿',
      rejectReason: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
    appendAudit(body.actor || 'demo', '修改短信模板', next.name);
    return {
      success: true,
      data: { ...next, signatureName: sig.name, preview: previewForTemplate(next) },
    };
  },

  deleteTemplate({ pathParams, data }: Ctx) {
    const id = pathParams?.id;
    const list = getSmsTemplates();
    const cur = list.find((t) => t.id === id);
    if (!cur) return { success: false, errorMessage: '模板不存在' };
    if (!TPL_EDITABLE.includes(cur.status)) {
      return { success: false, errorMessage: `当前状态「${cur.status}」不可删除` };
    }
    saveSmsTemplates(list.filter((t) => t.id !== id));
    appendAudit(data?.actor || 'demo', '删除短信模板', cur.name);
    return { success: true };
  },

  submitTemplate({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '模板不存在' };
    const cur = list[idx];
    if (!TPL_EDITABLE.includes(cur.status)) {
      return { success: false, errorMessage: `当前状态「${cur.status}」不可提交审核` };
    }
    const sig = findSmsSignature(cur.signatureId);
    if (!sig || sig.status !== '已通过') {
      return { success: false, errorMessage: '请先选择已通过的短信签名' };
    }
    const actor = String(body.actor || cur.creator || 'demo');
    const next = {
      ...cur,
      status: '审核中' as const,
      rejectReason: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
    scheduleTelecomAutoReview(next.id);
    appendAudit(actor, '提交短信模板电信审核', next.name);
    return { success: true, data: next };
  },

  /** 模板已改为电信机审，人工通过仅作兼容保留 */
  approveTemplate({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const currentUser = String(body.currentUser || body.actor || 'demo');
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '模板不存在' };
    const cur = list[idx];
    if (cur.status !== '审核中' && cur.status !== '待审批') {
      return { success: false, errorMessage: '仅审核中可通过' };
    }
    const next = {
      ...cur,
      status: '已通过' as const,
      rejectReason: undefined,
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
    appendAudit(currentUser, '短信模板审核通过', next.name);
    return { success: true, data: next };
  },

  rejectTemplate({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const currentUser = String(body.currentUser || body.actor || 'demo');
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '模板不存在' };
    const cur = list[idx];
    if (cur.status !== '审核中' && cur.status !== '待审批') {
      return { success: false, errorMessage: '仅审核中可标记失败' };
    }
    const next = {
      ...cur,
      status: '审核失败' as const,
      rejectReason: String(body.rejectReason || '').trim() || '电信机审未通过',
      updatedAt: nowStr(),
    };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
    appendAudit(currentUser, '短信模板审核失败', next.name);
    return { success: true, data: next };
  },

  withdrawTemplate({ pathParams, data }: Ctx) {
    const body = normalizeBody(data);
    const list = getSmsTemplates();
    const idx = list.findIndex((t) => t.id === pathParams?.id);
    if (idx < 0) return { success: false, errorMessage: '模板不存在' };
    const cur = list[idx];
    if (cur.status !== '审核中' && cur.status !== '待审批') {
      return { success: false, errorMessage: '仅审核中可撤回' };
    }
    const actor = String(body.actor || 'demo');
    if (cur.creator !== actor) return { success: false, errorMessage: '仅创建人可撤回' };
    const next = { ...cur, status: '草稿' as const, updatedAt: nowStr() };
    const copy = [...list];
    copy[idx] = next;
    saveSmsTemplates(copy);
    appendAudit(actor, '撤回短信模板审核', next.name);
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
    const billing = calcSmsBilling(content.length);
    const actor = String(body.actor || 'demo');
    const tplName = String(body.templateName || '').trim();
    appendAudit(
      actor,
      '短信模板测试发送',
      `${tplName ? `「${tplName}」` : ''}→ ${phone}（${billing.chars} 字 / ${billing.segments} 条）`,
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
