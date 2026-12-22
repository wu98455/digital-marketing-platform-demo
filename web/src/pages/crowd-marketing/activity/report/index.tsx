import { PageContainer, ProCard, ProTable } from '@ant-design/pro-components';
import { QuestionCircleOutlined } from '@ant-design/icons';
import type { ProColumns, ProFormInstance } from '@ant-design/pro-components';
import { history, request, useLocation, useModel, useParams } from '@umijs/max';
import {
  Button,
  Checkbox,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MaskedPhone, MaskedPhoneScope } from '@/components/MaskedPhone';
import { useTagCatalog } from '@/components/Tagging';
import { CENTER_OPTIONS, mockOneId } from '@/utils/centers';
import { localDate } from '@/utils/localTime';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import { PageLogicTitle } from '@/components/ModuleLogic';
import TitleWithTip from '@/components/TitleWithTip';
import { pageHeader } from '@/utils/pageHeader';
import FunnelStats, { type FlowStage } from './FunnelStats';

type NodeStat = {
  id: string;
  nodeName: string;
  nodeType: string;
  entered: number;
  success: number;
  failed: number;
  duration: string;
};

type ReachBucketSummary = {
  entered?: number;
  reachSuccess?: number;
  reachFail?: number;
  visitUsers?: number | null;
  participateUsers?: number | null;
  /** 核销人数：优惠券触达专用 */
  writeOffUsers?: number | null;
  orderUsers?: number | null;
  /** 订单金额（元）：优惠券 / 积分 / 充值专用 */
  orderAmount?: number | null;
  benefitIssued?: number;
  /** 全部触达 tab：优惠券统计（多个发券节点合计） */
  couponVisitUsers?: number | null;
  couponWriteOffUsers?: number | null;
  couponOrderUsers?: number | null;
  couponOrderAmount?: number | null;
};

/**
 * 运行结果口径：按触达方式区分
 * multi-reach = 多触达混排（如短信 + 发券），全部触达 tab 给按人去重的触达结果 + 优惠券统计，每个触达一个 tab
 */
type ReportProfile =
  | 'sms-no-link'
  | 'sms-link'
  | 'coupon'
  | 'points'
  | 'recharge'
  | 'generic'
  | 'multi-reach';

type ReportWindow = {
  days: number;
  start: string;
  end: string;
  label: string;
  closed: boolean;
};

const PROFILE_CHANNEL: Record<ReportProfile, string> = {
  'sms-no-link': '发短信',
  'sms-link': '发短信',
  coupon: '小程序发券',
  points: '加积分',
  recharge: '充值',
  generic: '',
  'multi-reach': '',
};

/** 统计窗口天数：与接口口径一致（全部触达方式统一为活动开始后 30 天） */
const PROFILE_WINDOW_DAYS: Record<ReportProfile, number> = {
  'sms-no-link': 30,
  'sms-link': 30,
  coupon: 30,
  points: 30,
  recharge: 30,
  generic: 30,
  'multi-reach': 30,
};

