/**
 * 旅游云数字营销平台 · 菜单：首页 → 会员资产 → 数据打标 → 营销管理 → 业务配置 → 系统管理
 * （目标人群已下线，圈人能力并入营销画布选人节点）
 */
export default [
  {
    path: '/user',
    layout: false,
    routes: [
      {
        name: 'login',
        path: '/user/login',
        component: './user/login',
      },
    ],
  },
  {
    path: '/analytics',
    name: 'welcome',
    icon: 'home',
    access: 'canWelcome',
    hideChildrenInMenu: true,
    routes: [
      {
        path: '/analytics',
        component: './Welcome',
      },
      {
        path: '/analytics/sms-send-detail',
        name: 'sms-send-detail',
        component: './analytics/sms-send-detail',
        hideInMenu: true,
      },
    ],
  },
  /** 旧欢迎页路径兼容跳转 */
  { path: '/welcome', redirect: '/analytics' },
  {
    path: '/platform-members',
    name: 'platform-members',
    icon: 'team',
    access: 'canPlatformMembers',
    hideChildrenInMenu: true,
    routes: [
      {
        path: '/platform-members',
        component: './tag-center/customer',
      },
      {
        path: '/platform-members/view/:id',
        name: 'platform-member-view',
        component: './customer-asset/customer-list/view',
        hideInMenu: true,
      },
    ],
  },
  {
    path: '/help',
    name: 'help',
    component: './help',
    hideInMenu: true,
  },
  {
    path: '/tag-center',
    name: 'tag-center',
    icon: 'tags',
    access: 'canTagCenter',
    routes: [
      {
        path: '/tag-center',
        redirect: '/tag-center/list',
      },
      {
        path: '/tag-center/list',
        name: 'tag-center-list',
        component: './tag-center/list',
      },
      {
        path: '/tag-center/product',
        name: 'tag-center-product',
        component: './tag-center/product',
      },
      {
        path: '/tag-center/product/view/:id',
        name: 'tag-center-product-view',
        component: './tag-center/product/view',
        hideInMenu: true,
      },
      {
        path: '/tag-center/product/batch',
        name: 'tag-center-product-batch',
        component: './tag-center/product/batch',
        hideInMenu: true,
      },
      {
        path: '/tag-center/campaign',
        name: 'tag-center-campaign',
        component: './tag-center/campaign',
      },
      {
        path: '/tag-center/campaign/view/:id',
        name: 'tag-center-campaign-view',
        component: './tag-center/campaign/view',
        hideInMenu: true,
      },
      {
        path: '/tag-center/create',
        name: 'tag-create',
        component: './tag-center/create',
        hideInMenu: true,
      },
      {
        path: '/tag-center/edit/:group/:tag',
        name: 'tag-edit',
        component: './tag-center/create',
        hideInMenu: true,
      },
      {
        path: '/tag-center/detail/:group/:tag',
        name: 'tag-detail',
        component: './tag-center/detail',
        hideInMenu: true,
      },
      /** 旧「人员数据」入口兼容 */
      { path: '/tag-center/customer', redirect: '/platform-members' },
      { path: '/tag-center/customer/view/:id', redirect: '/platform-members/view/:id' },
      { path: '/tag-center/rules', redirect: '/tag-center/list', hideInMenu: true },
      { path: '/tag-center/rules/create', redirect: '/tag-center/list', hideInMenu: true },
      { path: '/tag-center/rules/edit/:id', redirect: '/tag-center/list', hideInMenu: true },
      { path: '/tag-center/tags', redirect: '/tag-center/list', hideInMenu: true },
    ],
  },
  /** 目标人群已下线：旧链接统一回会员标签 */
  { path: '/crowd', redirect: '/tag-center/list' },
  { path: '/crowd/create', redirect: '/tag-center/create' },
  { path: '/crowd/edit/:id', redirect: '/tag-center/list' },
  { path: '/crowd/detail/:id', redirect: '/tag-center/list' },
  {
    path: '/crowd-marketing',
    name: 'crowd-marketing',
    icon: 'notification',
    access: 'canMarketing',
    routes: [
      {
        path: '/crowd-marketing',
        redirect: '/crowd-marketing/activity',
      },
      {
        path: '/crowd-marketing/activity',
        name: 'marketing-activity',
        hideChildrenInMenu: true,
        routes: [
          {
            path: '/crowd-marketing/activity',
            component: './crowd-marketing/activity/list',
          },
          {
            path: '/crowd-marketing/activity/design/:id',
            name: 'activity-design',
            component: './crowd-marketing/activity/design',
            hideInMenu: true,
          },
          {
            path: '/crowd-marketing/activity/report/:id',
            name: 'activity-report',
            component: './crowd-marketing/activity/report',
            hideInMenu: true,
          },
        ],
      },
      {
        path: '/crowd-marketing/template',
        name: 'activity-template',
        hideChildrenInMenu: true,
        routes: [
          {
            path: '/crowd-marketing/template',
            redirect: '/crowd-marketing/template/local',
          },
          {
            path: '/crowd-marketing/template/local',
            component: './crowd-marketing/template/local',
          },
          {
            path: '/crowd-marketing/template/local/design/:id',
            name: 'template-design',
            component: './crowd-marketing/activity/design',
            hideInMenu: true,
          },
        ],
      },
      {
        path: '/crowd-marketing/template/cloud',
        redirect: '/crowd-marketing/template/local',
        hideInMenu: true,
      },
      {
        path: '/crowd-marketing/node-record',
        name: 'node-record',
        hideChildrenInMenu: true,
        routes: [
          {
            path: '/crowd-marketing/node-record',
            component: './crowd-marketing/node-record',
          },
          {
            path: '/crowd-marketing/node-record/result/:id',
            name: 'node-record-result',
            component: './crowd-marketing/activity/report',
            hideInMenu: true,
          },
        ],
      },
    ],
  },
  {
    path: '/business-config',
    name: 'business-config',
    icon: 'tool',
    access: 'canBusinessConfig',
    routes: [
      {
        path: '/business-config',
        redirect: '/business-config/sms-templates',
        hideInMenu: true,
      },
      {
        path: '/business-config/sms-templates',
        name: 'system-sms-templates',
        component: './system/sms-templates',
        access: 'canSystemSmsTemplates',
      },
      {
        path: '/business-config/subscribe-templates',
        name: 'subscribe-templates',
        component: './system/subscribe-templates',
        access: 'canBusinessConfig',
      },
      {
        path: '/business-config/points-config',
        name: 'system-points-config',
        component: './system/points-config',
        access: 'canSystemPointsConfig',
      },
    ],
  },
  {
    path: '/system/sms-templates',
    redirect: '/business-config/sms-templates',
    hideInMenu: true,
  },
  {
    path: '/system/points-config',
    redirect: '/business-config/points-config',
    hideInMenu: true,
  },
  {
    path: '/system',
    name: 'system',
    icon: 'setting',
    access: 'canSystem',
    routes: [
      {
        path: '/system',
        redirect: '/system/org',
        hideInMenu: true,
      },
      {
        path: '/system/org',
        name: 'org',
        component: './system/org',
        access: 'canSystemOrg',
      },
      {
        path: '/system/users',
        redirect: '/system/org',
        hideInMenu: true,
      },
      {
        path: '/system/roles',
        name: 'roles',
        component: './system/roles',
        access: 'canSystemRoles',
      },
      {
        path: '/system/menus',
        name: 'menus',
        component: './system/menus',
        access: 'canSystemMenus',
      },
      {
        path: '/system/audit',
        name: 'audit',
        component: './system/audit',
        access: 'canSystemAudit',
      },
    ],
  },
  /** 路由保留、菜单隐藏：企微/微盟等细节页仍可直达 */
  {
    path: '/customer-asset',
    name: 'customer-asset',
    icon: 'team',
    hideInMenu: true,
    routes: [
      {
        path: '/customer-asset',
        redirect: '/customer-asset/customer-list',
      },
      {
        path: '/customer-asset/customer-list',
        name: 'customer-list',
        hideChildrenInMenu: true,
        routes: [
          {
            path: '/customer-asset/customer-list',
            component: './customer-asset/customer-list',
          },
          {
            path: '/customer-asset/customer-list/view/:id',
            name: 'customer-view',
            component: './customer-asset/customer-list/view',
            hideInMenu: true,
          },
        ],
      },
      {
        path: '/customer-asset/tag',
        name: 'tag',
        routes: [
          {
            path: '/customer-asset/tag',
            redirect: '/customer-asset/tag/shop',
          },
          {
            path: '/customer-asset/tag/shop',
            name: 'shop-tag',
            component: './customer-asset/tag/shop',
          },
          {
            path: '/customer-asset/tag/activity',
            name: 'activity-tag',
            component: './customer-asset/tag/activity',
          },
          {
            path: '/customer-asset/tag/omnichannel',
            name: 'omnichannel-tag',
            component: './customer-asset/tag/omnichannel',
          },
          {
            path: '/customer-asset/tag/import',
            name: 'tagged-import',
            component: './customer-asset/tag/import',
          },
        ],
      },
      {
        path: '/customer-asset/product',
        name: 'product',
        routes: [
          {
            path: '/customer-asset/product',
            redirect: '/customer-asset/product/list',
          },
          {
            path: '/customer-asset/product/list',
            name: 'product-list',
            component: './customer-asset/product/list',
          },
          {
            path: '/customer-asset/product/tag',
            name: 'product-tag',
            component: './customer-asset/product/tag',
          },
          {
            path: '/customer-asset/product/tagging-task',
            name: 'product-tagging-task',
            component: './customer-asset/product/tagging-task',
          },
        ],
      },
    ],
  },
  // 旧路径兼容
  { path: '/customer-asset/crowd', redirect: '/tag-center/list' },
  { path: '/customer-asset/crowd/create', redirect: '/tag-center/create' },
  { path: '/customer-asset/crowd/custom', redirect: '/tag-center/list' },
  { path: '/customer-asset/crowd/edit/:id', redirect: '/tag-center/list' },
  {
    path: '/account',
    hideInMenu: true,
    routes: [
      {
        path: '/account',
        redirect: '/account/settings',
      },
      {
        path: '/account/settings',
        name: 'account-settings',
        component: './account/settings',
        hideInMenu: true,
      },
      {
        path: '/account/center',
        name: 'account-center',
        component: './account/center',
        hideInMenu: true,
      },
    ],
  },
  {
    path: '/',
    redirect: '/analytics',
  },
  {
    path: '*',
    layout: false,
    component: './exception/404',
  },
];
