/**
 * 系统管理演示数据：用户 / 角色 / 可编辑菜单树 / 操作日志
 * 浏览器端持久化到 localStorage；Umi mock（Node）仅用内存。
 */

import { MARKETING_CENTERS, type MarketingCenter, normalizeCenters } from './centers';
import { localDateTime } from './localTime';

export type RoleId = string;

export type MenuAccessKey = string;

export type OpPermission =
  | 'tag.write'
  | 'crowd.write'
  | 'activity.write'
  | 'activity.approve'
  | 'activity.execute'
  | 'system.manage'
  | 'smsTemplate.write'
  | 'smsTemplate.approve'
  /** 查看脱敏数据（手机号明文，页面眼睛；导出仍脱敏） */
  | 'sensitive.view';

export type SystemUser = {
  id: string;
  username: string;
  name: string;
  password: string;
  status: '启用' | '停用';
  roleId: RoleId;
  /** 所属公司组织节点；为空表示系统级账号 */
  companyId?: string;
  /** 所属部门节点 */
  departmentId?: string;
  /** 可审批「我创建的活动」的账号（username） */
  approverIds: string[];
  allowSelfApprove: boolean;
  lastLoginAt?: string;
};

export type SystemRole = {
  id: RoleId;
  name: string;
  description: string;
  menus: MenuAccessKey[];
  operations: OpPermission[];
  /** 数据权限：平台（多选） */
  centers: MarketingCenter[];
};

export type MenuTreeNode = {
  key: string;
  path: string;
  name: string;
  icon?: string;
  hideInMenu?: boolean;
  order?: number;
  /** 系统内置路由节点（路径只读） */
  builtin?: boolean;
  children?: MenuTreeNode[];
};

export type AuditLog = {
  id: string;
  at: string;
  actor: string;
  action: string;
  detail?: string;
  /** 关联平台；演示数据可空，列表显示 -- */
  centers?: string[];
};

export type OrgNodeType = '组织' | '部门';

export type OrgTreeNode = {
  key: string;
  title: string;
  type: OrgNodeType;
  children?: OrgTreeNode[];
};

export type OrgPerson = {
  id: string;
  orgKey: string;
  name: string;
  phone: string;
  /** 岗位名称，与系统角色分开保存 */
  role: string;
  /** 关联的系统账号信息；历史组织人员可以为空 */
  userId?: string;
  username?: string;
  companyId?: string;
  roleId?: RoleId;
  approverIds?: string[];
  allowSelfApprove?: boolean;
  accountStatus?: '启用' | '停用';
  status: '在职' | '离职';
};

const USERS_KEY = 'dmp-system-users-v4';
const ROLES_KEY = 'dmp-system-roles-v4';
const MENU_TREE_KEY = 'dmp-system-menu-tree-v10';
const AUDIT_KEY = 'dmp-system-audit';
const ORG_TREE_KEY = 'dmp-system-org-tree-v3';
const ORG_PERSONS_KEY = 'dmp-system-org-persons-v4';

const ALL_CENTERS: MarketingCenter[] = [...MARKETING_CENTERS];

/** 旧版仅 4 平台的「全选」角色，升级为含景区平台的全量 */
const LEGACY_FULL_CENTERS = ['长寿工惠', '山城工惠', '国企优品', '文旅荟'] as const;

function migrateRoleCenters(centers?: string[] | null): MarketingCenter[] {
  const normalized = normalizeCenters(centers?.length ? centers : ALL_CENTERS);
  const isLegacyFull =
    normalized.length === LEGACY_FULL_CENTERS.length &&
    LEGACY_FULL_CENTERS.every((c) => normalized.includes(c as MarketingCenter));
  return isLegacyFull ? [...ALL_CENTERS] : normalized;
}

const ALL_MENUS: MenuAccessKey[] = [
  'welcome',
  'platform-members',
  'tag-center',
  'crowd-marketing',
  'marketing-activity',
  'activity-template',
  'node-record',
  'business-config',
  'system',
  'system-sms-templates',
  'system-org',
  'system-roles',
  'system-menus',
  'system-audit',
  'system-points-config',
  'tag-center-list',
  'tag-center-product',
  'tag-center-campaign',
];

/** 业务菜单（不含系统管理及其子菜单） */
const BUSINESS_MENUS: MenuAccessKey[] = [
  'welcome',
  'platform-members',
  'tag-center',
  'tag-center-list',
  'tag-center-product',
  'tag-center-campaign',
  'crowd-marketing',
  'marketing-activity',
  'activity-template',
  'node-record',
  'business-config',
  'system-sms-templates',
  'system-points-config',
];

/** 业务操作（不含系统管理 / 短信模板审批流） */
const BUSINESS_OPS: OpPermission[] = [
  'tag.write',
  'activity.write',
  'activity.approve',
  'activity.execute',
];

/** 已下线菜单：从本地持久化树/角色权限中剔除 */
const REMOVED_MENU_KEYS = new Set([
  'tag-center-store',
  'tag-center-customer',
  'system-users',
  'crowd',
]);

/** 角色菜单键迁移：旧人员数据 → 会员资产；组织架构 → 业务配置 */
function migrateRoleMenus(menus: MenuAccessKey[] | undefined): MenuAccessKey[] {
  let next = (menus || []).filter((k) => !REMOVED_MENU_KEYS.has(k));
  const hadCustomer =
    (menus || []).includes('tag-center-customer') || (menus || []).includes('tag-center');
  if (hadCustomer && !next.includes('platform-members')) {
    next = [...next, 'platform-members'];
  }
  if (next.includes('system') && !next.includes('business-config')) {
    next = [...next, 'business-config'];
  }
  if (next.includes('system') && !next.includes('system-sms-templates')) {
    next = [...next, 'system-sms-templates'];
  }
  if ((menus || []).includes('system-users') && !next.includes('system-org')) {
    next = [...next, 'system-org'];
  }
  if (next.includes('system') && !next.includes('system-org')) {
    next = [...next, 'system-org'];
  }
  if (
    ((menus || []).includes('system-org') || next.includes('system')) &&
    !next.includes('system-points-config')
  ) {
    next = [...next, 'system-points-config'];
  }
  return next;
}

function migrateRoleOperations(ops: OpPermission[] | undefined): OpPermission[] {
  const next = [...(ops || [])];
  const add = (op: OpPermission) => {
    if (!next.includes(op)) next.push(op);
  };
  // 系统管理员默认补齐短信模板与脱敏查看
  if (next.includes('system.manage')) {
    add('smsTemplate.write');
    add('smsTemplate.approve');
    add('sensitive.view');
  }
  return next;
}

