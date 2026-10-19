import { PageContainer } from '@ant-design/pro-components';
import { history, request } from '@umijs/max';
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
  MarketingOverviewMetrics,
  TopActivityRow,
} from '@/utils/analyticsOverview';
import { PageLogicTitle } from '@/components/ModuleLogic';
import { listPagination } from '@/utils/listSearch';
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

const ALL_CENTER = '全部';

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

/** 自适应交互双折线图：悬停竖线 + 数值提示 */
const DualLineChart: React.FC<{ data: AssetTrendPoint[] }> = ({ data }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const height = 300;
  const pad = { top: 28, right: 20, bottom: 40, left: 52 };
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

  const { maxY, pathNew, pathVisit, ticks, xAt, yAt } = useMemo(() => {
    const xOf = (i: number) =>
      pad.left + (data.length <= 1 ? innerW / 2 : (i / (data.length - 1)) * innerW);
    const yOf = (v: number, max: number) => pad.top + innerH - (v / max) * innerH;
    if (!data.length) {
      return {
        maxY: 1,
        pathNew: '',
        pathVisit: '',
        ticks: [] as number[],
        xAt: xOf,
        yAt: (v: number) => yOf(v, 1),
      };
    }
    const maxVal = Math.max(
      1,
      ...data.map((d) => d.newMembers),
      ...data.map((d) => d.visitUsers),
    );
    const niceMax = Math.ceil(maxVal / 50) * 50 || 50;
    const toPath = (key: 'newMembers' | 'visitUsers') =>
      data
        .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(d[key], niceMax).toFixed(1)}`)
        .join(' ');
    const tickCount = 5;
    const ticksArr = Array.from({ length: tickCount + 1 }, (_, i) =>
      Math.round((niceMax * i) / tickCount),
    );
    return {
      maxY: niceMax,
      pathNew: toPath('newMembers'),
      pathVisit: toPath('visitUsers'),
      ticks: ticksArr,
      xAt: xOf,
      yAt: (v: number) => yOf(v, niceMax),
    };
  }, [data, innerH, innerW, pad.left, pad.top]);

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

  /** X 轴刻度约 10～12 个 */
  const labelCount = Math.min(12, Math.max(8, data.length));
  const labelStep = Math.max(1, Math.floor((data.length - 1) / (labelCount - 1)));
  const hover = hoverIdx !== null ? data[hoverIdx] : null;
  const hoverX = hoverIdx !== null ? xAt(hoverIdx) : 0;
  const tipLeft = Math.min(Math.max(hoverX + 8, pad.left), width - 168);

  return (
    <div className="asset-trend-chart" ref={wrapRef}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        className="asset-trend-svg"
        onMouseMove={onMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        {ticks.map((t) => {
          const y = yAt(t);
          return (
            <g key={t}>
              <line
                x1={pad.left}
                x2={pad.left + innerW}
                y1={y}
                y2={y}
                stroke="#f0f0f0"
                strokeWidth={1}
              />
              <text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize={11} fill="rgba(0,0,0,0.45)">
                {t.toLocaleString()}
              </text>
            </g>
          );
        })}
        <path d={pathVisit} fill="none" stroke="#1677ff" strokeWidth={2} />
        <path d={pathNew} fill="none" stroke="#fa8c16" strokeWidth={2} />
        {data.map((d, i) =>
          i % labelStep === 0 || i === data.length - 1 ? (
            <text
              key={d.date}
              x={xAt(i)}
              y={height - 12}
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
            <circle cx={hoverX} cy={yAt(hover.visitUsers)} r={4} fill="#1677ff" />
            <circle cx={hoverX} cy={yAt(hover.newMembers)} r={4} fill="#fa8c16" />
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
      </div>
    </div>
  );
};

const AnalyticsPage: React.FC = () => {
  const { options: centerOptions, centers: allowed } = useAllowedCenters();
  const [centerFilter, setCenterFilter] = useState<string>(ALL_CENTER);
  const [salesRange, setSalesRange] = useState<RangeValue>({ preset: 'month', custom: null });
  const [topRange, setTopRange] = useState<RangeValue>({ preset: 'week', custom: null });
  const [assetRange, setAssetRange] = useState<RangeValue>({ preset: 'month', custom: null });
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
        },
      });
      setData(res.data);
      setActPage((p) => ({ ...p, current: 1 }));
    } catch {
      message.error('加载首页数据失败');
    } finally {
      setLoading(false);
    }
  }, [allowed, pageCentersParam, memberCentersParam, salesRangeKey, topRangeKey, assetRangeKey]);

  useEffect(() => {
    loadPage();
  }, [loadPage]);

  const marketing = data?.marketingOverview;
  const channel = data?.channelUsage;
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
    { key: 'running', label: '执行中', count: entry?.running, status: '进行中' },
    { key: 'done', label: '执行完成', count: entry?.finished, status: '已结束' },
  ];

  const centerSelectOptions = [
    { label: ALL_CENTER, value: ALL_CENTER },
    ...centerOptions,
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
                  {tip('订单金额，剔除退款与取消支付；仅小程序平台有此指标')}
                </div>
                <div className="sales-metric-value">
                  ¥{(marketing?.salesAmount ?? 0).toLocaleString()}
                </div>
              </div>
              <div className="sales-metric">
                <div className="sales-metric-label">
                  订单数量
                  {tip('订单表统计，剔除已取消订单；仅小程序平台有此指标')}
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
        <Col xs={24} lg={14} className="analytics-pair-col">
          <Card title="营销活动入口" loading={loading}>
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
        <Col xs={24} lg={10} className="analytics-pair-col">
          <Card title="通道用量" loading={loading}>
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
                <div className="channel-panel-meta">企微推送</div>
                <div className="channel-panel-value">
                  {(channel?.wecomPushes ?? 0).toLocaleString()}
                  <span className="entry-tile-suffix">次</span>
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
            {tip('仅展示进行中、已结束的活动；草稿 / 待审批 / 已通过 / 已暂停 / 已驳回等不展示。')}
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
          scroll={{ x: 1000 }}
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
              title: '访问人数',
              dataIndex: 'visitUsers',
              width: 96,
              align: 'right',
              render: (v: number) => v.toLocaleString(),
            },
            {
              title: '参与人数',
              dataIndex: 'participateUsers',
              width: 96,
              align: 'right',
              render: (v: number) => v.toLocaleString(),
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
            会员与访问趋势
            {tip('折线指标数据来自 长寿工惠、山城工惠、国企优品、文旅惠 小程序。')}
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
        <DualLineChart data={data?.assetTrend || []} />
      </Card>
    </PageContainer>
  );
};

export default AnalyticsPage;