/** 日期加天数，返回 YYYY-MM-DD */
function shiftDay(date: string, days: number) {
  const d = new Date(`${String(date).slice(0, 10)}T00:00:00`);
  d.setDate(d.getDate() + days);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** 运行结果分桶：按触达名称 / 触达 ID（替代原「链路」） */
type ReachBucket = {
  id: string;
  name: string;
  /** 该触达自身的口径（多触达活动可能混合短信与发券） */
  profile?: ReportProfile;
  /** 触达方式：与画布节点名一致，多触达活动按桶回填明细 */
  channel?: string;
  summary: ReachBucketSummary;
  nodes?: NodeStat[];
};

type ReachMember = {
  id: string;
  oneId: string;
  name: string;
  phone?: string;
  phoneMasked: string;
  /** 平台 */
  center?: string;
  /** 触达状态：触达方式是否发送成功 */
  status: string;
  channel: string;
  /** 权益发放：未发放 / 已发放内容 */
  benefit: string;
  /** 是否访问：短信链接是否点击（对齐打标·专题访问） */
  visited?: string;
  /** 是否参与：点击后页面有交互（对齐打标·是否参与） */
  participated?: string;
  /** 是否核销：优惠券触达专用 */
  writeOff?: string;
  /** 是否转化：是否点链接并完成支付（窗口为活动开始后 30 天） */
  ordered?: string;
  /** 订单金额（元）：优惠券 / 积分 / 充值专用 */
  orderAmount?: number;
  /** 所属触达（有多个触达名称时） */
  reachId?: string;
  reachName?: string;
};

type DetailJumpPreset =
  | 'all'
  | 'success'
  | 'fail'
  | 'visited'
  | 'participated'
  | 'ordered'
  | 'writeOff'
  | 'amount';

/** 监测明细的筛选默认值：切换统计 / 切换触达 Tab 时统一回填 */
const DEFAULT_DETAIL_FILTERS = {
  statusSearch: '全部',
  centerSearch: '全部',
  channelSearch: '全部',
  visitedSearch: '全部',
  participatedSearch: '全部',
  writeOffSearch: '全部',
  orderedSearch: '全部',
  amountSearch: '全部',
  oneId: undefined,
  name: undefined,
  phone: undefined,
};

function isBenefitChannel(channel?: string) {
  return /发券|加积分|优惠券|权益/.test(channel || '');
}

function dashText(tip?: string) {
  const node = <span style={{ color: 'rgba(0,0,0,0.35)' }}>--</span>;
  return tip ? <Tooltip title={tip}>{node}</Tooltip> : node;
}

function yesNoTag(v?: string, dashTip?: string) {
  if (!v || v === '--') return dashText(dashTip);
  return v === '是' ? <Tag color="success">是</Tag> : <Tag>否</Tag>;
}

function formatMoney(value?: number | null) {
  if (value == null) return '--';
  return `¥${Number(value).toLocaleString('zh-CN')}`;
}

/** 各口径的明细行：无短链触达的访问 / 参与 / 转化统一为 --；券 / 积分 / 充值只保留触达状态 */
function buildReportMembers(input: {
  profile: ReportProfile;
  entered: number;
  reachBuckets: ReachBucket[];
  fallbackChannels: string[];
}): ReachMember[] {
  const { profile, entered, reachBuckets, fallbackChannels } = input;
  const centerPool = CENTER_OPTIONS.map((o) => o.value);
  const total = Math.min(Math.max(entered, 8), 20);
  return Array.from({ length: total }, (_, i) => {
    const status = i % 5 === 0 ? '失败' : '成功';
    const bucket = reachBuckets.length > 0 ? reachBuckets[i % reachBuckets.length] : undefined;
    /** 多触达混排活动：明细行口径跟随所属触达（短信 / 优惠券） */
    const rowProfile: ReportProfile =
      profile === 'multi-reach' ? bucket?.profile || 'sms-link' : profile;
    const channel =
      profile === 'multi-reach' && bucket?.channel
        ? bucket.channel
        : rowProfile === 'generic'
          ? fallbackChannels[i % fallbackChannels.length]
          : PROFILE_CHANNEL[rowProfile] || PROFILE_CHANNEL['sms-link'];
    let benefit = '未发放';
    if (status === '成功') {
      if (channel === '加积分' || channel === '充值') benefit = '200';
      else if (channel === '小程序发券') benefit = '文旅荟满减券';
      else if (i % 4 === 0) benefit = '满减券';
    }
    const base: ReachMember = {
      id: `m${i + 1}`,
      oneId: mockOneId(i + 1),
      name: ['张三', '李四', '王五', '赵六', '钱七', '孙八'][i % 6],
      phoneMasked: `138****${String(1000 + i).slice(-4)}`,
      phone: `1380000${String(1000 + i).slice(-4)}`,
      center: centerPool[i % centerPool.length],
      status,
      channel,
      benefit,
      reachId: bucket?.id,
      reachName: bucket?.name,
    };
    if (rowProfile === 'sms-no-link') {
      return { ...base, visited: '--', participated: '--', ordered: '--' };
    }
    /** 优惠券 / 积分 / 充值走小程序内触达，没有链接可归因，明细只有触达状态 */
    if (rowProfile === 'coupon' || rowProfile === 'points' || rowProfile === 'recharge') {
      return base;
    }
    const visited = status === '成功' && i % 3 !== 0 ? '是' : '否';
    const participated = visited === '是' && (i % 2 === 0 || i % 5 === 1) ? '是' : '否';
    /** 转化 = 点链接并完成支付，与参与并列、不要求先参与 */
    const ordered = visited === '是' && (i % 7 === 0 || i % 7 === 3 || i % 5 === 1) ? '是' : '否';
    return { ...base, visited, participated, ordered };
  });
}

function downloadReachMembersCsv(
  filename: string,
  rows: ReachMember[],
  profile: ReportProfile = 'generic',
  omitBehavior = false,
) {
  const withReach = rows.some((r) => r.reachName);
  /** 只有带链接可归因的口径才有行为列；券 / 积分 / 充值 / 无链接触达导出也只有触达状态 */
  const showBehavior =
    !omitBehavior && (profile === 'sms-link' || profile === 'generic');
  const header = [
    '人员 OneID',
    '姓名',
    '手机',
    '平台',
    ...(withReach ? ['触达名称', '触达ID'] : []),
    '触达方式',
    '触达状态',
    ...(showBehavior ? ['是否访问', '是否参与', '是否转化'] : []),
  ];
  const lines = rows.map((r) =>
    [
      r.oneId,
      r.name,
      r.phoneMasked,
      r.center || '',
      ...(withReach ? [r.reachName || '', r.reachId || ''] : []),
      r.channel,
      r.status,
      ...(showBehavior ? [r.visited || '--', r.participated || '--', r.ordered || '--'] : []),
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  );
  const csv = `\uFEFF${[header.join(','), ...lines].join('\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const ActivityReportPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const fromExecRecord = location.pathname.includes('/node-record/result/');
  const backPath = fromExecRecord
    ? '/crowd-marketing/node-record'
    : '/crowd-marketing/activity';
  const { initialState } = useModel('@@initialState');
  const { addTag, getCatalog } = useTagCatalog();
  const SECONDARY_TAG_GROUP = '二次打标';
  const [data, setData] = useState<any>();
  const [loading, setLoading] = useState(false);
  const [members, setMembers] = useState<ReachMember[]>([]);
  const [filteredMembers, setFilteredMembers] = useState<ReachMember[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [tagOpen, setTagOpen] = useState(false);
  const [tagName, setTagName] = useState('');
  const [tagNameError, setTagNameError] = useState<string>();
  const [tagRemark, setTagRemark] = useState('');
  /** 二次打标：先选已有标签，没有再新建（与手动打标一致） */
  const [secondaryTagOptions, setSecondaryTagOptions] = useState<
    { tag: string; description?: string; count?: number }[]
  >([]);
  const [secondaryTagSelected, setSecondaryTagSelected] = useState<string[]>([]);
  const [secondaryTagCenters, setSecondaryTagCenters] = useState<string[]>([]);
  const [secondaryTagSearch, setSecondaryTagSearch] = useState('');
  const [secondaryTagLoading, setSecondaryTagLoading] = useState(false);
  const [createSecondaryTagOpen, setCreateSecondaryTagOpen] = useState(false);
  const [createdSecondaryTags, setCreatedSecondaryTags] = useState<string[]>([]);
  const catalog = getCatalog('customer');
  const detailSectionRef = useRef<HTMLDivElement>(null);
  const detailFormRef = useRef<ProFormInstance | undefined>(undefined);
  /** 顶部「权益发放」下钻：按发券 / 加积分筛明细（触达方式筛选仍显示「全部」） */
  const detailBenefitOnlyRef = useRef(false);
  /** 有多个触达分桶时：all | reach.id */
  const [reachTab, setReachTab] = useState<string>('all');
  const [selectionToken, setSelectionToken] = useState<string>();
  const [selectionTotalCount, setSelectionTotalCount] = useState(0);
  const [excludedMemberIds, setExcludedMemberIds] = useState<string[]>([]);
  const selectionScopeRef = useRef('');
  const selectionFiltersRef = useRef<Record<string, any>>({});

  const checkSecondaryTagName = (raw: string) => {
    const n = raw.trim();
    if (!n) {
      setTagNameError(undefined);
      return false;
    }
    const dup = catalog.some((g) => g.tags.includes(n));
    setTagNameError(dup ? '标签名称已存在，请换一个名称' : undefined);
    return dup;
  };

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    const url = fromExecRecord
      ? `/api/crowd-marketing/node-records/${id}/report`
      : `/api/crowd-marketing/activities/${id}/report`;
    request(url)
      .then((res) => {
        setData(res.data);
        setReachTab('all');
        const entered = res.data?.summary?.entered ?? 8;
        const reachBuckets: ReachBucket[] =
          res.data?.reachBuckets ||
          res.data?.linkPaths ||
          [];
        const hasBenefitNodes = (res.data?.nodes || []).some(
          (n: NodeStat) =>
            n.nodeType === '优惠' || /发券|加积分|权益/.test(n.nodeName || ''),
        );
        const channels = hasBenefitNodes
          ? ['发短信', '小程序发券', '加积分']
          : ['发短信', '小程序发券', '订阅消息推送'];
        const profile: ReportProfile = res.data?.reportProfile || 'generic';
        const list = buildReportMembers({
          profile,
          entered,
          reachBuckets,
          fallbackChannels: channels,
        });
        setMembers(list);
        setFilteredMembers(list);
        setSelectedKeys([]);
        setSelectionToken(undefined);
        setSelectionTotalCount(0);
        setExcludedMemberIds([]);
      })
      .finally(() => setLoading(false));
  }, [id, fromExecRecord]);

  const jumpToDetail = (preset: DetailJumpPreset) => {
    detailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    detailBenefitOnlyRef.current = false;
    const next = {
      ...DEFAULT_DETAIL_FILTERS,
      statusSearch:
        preset === 'success' ? '成功' : preset === 'fail' ? '失败' : '全部',
      visitedSearch: preset === 'visited' ? '是' : '全部',
      participatedSearch: preset === 'participated' ? '是' : '全部',
      writeOffSearch: preset === 'writeOff' ? '是' : '全部',
      orderedSearch: preset === 'ordered' ? '是' : '全部',
      amountSearch: preset === 'amount' ? '有' : '全部',
    };
    detailFormRef.current?.setFieldsValue(next);
    window.setTimeout(() => detailFormRef.current?.submit?.(), 0);
  };

  /** 切换触达 Tab：清空上一 Tab 的筛选条件，避免残留的归因筛选把新 Tab 过滤空 */
  const resetDetailFilters = () => {
    detailBenefitOnlyRef.current = false;
    detailFormRef.current?.setFieldsValue(DEFAULT_DETAIL_FILTERS);
    window.setTimeout(() => detailFormRef.current?.submit?.(), 0);
  };

  const reachBuckets: ReachBucket[] =
    data?.reachBuckets || data?.linkPaths || [];
  const hasReachBuckets = reachBuckets.length > 0;
  const activeReach = useMemo(
    () => (reachTab === 'all' ? null : reachBuckets.find((p) => p.id === reachTab) || null),
    [reachTab, reachBuckets],
  );
  const viewSummary = activeReach?.summary || data?.summary;

  /** 触达口径：短信（无短链）/ 短信（带链接）/ 优惠券 / 积分 / 充值 / 多触达混排 / 旧口径 */
  const reportProfile: ReportProfile = data?.reportProfile || 'generic';
  const reportWindow: ReportWindow | undefined = data?.reportWindow;
  /** 统计窗口统一为活动开始后 30 天，各触达 Tab 一致，不再按口径区分 */
  const windowDays = activeReach
    ? (PROFILE_WINDOW_DAYS[activeReach.profile || 'generic'] ?? (reportWindow?.days ?? 30))
    : (reportWindow?.days ?? 30);
  const viewWindow: ReportWindow | undefined = useMemo(() => {
    if (!reportWindow) return undefined;
    if (windowDays === reportWindow.days) return reportWindow;
    const start = reportWindow.start;
    const end = shiftDay(start, windowDays);
    return {
      days: windowDays,
      start,
      end,
      label: `活动开始后 ${windowDays} 天内（${start} ~ ${end}）`,
      closed: end < localDate(),
    };
  }, [reportWindow, windowDays]);
  const dashTip = '该人员未统计到这一级行为';
  const windowTip = viewWindow ? `统计窗口：${viewWindow.label}` : undefined;
  /** 多触达混排（短信 + 发券）：一个触达一个 tab；全部触达只给各触达节点的合计 */
  const isMixedReport = reportProfile === 'multi-reach';
  /** 当前 tab 口径：单触达活动取活动口径，多触达取该触达自身口径 */
  const tabProfile: ReportProfile = activeReach?.profile || reportProfile;
  /** 明细列口径：全部触达 tab 只保留基础列（人员 / 平台 / 触达名称 / 触达方式 / 触达状态） */
  const detailProfile: ReportProfile =
    activeReach?.profile || (isMixedReport ? 'generic' : reportProfile);
  /** 全部触达 tab：按人去重的总量无法归因到具体触达，故不展示归因列 */
  const isAllTab = isMixedReport && !activeReach;
  /**
   * 明细行为列：只有带链接可归因的口径（带链接的短信 / 订阅消息、历史活动）才有访问 / 参与 / 转化；
   * 优惠券、积分、充值和无链接触达只保留触达状态；全部触达 tab 不展示归因列。
   */
  const showBehavior =
    !isAllTab && (detailProfile === 'sms-link' || detailProfile === 'generic');
  /** 行为列不展示时也不提供对应下钻筛选 */
  const showBehaviorFilters = showBehavior;

  /**
   * 统计链路按口径区分：
   * - 优惠券 / 积分 / 充值、无短链触达：只统计触达成功与失败（无链接可归因）
   * - 带链接的短信 / 订阅消息：选人 → 触达成功 → 访问，访问之后「参与」与「转化」并列
   * - 全部触达 tab：按人去重，无法归因到单条链路，只给选人 → 触达成功两级
   */
  const hasBehaviorFunnel =
    !isAllTab && (tabProfile === 'generic' || tabProfile === 'sms-link');

  const flowStages: FlowStage[] = [
    {
      key: 'entered',
      label: activeReach ? '进入触达' : '选人人数',
      tip: '进入本次触达的人数（选人结果）',
      value: viewSummary?.entered ?? 0,
      preset: 'all',
    },
    {
      key: 'success',
      label: '触达成功',
      rateLabel: '触达成功率',
      rateTip: '触达成功人数 ÷ 选人人数',
      tip: isAllTab
        ? '全部触达按人去重：至少一个触达节点成功的人数（同一人被短信 + 发券各命中一次也只计一次）'
        : '触达方式发送成功的人数',
      value: viewSummary?.reachSuccess ?? 0,
      preset: 'success',
    },
  ];

  /** 访问之后并列的两级：参与（页面有交互）与转化（点链接并支付），互不包含 */
  const branchStages: FlowStage[] = [];

  if (hasBehaviorFunnel) {
    flowStages.push({
      key: 'visit',
      label: '访问人数',
      rateLabel: '访问率',
      rateTip: '访问人数 ÷ 触达成功人数（点击链接打开活动页即计入）',
      tip: `活动开始后 ${windowDays} 天内点击链接访问活动页的人数（按人去重）`,
      value: viewSummary?.visitUsers ?? 0,
      preset: 'visited',
    });
    branchStages.push(
      {
        key: 'participate',
        label: '参与人数',
        rateLabel: '参与率',
        rateTip: '参与人数 ÷ 访问人数（打开活动页后产生交互即计入；与转化并列）',
        tip: `活动开始后 ${windowDays} 天内点击链接并在活动页产生交互的人数（按人去重）`,
        value: viewSummary?.participateUsers ?? 0,
        preset: 'participated',
      },
      {
        key: 'order',
        label: '转化人数',
        rateLabel: '转化率',
        rateTip: '转化人数 ÷ 访问人数（点击链接并完成支付；与参与并列，不要求先参与）',
        tip: '点击链接并完成支付的人数（剔除取消订单 / 未支付，退款仍计入）',
        value: viewSummary?.orderUsers ?? 0,
        preset: 'ordered',
        end: true,
      },
    );
  }

  /** 流失总人数 = 选人人数 − 转化人数（含触达失败与访问后未转化） */
  const totalLoss =
    branchStages.length && viewSummary?.orderUsers != null
      ? Math.max(0, Number(viewSummary?.entered ?? 0) - Number(viewSummary.orderUsers))
      : null;
  const extras = branchStages.length
    ? [
        {
          label: '流失总人数',
          tip: '选人人数 − 转化人数：触达失败、访问后未转化的全部流失',
          value: totalLoss as number | null,
        },
      ]
    : [];

  const visibleMembers = useMemo(() => {
    if (!hasReachBuckets || reachTab === 'all') return members;
    return members.filter((m) => m.reachId === reachTab);
  }, [members, hasReachBuckets, reachTab]);

  const isAllFilteredSelection = Boolean(selectionToken);
  const selectedCount = isAllFilteredSelection
    ? Math.max(0, selectionTotalCount - excludedMemberIds.length)
    : selectedKeys.length;
  const currentPageSelectedKeys = isAllFilteredSelection
    ? filteredMembers
        .filter((member) => !excludedMemberIds.includes(String(member.id)))
        .map((member) => member.id)
    : selectedKeys;

  const memberColumns: ProColumns<ReachMember>[] = [
    {
      title: '触达状态',
      dataIndex: 'statusSearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        全部: { text: '全部' },
        成功: { text: '成功' },
        失败: { text: '失败' },
      },
      initialValue: '全部',
      order: 60,
    },
    {
      title: '平台',
      dataIndex: 'centerSearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        全部: { text: '全部' },
        ...Object.fromEntries(CENTER_OPTIONS.map((o) => [o.value, { text: o.label }])),
      },
      initialValue: '全部',
      order: 55,
    },
    {
      title: '触达方式',
      dataIndex: 'channelSearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        全部: { text: '全部' },
        发短信: { text: '发短信' },
        小程序发券: { text: '小程序发券' },
        加积分: { text: '加积分' },
        订阅消息推送: { text: '订阅消息推送' },
        充值: { text: '充值' },
      },
      initialValue: '全部',
      order: 50,
    },
    ...(showBehaviorFilters
      ? ([
          {
            title: '是否访问',
            dataIndex: 'visitedSearch',
            hideInTable: true,
            valueType: 'select',
            valueEnum: {
              全部: { text: '全部' },
              是: { text: '是' },
              否: { text: '否' },
            },
            initialValue: '全部',
            order: 48,
          },
          {
            title: '是否参与',
            dataIndex: 'participatedSearch',
            hideInTable: true,
            valueType: 'select',
            valueEnum: {
              全部: { text: '全部' },
              是: { text: '是' },
              否: { text: '否' },
            },
            initialValue: '全部',
            order: 46,
          },
          {
            title: '是否转化',
            dataIndex: 'orderedSearch',
            hideInTable: true,
            valueType: 'select',
            valueEnum: {
              全部: { text: '全部' },
              是: { text: '是' },
              否: { text: '否' },
            },
            initialValue: '全部',
            order: 44,
          },
        ] as ProColumns<ReachMember>[])
      : []),
    { title: '人员 OneID', dataIndex: 'oneId', hideInTable: true, order: 30 },
    { title: '手机号', dataIndex: 'phone', hideInTable: true, order: 20 },
    { title: '姓名', dataIndex: 'name', hideInTable: true, order: 10 },
    { title: '人员 OneID', dataIndex: 'oneId', search: false, width: 160 },
    { title: '姓名', dataIndex: 'name', search: false, width: 80 },
    { title: '手机', dataIndex: 'phoneMasked', search: false, width: 150,
      render: (_, row) => (
        <MaskedPhone rowKey={row.id} masked={row.phoneMasked} plain={row.phone} />
      ),
    },
    {
      title: '平台',
      dataIndex: 'center',
      search: false,
      width: 110,
      ellipsis: true,
      render: (v: string) => v || '—',
    },
    ...(hasReachBuckets
      ? ([
          {
            title: '触达名称',
            dataIndex: 'reachName',
            search: false,
            width: 140,
            render: (_: string, row: ReachMember) => {
              const name = row.reachName || '-';
              const tip = row.reachId ? (
                <span>
                  触达名称：{name}
                  <br />
                  触达ID：{row.reachId}
                </span>
              ) : undefined;
              return tip ? (
                <Tooltip title={tip}>
                  <Tag color="blue">{name}</Tag>
                </Tooltip>
              ) : (
                <Tag color="blue">{name}</Tag>
              );
            },
          },
        ] as ProColumns<ReachMember>[])
      : []),
    { title: '触达方式', dataIndex: 'channel', search: false, width: 120 },
    {
      title: '触达状态',
      dataIndex: 'status',
      search: false,
      width: 90,
      render: (v) => <Tag color={v === '成功' ? 'success' : 'error'}>{v}</Tag>,
    },
    ...(showBehavior
      ? ([
          {
            title: '是否访问',
            dataIndex: 'visited',
            search: false,
            width: 90,
            tooltip: '是否点击链接访问活动页',
            render: (v: string) => yesNoTag(v, dashTip),
          },
          {
            title: '是否参与',
            dataIndex: 'participated',
            search: false,
            width: 90,
            tooltip: '点击链接后是否在活动页产生交互',
            render: (v: string) => yesNoTag(v, dashTip),
          },
          {
            title: '是否转化',
            dataIndex: 'ordered',
            search: false,
            width: 90,
            tooltip: '点击链接后是否完成支付（剔除取消订单 / 未支付，退款仍计入）',
            render: (v: string) => yesNoTag(v, dashTip),
          },
        ] as ProColumns<ReachMember>[])
      : []),
  ];

  const executed = data?.executed !== false && data?.execStatus !== '未运行';

  /** 二次打标可选标签 = 会员标签里「二次打标」分类下的全部标签 */
  const loadSecondaryTags = async () => {
    setSecondaryTagLoading(true);
    try {
      const res = await request<{
        data: { group: string; tag: string; description?: string; count?: number }[];
      }>('/api/tag-center/person-tags');
      const list = (res.data || [])
        .filter((row) => row.group === SECONDARY_TAG_GROUP)
        .map((row) => ({ tag: row.tag, description: row.description, count: row.count }));
      setSecondaryTagOptions(list);
    } catch {
      setSecondaryTagOptions([]);
    } finally {
      setSecondaryTagLoading(false);
    }
  };

  /** 打标平台候选 = 本次勾选人员的平台（全选时取筛选结果的平台） */
  const collectSelectedCenters = () => {
    const pool = isAllFilteredSelection
      ? data?.centers?.length
        ? data.centers
        : members.map((member) => member.center)
      : members.filter((member) => selectedKeys.includes(member.id)).map((member) => member.center);
    return Array.from(new Set((pool || []).filter(Boolean) as string[]));
  };

  const openSecondaryTag = () => {
    if (!selectedCount) {
      message.warning('请先勾选要打标的人员');
      return;
    }
    const centers = collectSelectedCenters();
    setSecondaryTagSelected([]);
    setSecondaryTagSearch('');
    // 只有一个平台时默认选中，多平台需用户自行指定
    setSecondaryTagCenters(centers.length === 1 ? centers : []);
    setCreatedSecondaryTags([]);
    setTagName('');
    setTagNameError(undefined);
    setTagRemark('');
    setTagOpen(true);
    loadSecondaryTags();
  };

  /** 新增二次打标标签（只建标签定义，打标在提交时统一运行） */
  const createSecondaryTagDefinition = async () => {
    const name = tagName.trim();
    if (!name) {
      message.warning('请填写标签名称');
      return;
    }
    if (checkSecondaryTagName(name)) {
      message.error('标签名称已存在，请换一个名称');
      return;
    }
    const res = await request<{ success?: boolean; errorMessage?: string }>(
      '/api/tag-center/secondary-tags',
      {
        method: 'POST',
        data: {
          tag: name,
          description: tagRemark.trim(),
          activityName: data?.name || id || '营销活动',
          creator: initialState?.currentUser?.username || 'demo',
          centers: secondaryTagCenters.length ? secondaryTagCenters : data?.centers || [],
          count: 0,
        },
      },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '新建二次打标标签失败');
      return;
    }
    const err = addTag('customer', SECONDARY_TAG_GROUP, name);
    if (err && !err.includes('已存在')) {
      message.error(err);
      return;
    }
    setSecondaryTagOptions((prev) => [
      { tag: name, description: tagRemark.trim() || undefined, count: 0 },
      ...prev.filter((item) => item.tag !== name),
    ]);
    setSecondaryTagSelected((prev) => [...new Set([...prev, name])]);
    setCreatedSecondaryTags((prev) => [...new Set([...prev, name])]);
    setCreateSecondaryTagOpen(false);
    setTagName('');
    setTagRemark('');
    setTagNameError(undefined);
    message.success(`已新增标签「${name}」并选中`);
  };

  const submitSecondaryTag = async () => {
    if (!secondaryTagCenters.length) {
      message.warning('请选择打标平台');
      return;
    }
    if (!secondaryTagSelected.length) {
      message.warning('请选择或新增二次打标标签');
      return;
    }
    if (!selectedCount) {
      message.warning('请先勾选要打标的人员');
      return;
    }
    for (const tag of secondaryTagSelected) {
      const res = await request<{ success?: boolean; errorMessage?: string }>(
        '/api/tag-center/secondary-tags/apply',
        {
          method: 'POST',
          data: {
            tag,
            activityName: data?.name || id || '营销活动',
            centers: secondaryTagCenters,
            count: selectedCount,
            selectionToken,
            excludeMemberIds: excludedMemberIds,
            memberIds: isAllFilteredSelection ? undefined : selectedKeys.map(String),
          },
        },
      );
      if (res?.success === false) {
        message.error(res.errorMessage || `打标失败：${tag}`);
        return;
      }
    }
    message.success(
      `已为 ${selectedCount} 人打上标签：${secondaryTagSelected.join('、')}`,
    );
    setTagOpen(false);
    if (createdSecondaryTags.length) {
      history.push('/tag-center/list?tab=all');
    }
  };

  /** 当前勾选人员涉及的平台（弹窗内平台下拉选项） */
  const secondaryTagCenterOptions = useMemo(
    () => collectSelectedCenters(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [members, selectedKeys, isAllFilteredSelection, data],
  );

  const filteredSecondaryTags = useMemo(() => {
    const keyword = secondaryTagSearch.trim().toLocaleLowerCase();
    if (!keyword) return secondaryTagOptions;
    return secondaryTagOptions.filter(
      (item) =>
        item.tag.toLocaleLowerCase().includes(keyword) ||
        (item.description || '').toLocaleLowerCase().includes(keyword),
    );
  }, [secondaryTagOptions, secondaryTagSearch]);

  return (
    <PageContainer
      loading={loading}
      {...pageHeader({
        title: <PageLogicTitle title="运行结果" moduleId="activity-report" />,
        backTo: backPath,
        crumbs: fromExecRecord
          ? [
              { title: '营销管理', path: '/crowd-marketing/activity' },
              { title: '活动运行记录', path: '/crowd-marketing/node-record' },
              { title: '运行结果' },
            ]
          : [
              { title: '营销管理', path: '/crowd-marketing/activity' },
              { title: '营销活动', path: '/crowd-marketing/activity' },
              { title: '运行结果' },
            ],
        extra: fromExecRecord ? null : (
          <Space>
            <Button onClick={() => history.push(`/crowd-marketing/activity/design/${id}`)}>
              返回画布
            </Button>
          </Space>
        ),
      })}
    >
      {!executed ? (
        <ProCard title="运行结果">
          <Empty
            description={
              <span>
                {data?.execStatus === '待运行' || data?.status === '待运行'
                  ? '本条运行记录尚未开始，暂无运行结果'
                  : data?.status === '已通过'
                    ? '活动已审批通过，尚未正式运行'
                    : data?.status === '待审批' || data?.status === '已驳回'
                      ? `当前状态「${data.status}」，正式运行后可在此查看结果`
                      : '尚未产生可展示的运行结果'}
                {data?.name ? `（${data.name}）` : ''}
              </span>
            }
          >
            {fromExecRecord ? (
              <Button type="primary" onClick={() => history.push(backPath)}>
                返回运行记录
              </Button>
            ) : (
              <Space>
                <Button type="primary" onClick={() => history.push('/crowd-marketing/activity')}>
                  去活动列表运行
                </Button>
                <Button onClick={() => history.push(`/crowd-marketing/activity/design/${id}`)}>
                  去画布
                </Button>
              </Space>
            )}
          </Empty>
        </ProCard>
      ) : (
        <>
          <ProCard
            title="运行结果"
            subTitle={
              <Typography.Text type="secondary">
                {data?.name || (fromExecRecord ? '运行记录' : '营销活动')} · ID{' '}
                {data?.id || id}
              </Typography.Text>
            }
            extra={
              <Space size={8}>
                <Tag color="processing">{data?.execStatus || '运行完成'}</Tag>
                {viewWindow ? (
                  <Tooltip title={windowTip}>
                    <Tag color={viewWindow.closed ? 'default' : 'blue'}>
                      统计窗口 {viewWindow.days} 天
                      {viewWindow.closed ? '（已结束）' : '（统计中）'}
                    </Tag>
                  </Tooltip>
                ) : null}
              </Space>
            }
            style={{ marginBottom: 16 }}
          >
            <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
              运行时段：{data?.startAt || '-'} ~ {data?.endAt || '-'}。
              {isMixedReport && isAllTab
                ? '全部触达按人去重（触达成功 + 触达失败 = 选人人数）。'
                : hasBehaviorFunnel
                  ? '监测：触达状态、是否访问、是否参与、是否转化。'
                  : '本活动触达无链接跳转，无访问入口，仅统计触达成功与失败。'}
              {viewWindow
                ? `统计范围：${viewWindow.label}${viewWindow.closed ? '，窗口已结束。' : '，窗口统计中。'}`
                : null}
            </Typography.Paragraph>
            {hasReachBuckets ? (
              <Tabs
                activeKey={reachTab}
                onChange={(key) => {
                  setReachTab(key);
                  setSelectedKeys([]);
                  resetDetailFilters();
                }}
                style={{ marginBottom: 8 }}
                items={[
                  { key: 'all', label: '全部触达' },
                  ...reachBuckets.map((p) => {
                    const sameNameCount = reachBuckets.filter((x) => x.name === p.name).length;
                    const sameNameIdx =
                      sameNameCount > 1
                        ? reachBuckets.filter((x) => x.name === p.name).findIndex((x) => x.id === p.id)
                        : -1;
                    const tabText =
                      sameNameIdx >= 0 ? `${p.name} · ${sameNameIdx + 1}` : p.name;
                    return {
                      key: p.id,
                      label: (
                        <Tooltip
                          title={
                            p.id ? (
                              <span>
                                触达名称：{p.name}
                                <br />
                                触达ID：{p.id}
                              </span>
                            ) : undefined
                          }
                        >
                          <span>{tabText}</span>
                        </Tooltip>
                      ),
                    };
                  }),
                ]}
              />
            ) : null}
            {/* 统计矩形链路：箭头上方为转化率、下方为流失人数，访问之后「参与 / 转化」并列 */}
            <FunnelStats
              stages={flowStages}
              branches={branchStages}
              extras={extras}
              onJump={(preset) => jumpToDetail(preset as DetailJumpPreset)}
            />
          </ProCard>

          <div ref={detailSectionRef} style={{ marginBottom: 16, scrollMarginTop: 72 }}>
            <MaskedPhoneScope>
            <ProTable<ReachMember>
              headerTitle="监测明细"
              rowKey="id"
              formRef={detailFormRef}
              search={listSearchProps}
              options={false}
              pagination={listPagination as any}
              columns={memberColumns}
              dataSource={filteredMembers}
              rowSelection={{
                selectedRowKeys: currentPageSelectedKeys,
                onChange: (nextKeys) => {
                  if (isAllFilteredSelection) {
                    if (!nextKeys.length) {
                      setSelectionToken(undefined);
                      setSelectionTotalCount(0);
                      setExcludedMemberIds([]);
                      setSelectedKeys([]);
                    }
                    return;
                  }
                  setSelectedKeys(nextKeys);
                },
                onSelect: (record, selected) => {
                  if (isAllFilteredSelection && selectionToken) {
                    const nextExcluded = selected
                      ? excludedMemberIds.filter((id) => id !== String(record.id))
                      : Array.from(new Set([...excludedMemberIds, String(record.id)]));
                    setExcludedMemberIds(nextExcluded);
                    void request(`/api/crowd-marketing/selection-sessions/${selectionToken}`, {
                      method: 'PATCH',
                      data: { excludeMemberIds: nextExcluded },
                    });
                    return;
                  }
                  setSelectedKeys((prev) => {
                    if (selected) return Array.from(new Set([...prev, record.id]));
                    return prev.filter((key) => key !== record.id);
                  });
                },
                onSelectAll: (selected, _selectedRows, changeRows) => {
                  if (isAllFilteredSelection && selectionToken) {
                    const changedIds = changeRows.map((row) => String(row.id));
                    const nextExcluded = selected
                      ? excludedMemberIds.filter((id) => !changedIds.includes(id))
                      : Array.from(new Set([...excludedMemberIds, ...changedIds]));
                    setExcludedMemberIds(nextExcluded);
                    void request(`/api/crowd-marketing/selection-sessions/${selectionToken}`, {
                      method: 'PATCH',
                      data: { excludeMemberIds: nextExcluded },
                    });
                    return;
                  }
                  const changeKeys: React.Key[] = changeRows.map((row) => row.id);
                  setSelectedKeys((prev) => {
                    if (selected) return Array.from(new Set([...prev, ...changeKeys]));
                    return prev.filter((key) => !changeKeys.includes(key));
                  });
                },
              }}
              toolBarRender={() => [
                <Button
                  key="select-all-filtered"
                  onClick={async () => {
                    const res = await request<{
                      success?: boolean;
                      errorMessage?: string;
                      data?: { token: string; totalCount: number };
                    }>('/api/crowd-marketing/selection-sessions', {
                      method: 'POST',
                      data: {
                        activityId: id,
                        reachId: reachTab === 'all' ? undefined : reachTab,
                        filters: selectionFiltersRef.current,
                        totalCount: filteredMembers.length,
                      },
                    });
                    if (res?.success === false || !res.data?.token) {
                      message.error(res?.errorMessage || '全选失败，请重试');
                      return;
                    }
                    setSelectionToken(res.data.token);
                    setSelectionTotalCount(res.data.totalCount);
                    setExcludedMemberIds([]);
                    setSelectedKeys([]);
                    message.success(`已选中当前筛选结果 ${res.data.totalCount} 人`);
                  }}
                  disabled={!filteredMembers.length || isAllFilteredSelection}
                >
                  {isAllFilteredSelection ? '已全选当前筛选结果' : '全选当前筛选结果'}
                </Button>,
                <Button
                  key="tag"
                  type="primary"
                  disabled={!selectedCount}
                  onClick={openSecondaryTag}
                >
                  二次打标
                </Button>,
                <Button
                  key="export"
                  onClick={() => {
                    if (!filteredMembers.length) {
                      message.warning('当前筛选下无数据可导出');
                      return;
                    }
                    downloadReachMembersCsv(
                      `触达明细-${data?.name || id || '活动'}-${new Date().toISOString().slice(0, 10)}.csv`,
                      filteredMembers,
                      detailProfile,
                      isAllTab,
                    );
                    message.success(`已导出 ${filteredMembers.length} 条`);
                  }}
                >
                  导出
                </Button>,
              ]}
              request={async (params) => {
                let list = [...visibleMembers];
                if (params.oneId) {
                  list = list.filter((x) => x.oneId.includes(String(params.oneId)));
                }
                if (params.name) {
                  list = list.filter((x) => x.name.includes(String(params.name)));
                }
                if (params.phone) {
                  list = list.filter((x) => x.phoneMasked.includes(String(params.phone)));
                }
                if (params.statusSearch && params.statusSearch !== '全部') {
                  list = list.filter((x) => x.status === params.statusSearch);
                }
                if (params.centerSearch && params.centerSearch !== '全部') {
                  list = list.filter((x) => x.center === params.centerSearch);
                }
                if (params.channelSearch && params.channelSearch !== '全部') {
                  detailBenefitOnlyRef.current = false;
                  list = list.filter((x) => x.channel === params.channelSearch);
                } else if (detailBenefitOnlyRef.current) {
                  list = list.filter((x) => isBenefitChannel(x.channel));
                }
                if (params.visitedSearch && params.visitedSearch !== '全部') {
                  list = list.filter((x) => x.visited === params.visitedSearch);
                }
                if (params.participatedSearch && params.participatedSearch !== '全部') {
                  list = list.filter((x) => x.participated === params.participatedSearch);
                }
                if (params.writeOffSearch && params.writeOffSearch !== '全部') {
                  list = list.filter((x) => x.writeOff === params.writeOffSearch);
                }
                if (params.orderedSearch && params.orderedSearch !== '全部') {
                  list = list.filter((x) => x.ordered === params.orderedSearch);
                }
                if (params.amountSearch && params.amountSearch !== '全部') {
                  const hasAmount = params.amountSearch === '有';
                  list = list.filter((x) => (Number(x.orderAmount || 0) > 0) === hasAmount);
                }
                const selectionScope = JSON.stringify({
                  reachTab: params.reachTab || reachTab,
                  oneId: params.oneId || '',
                  name: params.name || '',
                  phone: params.phone || '',
                  status: params.statusSearch || '全部',
                  center: params.centerSearch || '全部',
                  channel: params.channelSearch || '全部',
                  visited: params.visitedSearch || '全部',
                  participated: params.participatedSearch || '全部',
                  writeOff: params.writeOffSearch || '全部',
                  ordered: params.orderedSearch || '全部',
                  amount: params.amountSearch || '全部',
                });
                const selectionFilters = {
                  reachTab: params.reachTab || reachTab,
                  oneId: params.oneId || '',
                  name: params.name || '',
                  phone: params.phone || '',
                  status: params.statusSearch || '全部',
                  center: params.centerSearch || '全部',
                  channel: params.channelSearch || '全部',
                  visited: params.visitedSearch || '全部',
                  participated: params.participatedSearch || '全部',
                  writeOff: params.writeOffSearch || '全部',
                  ordered: params.orderedSearch || '全部',
                  amount: params.amountSearch || '全部',
                };
                if (selectionScopeRef.current && selectionScopeRef.current !== selectionScope) {
                  setSelectedKeys([]);
                  setSelectionToken(undefined);
                  setSelectionTotalCount(0);
                  setExcludedMemberIds([]);
                }
                selectionFiltersRef.current = selectionFilters;
                selectionScopeRef.current = selectionScope;
                setFilteredMembers(list);
                return { data: list, success: true, total: list.length };
              }}
              params={{ membersLen: members.length, reachTab }}
            />
            </MaskedPhoneScope>
          </div>
        </>
      )}

      <Modal
        title={
          <TitleWithTip
            title="二次打标"
            tip="选择要打标的会员标签，可多选；没有合适的标签时点「新增二次打标标签」新建。标签统一归入「会员标签」的「二次打标」分类。"
          />
        }
        open={tagOpen}
        onCancel={() => setTagOpen(false)}
        onOk={submitSecondaryTag}
        okText="打标"
        cancelText="取消"
        destroyOnHidden
        width={560}
      >
        <div
          style={{
            marginBottom: 6,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span style={{ fontWeight: 500 }}>
            <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>打标平台
          </span>
          <Checkbox
            checked={
              secondaryTagCenterOptions.length > 0 &&
              secondaryTagCenters.length === secondaryTagCenterOptions.length
            }
            indeterminate={
              secondaryTagCenters.length > 0 &&
              secondaryTagCenters.length < secondaryTagCenterOptions.length
            }
            onChange={(event) =>
              setSecondaryTagCenters(event.target.checked ? [...secondaryTagCenterOptions] : [])
            }
          >
            全选（共 {secondaryTagCenterOptions.length} 个）
          </Checkbox>
        </div>
        <Select
          mode="multiple"
          allowClear
          style={{ width: '100%', marginBottom: 16 }}
          value={secondaryTagCenters}
          onChange={(next) => setSecondaryTagCenters(next)}
          options={secondaryTagCenterOptions.map((center) => ({ label: center, value: center }))}
          placeholder="请选择该标签归属的平台（可多选）"
          maxTagCount="responsive"
        />
        <Input.Search
          allowClear
          value={secondaryTagSearch}
          onChange={(e) => setSecondaryTagSearch(e.target.value)}
          placeholder="搜索二次打标标签名称或描述"
        />
        <div style={{ marginTop: 16, maxHeight: 280, overflowY: 'auto' }}>
          {filteredSecondaryTags.length ? (
            <Space size={[8, 8]} wrap>
              {filteredSecondaryTags.map((item) => {
                const checked = secondaryTagSelected.includes(item.tag);
                return (
                  <Tooltip key={item.tag} title={item.description || undefined}>
                    <Tag.CheckableTag
                      checked={checked}
                      onChange={(nextChecked) =>
                        setSecondaryTagSelected((prev) =>
                          nextChecked
                            ? [...new Set([...prev, item.tag])]
                            : prev.filter((tag) => tag !== item.tag),
                        )
                      }
                      style={{
                        margin: 0,
                        padding: '4px 10px',
                        border: checked ? '1px solid #1677ff' : '1px solid rgba(127,127,127,0.3)',
                        borderRadius: 16,
                      }}
                    >
                      {item.tag}
                    </Tag.CheckableTag>
                  </Tooltip>
                );
              })}
            </Space>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={
                secondaryTagLoading
                  ? '加载中…'
                  : secondaryTagOptions.length
                    ? '没有匹配的二次打标标签'
                    : '暂无二次打标标签，请先新增'
              }
            />
          )}
        </div>
        <Space style={{ marginTop: 12 }}>
          <Button
            type="link"
            style={{ paddingInline: 0 }}
            onClick={() => setCreateSecondaryTagOpen(true)}
          >
            新增二次打标标签
          </Button>
          <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
            新增后会归入「会员标签」的「二次打标」分类
          </span>
        </Space>
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
          将为已勾选的 {selectedCount} 人打上所选标签（已选 {secondaryTagSelected.length} 个）。
        </Typography.Paragraph>
      </Modal>
      <Modal
        title="新增二次打标标签"
        open={createSecondaryTagOpen}
        okText="新增并选中"
        cancelText="取消"
        onOk={createSecondaryTagDefinition}
        onCancel={() => setCreateSecondaryTagOpen(false)}
        destroyOnHidden
        width={480}
      >
        <Form layout="vertical">
          <Form.Item
            label="标签名称"
            required
            validateStatus={tagNameError ? 'error' : undefined}
            help={tagNameError}
          >
            <Input
              maxLength={60}
              value={tagName}
              placeholder="如：中秋短信触达成功人群"
              status={tagNameError ? 'error' : undefined}
              allowClear
              onChange={(e) => {
                setTagName(e.target.value);
                checkSecondaryTagName(e.target.value);
              }}
              onBlur={() => checkSecondaryTagName(tagName)}
            />
          </Form.Item>
          <Form.Item label="描述">
            <Input.TextArea
              rows={3}
              maxLength={200}
              value={tagRemark}
              placeholder="可选"
              onChange={(e) => setTagRemark(e.target.value)}
            />
          </Form.Item>
        </Form>
      </Modal>

    </PageContainer>
  );
};

export default ActivityReportPage;