export const DEFAULT_ROLES: SystemRole[] = [
  {
    id: 'admin',
    name: '系统管理员',
    description: '账号、角色、菜单与全业务可配',
    menus: [...ALL_MENUS],
    operations: [
      'tag.write',
      'activity.write',
      'activity.approve',
      'activity.execute',
      'system.manage',
      'smsTemplate.write',
      'smsTemplate.approve',
      'sensitive.view',
    ],
    centers: [...ALL_CENTERS],
  },
  {
    id: 'customer_dept',
    name: '客户部门',
    description: '业务全开（不含系统管理）；可查看脱敏数据',
    menus: [...BUSINESS_MENUS],
    operations: [...BUSINESS_OPS, 'sensitive.view'],
    centers: [...ALL_CENTERS],
  },
  {
    id: 'ops_dept',
    name: '运维部门',
    description: '业务全开（不含系统管理）；不可查看脱敏数据',
    menus: [...BUSINESS_MENUS],
    operations: [...BUSINESS_OPS],
    centers: [...ALL_CENTERS],
  },
  {
    id: 'college',
    name: '高校人员',
    description: '业务全开（不含系统管理）；不可查看脱敏数据',
    menus: [...BUSINESS_MENUS],
    operations: [...BUSINESS_OPS],
    centers: [...ALL_CENTERS],
  },
];

export const DEFAULT_USERS: SystemUser[] = [
  {
    id: 'u-demo',
    username: 'demo',
    name: '演示管理员',
    password: '123456',
    status: '启用',
    companyId: 'org-gy',
    departmentId: 'dept-gy-rd',
    roleId: 'admin',
    approverIds: ['WangSiyi', 'JiangYajuan', 'customer'],
    allowSelfApprove: true,
    lastLoginAt: '2026-08-10 10:00:00',
  },
  {
    id: 'u-admin',
    username: 'admin',
    name: '系统管理员',
    password: '123456',
    status: '启用',
    roleId: 'admin',
    approverIds: ['demo', 'WangSiyi'],
    allowSelfApprove: true,
  },
  {
    id: 'u-customer',
    username: 'customer',
    name: '客户部门账号',
    password: '123456',
    status: '启用',
    companyId: 'org-gy',
    departmentId: 'dept-gy-mk',
    roleId: 'customer_dept',
    approverIds: ['demo', 'WangSiyi'],
    allowSelfApprove: false,
    lastLoginAt: '2026-08-09 14:00:00',
  },
  {
    id: 'u-ops',
    username: 'ops',
    name: '运维部门账号',
    password: '123456',
    status: '启用',
    companyId: 'org-gy',
    departmentId: 'dept-gy-rd',
    roleId: 'ops_dept',
    approverIds: ['demo'],
    allowSelfApprove: false,
    lastLoginAt: '2026-08-09 15:00:00',
  },
  {
    id: 'u-college',
    username: 'college',
    name: '高校人员账号',
    password: '123456',
    status: '启用',
    companyId: 'org-cq',
    departmentId: 'dept-cq-zh',
    roleId: 'college',
    approverIds: ['demo'],
    allowSelfApprove: false,
    lastLoginAt: '2026-08-09 16:00:00',
  },
  {
    id: 'u-wang',
    username: 'WangSiyi',
    name: '王斯轶',
    password: '123456',
    status: '启用',
    companyId: 'org-gy',
    departmentId: 'dept-gy-rd',
    roleId: 'customer_dept',
    approverIds: ['demo', 'JiangYajuan'],
    allowSelfApprove: true,
  },
  {
    id: 'u-jiang',
    username: 'JiangYajuan',
    name: '姜亚娟',
    password: '123456',
    status: '启用',
    companyId: 'org-gy',
    departmentId: 'dept-gy-rd',
    roleId: 'ops_dept',
    approverIds: ['demo', 'WangSiyi'],
    allowSelfApprove: false,
  },
];

export const DEFAULT_MENU_TREE: MenuTreeNode[] = [
  {
    key: 'welcome',
    path: '/analytics',
    name: '首页',
    icon: 'HomeOutlined',
    builtin: true,
    order: 0,
  },
  {
    key: 'platform-members',
    path: '/platform-members',
    name: '会员资产',
    icon: 'TeamOutlined',
    builtin: true,
    order: 1,
  },
  {
    key: 'tag-center',
    path: '/tag-center',
    name: '数据打标',
    icon: 'TagsOutlined',
    builtin: true,
    order: 2,
    children: [
      {
        key: 'tag-center-list',
        path: '/tag-center/list',
        name: '会员标签',
        builtin: true,
        order: 0,
      },
      {
        key: 'tag-center-product',
        path: '/tag-center/product',
        name: '商品标签',
        builtin: true,
        order: 1,
      },
      {
        key: 'tag-center-campaign',
        path: '/tag-center/campaign',
        name: '专题活动',
        builtin: true,
        order: 2,
      },
    ],
  },
  {
    key: 'crowd-marketing',
    path: '/crowd-marketing',
    name: '营销管理',
    icon: 'NotificationOutlined',
    builtin: true,
    order: 3,
    children: [
      {
        key: 'marketing-activity',
        path: '/crowd-marketing/activity',
        name: '营销活动',
        builtin: true,
        order: 0,
      },
      {
        key: 'activity-template',
        path: '/crowd-marketing/template',
        name: '营销活动模板',
        builtin: true,
        order: 1,
      },
      {
        key: 'node-record',
        path: '/crowd-marketing/node-record',
        name: '活动运行记录',
        builtin: true,
        order: 2,
      },
    ],
  },
  {
    key: 'business-config',
    path: '/business-config',
    name: '业务配置',
    icon: 'ToolOutlined',
    builtin: true,
    order: 4,
    children: [
      {
        key: 'system-sms-templates',
        path: '/business-config/sms-templates',
        name: '短信模板',
        builtin: true,
        order: 0,
      },
      {
        key: 'system-points-config',
        path: '/business-config/points-config',
        name: '积分配置',
        builtin: true,
        order: 1,
      },
    ],
  },
  {
    key: 'system',
    path: '/system',
    name: '系统管理',
    icon: 'SettingOutlined',
    builtin: true,
    order: 5,
    children: [
      { key: 'system-org', path: '/system/org', name: '组织架构', builtin: true, order: 0 },
      { key: 'system-roles', path: '/system/roles', name: '角色权限', builtin: true, order: 1 },
      { key: 'system-menus', path: '/system/menus', name: '菜单管理', builtin: true, order: 2 },
      { key: 'system-audit', path: '/system/audit', name: '操作日志', builtin: true, order: 3 },
    ],
  },
];

