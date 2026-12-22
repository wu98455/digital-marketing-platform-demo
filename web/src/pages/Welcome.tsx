import { PageContainer } from '@ant-design/pro-components';
import { history, request, useModel } from '@umijs/max';
import {
  Button,
  Card,
  Col,
  DatePicker,
  Row,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import type { Dayjs } from 'dayjs';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AssetTrendPoint,
  ChannelUsage,
  MarketingActivityBlock,
  MarketingOverviewMetrics,
  TopActivityRow,
} from '@/utils/analyticsOverview';
import { PageLogicTitle } from '@/components/ModuleLogic';
import { listPagination } from '@/utils/listSearch';
import type { ProductSkuStats } from '@/utils/productSkuStats';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import './Welcome.less';

type Overview = {
  updatedAt?: string;
  marketingOverview: MarketingOverviewMetrics;
  activityEntryCounts: {
    designing: number;
    pendingApprove: number;
    running: number;
    finished: number;
  };
  channelUsage: ChannelUsage;
  topActivities: TopActivityRow[];
  assetTrend: AssetTrendPoint[];
  /**
   * 已结束营销活动的覆盖块：一场活动一块，高度 = 该活动选人人数；
   * 时间重叠的活动在图表上按人数上下叠放。
   * 独立右轴，量级远大于新增会员与访问人数。
   */
  marketingBlocks?: MarketingActivityBlock[];
  productSkuStats?: ProductSkuStats;
};

type RangeValue = {
  preset: string;
  custom?: [Dayjs, Dayjs] | null;
};

const MARKETING_PRESETS = [
  { label: '本月', value: 'month' },
  { label: '半年内', value: 'halfYear' },
];

const ACTIVITY_PRESETS = [
  { label: '本周', value: 'week' },
  { label: '本月', value: 'month' },
];

const ASSET_PRESETS = [
  { label: '本月', value: 'month' },
  { label: '半年内', value: 'halfYear' },
];

const CHANNEL_PRESETS = [{ label: '本月', value: 'month' }];

const PRODUCT_PRESETS = [
  { label: '本月', value: 'month' },
  { label: '近半年', value: 'halfYear' },
];

const ALL_CENTER = '全部';

/** 会员总览平台下拉的固定顺序：全部 → 四个小程序 → 四个景区 */
const MEMBER_CENTER_ORDER = [
  '文旅荟',
  '国企优品',
  '山城工惠',
  '长寿工惠',
  '乐和乐都',
  '阿依河',
  '金刀峡',
  '乌江画廊景区',
];

const tip = (text: string) => (
  <Tooltip title={text}>
    <QuestionCircleOutlined style={{ marginLeft: 4, color: 'rgba(0,0,0,0.45)' }} />
  </Tooltip>
);

const encodeRange = (r: RangeValue) => {
  if (r.preset === 'custom' && r.custom?.[0] && r.custom?.[1]) {
    return `custom:${r.custom[0].format('YYYY-MM-DD')}_${r.custom[1].format('YYYY-MM-DD')}`;
  }
  return r.preset;
};

const SectionRangeFilter: React.FC<{
  presets: { label: string; value: string }[];
  value: RangeValue;
  onChange: (next: RangeValue) => void;
}> = ({ presets, value, onChange }) => (
  <Space size={8} wrap>
    {presets.map((p) => (
      <Button
        key={p.value}
        size="small"
        type={value.preset === p.value ? 'primary' : 'default'}
        onClick={() => onChange({ preset: p.value, custom: null })}
      >
        {p.label}
      </Button>
    ))}
    <DatePicker.RangePicker
      size="small"
      value={value.custom || undefined}
      onChange={(dates) => {
        if (dates?.[0] && dates?.[1]) {
          onChange({ preset: 'custom', custom: [dates[0], dates[1]] });
        } else {
          onChange({ preset: presets[0]?.value || 'month', custom: null });
        }
      }}
    />
  </Space>
);

