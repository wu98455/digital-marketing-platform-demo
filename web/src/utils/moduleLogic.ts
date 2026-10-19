import type { ReactNode } from 'react';

/** 逻辑说明章节（三 Tab 内共用） */
export type LogicSection =
  | { title: string; type: 'text'; text: string }
  | { title: string; type: 'ol' | 'ul'; items: string[] }
  | { title: string; type: 'groups'; groups: { label: string; items: string[] }[] };

export type ModuleLogicDoc = {
  /** 弹窗标题用模块名 */
  title: string;
  /** 业务逻辑 Tab */
  business: LogicSection[];
  /** 前端逻辑 Tab */
  frontend: LogicSection[];
  /** 后端逻辑 Tab（含 Demo 实现 vs 正式职责区分） */
  backend: LogicSection[];
};

export const MODULE_LOGIC_TAB_LABELS = {
  business: '业务逻辑',
  frontend: '前端逻辑',
  backend: '后端逻辑',
} as const;

export type ModuleLogicTabKey = keyof typeof MODULE_LOGIC_TAB_LABELS;

/**
 * 页内「逻辑说明」注册表（供开发对照）。
 * 操作指引仍走 /help；此处按业务 / 前端 / 后端分 Tab。
 */
export const MODULE_LOGIC: Record<string, ModuleLogicDoc> = {
  analytics: {
    title: '首页',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '登录默认落地页与效果总览：按平台汇总会员与经营指标、活动入口状态、通道用量，并下钻到活动执行结果；不承担圈人或画布编排。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '会员总览：累计/新增会员；小程序类平台额外展示访问人数、销售金额、订单数。',
          '营销活动入口：按设计中/待审批/执行中/执行完成等状态汇总，进入活动列表对应状态。',
          '通道用量：短信发送可下钻发送明细；企微为推送次数示意。',
          '营销活动表与趋势图用于看近期触达效果与会员/访问走势；多触达活动可展开子行按触达名称查看。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: ['营销活动状态与执行结果', '平台会员累计/新增口径', '通道用量（短信/企微）'],
          },
          {
            label: '输出',
            items: ['跳转营销活动列表（按状态）', '跳转短信发送明细', '跳转活动执行结果'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互与展示',
        type: 'ul',
        items: [
          '顶部按账号可见平台筛选（可「全部」）；各区块可独立选时间范围。',
          '营销活动入口点击跳转活动列表对应状态。',
          '短信发送入口进入短信发送明细；企微通道为示意展示。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '概览接口 /api/analytics/overview（Demo 路由聚合活动状态、通道用量、趋势点）。',
          '短信明细来自本机 smsSendDetailStore / 演示数据。',
          '可见平台范围来自当前角色「平台」数据权限。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '正式环境应对接运营商回传的短信明细与真实经营指标口径（原说明要求）。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式概览接口字段、缓存与平台维度聚合规则待产品/数据确认。'],
      },
    ],
  },

  'platform-members': {
    title: '平台会员',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '全量会员主数据只读视图：按角色平台权限展示会员与命中标签，用于画像查看；不在本页圈人或手动打标。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '侧栏进入列表，按手机 / OneID / 标签 / 平台 / 地区等筛选（列表无「用户类型」列）。',
          '详情含基本信息及标签、营销事件、会员动态、平台身份、订单等 Tab；无邮箱；「首次注册时间」注明对应平台。',
          '标签只读，来自人群标签规则命中；不可在本页增删标签。',
          '手机号默认脱敏；明文查看受角色「查看脱敏数据」控制。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: ['人群标签规则命中结果', '角色平台数据权限', '营销活动执行产生的营销事件/动态'],
          },
          {
            label: '输出',
            items: ['会员详情只读画像（不写回标签库、不产生人群包）'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互与展示',
        type: 'ul',
        items: [
          '列表筛选：手机 / OneID / 标签 / 平台 / 姓名 / 性别 / 年龄 / 地区；列表列不含用户类型。',
          '详情：首次注册时间带平台备注 tip；不展示邮箱；多 Tab 只读；标签不可本页增删。',
          '手机号默认脱敏展示；是否可看明文由角色权限控制。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '列表 /api/customer-asset/customers（浏览器内 Demo Mock）。',
          '无标签实例时，按会员 id 种子规则演示只读命中标签。',
          '可见范围 = 当前角色勾选的平台。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按角色平台数据权限过滤会员；标签命中只读回写展示；不提供本页打标写接口。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式会员主数据源、标签命中物化方式与脱敏审计要求待确认。'],
      },
    ],
  },

  'tag-list': {
    title: '人群标签',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '人群标签库入口：管理用于圈人的规则标签（最近常用 / 总库 / 个人收藏）；是「打标 → 圈人 → 触达」链路的标签供给端。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '仅展示与当前用户「平台」数据权限有交集的标签（例：仅国企优品权限则看不到纯文旅惠标签）。',
          '打标落在平台侧身份：小程序→会员编码；乐和乐都等景区→平台手机号；总人数跨平台去重。',
          '本人创建：可详情、编辑、更新（重算）、删除；他人创建：仅详情、更新，不可编辑/删除。',
          '三 Tab 浏览；新建/编辑进入「标签信息 → 打标规则」。',
          '仅规则条件变更时强制重算；名称在可见范围内不可重复。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: ['打标规则六维条件配置（创建/编辑页）', '角色平台数据权限'],
          },
          {
            label: '输出',
            items: [
              '营销画布选人 / 打标规则',
              '营销画布「选人」可引用人群标签',
              '平台会员只读命中展示',
            ],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '列表与排序',
        type: 'ul',
        items: [
          '按用户 allowedCenters 过滤标签平台交集；操作列按创建人判断编辑/删除可见性。',
          '列表按更新时间倒序（最近在上）；无更新时间时用创建时间。',
          '「最近常用」先按最近使用过滤，再按更新时间排序。',
        ],
      },
      {
        title: '交互',
        type: 'ul',
        items: ['三 Tab 切换；本人可进编辑/删除，他人仅详情与更新（重算）。'],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '标签目录与规则持久化在浏览器 TagCatalog / Demo 路由（localStorage 种子）。',
          '平台过滤与创建人操作边界在列表前端按当前用户 centers / username 执行。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按角色平台权限过滤标签；按创建人鉴权编辑/删除；更新（重算）可对可见标签发起；规则变更触发重算任务。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['多人协作时「更新」是否需独立操作权限、正式重算任务队列待确认。'],
      },
    ],
  },

  'tag-product': {
    title: '商品数据',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '商品主数据列表：支持手工打商品标签，供画布圈人与订单/行为规则引用；不做人群规则计算。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '仅展示当前用户有平台数据权限的商品；无权限平台的商品不可见。',
          '同一平台下，无论谁打的标签，有该平台权限的用户均可查看、编辑、删除（不按打标人隔离）。',
          '每条标签记录最后打标人用户名；详情按时间轴记录打标/移除。',
          '列表筛选含入库日期、商品状态；子规格含编码、状态、入库时间。',
          '打标不经过「打标规则」六维页。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['商品主数据', '商品标签库定义'] },
          {
            label: '输出',
            items: ['打标规则/圈人中的商品相关条件引用'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '列表按用户平台权限过滤商品行；筛选项为入库日期、商品状态（无游玩/入住日期）。',
          '列表标签不展示打标人；详情标签旁展示最后打标人，并有「打标历史」时间轴。',
          '子规格列：子规格编码、子规格状态、子规格入库时间。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '商品列表 Demo API（含 stockInAt、子规格 code/status/stockInAt）；前端按 allowedCenters 过滤。',
          '打标结果与历史存本机 entityTagStore，同浏览器内跨用户演示共享。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按角色平台权限过滤商品主数据；贴标写入不按打标人隔离可见性（同平台共享可见）。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式商品主数据同步源与贴标写接口形态待确认。'],
      },
    ],
  },

  'tag-campaign': {
    title: '专题活动',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '专题主数据列表：打标只针对专题本身，不针对渠道；供画布圈人与专题活动维规则引用。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '仅展示当前用户有平台数据权限的专题；无权限平台不可见。',
          '同一平台下，无论谁打的标签，有该平台权限的用户均可查看、编辑、删除。',
          '每条标签记录最后打标人；详情按时间轴记录打标/移除。',
          '列表不展示渠道编码、渠道名称、状态；「推广类型」展示为「专题模式」；标签左侧为创建时间。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['专题活动主数据', '活动标签库定义'] },
          {
            label: '输出',
            items: ['打标规则「专题活动」维条件'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '列表列：专题名称、平台、专题模式、创建时间、标签；筛选含创建时间、专题模式。',
          '列表标签不展示打标人；详情标签旁展示最后打标人，并有「打标历史」时间轴。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '专题列表 Demo API（含 createdAt）；前端按 allowedCenters 过滤。',
          '打标结果与历史存本机 entityTagStore。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按角色平台权限过滤专题主数据；贴标写入同平台共享可见。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式专题活动数据源与贴标接口待确认。'],
      },
    ],
  },

  'marketing-activity': {
    title: '营销活动',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '活动生命周期管理：创建、审批、正式执行与状态流转；画布负责旅程编排，本页负责列表操作与入口。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '可见性与人群标签同理：仅展示与用户平台权限有交集的活动。',
          '本人创建：可编辑/删除（受状态约束）、正式执行/暂停/恢复、置顶等；他人创建：不可编辑/删除，可看执行结果；审批人仍可对指定活动通过/驳回。',
          '新建后进入画布；草稿/已驳回/已通过未执行可编辑；待审批与执行态不可改画布。',
          '列表列：执行时间在创建时间左侧；按执行时间倒序，无执行时间则按创建时间；置顶优先。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: [
              '人群标签 / 画布选人（标签或维度筛选）',
              '短信模板、积分配置上限',
              '角色菜单与执行权限、平台数据权限',
            ],
          },
          {
            label: '输出',
            items: [
              '活动设计画布',
              '执行结果报告',
              '首页活动入口计数与营销活动表',
              '平台会员营销事件',
            ],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '列表与操作',
        type: 'ul',
        items: [
          '按 centers ∩ allowedCenters 过滤；sortByExecutedThenCreated。',
          '编辑/删除/正式执行类操作需创建人；审批操作按审批人；执行结果对可见活动开放。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '活动含 centers；列表 Mock 按执行时间/创建时间排序。',
          '平台与创建人边界由前端结合 currentUser / allowedCenters 执行。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按平台权限过滤活动；按创建人鉴权编辑/删除/执行；审批人鉴权通过/驳回；状态机与执行结果落库。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式审批流、执行调度与失败补偿机制待确认。'],
      },
    ],
  },

  'marketing-template': {
    title: '营销活动模板',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '可复用的画布模板库：保存旅程结构便于快速创建活动；执行与审批仍走正式活动。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '按用户平台权限过滤可见模板；本人可编辑/删除，他人可复制。',
          '列表含更新时间（在创建时间左侧）；按更新时间倒序，无更新时间用创建时间。',
          '进入「模板设计」编辑画布；活动侧可「保存为模板」；模板不走审批/正式执行。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['活动画布结构（另存为模板）', '角色平台权限'] },
          { label: '输出', items: ['基于模板创建/回填营销活动画布'] },
        ],
      },
    ],
    frontend: [
      {
        title: '列表',
        type: 'ul',
        items: [
          '展示更新时间、创建时间；sortByUpdatedDesc；按平台交集过滤。',
          '非创建人隐藏编辑/删除，保留复制。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: ['模板含 updatedAt / centers；存于 Demo 营销 Mock / localStorage。'],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['模板结构持久化、平台过滤与创建人写权限；模板不进入审批/执行流。'],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['模板版本管理与共享范围待确认。'],
      },
    ],
  },

  'node-record': {
    title: '活动执行记录',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '近一段时间内活动正式执行轨迹的入口列表，用于回看执行结果；不负责编排画布。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '列表展示近 1 个月执行记录；按开始时间倒序（最近开始在上）。',
          '进入结果页查看监测与明细（复用执行结果页）；只读，不改活动配置。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['营销活动正式执行产生的报告'] },
          { label: '输出', items: ['跳转执行结果（监测指标与成员明细）'] },
        ],
      },
    ],
    frontend: [
      {
        title: '列表',
        type: 'ul',
        items: [
          '按开始时间倒序展示；点击进入结果页（复用执行结果页）。',
          '本页只读，无配置修改操作。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '执行记录由 Demo 营销数据生成；接口默认按 startAt 倒序。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['按时间范围查询正式执行记录并关联报告；默认按开始时间倒序。'],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式执行记录保留周期与归档策略待确认。'],
      },
    ],
  },

  'sms-templates': {
    title: '短信模板',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '营销短信模板与签名：模板走电信机审；通过后可供画布「发短信」选用，并支持测试发送。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '模板状态：草稿 / 审核中 / 已通过 / 审核失败（提交审核调用电信接口自动审内容，无人工审批人、不支持撤回）。',
          '仅「已通过」模板可在列表点「测试」打开测试手机号弹窗试发。',
          '签名仍可走人工审批流；模板列表无「待我审批」筛选、无审批人列。',
          '画布短信节点仅可选已通过模板。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['已通过签名', '电信机审接口（正式）'] },
          {
            label: '输出',
            items: ['营销画布发短信节点', '首页/明细侧短信用量示意'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互与展示',
        type: 'ul',
        items: [
          '模板列：名称/状态/类型/签名/正文摘要/更新时间/操作；调整列宽；去审批人列。',
          '新建表单无测试手机号；列表「测试」弹窗承载试发。',
          '提交审核后状态为审核中；Demo 约 2.5s 后自动变已通过；种子含一条审核失败。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          'smsTemplateStore：模板提交写入审核中并 scheduleTelecomAutoReview。',
          '旧「待审批/已驳回」读入时迁移为「审核中/审核失败」。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['对接电信机审与回调；测试发送对接通道；画布仅可选已通过模板。'],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式机审回调字段、失败码与重提策略待确认。'],
      },
    ],
  },

  'system-users': {
    title: '用户管理',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '后台账号与审批人配置：决定谁能登录、挂哪些角色、谁可作为活动审批人。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '新建/编辑用户：账号、角色、审批人、启用停用。',
          '演示账号与本地用户表可互通登录。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['角色权限定义'] },
          {
            label: '输出',
            items: ['登录身份与菜单/数据权限', '营销活动审批人候选'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['新建/编辑用户表单：账号、角色、审批人、启用停用。'],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          'systemAdminStore 用户表（localStorage）。',
          '演示账号与本地用户表可互通登录。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['账号持久化、角色绑定、启用停用与审批人标记；支撑登录鉴权。'],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式账号体系（SSO/本地）与密码策略待确认。'],
      },
    ],
  },

  'system-roles': {
    title: '角色权限',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '授权中枢：菜单权限、操作权限与平台数据权限，决定各页可见范围与能否看脱敏明文。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '配置菜单树勾选、操作权限、平台多选。',
          '平台权限影响首页/会员/打标等列表可见数据，无顶栏切平台。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['菜单管理中的菜单树'] },
          {
            label: '输出',
            items: ['用户绑定角色后的访问控制', '平台会员/首页等数据范围'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '配置菜单树勾选、操作权限、平台多选。',
          '无顶栏切平台；可见数据随角色平台权限变化。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: ['systemAdminStore 角色表与菜单树。'],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '角色菜单/操作/平台数据权限持久化与鉴权；影响列表数据范围与脱敏明文查看。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式权限模型是否与 Demo 菜单树一一对应待确认。'],
      },
    ],
  },

  'points-config': {
    title: '积分配置',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '约束营销画布「加积分」节点可填写的积分数量上限（并展示兑换口径说明）。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '配置单次加积分上限并保存。',
          '画布加积分节点校验不超过该上限；仅文旅惠等具备积分能力的场景使用。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['运营设定的积分上限与兑换口径'] },
          { label: '输出', items: ['营销画布加积分节点校验'] },
        ],
      },
    ],
    frontend: [
      {
        title: '交互与校验',
        type: 'ul',
        items: [
          '配置单次加积分上限并保存。',
          '画布加积分节点前端校验不超过该上限。',
          '展示兑换口径说明。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: ['pointsConfigStore（本机持久化）。'],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['积分上限配置持久化；执行加积分时服务端再次校验上限。'],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式积分账户体系与兑换口径权威来源待确认。'],
      },
    ],
  },

  'system-menus': {
    title: '菜单管理',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '侧栏菜单树维护：增删改菜单项与路径，供角色勾选授权；影响导航结构。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '树形维护菜单名称、路径、显隐等。',
          '变更后角色权限树与侧栏展示需对应更新。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['产品信息架构（路由约定）'] },
          { label: '输出', items: ['角色权限菜单勾选', '侧栏导航'] },
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '树形维护菜单名称、路径、显隐等。',
          '变更后侧栏与角色权限树展示对应更新（Demo 本地生效）。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: ['systemAdminStore 菜单树（含平台会员等迁移项）；Demo 本地生效。'],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['菜单树持久化；角色授权与导航读取一致。'],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式环境菜单是否允许运营动态增删待确认。'],
      },
    ],
  },

  'system-audit': {
    title: '操作日志',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '关键操作审计只读列表：追溯谁在何时做了何种配置/业务操作（Demo 示意）。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: ['按条件筛选查看操作记录；不在本页改业务数据。'],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: ['各模块写操作产生的审计事件（演示级）'],
          },
          { label: '输出', items: ['只读追溯，无下游写回'] },
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['按条件筛选查看操作记录；本页只读，无改数操作。'],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: ['Demo 审计日志 Mock / 本地写入的操作记录。'],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['关键写操作落审计日志；提供只读查询。'],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式审计事件清单、保留周期与导出要求待确认。'],
      },
    ],
  },

  'tag-create': {
    title: '标签创建/编辑',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '人群标签定义三步：标签信息 → 打标规则 → 提交计算后的人数与明细预览。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '步骤一：名称、分类、平台、描述；名称重名校验；平台可多选，下拉可勾选「全部」。',
          '打标落点（避免只打 OneID 分不清平台）：小程序平台（长寿工惠/山城工惠/国企优品/文旅惠）打在「平台 + 会员编码」；乐和乐都/阿依河/金刀峡/乌江画廊景区打在「平台 + 手机号」。',
          '同一人跨多平台命中时，标签总人数去重，不按平台人数简单相加。',
          '步骤二：六维打标规则；提交计算写入规则并进入步骤三。',
          '步骤三：主视觉展示异步预估人数；Tab「条件明细」白话说明；「预览 SQL」给技术看。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: ['商品/订单/行为等 Demo 主数据口径', '标签分类库', '角色平台权限'],
          },
          {
            label: '输出',
            items: ['人群标签列表', '营销画布选人引用', '平台会员只读命中'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '表单与交互',
        type: 'ul',
        items: [
          '平台多选 + 下拉内「全部」勾选（全选/取消全选有权限平台）。',
          '三步向导；第三步人数异步演示。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '写入 TagCatalog / 标签规则 Demo 存储并 startCalc；规则带 centers。',
          '第三步人数为前端异步演示，非正式查询引擎。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按平台落打标键（会员编码或手机号）；跨平台去重汇总人数。',
          '异步圈人任务队列与进度回写。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式异步任务 SLA、失败重试与人数口径待确认。'],
      },
    ],
  },

  'activity-design': {
    title: '营销活动设计',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '旅程画布：编排目标人群（选人）→ 处理（去重/拆分/抽取/集合运算）→ 触达 → 等待/判断 → 结束；模板模式仅保存结构不执行。已下线「链路」节点，多触达分桶改由触达名称/触达 ID 承担。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '拖拽/连线配置节点；同一锚点可连接多个下游锚点（一对多）。按住空格拖动画布；空白处框选节点，Delete 删除选中项。',
          '编辑态画布实时保存（节点坐标、配置、连线及出/入锚点）；关闭后再打开保持离开时的样子：节点与位置不变，有几条连线就还几条（含零条，不会因空连线自动串线）。只读状态（待审批/进行中/已暂停/已结束）不写入。',
          '「自动排版」只整理节点位置，使折线更工整；不改变用户已选的出/入锚点（例如从 1 个锚点连出 4 条，排版后仍是同一锚点出边）。',
          '每个触达节点可填「触达名称」；填写后系统生成「触达 ID」= 活动ID + R + 短后缀（例 ACT202603R0A3F1B，后缀由节点稳定派生）；未填名称则不生成。同名名称靠不同触达 ID 区分。',
          '画布存在多个触达节点时，触达名称必填；测试执行与提交审批均校验。',
          '走底座的通道（发短信 / 发券 / 加积分）：下发请求传 batch_biz_id（Demo 占位字段名，底座未建）= 触达 ID 或活动 ID；底座按同字段回写触达完成人群。',
          '企微发消息（二期）：不经底座，单独接企微中台/官方接口；触达名称仍可用于执行结果分桶。',
          '发短信可配置「发送次数」：按底座回执 send_status 失败可重试、成功则停；最多按配置次数。【约束】回执最少约 5 分钟一次、单次最多 200 条。',
          '测试执行：校验配置并干跑预估人数，不改状态、不真实下发。',
          '正式执行入口主要在列表；本页只读态取决于活动状态。',
          '开始节点「周期性」：配置每日固定执行时刻（09:00–21:00），非时间段范围。',
          '选人仅「人群标签 / 按维度筛选人」，须多选平台（目标人群独立菜单已下线）。',
          '短信依赖已通过短信模板；加积分受积分配置上限约束。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: [
              '人群标签',
              '短信模板',
              '积分配置',
              '已结束活动（去重排除）',
              '账号平台权限',
              '底座下发/回执（短信/发券/加积分）',
              '企微中台接口',
            ],
          },
          {
            label: '输出',
            items: ['活动列表状态流转', '执行结果（按触达分桶）', '另存为营销活动模板', 'batch_biz_id（底座）'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '画布交互',
        type: 'ul',
        items: [
          '工具箱无「链路」；触达配置仅展示「触达名称」（问号 tip），不展示触达 ID 表单控件；ID 写入 meta 供同名区分与底座映射。',
          '编辑态：nodes/edges 变更后约 400ms 防抖 PUT …/design；含 x/y 与 sourceSide/targetSide。',
          '加载：若接口返回的 edges 为数组（含 []）则原样还原；仅从未保存过（edges 缺省）时才用 buildDefaultEdges / 种子默认边。',
          '自动排版：autoLayoutByEdges 只改节点坐标，边的锚点字段原样保留。',
          '发短信「发送次数」、加积分平台说明等用户提示放在标题旁问号；batch_biz_id 等对接备注仅写在逻辑说明。',
          '交互：按住空格拖动画布；鼠标在空白处拖拽框选节点；Delete/Backspace 删除选中节点或连线（开始节点不可删）；多选后可整体拖动。',
          '连线：同一 source/target 锚点可出/入多条边；「是否购买」仍最多两条出边（已购买/未购买）。',
          '多触达：validateMultiReachNames 在测试执行与提交审批拦截。',
          '触达身份：applyReachIdentity 写 reachName/reachId/baseBatchKey（→ 底座 batch_biz_id；企微不传底座）。',
          '本页只读态随活动状态变化；正式执行入口主要在列表。',
          '周期性：TimePicker 单点时刻写入 meta.periodExecAt。',
          '选人 tag/rule：平台多选写入 meta.audienceCenters；保存时必填。',
          '节点配置弹窗标题旁挂逻辑说明（选人/各触达/等待/判断/处理/开始结束等）。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          'PUT /activities/:id/design、PUT /templates/local/:id/design 写入 nodes/edges；并持久化到 localStorage（dm_activity_canvas_v1 / dm_template_canvas_v1），刷新后 hydrate。',
          '活动/模板画布 JSON 存于 Demo 营销 Mock；节日关怀等种子已带触达名称/ID，无链路节点。',
          '选人池来自人群标签并集或维度规则；平台多选展示用。',
          '短信重试次数写入 meta.smsMaxSend；底座字段约定见 canvasReach（batch_biz_id / send_status / fail_code 占位）。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '画布实时/自动持久化（节点坐标与连线锚点）；测试执行仅预估；正式执行校验模板/积分/多触达名称。',
          '短信/发券/加积分：调底座并传 batch_biz_id；短信按 send_status+fail_code 重试至 smsMaxSend。',
          '企微：调企微中台接口，不传 batch_biz_id。',
          '周期触发按 periodExecAt；选人按 audienceCenters 与标签/维度圈人。',
        ],
      },
      {
        title: 'Demo 占位备注（底座未建）',
        type: 'ul',
        items: [
          'batch_biz_id：批次业务键（触达 ID 或活动 ID）；底座落地后可改正式字段名，语义不变。',
          '回执 send_status：SUCCESS | FAIL | PENDING；fail_code 占位如 E_TIMEOUT/E_REJECT/E_RATE_LIMIT/E_USER_INVALID/E_UNKNOWN（见 BASE_RECEIPT_FAIL_CODES）。',
          '【约束】回执 ≥5 分钟/次、≤200 条/次。正式节点执行引擎细节仍可迭代。',
        ],
      },
    ],
  },

  'activity-report': {
    title: '执行结果',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '正式执行后的监测与明细：按活动汇总，并按触达名称/触达 ID 分 Tab 查看；下钻成员明细含平台。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '有多个已命名触达时展示「全部触达」+ 各触达 Tab；指标与明细随 Tab 过滤。',
          '明细含平台列，查询区可按平台筛选；另可筛触发状态/渠道/访问/参与/下单等。',
          '手机号脱敏规则与全站一致。',
          '从活动列表或执行记录进入；只读。',
          '指标口径对齐打标规则中的访问/参与/下单定义（演示级）。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          {
            label: '输入',
            items: ['画布正式执行产生的触达与行为结果', '触达 ID / 活动 ID 批次回写'],
          },
          {
            label: '输出',
            items: ['首页营销活动效果（多触达子行）', '平台会员营销事件/动态回写示意', '二次打标'],
          },
        ],
      },
    ],
    frontend: [
      {
        title: '交互与展示',
        type: 'ul',
        items: [
          'reachBuckets 驱动 Tab：Tab 文案只显示触达名称（同名加 ·序号）；悬停 Tooltip 展示触达名称 + 触达ID，不在 Tab 上裸露 ID。',
          '明细「触达名称」列悬停可看触达ID；不单独出「触达ID」列；导出 CSV 仍可带 ID 供排查。',
          '平台列 + centerSearch；触发状态/渠道/访问/参与/下单筛选。',
          '页面只读；从活动列表或执行记录进入。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          '报告接口返回 summary / nodes / reachBuckets；分桶 key 为 reachId，展示用 reachName。',
          '成员明细前端按汇总人数生成演示行并带平台、触达名称/ID。',
          '指标口径对齐打标规则中的访问/参与/下单定义（演示级）。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按活动/触达 ID 聚合监测指标与成员明细；列表对用户展示触达名称，ID 仅作唯一键。',
          '平台字段来自选人或会员主数据。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: ['正式指标口径与回写会员事件的权威定义待确认。'],
      },
    ],
  },

  'canvas-node-start': {
    title: '画布节点 · 开始',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '旅程入口：定义即时或周期性触发；下游连选人等节点。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '即时执行：审批通过后正式执行即跑。',
          '周期性：每日固定时刻（09:00–21:00）调度，非时间段。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['配置触发方式与周期时刻；节点卡片展示摘要。'],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['按 periodExecAt 调度正式跑批。【待确认】时区与补跑策略。'],
      },
    ],
  },

  'canvas-node-end': {
    title: '画布节点 · 结束',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '旅程终点：无业务配置；从开始须可达本节点。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: ['测试执行校验：缺少结束或无法到达则报错。'],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['无配置表单；可从多条上游汇入。'],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['标记分支完成；无下发动作。'],
      },
    ],
  },

  'canvas-node-pick': {
    title: '画布节点 · 选人',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '圈定进入旅程的人群：人群标签或按维度筛选人；标签带平台属性，按平台看人数。工具栏分类名为「目标人群」。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '节点名称（audienceNodeName）必填。',
          '同一画布内选人节点名称不可重复。',
          '选「人群标签」时自动用所选标签名填充节点名称（可改）。',
          '仅 tag / rule 两种来源。',
          '人群标签：平台筛选默认「全部」；选单平台后列表只展示含该平台的标签，人数改为该平台人数。',
          '多标签关系：且=交集、或=并集（默认或）。',
          '打标口径同标签创建：小程序落会员编码，景区等落平台手机号。',
        ],
      },
      {
        title: '与其他模块关系',
        type: 'groups',
        groups: [
          { label: '输入', items: ['人群标签库（含 centers）', '维度条件口径', '账号平台权限'] },
          { label: '输出', items: ['进入下游处理/触达的人群集合'] },
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '配置顶部「节点名称」；卡片在「选人」标题下展示该名称；选标签时回填名称（可改）。',
          '标题旁问号仅说明：多标签且/或、平台切换后人数口径（其余规则见本逻辑说明）。',
          '标签模式：平台 → 搜索 → 全部/最近常用/个人收藏 + 且/或。',
          '维度模式：条件编辑器 + 平台多选。',
        ],
      },
    ],
    backend: [
      {
        title: '当前 Demo 实现',
        type: 'ul',
        items: [
          'meta：audienceNodeName、tagLogic、tagPlatformFilter、audienceCenters。',
          '标签人数按平台演示拆分（countByCenter）。',
        ],
      },
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '按标签且/或与平台过滤圈人；返回各平台人数与去重总数。',
        ],
      },
    ],
  },

  'canvas-node-sms': {
    title: '画布节点 · 发短信',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '短信触达：选通道与已通过模板，配置触达身份与最大发送次数，经底座下发并按回执重试。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '触达名称：单触达选填；多触达必填；填则生成触达 ID（活动ID+R+短后缀）。',
          '经底座下发：请求字段 batch_biz_id（Demo 占位）= 触达 ID 或活动 ID；底座按同字段回写完成人群。',
          '发送次数：回执 send_status=FAIL 且 fail_code 可重试则再发，SUCCESS 则停，不超过配置上限。',
          '【约束】底座最少约 5 分钟回执一次，单次最多 200 条。',
          '模板须来自系统管理已通过短信模板；节点内短信内容只读，不可改已审模板正文。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '触达名称（问号 tip）+ 短信类型、模板、发送次数（问号 tip，默认 2）；不渲染触达 ID 输入框。',
          '短信内容：只读 TextArea，随所选已通过模板展示；问号 tip 说明须回短信模板审批改文案。',
          'meta 静默写入：reachName、reachId、baseBatchKey（→ batch_biz_id）、smsMaxSend、smsContent（来自模板）。',
        ],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: [
          '调底座短信接口传 batch_biz_id；分页拉回执，按 send_status / fail_code 重试至 smsMaxSend。',
          'reachId = 活动ID + R + 短后缀；允许同名触达名称。',
          '下发内容以已通过模板为准，画布不得改写正文。',
        ],
      },
      {
        title: 'Demo 占位备注（底座未建）',
        type: 'ul',
        items: [
          '字段与失败码见 canvasReach：BASE_BATCH_BIZ_ID_FIELD、BASE_RECEIPT_*、BASE_RECEIPT_FAIL_CODES。',
          '底座落地后可改正式字段名，语义不变；勿把占位字段名直接写在页面文案。',
        ],
      },
    ],
  },

  'canvas-node-wecom': {
    title: '画布节点 · 企微发消息（二期）',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '企业微信消息触达（二期能力）；与短信/发券同属触达方式（可填触达名称分桶），下发通道单独接企微，不经底座 batch_biz_id。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '工具箱与节点展示名为「企微发消息（二期）」；兼容旧画布节点名「企微发消息」。',
          '触达名称规则同其他触达；多触达时必填（仅用于结果分桶，不写底座批次键）。',
          '正式范围【建议】：内部成员 + 外部联系人；文字、文字+链接（接口营销自建，非供应商旧接口）。',
          'Demo 配置仍为示意，不接真实企微。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '工具箱节点名带「（二期）」；配置弹窗、校验用 isWecomNode 兼容新旧名。',
          '触达名称 + 发送对象、消息类型与内容；节点旁逻辑说明 + 问号 tip。',
          'Demo 不接真实企微。',
        ],
      },
    ],
    backend: [
      {
        title: '本 Demo 实现',
        type: 'ul',
        items: [
          '画布仅保存节点配置；报告侧企微通道为示意。',
          '不向底座传 batch_biz_id；reachId 仅 meta 唯一标记。',
        ],
      },
      {
        title: '正式后端职责（二期）',
        type: 'ul',
        items: [
          '营销自建企微发送与回执：内部成员 / 外部联系人；文字、文字+链接。',
          '会员身份映射为 userid / external_userid 后下发。',
        ],
      },
      {
        title: '待确认',
        type: 'ul',
        items: [
          '文字+链接形态（文内 URL vs link 卡片字段）。【待确认】',
          '目标是否仅跟上游选人、不做节点内手动选人。【待确认】',
        ],
      },
    ],
  },

  'canvas-node-coupon': {
    title: '画布节点 · 发券/优惠券',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '小程序发券 / 发优惠券：经底座发券；请求传 batch_biz_id，回写按同字段对齐完成人群。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '触达名称/触达 ID 规则同发短信；多触达必填名称。',
          'batch_biz_id（Demo 占位）= 触达 ID 或活动 ID；底座回写对齐营销工具。',
          '须选择优惠券及发放数量等。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['触达名称（无 ID 表单）+ 选券与数量；meta 静默写 reachId/baseBatchKey。'],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['调发券底座并传 batch_biz_id；回写对齐营销工具。'],
      },
      {
        title: 'Demo 占位备注（底座未建）',
        type: 'ul',
        items: ['字段约定同发短信，见 canvasReach；勿在页面展示占位字段名。'],
      },
    ],
  },

  'canvas-node-points': {
    title: '画布节点 · 加积分',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '向人群赠送积分；经底座下发并传 batch_biz_id（与发短信/发券同一批次对齐口径）；数量受积分配置上限约束。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '触达名称规则同其他触达；多触达必填。',
          '走底座：batch_biz_id = 触达 ID 或活动 ID；底座回写完成人群按该字段对齐。',
          '仅文旅惠等具备积分能力的平台场景；数量 ≤ 积分配置上限。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '触达名称（无 ID 表单）+ 积分数；「仅文旅惠有积分」放在积分数量旁问号 tip。',
          '底座字段说明仅逻辑说明，不写在页面正文。',
        ],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['调底座/积分接口并传 batch_biz_id；服务端再校验积分上限。'],
      },
      {
        title: 'Demo 占位备注（底座未建）',
        type: 'ul',
        items: ['字段约定同发短信，见 canvasReach；勿在页面展示占位字段名。'],
      },
    ],
  },

  'canvas-node-wait': {
    title: '画布节点 · 等待',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '延时节点：按天/小时等待后再进入下游（常与是否购买搭配）。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: ['等待期内产生的购买，在「是否购买」到达时计入已购买。'],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['配置 waitAmount / waitUnit。'],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['调度延时任务。【待确认】精确到分钟与暂停策略。'],
      },
    ],
  },

  'canvas-node-judge': {
    title: '画布节点 · 是否购买',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '判断节点：到达时判定是否已购买，分「已购买 / 未购买」两出边。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '最多两条出边且建议标注已购买/未购买。',
          '上游建议有等待，以覆盖等待期内下单。',
          '可配任意订单或指定类目。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['出边自动打分支标签；连线时限制最多两条。'],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['按订单事实判定分流。'],
      },
    ],
  },

  'canvas-node-visit': {
    title: '画布节点 · 是否访问',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '行为判定：是否访问（如短信链接点击）；不分支时直连下游。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: ['口径对齐打标「访问」；本节点可不产生已访问/未访问双出边。'],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['配置访问判定相关 meta；卡片展示摘要。'],
      },
    ],
    backend: [
      {
        title: '待确认',
        type: 'ul',
        items: ['正式访问事件来源与归因窗口。'],
      },
    ],
  },

  'canvas-node-dedupe': {
    title: '画布节点 · 去重',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '多路上游进入后按优先级排重并分流：各路输出互不重复（依据手机号、OneID）。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '至少 2 路上游；拖动行调整优先级（1 最高）。',
          '第 1 路为基准全量保留；第 2 路排除第 1 路中重复人；第 3 路排除第 1、2 路中重复人，以此类推。',
          '排除依据：手机号、人员 OneID。',
          '输出显示名称可改；确定后在画布生成对应分支出口节点；连线上不显示名称。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '表格：优先级 / 输入节点类型 / 输入节点名称 / 输出显示名称；整行可拖。',
          '底部「当前结果」随优先级实时刷新（如「B：排除「A」中重复人」）。',
          '标题旁问号仅提示连线与拖拽操作；排重差集规则写在本逻辑说明业务规则。',
          'meta.dedupePriorityJson。',
        ],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['按优先级与手机号/OneID 对多路上游做差集分流。'],
      },
    ],
  },

  'canvas-node-split': {
    title: '画布节点 · 拆分',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '将上游人群按占比拆成多路，各组合计须为 100%。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '至少 2 个拆分组；可增删（最少 2、最多 10）。',
          '占比合计必须等于 100%。',
          '确定后按拆分组名称生成分支出边。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '表格：编号 / 拆分组名称 / 占比% / 操作；底部合计与超限提示。',
          'meta.splitGroupsJson。',
        ],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['按配置占比随机或稳定抽样拆分上游人群。【待确认】'],
      },
    ],
  },

  'canvas-node-sample': {
    title: '画布节点 · 随机抽取',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '从上游人群按人数或比例随机抽样进入下游。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: ['sampleMode：count / ratio；可选随机种子。'],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: ['配置人数或比例；卡片展示抽取摘要。'],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['可复现抽样（种子）与人数上限。【待确认】'],
      },
    ],
  },

  'canvas-node-setop': {
    title: '画布节点 · 集合运算',
    business: [
      {
        title: '页面定位',
        type: 'text',
        text: '排除 / 合并 / 交集：合并与交集仍靠多路选人连线；排除改为用户配置「从谁排除谁」，最多 2 个选人入边。',
      },
      {
        title: '业务规则',
        type: 'ol',
        items: [
          '排除：从 A 排除 B（差集）；最多连入 2 个选人；结果 = 左侧人群去掉右侧人群中的人。',
          '合并：并集；交集：交集；来源由入边写入 setOpSourceIds。',
        ],
      },
    ],
    frontend: [
      {
        title: '交互',
        type: 'ul',
        items: [
          '排除：UI「从 [选人A] 排除 [选人B]」+ 交换；说明进标题旁问号备注。',
          '合并/交集：连线驱动来源列表；卡片展示集合摘要。',
        ],
      },
    ],
    backend: [
      {
        title: '正式后端职责',
        type: 'ul',
        items: ['对上游人群集合做集合运算后输出。'],
      },
    ],
  },
};

export function getModuleLogic(moduleId: string): ModuleLogicDoc | undefined {
  return MODULE_LOGIC[moduleId];
}

/** @deprecated 旧单页章节标签；保留导出以免外部引用断裂 */
export const MODULE_LOGIC_SECTION_LABELS = {
  positioning: '页面定位',
  businessLogic: '业务逻辑',
  dataSource: '数据来源',
  relations: '与其他模块关系',
} as const;

/** 供渲染时扩展自定义块 */
export type ModuleLogicRenderBlock = {
  key: string;
  label: string;
  content: ReactNode;
};