export const DEFAULT_ORG_TREE: OrgTreeNode[] = [
  {
    key: 'system-level',
    title: '系统级账号',
    type: '组织',
  },
  {
    key: 'org-gy',
    title: '重庆旅游云信息科技有限公司',
    type: '组织',
    children: [
      { key: 'dept-gy-rd', title: '研发部', type: '部门' },
      { key: 'dept-gy-mk', title: '市场部', type: '部门' },
    ],
  },
  {
    key: 'org-cq',
    title: '重庆数字文创产业发展有限公司',
    type: '组织',
    children: [
      { key: 'dept-cq-zh', title: '综合部', type: '部门' },
      { key: 'dept-cq-dw', title: '党委办公室', type: '部门' },
    ],
  },
  {
    key: 'org-wl',
    title: '西部文旅运营服务有限公司',
    type: '组织',
    children: [
      { key: 'dept-wl-yx', title: '营销中心', type: '部门' },
      { key: 'dept-wl-kf', title: '客服中心', type: '部门' },
    ],
  },
];

export const DEFAULT_ORG_PERSONS: OrgPerson[] = [
  {
    id: 'p-admin',
    orgKey: 'system-level',
    userId: 'u-admin',
    username: 'admin',
    name: '系统管理员',
    phone: '--',
    role: '系统超级管理员',
    status: '在职',
  },
  {
    id: 'p1',
    orgKey: 'dept-gy-rd',
    userId: 'u-demo',
    username: 'demo',
    name: '张研发',
    phone: '13800101001',
    role: '工程师',
    status: '在职',
  },
  {
    id: 'p2',
    orgKey: 'dept-gy-rd',
    userId: 'u-ops',
    username: 'ops',
    name: '李前端',
    phone: '13800101002',
    role: '前端开发',
    status: '在职',
  },
  {
    id: 'p3',
    orgKey: 'dept-gy-rd',
    userId: 'u-wang',
    username: 'WangSiyi',
    name: '王斯轶',
    phone: '13800101003',
    role: '运营专员',
    status: '在职',
  },
  {
    id: 'p4',
    orgKey: 'dept-cq-zh',
    userId: 'u-college',
    username: 'college',
    name: '赵综合',
    phone: '13800102001',
    role: '行政',
    status: '在职',
  },
  {
    id: 'p5',
    orgKey: 'dept-gy-rd',
    userId: 'u-jiang',
    username: 'JiangYajuan',
    name: '姜亚娟',
    phone: '13800103001',
    role: '营销经理',
    status: '在职',
  },
];

function buildSeedAuditLogs(): AuditLog[] {
  const actions: Array<{ actor: string; action: string; detail: string; dayOffset: number; hour: number }> = [
    { actor: 'demo', action: '登录', detail: '演示管理员登录', dayOffset: 0, hour: 9 },
    { actor: 'demo', action: '编辑用户', detail: 'customer · 更新审批人', dayOffset: 0, hour: 9 },
    { actor: 'demo', action: '新建角色', detail: '活动审核专员', dayOffset: 0, hour: 10 },
    { actor: 'demo', action: '编辑角色', detail: '客户部门 · 菜单权限', dayOffset: 0, hour: 10 },
    { actor: 'demo', action: '更新菜单', detail: '将「目标人群」改名为「人群包」', dayOffset: 0, hour: 11 },
    { actor: 'customer', action: '登录', detail: '客户部门登录', dayOffset: 0, hour: 11 },
    { actor: 'customer', action: '创建活动', detail: '乐和乐都亲子年卡召回', dayOffset: 0, hour: 12 },
    { actor: 'WangSiyi', action: '审批通过', detail: '乐和乐都亲子年卡召回', dayOffset: 0, hour: 14 },
    { actor: 'customer', action: '正式运行', detail: '乐和乐都亲子年卡召回', dayOffset: 0, hour: 15 },
    { actor: 'ops', action: '登录', detail: '运维部门登录', dayOffset: 1, hour: 9 },
    { actor: 'ops', action: '重新打标', detail: '近90天订单金额大于等于500', dayOffset: 1, hour: 10 },
    { actor: 'college', action: '新建标签规则', detail: '近30天下单会员', dayOffset: 1, hour: 11 },
    { actor: 'demo', action: '新建用户', detail: 'ops01', dayOffset: 1, hour: 14 },
    { actor: 'demo', action: '重置密码', detail: 'ops01', dayOffset: 1, hour: 14 },
    { actor: 'JiangYajuan', action: '登录', detail: '', dayOffset: 1, hour: 16 },
    { actor: 'JiangYajuan', action: '审批驳回', detail: '会员日促销-草稿', dayOffset: 1, hour: 16 },
    { actor: 'demo', action: '新增菜单', detail: '帮助中心（外链）', dayOffset: 2, hour: 9 },
    { actor: 'demo', action: '删除菜单', detail: '帮助中心（外链）', dayOffset: 2, hour: 10 },
    { actor: 'demo', action: '重置菜单默认', detail: '', dayOffset: 2, hour: 10 },
    { actor: 'admin', action: '登录', detail: '系统管理员登录', dayOffset: 2, hour: 11 },
    { actor: 'customer', action: '创建活动', detail: '沉默大会员唤醒-周期', dayOffset: 2, hour: 13 },
    { actor: 'demo', action: '审批通过', detail: '沉默大会员唤醒-周期', dayOffset: 2, hour: 15 },
    { actor: 'customer', action: '正式运行', detail: '沉默大会员唤醒-周期', dayOffset: 2, hour: 16 },
    { actor: 'college', action: '新建人群', detail: '暑期亲子游意向', dayOffset: 3, hour: 10 },
    { actor: 'demo', action: '编辑用户', detail: 'WangSiyi · 允许自审', dayOffset: 3, hour: 11 },
    { actor: 'demo', action: '登录', detail: '演示管理员登录', dayOffset: 3, hour: 18 },
    { actor: 'WangSiyi', action: '审批通过', detail: '节日关怀触达-2', dayOffset: 4, hour: 9 },
    { actor: 'demo', action: '编辑角色', detail: '运维部门', dayOffset: 4, hour: 14 },
  ];

  const base = new Date();
  base.setHours(0, 0, 0, 0);

  return actions.map((a, i) => {
    const d = new Date(base);
    d.setDate(d.getDate() - a.dayOffset);
    d.setHours(a.hour, (i * 7) % 60, 0, 0);
    return {
      id: `seed-log-${i + 1}`,
      at: localDateTime(d),
      actor: a.actor,
      action: a.action,
      detail: a.detail || undefined,
    };
  }).sort((x, y) => (x.at < y.at ? 1 : -1));
}