/** 左轴：新增会员数与访问人数；右轴：已结束营销活动的选人人数（一场一块平顶色块）。 */
const DualLineChart: React.FC<{
  data: AssetTrendPoint[];
  blocks: MarketingActivityBlock[];
}> = ({ data, blocks }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const height = 300;
  /** 右侧留出右轴刻度文字 */
  const pad = { top: 28, right: 58, bottom: 42, left: 52 };
  const innerW = Math.max(40, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const apply = () => setWidth(Math.max(320, el.clientWidth));
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** 轴最大值取整：1 / 1.5 / 2 / 2.5 / 3 / 4 / 5 / 7.5 / 10 的整数倍 */
  const niceStep = (value: number, segments: number) => {
    if (value <= 0) return 0;
    const rough = value / segments;
    const exp = Math.pow(10, Math.floor(Math.log10(rough)));
    const n = rough / exp;
    const mult =
      n <= 1 ? 1 : n <= 1.5 ? 1.5 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 3 ? 3 : n <= 4 ? 4 : n <= 5 ? 5 : n <= 7.5 ? 7.5 : 10;
    return mult * exp;
  };
  const fmtWan = (value: number) =>
    value >= 10000
      ? `${(value / 10000).toFixed(value % 10000 === 0 ? 0 : 1)}万`
      : value.toLocaleString();

  const {
    pathNew,
    pathVisit,
    blockShapes,
    leftTicks,
    rightTicks,
    xAt,
    yLeft,
    yRight,
    hasEvent,
  } = useMemo(() => {
    /** 横轴按天铺满：首日 00:00 ~ 末日 23:59，刻度仍落在每天中午 */
    const dayStart = (date: string) => new Date(`${date}T00:00:00`).getTime();
    const dayEnd = (date: string) => new Date(`${date}T23:59:59`).getTime();
    const dayNoon = (date: string) => new Date(`${date}T12:00:00`).getTime();
    const firstTime = data.length ? dayStart(data[0].date) : 0;
    const lastTime = data.length ? dayEnd(data[data.length - 1].date) : firstTime;
    const xForTime = (time: number) => {
      if (!data.length || firstTime === lastTime) return pad.left + innerW / 2;
      const ratio = (time - firstTime) / (lastTime - firstTime);
      return pad.left + Math.max(0, Math.min(1, ratio)) * innerW;
    };
    const xForDate = (date: string) => xForTime(dayNoon(date));
    const xOf = (i: number) => xForDate(data[i]?.date || '');
    const baseY = pad.top + innerH;
    const yOf = (v: number, max: number) => baseY - (v / Math.max(1, max)) * innerH;
    if (!data.length) {
      return {
        pathNew: '',
        pathVisit: '',
        blockShapes: [] as {
          key: string;
          id: string;
          from: string;
          lastDay: string;
          audienceUsers: number;
          y: number;
          midY: number;
          area: string;
          top: string;
        }[],
        leftTicks: [] as number[],
        rightTicks: [] as number[],
        xAt: xOf,
        yLeft: (v: number) => yOf(v, 1),
        yRight: (v: number) => yOf(v, 1),
        hasEvent: false,
      };
    }
    const segments = 4;
    const maxLeft = Math.max(1, ...data.map((d) => d.newMembers), ...data.map((d) => d.visitUsers));
    const leftMax = niceStep(maxLeft, segments) * segments || segments;

    /** 日期加减（只取日期部分，避免时区偏移） */
    const dayShift = (date: string, days: number) => {
      const d = new Date(`${date}T00:00:00`);
      d.setDate(d.getDate() + days);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
        d.getDate(),
      ).padStart(2, '0')}`;
    };

    /**
     * 按日期断点把活动分层堆叠：
     * 1. 一场已结束活动仍是一块平顶，左右边界 = 开始日 00:00 / 结束日 23:59；
     * 2. 区间内有交集时按选人人数从少到多自下而上叠放，低块不会被高块压住，
     *    每层的层高仍然是该场活动的选人人数；
     * 3. 没有交集的区间各自独立成层，底部贴横轴。
     */
    const bounds = new Set<string>();
    blocks.forEach((block) => {
      bounds.add(block.startDate);
      bounds.add(dayShift(block.endDate, 1));
    });
    const sortedBounds = Array.from(bounds).sort();
    const stackSegments: {
      id: string;
      from: string;
      lastDay: string;
      layers: { id: string; bottom: number; top: number; audienceUsers: number }[];
      total: number;
    }[] = [];
    for (let i = 0; i < sortedBounds.length - 1; i += 1) {
      const from = sortedBounds[i];
      const lastDay = dayShift(sortedBounds[i + 1], -1);
      const active = blocks
        .filter((block) => block.startDate <= from && block.endDate >= from)
        .sort((a, b) => a.audienceUsers - b.audienceUsers || a.id.localeCompare(b.id));
      if (!active.length) continue;
      let acc = 0;
      const layers = active.map((block) => {
        const bottom = acc;
        acc += block.audienceUsers;
        return { id: block.id, bottom, top: acc, audienceUsers: block.audienceUsers };
      });
      stackSegments.push({ id: `${from}_${lastDay}`, from, lastDay, layers, total: acc });
    }

    /** 右轴刻度取堆叠后的最高点，重叠区也不会顶出画布 */
    const maxRight = Math.max(0, ...stackSegments.map((seg) => seg.total));
    const rightMax = niceStep(maxRight, segments) * segments;
    const yLeftFn = (v: number) => yOf(v, leftMax);
    const yRightFn = (v: number) => yOf(v, rightMax || 1);
    const toPath = (key: 'newMembers' | 'visitUsers') =>
      data
        .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yLeftFn(d[key]).toFixed(1)}`)
        .join(' ');

    const blockShapes = stackSegments.flatMap((seg) => {
      const x1 = xForTime(dayStart(seg.from));
      const x2 = Math.max(x1 + 3, xForTime(dayEnd(seg.lastDay)));
      return seg.layers.map((layer) => {
        const yTop = yRightFn(layer.top);
        const yBottom = yRightFn(layer.bottom);
        return {
          key: `${seg.from}_${layer.id}`,
          id: layer.id,
          from: seg.from,
          lastDay: seg.lastDay,
          audienceUsers: layer.audienceUsers,
          y: yTop,
          midY: (yTop + yBottom) / 2,
          area:
            `M ${x1.toFixed(1)} ${yTop.toFixed(1)} ` +
            `H ${x2.toFixed(1)} V ${yBottom.toFixed(1)} H ${x1.toFixed(1)} Z`,
          top: `M ${x1.toFixed(1)} ${yTop.toFixed(1)} H ${x2.toFixed(1)}`,
        };
      });
    });

    return {
      pathNew: toPath('newMembers'),
      pathVisit: toPath('visitUsers'),
      blockShapes,
      leftTicks: Array.from({ length: segments + 1 }, (_, i) => (leftMax / segments) * i),
      rightTicks:
        rightMax > 0
          ? Array.from({ length: segments + 1 }, (_, i) => (rightMax / segments) * i)
          : [],
      xAt: xOf,
      yLeft: yLeftFn,
      yRight: yRightFn,
      hasEvent: blockShapes.length > 0,
    };
  }, [data, blocks, innerH, innerW, pad.left, pad.top]);

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!data.length) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = width / rect.width;
    const x = (e.clientX - rect.left) * scaleX;
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < data.length; i += 1) {
      const dist = Math.abs(xAt(i) - x);
      if (dist < bestDist) {
        bestDist = dist;
        best = i;
      }
    }
    setHoverIdx(best);
  };

  if (!data.length) {
    return <Typography.Text type="secondary">暂无趋势数据</Typography.Text>;
  }

  const labelCount = Math.min(12, Math.max(8, data.length));
  const labelStep = Math.max(1, Math.floor((data.length - 1) / (labelCount - 1)));
  const hover = hoverIdx !== null ? data[hoverIdx] : null;
  const hoverX = hoverIdx !== null ? xAt(hoverIdx) : 0;
  const hoverBlocks = hover
    ? blocks.filter((block) => block.startDate <= hover.date && hover.date <= block.endDate)
    : [];
  const tipLeft = Math.min(Math.max(hoverX + 8, pad.left), width - 270);

  return (
    <div className="asset-trend-chart" ref={wrapRef}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="新增会员数、访问人数趋势，以及已结束营销活动的选人人数色块；活动人数对应右侧刻度"
        className="asset-trend-svg"
        onMouseMove={onMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <defs>
          <linearGradient id="eventArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#722ed1" stopOpacity={0.3} />
            <stop offset="100%" stopColor="#722ed1" stopOpacity={0.03} />
          </linearGradient>
        </defs>
        {leftTicks.map((t, i) => {
          const y = yLeft(t);
          return (
            <g key={`l-${i}`}>
              <line
                x1={pad.left}
                x2={pad.left + innerW}
                y1={y}
                y2={y}
                stroke="#f0f0f0"
                strokeWidth={1}
              />
              <text
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize={11}
                fill="rgba(0,0,0,0.45)"
              >
                {Math.round(t).toLocaleString()}
              </text>
              {hasEvent ? (
                <text
                  x={pad.left + innerW + 8}
                  y={y + 4}
                  textAnchor="start"
                  fontSize={11}
                  fill="rgba(114,46,209,0.72)"
                >
                  {fmtWan(Math.round(rightTicks[i] ?? 0))}
                </text>
              ) : null}
            </g>
          );
        })}
        {hasEvent
          ? blockShapes.map((shape) => (
              <g key={shape.key}>
                <path d={shape.area} fill="url(#eventArea)" stroke="#fff" strokeWidth={1.2} />
                <path d={shape.top} fill="none" stroke="#722ed1" strokeWidth={1.5} />
              </g>
            ))
          : null}
        <path d={pathVisit} fill="none" stroke="#1677ff" strokeWidth={2} />
        <path d={pathNew} fill="none" stroke="#fa8c16" strokeWidth={2} />
        {data.map((d, i) =>
          i % labelStep === 0 || i === data.length - 1 ? (
            <text
              key={d.date}
              x={xAt(i)}
              y={height - 10}
              textAnchor="middle"
              fontSize={11}
              fill="rgba(0,0,0,0.45)"
            >
              {d.date.slice(5)}
            </text>
          ) : null,
        )}
        <rect x={pad.left} y={pad.top} width={innerW} height={innerH} fill="transparent" />
        {hoverIdx !== null && hover ? (
          <g pointerEvents="none">
            <line
              x1={hoverX}
              x2={hoverX}
              y1={pad.top}
              y2={pad.top + innerH}
              stroke="rgba(0,0,0,0.35)"
              strokeWidth={1}
              strokeDasharray="4 3"
            />
            <circle cx={hoverX} cy={yLeft(hover.visitUsers)} r={4} fill="#1677ff" />
            <circle cx={hoverX} cy={yLeft(hover.newMembers)} r={4} fill="#fa8c16" />
            {hasEvent && hoverBlocks.length
              ? blockShapes
                  .filter((shape) => shape.from <= hover.date && hover.date <= shape.lastDay)
                  .slice(0, 4)
                  .map((shape) => (
                    <circle
                      key={shape.key}
                      cx={hoverX}
                      cy={shape.midY}
                      r={3}
                      fill="#722ed1"
                      stroke="#fff"
                      strokeWidth={1}
                    />
                  ))
              : null}
          </g>
        ) : null}
      </svg>
      {hover ? (
        <div className="asset-trend-tooltip" style={{ left: tipLeft, top: 8 }}>
          <div className="asset-trend-tooltip-date">{hover.date}</div>
          <div>
            <span className="dot is-new" />
            新增会员数 {hover.newMembers.toLocaleString()}
          </div>
          <div>
            <span className="dot is-visit" />
            访问人数 {hover.visitUsers.toLocaleString()}
          </div>
          {hasEvent && hoverBlocks.length ? (
            <div className="asset-trend-tooltip-events">
              {hoverBlocks.slice(0, 3).map((block) => (
                <div key={block.id} className="event-row">
                  <span className="dot is-event" />
                  <span className="event-name" title={block.timeText}>
                    {block.name}
                  </span>
                  <b>{block.audienceUsers.toLocaleString()}</b> 人
                </div>
              ))}
              {hoverBlocks.length > 3 ? (
                <div className="event-more">另有 {hoverBlocks.length - 3} 场活动</div>
              ) : null}
              {hoverBlocks.length > 1 ? (
                <div className="event-total">
                  合计覆盖{' '}
                  <b>
                    {hoverBlocks
                      .reduce((sum, block) => sum + block.audienceUsers, 0)
                      .toLocaleString()}
                  </b>{' '}
                  人（上下叠加）
                </div>
              ) : null}
              <div className="event-hint">
                <span className="axis-hint">选人人数 · 右轴</span>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
      <div className="asset-trend-legend">
        <span className="legend-item">
          <i className="legend-line is-new" />
          新增会员数
        </span>
        <span className="legend-item">
          <i className="legend-line is-visit" />
          访问人数
        </span>
        <span className="legend-item">
          <i className="legend-area is-event" />
          营销活动选人人数（右轴）
        </span>
      </div>
    </div>
  );
};

const AnalyticsPage: React.FC = () => {
  const { centers: allowed } = useAllowedCenters();
  const { initialState } = useModel('@@initialState');
  const currentUsername = String((initialState as any)?.currentUser?.username || '');
  const [centerFilter, setCenterFilter] = useState<string>(ALL_CENTER);
  const [salesRange, setSalesRange] = useState<RangeValue>({ preset: 'month', custom: null });
  const [topRange, setTopRange] = useState<RangeValue>({ preset: 'week', custom: null });
  const [assetRange, setAssetRange] = useState<RangeValue>({ preset: 'month', custom: null });
  const [channelRange, setChannelRange] = useState<RangeValue>({ preset: 'month', custom: null });
  const [productRange, setProductRange] = useState<RangeValue>({ preset: 'month', custom: null });
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(false);
  const [actPage, setActPage] = useState({ current: 1, pageSize: listPagination.defaultPageSize });

  /** 页面其余模块始终用角色全部平台；会员总览单独传 memberCenters */
  const pageCentersParam = useMemo(() => allowed.join(','), [allowed]);
  const memberCentersParam = useMemo(() => {
    if (!allowed.length) return '';
    if (!centerFilter || centerFilter === ALL_CENTER) return allowed.join(',');
    return centerFilter;
  }, [allowed, centerFilter]);

  const salesRangeKey = encodeRange(salesRange);
  const topRangeKey = encodeRange(topRange);
  const assetRangeKey = encodeRange(assetRange);
  const channelRangeKey = encodeRange(channelRange);
  const productRangeKey = encodeRange(productRange);

  const loadPage = useCallback(async () => {
    if (!allowed.length) {
      setData(null);
      return;
    }
    setLoading(true);
    try {
      const res = await request<{ data: Overview }>('/api/analytics/overview', {
        params: {
          centers: pageCentersParam,
          memberCenters: memberCentersParam,
          salesRange: salesRangeKey,
          topRange: topRangeKey,
          assetRange: assetRangeKey,
          channelRange: channelRangeKey,
          productRange: productRangeKey,
          activityCreator: currentUsername,
        },
      });
      setData(res.data);
      setActPage((p) => ({ ...p, current: 1 }));
    } catch {
      message.error('加载首页数据失败');
    } finally {
      setLoading(false);
    }
  }, [
    allowed,
    pageCentersParam,
    memberCentersParam,
    salesRangeKey,
    topRangeKey,
    assetRangeKey,
    channelRangeKey,
    productRangeKey,
    currentUsername,
  ]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const marketing = data?.marketingOverview;
  const channel = data?.channelUsage;
  const productStats = data?.productSkuStats;
  const showCommerce = !!marketing?.showCommerceMetrics;

  const goActivityList = (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : '';
    history.push(`/crowd-marketing/activity${q}`);
  };

  if (!allowed.length) {
    return (
      <PageContainer title={false}>
        <Card>
          <Typography.Title level={4}>首页</Typography.Title>
          <Typography.Paragraph type="secondary">
            当前账号角色未配置平台数据权限，请联系管理员在「系统管理 · 角色权限」中勾选平台。
          </Typography.Paragraph>
        </Card>
      </PageContainer>
    );
  }

  const entry = data?.activityEntryCounts;
  const entryItems = [
    { key: 'designing', label: '设计中', count: entry?.designing, status: '草稿' },
    { key: 'pending', label: '待审批', count: entry?.pendingApprove, status: '待审批' },
    { key: 'running', label: '运行中', count: entry?.running, status: '进行中' },
    { key: 'done', label: '运行完成', count: entry?.finished, status: '已结束' },
  ];

  const centerSelectOptions = [
    { label: ALL_CENTER, value: ALL_CENTER },
    // 按产品指定顺序排列，仅保留当前角色有权限的平台
    ...[
      ...MEMBER_CENTER_ORDER.filter((c) => allowed.includes(c as any)),
      ...allowed.filter((c) => !MEMBER_CENTER_ORDER.includes(c)),
    ].map((c) => ({ label: c, value: c })),
  ];

  return (
    <PageContainer title={false} className="analytics-page">
      <div style={{ marginBottom: 12 }}>
        <PageLogicTitle title="首页" moduleId="analytics" />
      </div>
      <Card
        className="analytics-section"
        loading={loading}
        title="会员总览"
        extra={
          <Space size={12} wrap>
            <SectionRangeFilter
              presets={MARKETING_PRESETS}
              value={salesRange}
              onChange={setSalesRange}
            />
            <Space size={8}>
              <span className="analytics-filter-label">平台</span>
              <Select
                style={{ minWidth: 160 }}
                options={centerSelectOptions}
                value={centerFilter}
                onChange={(v) => setCenterFilter(v || ALL_CENTER)}
                placeholder="选择平台"
                /** 下拉展开 9 项（全部 + 8 个平台）无需滚动：9 × 32px 行高 */
                listHeight={9 * 32}
              />
            </Space>
          </Space>
        }
      >
        <span className="sales-updated">数据更新至：{data?.updatedAt || '--'}</span>
        <div className={`sales-grid ${showCommerce ? 'sales-grid-5' : 'sales-grid-2'}`}>
          <div className="sales-metric is-hero">
            <div className="sales-metric-label">
              累计会员数
              {tip('平台累计注册会员')}
            </div>
            <div className="sales-metric-value">
              {(marketing?.memberTotal ?? 0).toLocaleString()}
              <span className="metric-unit">人</span>
            </div>
          </div>
          <div className="sales-metric">
            <div className="sales-metric-label">
              新增会员数
              {tip('按新增会员表的注册日期统计')}
            </div>
            <div className="sales-metric-value">
              {(marketing?.newMembers ?? 0).toLocaleString()}
              <span className="metric-unit">人</span>
            </div>
          </div>
          {showCommerce ? (
            <>
              <div className="sales-metric">
                <div className="sales-metric-label">
                  访问人数
                  {tip('按用户行为表的访问日期统计；仅小程序平台有此指标')}
                </div>
                <div className="sales-metric-value">
                  {(marketing?.visitUsers ?? 0).toLocaleString()}
                  <span className="metric-unit">人</span>
                </div>
              </div>
              <div className="sales-metric">
                <div className="sales-metric-label">
                  销售金额
                  {tip('按订单表统计，剔除已取消订单、全退款与部分退款；仅小程序平台有此指标')}
                </div>
                <div className="sales-metric-value">
                  ¥{(marketing?.salesAmount ?? 0).toLocaleString()}
                </div>
              </div>
              <div className="sales-metric">
                <div className="sales-metric-label">
                  订单数量
                  {tip('按订单表统计，剔除已取消订单与全退款；仅小程序平台有此指标')}
                </div>
                <div className="sales-metric-value">
                  {(marketing?.orderCount ?? 0).toLocaleString()}
                  <span className="metric-unit">笔</span>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </Card>

      <Row gutter={[16, 16]} className="analytics-pair" align="stretch">
        <Col xs={24} lg={10} className="analytics-pair-col">
          <Card
            title={
              <span>
                营销活动入口
                {tip('仅统计当前登录账号创建的营销活动，不包含其他账号的活动统计。')}
              </span>
            }
            loading={loading}
          >
            <div className="entry-grid">
              {entryItems.map((item) => (
                <div
                  key={item.key}
                  className="entry-tile"
                  role="button"
                  tabIndex={0}
                  onClick={() => goActivityList(item.status)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') goActivityList(item.status);
                  }}
                >
                  <div className="entry-tile-label">{item.label}</div>
                  <div className="entry-tile-value">
                    {item.count ?? 0}
                    <span className="entry-tile-suffix">个</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </Col>
        <Col xs={24} lg={14} className="analytics-pair-col">
          <Card
            title={
              <span>
                通道用量
                {tip(
                  '短信、订阅消息、积分、储值、优惠券发放五个通道均按累计总量统计，覆盖全部人员参与的营销活动，不按当前登录账号过滤。',
                )}
              </span>
            }
            loading={loading}
            extra={
              <SectionRangeFilter
                presets={CHANNEL_PRESETS}
                value={channelRange}
                onChange={setChannelRange}
              />
            }
          >
            <div className="channel-usage-grid">
              <div
                className="channel-panel channel-panel-clickable"
                role="button"
                tabIndex={0}
                onClick={() => history.push('/analytics/sms-send-detail')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    history.push('/analytics/sms-send-detail');
                  }
                }}
              >
                <div className="channel-panel-meta">
                  短信发送
                  <span className="channel-panel-link">查看明细</span>
                </div>
                <div className="channel-panel-value">
                  {(channel?.smsSent ?? 0).toLocaleString()}
                  <span className="entry-tile-suffix">条</span>
                </div>
              </div>
              <div className="channel-panel">
                <div className="channel-panel-meta">订阅消息推送</div>
                <div className="channel-panel-value">
                  {(channel?.officialAccountPushes ?? 0).toLocaleString()}
                  <span className="entry-tile-suffix">次</span>
                </div>
              </div>
              <div className="channel-panel">
                <div className="channel-panel-meta">
                  积分发放
                  {tip('仅统计文旅荟会员的积分发放，其他平台不适用。')}
                </div>
                <div className="channel-panel-value">
                  {(channel?.pointsIssued ?? 0).toLocaleString()}
                  <span className="entry-tile-suffix">分</span>
                </div>
              </div>
              <div className="channel-panel">
                <div className="channel-panel-meta">
                  充值优品值
                  {tip('对应营销活动画布中的「充值」触达，仅国企优品、山城工惠会员适用；1 优品值 = 1 元。')}
                </div>
                <div className="channel-panel-value">
                  {((channel?.storedValueIssued ?? 0) / 10000).toLocaleString(undefined, {
                    maximumFractionDigits: 1,
                  })}
                  <span className="entry-tile-suffix">万元</span>
                </div>
              </div>
              <div className="channel-panel">
                <div className="channel-panel-meta">优惠券发放</div>
                <div className="channel-panel-value">
                  {(channel?.couponIssued ?? 0).toLocaleString()}
                  <span className="entry-tile-suffix">张</span>
                </div>
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      <Card
        className="analytics-section"
        title={
          <span>
            营销活动
            {tip(
              '仅展示进行中、已结束且含短信触达节点的活动；活动有多个短信节点时点「+」展开，未展开为该活动所有短信节点之和。',
            )}
          </span>
        }
        loading={loading}
        extra={
          <SectionRangeFilter presets={ACTIVITY_PRESETS} value={topRange} onChange={setTopRange} />
        }
      >
        <Table
          className="analytics-table analytics-activity-tree"
          size="middle"
          rowKey="id"
          scroll={{ x: 1180 }}
          dataSource={data?.topActivities || []}
          key={`act-${encodeRange(topRange)}-${actPage.current}`}
          expandable={{
            defaultExpandAllRows: false,
            indentSize: 18,
          }}
          pagination={{
            ...listPagination,
            current: actPage.current,
            pageSize: actPage.pageSize,
            onChange: (current, pageSize) => setActPage({ current, pageSize }),
            showTotal: (total) => `共 ${total} 条`,
          }}
          columns={[
            {
              title: '序号',
              width: 64,
              align: 'center',
              render: (_: unknown, row: TopActivityRow) => {
                if (row.id.includes('::')) return '';
                const idx = (data?.topActivities || []).findIndex((r) => r.id === row.id);
                return idx < 0 ? '' : idx + 1;
              },
            },
            {
              title: '活动名称',
              dataIndex: 'name',
              ellipsis: true,
              width: 220,
              render: (_, row) => {
                const isReachChild = row.id.includes('::');
                const activityId = isReachChild ? row.id.split('::')[0] : row.id;
                return (
                  <a
                    className={isReachChild ? 'activity-link-child' : undefined}
                    onClick={() =>
                      history.push(`/crowd-marketing/activity/report/${activityId}`)
                    }
                  >
                    {isReachChild ? `触达 · ${row.name}` : row.name}
                  </a>
                );
              },
            },
            {
              title: '状态',
              dataIndex: 'status',
              width: 88,
              render: (v: string, row) =>
                row.id.includes('::') ? null : (
                  <Tag color={v === '进行中' ? 'processing' : 'default'}>{v}</Tag>
                ),
            },
            {
              title: '触达人数',
              dataIndex: 'reachUsers',
              width: 110,
              align: 'right',
              render: (v: number) => v.toLocaleString(),
            },
            {
              title: (
                <span>
                  访问人数
                  {tip('通过短信链接访问专题活动的人数')}
                </span>
              ),
              dataIndex: 'visitUsers',
              width: 112,
              align: 'right',
              render: (v?: number) => (v == null ? '--' : v.toLocaleString()),
            },
            {
              title: (
                <span>
                  参与人数
                  {tip('通过短信链接参与专题活动的人数')}
                </span>
              ),
              dataIndex: 'participateUsers',
              width: 112,
              align: 'right',
              render: (v?: number) => (v == null ? '--' : v.toLocaleString()),
            },
            {
              title: (
                <span>
                  转化人数
                  {tip('活动开始后访问过活动的人员在 30 天内完成支付的人数')}
                </span>
              ),
              dataIndex: 'convertUsers',
              width: 112,
              align: 'right',
              render: (v?: number) => (v == null ? '--' : v.toLocaleString()),
            },
            {
              title: '营销方式',
              dataIndex: 'channel',
              width: 140,
              ellipsis: true,
            },
            {
              title: '活动时间',
              dataIndex: 'activityTime',
              width: 210,
              className: 'col-activity-time',
            },
          ]}
        />
      </Card>

      <Card
        className="analytics-section"
        title={
          <span>
            商品经营概览
            {tip(
              '以「商品下的子规格（SKU）」为统计单位，与商品数不是同一层级；统计范围限定为当前账号可见平台。',
            )}
          </span>
        }
        loading={loading}
        extra={
          <SectionRangeFilter
            presets={PRODUCT_PRESETS}
            value={productRange}
            onChange={setProductRange}
          />
        }
      >
        <div className="sales-grid">
          <div className="sales-metric is-hero">
            <div className="sales-metric-label">
              交易商品数（SKU）
              {tip(
                '区间内至少产生过一次下单的子规格数量，按子规格去重：同一子规格多次下单只计 1 个；已取消、已退款订单不计入。',
              )}
            </div>
            <div className="sales-metric-value">
              {(productStats?.tradedSkuCount ?? 0).toLocaleString()}
              <span className="metric-unit">个</span>
            </div>
          </div>
          <div className="sales-metric">
            <div className="sales-metric-label">
              累计商品数（SKU）
              {tip(
                '截至区间最后一天已创建的子规格总量，含区间之前创建的存量；不区分上下架，已下架的仍计入；只要商品持续上新就只增不减。',
              )}
            </div>
            <div className="sales-metric-value">
              {(productStats?.totalSkuCount ?? 0).toLocaleString()}
              <span className="metric-unit">个</span>
            </div>
          </div>
          <div className="sales-metric">
            <div className="sales-metric-label">
              新增商品数（SKU）
              {tip(
                '子规格创建日期落在所选区间内、且当前处于上架状态的数量；已下架的子规格不计入（含区间内新建后又下架的）。',
              )}
            </div>
            <div className="sales-metric-value">
              {(productStats?.newSkuCount ?? 0).toLocaleString()}
              <span className="metric-unit">个</span>
            </div>
          </div>
        </div>
      </Card>

      <Card
        className="analytics-section"
        title={
          <span>
            会员与访问趋势
            {tip(
              '不区分当前登录账号，统计长寿工惠、山城工惠、国企优品、文旅荟四个平台的全量会员与访问数据。紫色色块为已结束营销活动的选人人数，用右侧刻度：一场活动按自己的开始～结束时间铺一块平顶，块内高度恒定、不做逐日累加。多场活动时间有重叠时按人数上下叠放（人数少的在下），每层的层高仍是该场活动的选人人数，互相不会被遮挡，重叠区最高点即当天几场之和；没有活动的日期留空。悬停可看当天每场活动的人数与合计。',
            )}
          </span>
        }
        loading={loading}
        extra={
          <SectionRangeFilter
            presets={ASSET_PRESETS}
            value={assetRange}
            onChange={setAssetRange}
          />
        }
      >
        <DualLineChart data={data?.assetTrend || []} blocks={data?.marketingBlocks || []} />
      </Card>
    </PageContainer>
  );
};

export default AnalyticsPage;