const canUseStorage = () => typeof localStorage !== 'undefined';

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
  localStorage.setItem(key, JSON.stringify(value));
}

let usersMem: SystemUser[] | null = null;
let rolesMem: SystemRole[] | null = null;
let menuTreeMem: MenuTreeNode[] | null = null;
let auditMem: AuditLog[] | null = null;
let orgTreeMem: OrgTreeNode[] | null = null;
let orgPersonMem: OrgPerson[] | null = null;

export function cloneTree(nodes: MenuTreeNode[]): MenuTreeNode[] {
  return nodes.map((n) => ({
    ...n,
    children: n.children?.length ? cloneTree(n.children) : undefined,
  }));
}

/** 去掉已下线菜单，以及与父级同 path / 同名的异常子节点（避免侧栏出现重复「系统管理」） */
export function sanitizeMenuTree(nodes: MenuTreeNode[], parent?: MenuTreeNode): MenuTreeNode[] {
  const parentPath = parent?.path?.replace(/\/$/, '') || '';
  return nodes
    .filter((n) => {
      if (REMOVED_MENU_KEYS.has(n.key)) return false;
      if (!parent) return true;
      const path = (n.path || '').replace(/\/$/, '');
      if (n.key === parent.key) return false;
      if (path && parentPath && path === parentPath) return false;
      if (n.name === parent.name && (!path || path === parentPath)) return false;
      return true;
    })
    .map((n) => ({
      ...n,
      children: n.children?.length ? sanitizeMenuTree(n.children, n) : undefined,
    }));
}

function markBuiltin(nodes: MenuTreeNode[]): MenuTreeNode[] {
  return nodes.map((n, idx) => ({
    ...n,
    builtin: n.builtin ?? true,
    order: n.order ?? idx,
    children: n.children ? markBuiltin(n.children) : undefined,
  }));
}

/** 本地持久化菜单树：补「会员资产」「业务配置」、去掉旧人员数据、首页命名对齐 */
function ensureBuiltinMenuLayout(nodes: MenuTreeNode[]): MenuTreeNode[] {
  let next = nodes.map((n) => {
    if (n.key === 'welcome') {
      return {
        ...n,
        name: '首页',
        path: n.path || '/analytics',
      };
    }
    if (n.key === 'tag-center' && n.children?.length) {
      return {
        ...n,
        children: n.children.filter((c) => c.key !== 'tag-center-customer'),
      };
    }
    if (n.key === 'business-config') {
      return {
        ...n,
        name: '业务配置',
        path: '/business-config',
        icon: 'ToolOutlined',
        order: 4,
        builtin: true,
        children: [
          {
            key: 'system-sms-templates',
            path: '/business-config/sms-templates',
            name: '短信模板',
            builtin: true,
            order: 0,
          },
          {
            key: 'system-points-config',
            path: '/business-config/points-config',
            name: '积分配置',
            builtin: true,
            order: 1,
          },
        ],
      };
    }
    if (n.key === 'system') {
      return {
        ...n,
        name: '系统管理',
        path: '/system',
        order: 5,
        children: [
          {
            key: 'system-org',
            path: '/system/org',
            name: '组织架构',
            builtin: true,
            order: 0,
          },
          ...(n.children || []).filter(
            (c) =>
              c.key !== 'system-org' &&
              c.key !== 'system-users' &&
              c.key !== 'system-sms-templates' &&
              c.key !== 'system-points-config',
          ),
        ].map((c, index) => ({ ...c, order: index })),
      };
    }
    return n;
  });
  const businessConfigIndex = next.findIndex((n) => n.key === 'business-config');
  const legacySystem = next.find((n) => n.key === 'system');
  const configChildren = [
    {
      key: 'system-sms-templates',
      path: '/business-config/sms-templates',
      name: '短信模板',
      builtin: true,
      order: 0,
    },
    {
      key: 'system-points-config',
      path: '/business-config/points-config',
      name: '积分配置',
      builtin: true,
      order: 1,
    },
  ];
  if (businessConfigIndex < 0) {
    const systemIndex = next.findIndex((n) => n.key === 'system');
    const insertAt = systemIndex >= 0 ? systemIndex : next.length;
    next = [
      ...next.slice(0, insertAt),
      {
        key: 'business-config',
        path: '/business-config',
        name: '业务配置',
        icon: 'ToolOutlined',
        builtin: true,
        order: 4,
        children: configChildren,
      },
      ...next.slice(insertAt),
    ];
  }
  if (legacySystem?.children?.some((c) => c.key === 'system-sms-templates' || c.key === 'system-points-config')) {
    next = next.map((n) =>
      n.key === 'system'
        ? { ...n, children: (n.children || []).filter((c) => c.key !== 'system-sms-templates' && c.key !== 'system-points-config') }
        : n.key === 'business-config'
          ? { ...n, children: configChildren }
          : n,
    );
  }
  const flat = flattenMenuTree(next);
  if (!flat.some((n) => n.key === 'platform-members')) {
    const welcomeIdx = next.findIndex((n) => n.key === 'welcome');
    const insertAt = welcomeIdx >= 0 ? welcomeIdx + 1 : 1;
    next = [
      ...next.slice(0, insertAt),
      {
        key: 'platform-members',
        path: '/platform-members',
        name: '会员资产',
        icon: 'TeamOutlined',
        builtin: true,
        order: 1,
      },
      ...next.slice(insertAt),
    ];
  }
  return markBuiltin(next);
}

const LEGACY_USER_ORG: Record<string, { companyId?: string; departmentId?: string }> = {
  demo: { companyId: 'org-gy', departmentId: 'dept-gy-rd' },
  customer: { companyId: 'org-gy', departmentId: 'dept-gy-mk' },
  ops: { companyId: 'org-gy', departmentId: 'dept-gy-rd' },
  college: { companyId: 'org-cq', departmentId: 'dept-cq-zh' },
  WangSiyi: { companyId: 'org-gy', departmentId: 'dept-gy-rd' },
  JiangYajuan: { companyId: 'org-gy', departmentId: 'dept-gy-rd' },
};

function normalizeUser(user: SystemUser): SystemUser {
  const legacy = LEGACY_USER_ORG[user.username];
  return {
    ...user,
    companyId: user.companyId || legacy?.companyId,
    departmentId: user.departmentId || legacy?.departmentId,
    approverIds: Array.isArray(user.approverIds) ? user.approverIds : [],
  };
}

export function getUsers(): SystemUser[] {
  if (!usersMem) {
    usersMem = readJson(USERS_KEY, DEFAULT_USERS.map((u) => ({ ...u }))).map(normalizeUser);
  }
  return usersMem;
}

export function saveUsers(list: SystemUser[]) {
  usersMem = list;
  writeJson(USERS_KEY, list);
}

export function getRoles(): SystemRole[] {
  if (!rolesMem) {
    rolesMem = readJson(
      ROLES_KEY,
      DEFAULT_ROLES.map((r) => ({
        ...r,
        menus: [...r.menus],
        operations: [...r.operations],
        centers: [...r.centers],
      })),
    ).map((r) => ({
      ...r,
      menus: migrateRoleMenus(r.menus),
      operations: migrateRoleOperations(r.operations),
      centers: migrateRoleCenters(r.centers),
    }));
  }
  return rolesMem;
}

export function saveRoles(list: SystemRole[]) {
  rolesMem = list.map((r) => ({
    ...r,
    menus: migrateRoleMenus(r.menus),
    operations: migrateRoleOperations(r.operations),
    centers: migrateRoleCenters(r.centers),
  }));
  writeJson(ROLES_KEY, rolesMem);
}

export function countUsersByRole(roleId: string) {
  return getUsers().filter((u) => u.roleId === roleId).length;
}

export function getMenuTree(): MenuTreeNode[] {
  if (!menuTreeMem) {
    const stored = readJson<MenuTreeNode[] | null>(MENU_TREE_KEY, null);
    menuTreeMem = stored?.length
      ? ensureBuiltinMenuLayout(sanitizeMenuTree(cloneTree(stored)))
      : markBuiltin(cloneTree(DEFAULT_MENU_TREE));
  }
  return menuTreeMem;
}

export function saveMenuTree(list: MenuTreeNode[]) {
  menuTreeMem = ensureBuiltinMenuLayout(sanitizeMenuTree(list));
  writeJson(MENU_TREE_KEY, menuTreeMem);
}

export function resetMenusToDefault() {
  saveMenuTree(markBuiltin(cloneTree(DEFAULT_MENU_TREE)));
}

export function cloneOrgTree(nodes: OrgTreeNode[]): OrgTreeNode[] {
  return nodes.map((n) => ({
    ...n,
    children: n.children?.length ? cloneOrgTree(n.children) : undefined,
  }));
}

export function getOrgTree(): OrgTreeNode[] {
  if (!orgTreeMem) {
    const stored = readJson(ORG_TREE_KEY, cloneOrgTree(DEFAULT_ORG_TREE));
    const demoNames: Record<string, string> = {
      'org-gy': '重庆旅游云信息科技有限公司',
      'org-cq': '重庆数字文创产业发展有限公司',
      'org-wl': '西部文旅运营服务有限公司',
    };
    const next = stored.map((node) =>
      demoNames[node.key] ? { ...node, title: demoNames[node.key] } : node,
    );
    if (!next.some((node) => node.key === 'system-level')) {
      next.unshift({ key: 'system-level', title: '系统级账号', type: '组织' });
    }
    orgTreeMem = next;
    writeJson(ORG_TREE_KEY, orgTreeMem);
  }
  return orgTreeMem;
}

export function saveOrgTree(list: OrgTreeNode[]) {
  orgTreeMem = list;
  writeJson(ORG_TREE_KEY, list);
}

function findOrgCompanyKey(nodes: OrgTreeNode[], key: string, parent?: OrgTreeNode): string | undefined {
  for (const node of nodes) {
    if (node.key === key) return (parent || node).key;
    if (node.children?.length) {
      const found = findOrgCompanyKey(node.children, key, parent || node);
      if (found) return found;
    }
  }
  return undefined;
}

export function getOrgCompanyId(orgKey: string): string | undefined {
  return findOrgCompanyKey(getOrgTree(), orgKey);
}

export function isSuperAdmin(actor?: string | { username?: string; access?: string }) {
  const username = typeof actor === 'string' ? actor : actor?.username;
  const access = typeof actor === 'string' ? undefined : actor?.access;
  return username === 'admin' || access === 'admin';
}

export function getUsersForActor(
  actor?: string,
  access?: string,
  targetCompanyId?: string,
): SystemUser[] {
  const all = [...getUsers()];
  if (isSuperAdmin({ username: actor, access })) {
    return targetCompanyId ? all.filter((u) => u.companyId === targetCompanyId) : all;
  }
  const companyId = findUserByUsername(actor || '')?.companyId;
  if (!companyId) return all.filter((u) => u.username === actor);
  return all.filter((u) => u.companyId === companyId);
}

export function getOrgTreeForActor(actor?: string, access?: string): OrgTreeNode[] {
  const tree = cloneOrgTree(getOrgTree());
  if (isSuperAdmin({ username: actor, access })) return tree;
  const companyId = findUserByUsername(actor || '')?.companyId;
  return companyId ? tree.filter((node) => node.key === companyId) : [];
}

export function getOrgKeysForActor(actor?: string, access?: string): Set<string> {
  const keys = new Set<string>();
  const walk = (nodes: OrgTreeNode[]) => nodes.forEach((node) => {
    keys.add(node.key);
    if (node.children?.length) walk(node.children);
  });
  walk(getOrgTreeForActor(actor, access));
  return keys;
}

const LEGACY_PERSON_USERS: Record<string, { userId: string; username: string }> = {
  p1: { userId: 'u-demo', username: 'demo' },
  p2: { userId: 'u-ops', username: 'ops' },
  p3: { userId: 'u-wang', username: 'WangSiyi' },
  p4: { userId: 'u-college', username: 'college' },
  p5: { userId: 'u-jiang', username: 'JiangYajuan' },
};

export function getOrgPersons(): OrgPerson[] {
  if (!orgPersonMem) {
    orgPersonMem = readJson(ORG_PERSONS_KEY, DEFAULT_ORG_PERSONS.map((p) => ({ ...p }))).map((person) => ({
      ...person,
      ...(person.userId || !LEGACY_PERSON_USERS[person.id] ? {} : LEGACY_PERSON_USERS[person.id]),
    }));
    if (!orgPersonMem.some((person) => person.userId === 'u-admin')) {
      orgPersonMem = [{ ...DEFAULT_ORG_PERSONS[0] }, ...orgPersonMem];
    }
    writeJson(ORG_PERSONS_KEY, orgPersonMem);
  }
  return orgPersonMem;
}

export function saveOrgPersons(list: OrgPerson[]) {
  orgPersonMem = list;
  writeJson(ORG_PERSONS_KEY, list);
}

export function findOrgNode(
  nodes: OrgTreeNode[],
  key: string,
): { node: OrgTreeNode; parent: OrgTreeNode | null; siblings: OrgTreeNode[] } | null {
  for (const n of nodes) {
    if (n.key === key) return { node: n, parent: null, siblings: nodes };
    if (n.children?.length) {
      const hit = findOrgNode(n.children, key);
      if (hit) {
        if (!hit.parent) return { ...hit, parent: n, siblings: n.children || [] };
        return hit;
      }
    }
  }
  return null;
}

export function upsertOrgNode(input: {
  key?: string;
  parentKey?: string | null;
  title: string;
  type: OrgNodeType;
}): { success: boolean; errorMessage?: string; tree?: OrgTreeNode[] } {
  const tree = cloneOrgTree(getOrgTree());
  const title = input.title.trim();
  if (!title) return { success: false, errorMessage: '请输入名称' };

  if (input.key && findOrgNode(tree, input.key)) {
    const hit = findOrgNode(tree, input.key)!;
    hit.node.title = title;
    hit.node.type = input.type;
    saveOrgTree(tree);
    return { success: true, tree };
  }

  const key = input.key || `org-${Date.now()}`;
  if (findOrgNode(tree, key)) return { success: false, errorMessage: '节点 key 已存在' };
  const node: OrgTreeNode = { key, title, type: input.type };

  if (input.parentKey) {
    const parentHit = findOrgNode(tree, input.parentKey);
    if (!parentHit) return { success: false, errorMessage: '上级组织不存在' };
    parentHit.node.children = [...(parentHit.node.children || []), node];
  } else {
    tree.push(node);
  }
  saveOrgTree(tree);
  return { success: true, tree };
}

/** 删除前校验：有下属部门或本节点人员时不可删 */
export function checkOrgNodeDeletable(key: string): {
  canDelete: boolean;
  reason?: string;
} {
  const hit = findOrgNode(getOrgTree(), key);
  if (!hit) return { canDelete: false, reason: '节点不存在' };
  const hasChildren = !!hit.node.children?.length;
  const personCount = getOrgPersons().filter((p) => p.orgKey === key).length;
  if (hasChildren || personCount > 0) {
    if (hit.node.type === '组织') {
      return {
        canDelete: false,
        reason: '需先删除下属部门，且节点下不能有人员。',
      };
    }
    return { canDelete: false, reason: '该部门下仍有人员，无法删除。' };
  }
  return { canDelete: true };
}

export function deleteOrgNode(key: string): { success: boolean; errorMessage?: string; tree?: OrgTreeNode[] } {
  const check = checkOrgNodeDeletable(key);
  if (!check.canDelete) {
    return { success: false, errorMessage: check.reason || '无法删除' };
  }
  const tree = cloneOrgTree(getOrgTree());
  const hit = findOrgNode(tree, key);
  if (!hit) return { success: false, errorMessage: '节点不存在' };
  const idx = hit.siblings.findIndex((n) => n.key === key);
  if (idx < 0) return { success: false, errorMessage: '节点不存在' };
  hit.siblings.splice(idx, 1);
  if (hit.parent) {
    hit.parent.children = hit.siblings.length ? hit.siblings : undefined;
    saveOrgTree(tree);
  } else {
    saveOrgTree(hit.siblings);
  }
  return { success: true, tree: getOrgTree() };
}

export function filterOrgTree(nodes: OrgTreeNode[], keyword: string): OrgTreeNode[] {
  const q = keyword.trim();
  if (!q) return nodes;
  const walk = (list: OrgTreeNode[]): OrgTreeNode[] =>
    list
      .map((n) => {
        const children = n.children?.length ? walk(n.children) : undefined;
        const selfHit = n.title.includes(q);
        if (selfHit || children?.length) {
          return { ...n, children };
        }
        return null;
      })
      .filter(Boolean) as OrgTreeNode[];
  return walk(nodes);
}

/** 节点自身 + 全部下属 key（选中组织时汇总人员用） */
export function collectOrgSubtreeKeys(rootKey: string): string[] {
  const hit = findOrgNode(getOrgTree(), rootKey);
  if (!hit) return [];
  const keys: string[] = [];
  const walk = (n: OrgTreeNode) => {
    keys.push(n.key);
    n.children?.forEach(walk);
  };
  walk(hit.node);
  return keys;
}

export function upsertOrgPerson(input: {
  id?: string;
  orgKey: string;
  name: string;
  phone: string;
  role: string;
  status: '在职' | '离职';
}): { success: boolean; errorMessage?: string } {
  const name = input.name.trim();
  const phone = input.phone.trim();
  const role = input.role.trim();
  const orgKey = String(input.orgKey || '').trim();
  if (!name) return { success: false, errorMessage: '请输入姓名' };
  if (!orgKey) return { success: false, errorMessage: '请选择所属组织/部门' };
  if (!findOrgNode(getOrgTree(), orgKey)) {
    return { success: false, errorMessage: '所属组织/部门不存在' };
  }
  const list = getOrgPersons().map((p) => ({ ...p }));
  if (input.id) {
    const idx = list.findIndex((p) => p.id === input.id);
    if (idx < 0) return { success: false, errorMessage: '人员不存在' };
    list[idx] = {
      ...list[idx],
      orgKey,
      name,
      phone: phone || list[idx].phone,
      role: role || list[idx].role,
      status: input.status === '离职' ? '离职' : '在职',
    };
    saveOrgPersons(list);
    return { success: true };
  }
  const row: OrgPerson = {
    id: `p-${Date.now()}`,
    orgKey,
    name,
    phone: phone || '--',
    role: role || '--',
    status: input.status === '离职' ? '离职' : '在职',
  };
  saveOrgPersons([row, ...list]);
  return { success: true };
}

export function deleteOrgPerson(id: string): { success: boolean; errorMessage?: string } {
  const list = getOrgPersons();
  if (!list.some((p) => p.id === id)) return { success: false, errorMessage: '人员不存在' };
  saveOrgPersons(list.filter((p) => p.id !== id));
  return { success: true };
}

export function getAuditLogs(): AuditLog[] {
  if (!auditMem) {
    const stored = readJson<AuditLog[] | null>(AUDIT_KEY, null);
    if (stored && stored.length > 0) {
      auditMem = stored;
    } else {
      auditMem = buildSeedAuditLogs();
      writeJson(AUDIT_KEY, auditMem);
    }
  }
  return auditMem;
}

export function appendAudit(actor: string, action: string, detail?: string) {
  const logs = getAuditLogs();
  const row: AuditLog = {
    id: `log-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    at: localDateTime(),
    actor,
    action,
    detail,
  };
  const next = [row, ...logs].slice(0, 200);
  auditMem = next;
  writeJson(AUDIT_KEY, next);
  return row;
}

export function findUserByUsername(username: string) {
  return getUsers().find((u) => u.username === username);
}

export function getRoleById(roleId: RoleId) {
  return getRoles().find((r) => r.id === roleId) || DEFAULT_ROLES[0];
}

/** 当前用户角色可用的平台（数据权限） */
export function getCentersForUsername(username?: string): MarketingCenter[] {
  if (!username) return [];
  const user = findUserByUsername(username);
  if (!user) return [...ALL_CENTERS];
  const role = getRoleById(user.roleId);
  return migrateRoleCenters(role.centers);
}

export function isAdminUsername(username?: string) {
  if (!username) return false;
  const user = findUserByUsername(username);
  return user?.roleId === 'admin';
}

/** 兼容历史数据：记录的可能是账号也可能是姓名 */
function resolveUserRef(value: string) {
  const key = String(value || '').trim();
  if (!key) return undefined;
  return findUserByUsername(key) || getUsers().find((u) => u.name === key);
}

/** 创建人可选的审批人：创建人所属公司在组织架构内的在职成员（不允许自审时排除自己） */
export function getApproverOptionsForCreator(
  creatorUsername: string,
  targetCompanyId?: string,
): string[] {
  const user = resolveUserRef(creatorUsername);
  if (!user) return [];
  const companyId = targetCompanyId || user.companyId;
  const staff = getOrgPersons()
    .filter((p) => p.status !== '离职')
    .filter((p) => {
      const cid = getOrgCompanyId(p.orgKey);
      return companyId ? cid === companyId : !cid;
    })
    .map((p) => String(p.username || ''))
    .filter(Boolean);
  const allowed = new Set<string>();
  staff.forEach((uname) => {
    const u = findUserByUsername(uname);
    if (!u || u.status !== '启用') return;
    if (!user.allowSelfApprove && u.username === user.username) return;
    allowed.add(u.username);
  });
  // 组织架构尚未维护成员时，按公司账号兜底，避免下拉为空
  if (!allowed.size) {
    getUsers()
      .filter((u) => u.status === '启用' && (companyId ? u.companyId === companyId : !u.companyId))
      .forEach((u) => allowed.add(u.username));
  }
  return [...allowed];
}

export function validateActivityApprover(creatorUsername: string, approver: string) {
  const raw = String(approver || '').trim();
  if (!raw) return '请选择审批人';
  const user = resolveUserRef(creatorUsername);
  if (!user) return '创建人账号不存在，请重新登录';
  const target = resolveUserRef(raw);
  if (!target || target.status !== '启用') return '审批人不存在或账号已停用';
  const companyId = user.companyId;
  if (companyId ? target.companyId !== companyId : !!target.companyId) {
    return '审批人需与创建人属于同一组织';
  }
  if (!user.allowSelfApprove && target.username === user.username) {
    return '当前账号不允许自己审批';
  }
  return null;
}

export function findMenuNode(
  nodes: MenuTreeNode[],
  key: string,
): { node: MenuTreeNode; parent: MenuTreeNode | null; siblings: MenuTreeNode[] } | null {
  for (const n of nodes) {
    if (n.key === key) return { node: n, parent: null, siblings: nodes };
    if (n.children?.length) {
      const hit = findMenuNode(n.children, key);
      if (hit) {
        if (!hit.parent) return { ...hit, parent: n, siblings: n.children || [] };
        return hit;
      }
    }
  }
  return null;
}

export function flattenMenuTree(
  nodes: MenuTreeNode[],
  depth = 0,
): Array<MenuTreeNode & { depth: number }> {
  const out: Array<MenuTreeNode & { depth: number }> = [];
  const sorted = [...nodes].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  sorted.forEach((n) => {
    out.push({ ...n, depth });
    if (n.children?.length) out.push(...flattenMenuTree(n.children, depth + 1));
  });
  return out;
}

/** 管理页用：带 children 的树（已排序） */
export function getMenuTreeForAdmin(): MenuTreeNode[] {
  const sortWalk = (list: MenuTreeNode[]): MenuTreeNode[] =>
    [...list]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((n) => ({
        ...n,
        children: n.children?.length ? sortWalk(n.children) : undefined,
      }));
  return sortWalk(cloneTree(getMenuTree()));
}

/** 侧栏生效树：过滤隐藏 */
export function getEffectiveMenuTree(): MenuTreeNode[] {
  const walk = (list: MenuTreeNode[]): MenuTreeNode[] =>
    [...list]
      .filter((n) => !n.hideInMenu)
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((n) => ({
        ...n,
        children: n.children?.length ? walk(n.children) : undefined,
      }));
  return walk(cloneTree(getMenuTree()));
}

export function upsertMenuNode(input: {
  key?: string;
  parentKey?: string | null;
  name: string;
  path?: string;
  icon?: string;
  order?: number;
  hideInMenu?: boolean;
}): { success: boolean; errorMessage?: string; tree?: MenuTreeNode[] } {
  const tree = cloneTree(getMenuTree());
  const isEdit = !!input.key && !!findMenuNode(tree, input.key);

  if (isEdit && input.key) {
    const hit = findMenuNode(tree, input.key);
    if (!hit) return { success: false, errorMessage: '菜单不存在' };
    hit.node.name = input.name;
    if (!hit.node.builtin) {
      hit.node.path = input.path ?? hit.node.path;
    }
    if (input.icon !== undefined) hit.node.icon = input.icon || undefined;
    if (typeof input.order === 'number') hit.node.order = input.order;
    if (typeof input.hideInMenu === 'boolean') hit.node.hideInMenu = input.hideInMenu;
    saveMenuTree(tree);
    return { success: true, tree: getMenuTreeForAdmin() };
  }

  const key = input.key || `custom-${Date.now()}`;
  if (findMenuNode(tree, key)) return { success: false, errorMessage: '菜单 key 已存在' };
  const node: MenuTreeNode = {
    key,
    name: input.name,
    path: input.path || '',
    icon: input.icon || undefined,
    order: input.order ?? 99,
    hideInMenu: !!input.hideInMenu,
    builtin: false,
  };

  if (input.parentKey) {
    const parentHit = findMenuNode(tree, input.parentKey);
    if (!parentHit) return { success: false, errorMessage: '上级菜单不存在' };
    parentHit.node.children = [...(parentHit.node.children || []), node];
  } else {
    tree.push(node);
  }
  saveMenuTree(tree);
  return { success: true, tree: getMenuTreeForAdmin() };
}

export function deleteMenuNode(key: string): { success: boolean; errorMessage?: string; tree?: MenuTreeNode[] } {
  const tree = cloneTree(getMenuTree());
  const hit = findMenuNode(tree, key);
  if (!hit) return { success: false, errorMessage: '菜单不存在' };
  const idx = hit.siblings.findIndex((n) => n.key === key);
  if (idx < 0) return { success: false, errorMessage: '菜单不存在' };
  hit.siblings.splice(idx, 1);
  if (hit.parent) {
    hit.parent.children = hit.siblings.length ? hit.siblings : undefined;
  } else {
    saveMenuTree(hit.siblings);
    return { success: true, tree: getMenuTreeForAdmin() };
  }
  saveMenuTree(tree);
  return { success: true, tree: getMenuTreeForAdmin() };
}

/** ProLayout menuDataRender：按可编辑树改名/排序/显隐 */
export function applyMenuDataOverrides<
  T extends {
    path?: string;
    name?: string;
    children?: T[];
    hideInMenu?: boolean;
    icon?: any;
    locale?: string | false;
  },
>(menuData: T[]): T[] {
  const flat = flattenMenuTree(getMenuTree());
  const byPath = new Map<string, MenuTreeNode>();
  flat.forEach((n) => {
    if (n.path) byPath.set(n.path.replace(/\/$/, ''), n);
  });

  const walk = (list: T[]): T[] => {
    const mapped = list.map((item, idx) => {
      const path = (item.path || '').replace(/\/$/, '') || item.path;
      let meta: MenuTreeNode | undefined;
      if (path) {
        meta = byPath.get(path);
        if (!meta && path.endsWith('/list')) {
          meta = byPath.get(path.replace(/\/list$/, ''));
        }
      }
      const children = item.children ? walk(item.children) : undefined;
      const next = {
        ...item,
        children,
        name: meta?.name ?? item.name,
        hideInMenu: meta?.hideInMenu ? true : item.hideInMenu,
        locale: meta?.name ? false : item.locale,
        order: meta?.order ?? idx,
      } as T & { order?: number };
      return next;
    });
    return mapped
      .filter((m) => !m.hideInMenu)
      .sort((a: any, b: any) => (a.order ?? 0) - (b.order ?? 0));
  };

  const stripSelfDup = (list: T[], parent?: T): T[] =>
    list
      .filter((item) => {
        if (!parent) return true;
        const pPath = (parent.path || '').replace(/\/$/, '');
        const cPath = (item.path || '').replace(/\/$/, '');
        if (pPath && cPath && pPath === cPath) return false;
        if (parent.name && item.name && parent.name === item.name) return false;
        return true;
      })
      .map((item) => ({
        ...item,
        children: item.children ? stripSelfDup(item.children, item) : undefined,
      }));

  return stripSelfDup(walk(menuData));
}

export function pageSlice<T>(list: T[], current: any = 1, pageSize: any = 10) {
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

/** @deprecated 兼容旧调用名 */
export function getMenuOverrides() {
  return [];
}

/** @deprecated */
export function saveMenuOverrides(_list: unknown) {
  // no-op：已改为全树存储
}

/**
 * 组织目录一次性校准（修正浏览器里已存的数据）：
 * 1) 下线「人力资源部」，原部门人员并入研发部；
 * 2) 王思怡 → 王斯轶、蒋雅娟 → 姜亚娟，并归入重庆旅游云信息科技有限公司研发部。
 */
const ORG_FIX_KEY = 'dmp-system-org-fix-v1';

function dropOrgNode(nodes: OrgTreeNode[], key: string): OrgTreeNode[] {
  return nodes
    .filter((n) => n.key !== key)
    .map((n) => (n.children?.length ? { ...n, children: dropOrgNode(n.children, key) } : n));
}

function migrateOrgDirectory() {
  if (!canUseStorage() || localStorage.getItem(ORG_FIX_KEY)) return;
  try {
    const users = readJson<SystemUser[] | null>(USERS_KEY, null);
    if (users?.length) {
      writeJson(
        USERS_KEY,
        users.map((u) => {
          if (u.username === 'WangSiyi') {
            return { ...u, name: '王斯轶', companyId: 'org-gy', departmentId: 'dept-gy-rd' };
          }
          if (u.username === 'JiangYajuan') {
            return { ...u, name: '姜亚娟', companyId: 'org-gy', departmentId: 'dept-gy-rd' };
          }
          if (u.departmentId === 'dept-gy-hr') {
            return { ...u, departmentId: 'dept-gy-rd' };
          }
          return u;
        }),
      );
    }
    const tree = readJson<OrgTreeNode[] | null>(ORG_TREE_KEY, null);
    if (tree?.length) {
      writeJson(ORG_TREE_KEY, dropOrgNode(tree, 'dept-gy-hr'));
    }
    const persons = readJson<OrgPerson[] | null>(ORG_PERSONS_KEY, null);
    if (persons?.length) {
      writeJson(
        ORG_PERSONS_KEY,
        persons.map((p) => {
          const next: OrgPerson = { ...p };
          if (p.orgKey === 'dept-gy-hr') next.orgKey = 'dept-gy-rd';
          if (p.username === 'WangSiyi' || p.name === '王思怡' || p.name === '王市场') {
            next.orgKey = 'dept-gy-rd';
            next.name = '王斯轶';
          }
          if (p.username === 'JiangYajuan' || p.name === '蒋雅娟' || p.name === '钱营销') {
            next.orgKey = 'dept-gy-rd';
            next.name = '姜亚娟';
          }
          return next;
        }),
      );
    }
    usersMem = null;
    orgTreeMem = null;
    orgPersonMem = null;
    localStorage.setItem(ORG_FIX_KEY, '1');
  } catch {
    /* 迁移失败则回落默认数据 */
  }
}

migrateOrgDirectory();
