import type { ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProCard, ProDescriptions, ProTable } from '@ant-design/pro-components';
import { history, request, useParams } from '@umijs/max';
import {
  Button,
  Card,
  Col,
  Input,
  Modal,
  Row,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import CenterTags from '@/components/CenterTags';
import { MaskedPhone, MaskedPhoneScope } from '@/components/MaskedPhone';
import { PageLogicTitle } from '@/components/ModuleLogic';
import { colorForGroup, flattenGroups, useTagCatalog } from '@/components/Tagging';
import { CUSTOMER_TAG_DESCRIPTIONS } from '@/components/Tagging/catalogs';
import { MARKETING_CENTERS } from '@/utils/centers';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import { pageHeader } from '@/utils/pageHeader';
import { centersIntersect } from '@/utils/resourceAccess';
import {
  countManualMemberTagUsage,
  deleteManualMemberTagDefinition,
  listManualMemberTagAssignments,
  listManualMemberTagDefinitions,
  updateManualMemberTagDefinition,
} from '@/utils/entityTagStore';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import { displayUserName } from '@/utils/userDisplay';

type TagMember = {
  id: string;
  oneId: string;
  name: string;
  phone?: string;
  phoneMasked: string;
  centers: string[];
  taggedAt: string;
};

function downloadTagMembersCsv(filename: string, rows: TagMember[]) {
  const header = ['人员 OneID', '姓名', '手机', '平台', '打标时间'];
  const lines = rows.map((r) =>
    [r.oneId, r.name, r.phoneMasked, (r.centers || []).join('、'), r.taggedAt || '']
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

const PROFILE_DETAIL_SECTIONS = [
  { key: 'access', title: '访问与活跃' },
  { key: 'orders', title: '消费与订单' },
  { key: 'marketing', title: '营销与商品' },
] as const;

const PROFILE_DEMO_CHARTS = {
  gender: { labels: ['女性', '男性', '未知'], values: [56, 41, 3] },
  age: { labels: ['18–24岁', '25–34岁', '35–44岁', '45岁以上', '未知'], values: [12, 36, 31, 17, 4] },
  memberLevel: { labels: ['雾都新手', '火锅英雄', '桥都行者', '山城游侠', '8D宗师'], values: [34, 26, 19, 14, 7] },
  region: { labels: ['重庆市', '四川省', '贵州省', '云南省', '湖北省', '湖南省'], values: [6320, 2180, 1240, 860, 520, 310] },
  accessRange: { labels: ['30天内', '31–60天', '61–90天', '91–180天', '181–360天'], values: [2380, 1640, 1180, 720, 430] },
  activeHours: { labels: ['00:00', '02:00', '04:00', '06:00', '08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '22:00'], values: [12, 18, 25, 36, 58, 82, 96, 108, 132, 168, 214, 196] },
  purchaseRecency: { labels: ['30天内', '31–60天', '61–90天', '91–180天', '181–360天'], values: [1420, 980, 660, 380, 220] },
  purchaseFrequency: { labels: ['1次', '2次', '3次', '4次', '5次以上'], values: [1260, 720, 420, 240, 160] },
  unitPrice: { labels: ['0–100元', '100–300元', '300–600元', '600–1000元', '1000元以上'], values: [520, 860, 640, 380, 200] },
  totalAmount: { labels: ['400元以下', '400–700元', '700–1000元', '1000–1300元', '1300元以上'], values: [1120, 860, 600, 340, 180] },
  campaignCount: { labels: ['参与1次', '参与2次', '参与3次', '参与4次以上'], values: [980, 620, 340, 180] },
  productBehavior: { labels: ['景区', '电商', '酒店', '线路'], values: [1860, 1420, 980, 640] },
};

const ChartTitle: React.FC<{ title: string; note?: string }> = ({ title, note }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
    {title}
    {note ? (
      <Tooltip title={note}>
        <QuestionCircleOutlined style={{ color: 'rgba(0,0,0,0.35)', fontSize: 12, cursor: 'help' }} />
      </Tooltip>
    ) : null}
  </span>
);

const PROFILE_CARD_BODY_MIN_HEIGHT = 292;

/** 画像图表统一空状态：虚线图形占位 + 说明文案 */
const ProfileEmptyState: React.FC<{ variant: 'pie' | 'bar'; text: string }> = ({ variant, text }) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 10,
      width: '100%',
      minHeight: 260,
    }}
  >
    {variant === 'pie' ? (
      <svg viewBox="0 0 150 150" width="170" height="170" role="img" aria-label="暂无数据">
        <circle cx="75" cy="75" r="48" fill="none" stroke="#eef0f4" strokeWidth="18" strokeDasharray="5 7" />
        <text x="75" y="79" textAnchor="middle" fill="#b6c0cd" fontSize="12">
          暂无数据
        </text>
      </svg>
    ) : (
      <svg viewBox="0 0 240 150" width="240" height="150" role="img" aria-label="暂无数据">
        <line x1="20" y1="122" x2="220" y2="122" stroke="#e5e9f0" />
        {[52, 84, 40, 66].map((barHeight, index) => (
          <rect
            key={index}
            x={44 + index * 44}
            y={122 - barHeight}
            width="26"
            height={barHeight}
            rx="3"
            fill="#f6f8fb"
            stroke="#e6ebf2"
            strokeDasharray="4 4"
          />
        ))}
        <text x="120" y="78" textAnchor="middle" fill="#b6c0cd" fontSize="12">
          暂无数据
        </text>
      </svg>
    )}
    <div
      style={{
        color: 'rgba(0,0,0,0.45)',
        fontSize: 12,
        textAlign: 'center',
        maxWidth: 300,
        lineHeight: 1.5,
      }}
    >
      {text}
    </div>
  </div>
);

const BAR_EMPTY_TEXT = '当前人群暂无此类数据，可能尚未产生对应行为。';

const ProfileChartCard: React.FC<{
  title: string;
  note?: string;
  chartType: 'bars' | 'hours';
  labels: string[];
  values: number[];
  formatter?: (value: number) => string;
  emptyText?: string;
}> = ({
  title,
  note,
  chartType,
  labels,
  values,
  formatter = (value) => value.toLocaleString('zh-CN'),
  emptyText = BAR_EMPTY_TEXT,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(520);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const isEmpty = !labels.length || values.every((value) => !value);
  const height = 250;
  const pad = { top: 24, right: 18, bottom: 38, left: 46 };
  const innerW = Math.max(220, width - pad.left - pad.right);
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(...values, 1);
  const xAt = (index: number) => pad.left + (innerW * (index + 0.5)) / Math.max(values.length, 1);
  const yAt = (value: number) => pad.top + innerH - (value / max) * innerH;

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const resize = () => setWidth(Math.max(320, element.clientWidth));
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const onMove = (event: React.MouseEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * width;
    let nearest = 0;
    let distance = Infinity;
    values.forEach((_, index) => {
      const nextDistance = Math.abs(xAt(index) - x);
      if (nextDistance < distance) {
        nearest = index;
        distance = nextDistance;
      }
    });
    setHoverIdx(nearest);
  };

  const hover = hoverIdx === null ? null : { label: labels[hoverIdx], value: values[hoverIdx], x: xAt(hoverIdx) };
  const tooltipLeft = hover ? Math.min(Math.max(hover.x - 58, pad.left), width - 150) : 0;
  const barWidth = chartType === 'hours' ? Math.max(8, innerW / values.length - 8) : Math.max(18, innerW / values.length - 14);

  return (
    <Card
      size="small"
      style={{ height: '100%' }}
      styles={{
        body: {
          minHeight: PROFILE_CARD_BODY_MIN_HEIGHT,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        },
      }}
      title={<ChartTitle title={title} note={note} />}
    >
      {isEmpty ? (
        <ProfileEmptyState variant="bar" text={emptyText} />
      ) : (
        <div ref={wrapRef} style={{ position: 'relative' }}>
          <svg
            width={width}
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-label={`${title}：悬停查看明细`}
            style={{ display: 'block', width: '100%', height }}
            onMouseMove={onMove}
            onMouseLeave={() => setHoverIdx(null)}
          >
            {[0, 1, 2, 3, 4].map((index) => {
              const y = pad.top + (innerH * index) / 4;
              const tick = Math.round((max * (4 - index)) / 4);
              return (
                <g key={y}>
                  <line x1={pad.left} y1={y} x2={pad.left + innerW} y2={y} stroke="#edf0f4" strokeDasharray="4 4" />
                  <text x={pad.left - 6} y={y + 3} textAnchor="end" fill="#94a3b8" fontSize="10">
                    {tick}
                  </text>
                </g>
              );
            })}
            <line x1={pad.left} y1={pad.top} x2={pad.left} y2={pad.top + innerH} stroke="#cbd5e1" />
            <line x1={pad.left} y1={pad.top + innerH} x2={pad.left + innerW} y2={pad.top + innerH} stroke="#cbd5e1" />
            {hover && <line x1={hover.x} y1={pad.top} x2={hover.x} y2={pad.top + innerH} stroke="#2563eb" strokeDasharray="4 4" opacity="0.55" />}
            {values.map((value, index) => {
              const x = xAt(index) - barWidth / 2;
              const barHeight = (value / max) * innerH;
              return (
                <g key={index}>
                  <rect x={x} y={pad.top + innerH - barHeight} width={barWidth} height={barHeight} rx="3" fill={chartType === 'hours' ? '#7c3aed' : '#2563eb'} opacity={hoverIdx === index ? 1 : 0.8} />
                  <text x={xAt(index)} y={pad.top + innerH - barHeight - 5} textAnchor="middle" fill={hoverIdx === index ? '#2563eb' : '#64748b'} fontSize={values.length > 8 ? 9 : 10}>
                    {value.toLocaleString('zh-CN')}
                  </text>
                </g>
              );
            })}
            {labels.map((label, index) => (
              <text key={label} x={xAt(index)} y={height - 10} textAnchor="middle" fill="#64748b" fontSize={labels.length > 8 ? 9 : 10}>
                {label}
              </text>
            ))}
          </svg>
          {hover && (
            <div style={{ position: 'absolute', left: tooltipLeft, top: 8, pointerEvents: 'none', background: 'rgba(24,33,49,.92)', color: '#fff', borderRadius: 6, padding: '7px 10px', fontSize: 12, minWidth: 132, boxShadow: '0 4px 12px rgba(0,0,0,.15)' }}>
              <div style={{ opacity: 0.72, marginBottom: 2 }}>{hover.label}</div>
              <strong>{formatter(hover.value)}</strong>
            </div>
          )}
        </div>
      )}
    </Card>
  );
};

const ProfilePieCard: React.FC<{
  title: string;
  note?: string;
  labels: string[];
  values: number[];
  colors: string[];
  emptyText?: string;
}> = ({ title, note, labels, values, colors, emptyText = '暂无数据' }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const isEmpty = !labels.length || values.every((value) => !value);
  let offset = 0;
  const segments = values.map((value, index) => {
    const length = (circumference * value) / 100;
    const segment = { index, value, length, offset };
    offset += length;
    return segment;
  });
  const hover = hoverIdx === null ? null : { label: labels[hoverIdx], value: values[hoverIdx] };

  return (
    <Card
      size="small"
      style={{ height: '100%' }}
      styles={{
        body: {
          minHeight: PROFILE_CARD_BODY_MIN_HEIGHT,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          position: 'relative',
        },
      }}
      title={<ChartTitle title={title} note={note} />}
    >
      {isEmpty ? (
        <ProfileEmptyState variant="pie" text={emptyText} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, position: 'relative', width: '100%' }}>
          <svg viewBox="0 0 150 150" width="170" height="170" role="img" aria-label={`${title}饼图`}>
            <circle cx="75" cy="75" r={radius} fill="none" stroke="#edf0f4" strokeWidth="24" />
            <g transform="rotate(-90 75 75)">
              {segments.map((segment) => (
                <circle
                  key={segment.index}
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke={colors[segment.index]}
                  strokeWidth={hoverIdx === segment.index ? 30 : 24}
                  strokeDasharray={`${segment.length} ${circumference - segment.length}`}
                  strokeDashoffset={-segment.offset}
                  onMouseEnter={() => setHoverIdx(segment.index)}
                  onMouseLeave={() => setHoverIdx(null)}
                  style={{ cursor: 'pointer', transition: 'stroke-width .15s ease' }}
                />
              ))}
            </g>
            <text x="75" y="72" textAnchor="middle" fill="#172033" fontSize="13" fontWeight="600">人群结构</text>
          </svg>
          <div style={{ width: '100%', maxWidth: 340, minHeight: 102, display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 16, alignContent: 'center' }}>
            {labels.map((label, index) => (
              <div
                key={label}
                onMouseEnter={() => setHoverIdx(index)}
                onMouseLeave={() => setHoverIdx(null)}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '7px 0', color: hoverIdx === index ? '#1677ff' : '#526074', cursor: 'default' }}
              >
                <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: colors[index], marginRight: 7 }} />{label}</span>
                <strong>{values[index]}%</strong>
              </div>
            ))}
          </div>
          {hover && <div style={{ position: 'absolute', left: 76, top: 8, background: 'rgba(24,33,49,.92)', color: '#fff', borderRadius: 6, padding: '7px 10px', fontSize: 12, pointerEvents: 'none' }}>{hover.label}：{hover.value}%</div>}
        </div>
      )}
    </Card>
  );
};

const ProfileRegionBarCard: React.FC<{ empty?: boolean }> = ({ empty = false }) => (
  <ProfileChartCard
    title="地区分布"
    note="按注册/收货所在省份统计人群人数，仅展示人数最多的 6 个省份，并按人数从多到少排列。"
    chartType="bars"
    labels={empty ? [] : PROFILE_DEMO_CHARTS.region.labels}
    values={empty ? [] : PROFILE_DEMO_CHARTS.region.values}
    formatter={(value) => `${value.toLocaleString('zh-CN')} 人`}
  />
);

const PURCHASE_NOTE = '仅分析人群中最近一年购买次数大于0的人群在近1年内的消费特征';

const MEMBER_LEVEL_NOTE = '会员等级仅适用于文旅荟平台；仅展示文旅荟会员的五档等级分布。当前人群不包含文旅荟会员时，无会员等级数据。';

const EMPTY_PROFILE_TAG = '人群画像空状态示例';

const TagAudienceProfile: React.FC<{ tag?: string; centers?: string[] }> = ({ tag, centers }) => {
  const isEmptyProfile = tag === EMPTY_PROFILE_TAG;
  // 只有文旅荟平台的会员才有会员等级；平台不包含文旅荟时展示空状态
  const hasWenlvhui = centers?.includes('文旅荟') ?? false;
  const memberLevelData = hasWenlvhui && !isEmptyProfile
    ? PROFILE_DEMO_CHARTS.memberLevel
    : { labels: [], values: [] };
  const genderData = isEmptyProfile ? { labels: [], values: [] } : PROFILE_DEMO_CHARTS.gender;
  const ageData = isEmptyProfile ? { labels: [], values: [] } : PROFILE_DEMO_CHARTS.age;
  const chartConfig: Record<string, { title: string; note: string; chartType: 'bars' | 'hours'; labels: string[]; values: number[]; formatter?: (value: number) => string }[]> = {
    access: [
      { title: '访问人数分布', note: '基于最近一年的访问数据，按最近一次访问距今天数分档，统计各时间区间内的访问人数。', chartType: 'bars', labels: PROFILE_DEMO_CHARTS.accessRange.labels, values: PROFILE_DEMO_CHARTS.accessRange.values, formatter: (value) => `${value.toLocaleString('zh-CN')} 人` },
      { title: '偏好活跃时段', note: '基于最近一年的访问记录，按 2 小时一个时段统计访问人数，反映人群更活跃的时间段。', chartType: 'hours', labels: PROFILE_DEMO_CHARTS.activeHours.labels, values: PROFILE_DEMO_CHARTS.activeHours.values, formatter: (value) => `${value} 人` },
    ],
    orders: [
      { title: '最近购买时间分布', note: PURCHASE_NOTE, chartType: 'bars', labels: PROFILE_DEMO_CHARTS.purchaseRecency.labels, values: PROFILE_DEMO_CHARTS.purchaseRecency.values, formatter: (value) => `${value.toLocaleString('zh-CN')} 人` },
      { title: '购买频次分布', note: PURCHASE_NOTE, chartType: 'bars', labels: PROFILE_DEMO_CHARTS.purchaseFrequency.labels, values: PROFILE_DEMO_CHARTS.purchaseFrequency.values, formatter: (value) => `${value.toLocaleString('zh-CN')} 人` },
      { title: '客单价分布', note: PURCHASE_NOTE, chartType: 'bars', labels: PROFILE_DEMO_CHARTS.unitPrice.labels, values: PROFILE_DEMO_CHARTS.unitPrice.values, formatter: (value) => `${value.toLocaleString('zh-CN')} 人` },
      { title: '累计购买金额分布', note: PURCHASE_NOTE, chartType: 'bars', labels: PROFILE_DEMO_CHARTS.totalAmount.labels, values: PROFILE_DEMO_CHARTS.totalAmount.values, formatter: (value) => `${value.toLocaleString('zh-CN')} 人` },
    ],
    marketing: [
      { title: '营销次数', note: '近 90 天内人群参与营销活动的次数分布，用于判断人群对营销触达的响应活跃度。', chartType: 'bars', labels: PROFILE_DEMO_CHARTS.campaignCount.labels, values: PROFILE_DEMO_CHARTS.campaignCount.values, formatter: (value) => `${value.toLocaleString('zh-CN')} 人` },
      { title: '商品行为表现', note: '按景区、电商、酒店、线路四个业务板块，统计人群近一年有浏览或下单行为的人数。', chartType: 'bars', labels: PROFILE_DEMO_CHARTS.productBehavior.labels, values: PROFILE_DEMO_CHARTS.productBehavior.values, formatter: (value) => `${value.toLocaleString('zh-CN')} 人` },
    ],
  };

  if (isEmptyProfile) {
    Object.values(chartConfig).forEach((charts) => {
      charts.forEach((chart) => {
        chart.labels = [];
        chart.values = [];
      });
    });
  }

  return (
    <Row gutter={[16, 16]} align="stretch">
      <Col xs={24} lg={8}>
        <ProfilePieCard title="性别分布" note="按人群性别结构统计各性别人数占比。" labels={genderData.labels} values={genderData.values} colors={['#2563eb', '#7c3aed', '#cbd5e1']} emptyText="当前人群暂无性别数据" />
      </Col>
      <Col xs={24} lg={8}>
        <ProfilePieCard title="年龄段分布" note="按人群出生年份换算年龄后分档，统计各年龄段人数占比。" labels={ageData.labels} values={ageData.values} colors={['#2563eb', '#5b8def', '#7c3aed', '#0f766e', '#cbd5e1']} emptyText="当前人群暂无年龄数据" />
      </Col>
      <Col xs={24} lg={8}>
        <ProfilePieCard title="会员等级" note={MEMBER_LEVEL_NOTE} labels={memberLevelData.labels} values={memberLevelData.values} colors={['#2563eb', '#5b8def', '#7c3aed', '#0f766e', '#cbd5e1']} emptyText="当前人群不包含文旅荟会员，暂无会员等级数据" />
      </Col>
      <Col xs={24}>
        <ProfileRegionBarCard empty={isEmptyProfile} />
      </Col>
      {PROFILE_DETAIL_SECTIONS.flatMap((section) =>
        chartConfig[section.key].map((chart) => (
          <Col key={chart.title} xs={24} xl={12}>
            <ProfileChartCard
              title={chart.title}
              note={chart.note}
              chartType={chart.chartType}
              labels={chart.labels}
              values={chart.values}
              formatter={chart.formatter}
            />
          </Col>
        )),
      )}
    </Row>
  );
};

const TagDetailPage: React.FC = () => {
  const params = useParams<{ group?: string; tag?: string }>();
  const group = params.group ? decodeURIComponent(params.group) : '';
  const tag = params.tag ? decodeURIComponent(params.tag) : '';
  const { getCatalog, deleteTag } = useTagCatalog();
  const catalog = getCatalog('customer');
  const [meta, setMeta] = useState<{
    count?: number;
    creator?: string;
    createdAt?: string;
    updatedAt?: string;
    centers?: string[];
    ruleId?: string;
    /** 标签级来源：规则打标 | 活动二次打标 */
    source?: string;
    description?: string;
  }>({});
  const [members, setMembers] = useState<TagMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeDataView, setActiveDataView] = useState<'members' | 'profile'>('members');
  const [secondaryEditOpen, setSecondaryEditOpen] = useState(false);
  const [secondaryEditName, setSecondaryEditName] = useState(tag);
  const [secondaryEditDescription, setSecondaryEditDescription] = useState('');
  const [manualEditOpen, setManualEditOpen] = useState(false);
  const [manualEditName, setManualEditName] = useState(tag);
  const [manualEditDescription, setManualEditDescription] = useState('');
  const isSecondaryTag = group === '二次打标';
  const isManualTag = group === '手动打标';
  const { centers: allowedCenters } = useAllowedCenters();

  useEffect(() => {
    let alive = true;
    setLoading(true);
    if (isManualTag) {
      setActiveDataView('members');
      const definition = listManualMemberTagDefinitions().find((item) => item.name === tag);
      if (!definition) {
        setMeta({});
        setMembers([]);
        setLoading(false);
        return () => {
          alive = false;
        };
      }
      const assignments = listManualMemberTagAssignments(definition.id);
      request<{ data: Record<string, any>[] }>('/api/customer-asset/customers', {
        params: { current: 1, pageSize: 5000 },
      })
        .then((res) => {
          if (!alive) return;
          const rowsById = new Map((res.data || []).map((row) => [String(row.id), row] as const));
          const visibleMembers = assignments.flatMap((assignment) => {
            const row = rowsById.get(assignment.memberId);
            const rowCenters = (row?.centers || []).filter(Boolean) as string[];
            if (!row || !centersIntersect(rowCenters, allowedCenters)) return [];
            // 打标时选过平台就按打标记录展示，旧数据回退会员全部平台
            const assignedCenters = assignment.centers?.length ? assignment.centers : rowCenters;
            return [{
              id: String(row.id),
              oneId: String(row.oneId || ''),
              name: String(row.name || '—'),
              phone: row.phone ? String(row.phone) : undefined,
              phoneMasked: String(row.phoneMasked || row.memberPhone || '—'),
              centers: assignedCenters.filter((center) => (allowedCenters as string[]).includes(center)),
              taggedAt: assignment.assignedAt,
            }];
          });
          const centers = Array.from(new Set(visibleMembers.flatMap((member) => member.centers)));
          setMeta({
            count: visibleMembers.length,
            creator: '手动维护',
            createdAt: definition.createdAt,
            updatedAt: definition.updatedAt,
            centers,
            source: '手动打标',
            description: definition.description,
          });
          setMembers(visibleMembers);
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
      return () => {
        alive = false;
      };
    }

    request<{
      data: {
        count: number;
        creator?: string;
        createdAt?: string;
        updatedAt?: string;
        centers?: string[];
        ruleId?: string;
        source?: string;
        description?: string;
        members: TagMember[];
      };
    }>('/api/tag-center/person-tags/detail', {
      params: { group, tag },
    })
      .then((res) => {
        if (!alive) return;
        setMeta({
          count: res.data?.count,
          creator: res.data?.creator,
          createdAt: res.data?.createdAt,
          updatedAt: res.data?.updatedAt,
          centers: res.data?.centers,
          ruleId: res.data?.ruleId,
          source: res.data?.source,
          description: res.data?.description,
        });
        setMembers(res.data?.members || []);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [group, tag, isManualTag, allowedCenters]);

  const goEdit = () => {
    if (isSecondaryTag) {
      setSecondaryEditName(tag);
      setSecondaryEditDescription(meta.description || '');
      setSecondaryEditOpen(true);
      return;
    }
    history.push(`/tag-center/edit/${encodeURIComponent(group)}/${encodeURIComponent(tag)}`);
  };

  const openManualEdit = () => {
    const definition = listManualMemberTagDefinitions().find((item) => item.name === tag);
    if (!definition) {
      message.warning('手动标签不存在或已删除');
      history.push('/tag-center/list');
      return;
    }
    setManualEditName(definition.name);
    setManualEditDescription(definition.description);
    setManualEditOpen(true);
  };

  const saveManualEdit = () => {
    const definition = listManualMemberTagDefinitions().find((item) => item.name === tag);
    const nextName = manualEditName.trim();
    if (!definition) {
      message.warning('手动标签不存在或已删除');
      setManualEditOpen(false);
      return;
    }
    if (!nextName) {
      message.warning('请输入标签名称');
      return;
    }
    if (flattenGroups(catalog).some((item) => item.tag.toLocaleLowerCase() === nextName.toLocaleLowerCase())) {
      message.warning('该名称已被其他会员标签使用');
      return;
    }
    const result = updateManualMemberTagDefinition(definition.id, {
      name: nextName,
      description: manualEditDescription,
    });
    if (result.error) {
      message.warning(result.error);
      return;
    }
    setManualEditOpen(false);
    message.success('已更新手动标签');
    history.push(
      `/tag-center/detail/${encodeURIComponent('手动打标')}/${encodeURIComponent(nextName)}`,
    );
  };

  const removeManualTag = () => {
    const definition = listManualMemberTagDefinitions().find((item) => item.name === tag);
    if (!definition) {
      message.warning('手动标签不存在或已删除');
      history.push('/tag-center/list');
      return;
    }
    const usage = countManualMemberTagUsage(definition.id);
    Modal.confirm({
      title: `删除手动标签「${tag}」？`,
      content: usage
        ? `该标签已关联 ${usage} 位会员。删除后将从所有会员身上移除，且不可恢复，是否继续？`
        : '删除后将无法再为会员选择该标签，且不可恢复，是否继续？',
      okText: '确认删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: () => {
        deleteManualMemberTagDefinition(definition.id);
        message.success('已删除手动标签');
        history.push('/tag-center/list');
      },
    });
  };

  const saveSecondaryEdit = async () => {
    const nextTag = secondaryEditName.trim();
    if (!nextTag) {
      message.warning('请填写标签名称');
      return;
    }
    const res = await request<{ success?: boolean; errorMessage?: string }>(
      '/api/tag-center/secondary-tags',
      {
        method: 'PUT',
        data: {
          currentTag: tag,
          tag: nextTag,
          description: secondaryEditDescription.trim(),
        },
      },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '保存失败');
      return;
    }
    setSecondaryEditOpen(false);
    message.success('已保存');
    history.push(
      `/tag-center/detail/${encodeURIComponent('二次打标')}/${encodeURIComponent(nextTag)}`,
    );
  };

  const runAgain = async () => {
    let id = meta.ruleId;
    if (!id) {
      const res = await request<{ data: { id: string; targetTag: { group: string; tag: string } }[] }>(
        '/api/tag-center/rules',
        { params: { current: 1, pageSize: 100 } },
      );
      id = (res.data || []).find((r) => r.targetTag.tag === tag && r.targetTag.group === group)?.id;
    }
    if (!id) {
      message.warning('该标签还没有打标规则，请先编辑规则标签');
      goEdit();
      return;
    }
    const res = await request<{ success: boolean; errorMessage?: string; data?: { count: number } }>(
      `/api/tag-center/rules/${id}/run`,
      { method: 'POST' },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '执行失败');
      return;
    }
    message.success(`已更新，覆盖 ${res.data?.count ?? 0} 人`);
  };

  const columns: ProColumns<TagMember>[] = useMemo(
    () => [
      { title: '人员 OneID', dataIndex: 'oneId', hideInTable: true },
      { title: '姓名', dataIndex: 'name', hideInTable: true },
      { title: '手机号', dataIndex: 'phone', hideInTable: true },
      {
        title: '平台',
        dataIndex: 'centerSearch',
        hideInTable: true,
        valueType: 'select',
        valueEnum: Object.fromEntries(
          (meta.centers?.length ? meta.centers : [...MARKETING_CENTERS]).map((c) => [
            c,
            { text: c },
          ]),
        ),
      },
      {
        title: '人员 OneID',
        dataIndex: 'oneId',
        search: false,
        width: 160,
        render: (_, row) => (
          <a onClick={() => history.push(`/platform-members/view/${row.id}`)}>{row.oneId}</a>
        ),
      },
      { title: '姓名', dataIndex: 'name', search: false, width: 90 },
      { title: '手机', dataIndex: 'phoneMasked', search: false, width: 150,
        render: (_, row) => (
          <MaskedPhone rowKey={row.id} masked={row.phoneMasked} plain={row.phone} />
        ),
      },
      {
        title: '平台',
        dataIndex: 'centers',
        search: false,
        width: 180,
        render: (_, row) => <CenterTags centers={row.centers} />,
      },
      { title: '打标时间', dataIndex: 'taggedAt', search: false, width: 170 },
      {
        title: '操作',
        valueType: 'option',
        search: false,
        width: 80,
        render: (_, row) => <a onClick={() => history.push(`/platform-members/view/${row.id}`)}>详情</a>,
      },
    ],
    [meta.centers],
  );

  /** 与列表一致：规则描述优先，否则走目录兜底文案 */
  const descriptionText =
    meta.description || CUSTOMER_TAG_DESCRIPTIONS[`${group}::${tag}`] || '—';

  /** 成员平台必须 ⊆ 标签平台，与列表 centers 对齐，防止脏数据冒出其它平台 */
  const displayMembers = useMemo(() => {
    const allowed = meta.centers?.length ? new Set(meta.centers) : null;
    if (!allowed) return members;
    return members
      .map((m) => ({
        ...m,
        centers: (m.centers || []).filter((c) => allowed.has(c)),
      }))
      .filter((m) => m.centers.length > 0);
  }, [members, meta.centers]);

  return (
    <PageContainer
      loading={loading}
      {...pageHeader({
        title: <PageLogicTitle title="标签详情" moduleId="tag-detail" />,
        backTo: '/tag-center/list',
        crumbs: [
          { title: '数据打标', path: '/tag-center/list' },
          { title: '会员标签', path: '/tag-center/list' },
          { title: '标签详情' },
        ],
        extra: (
          <Space>
            {isManualTag ? (
              <Button type="primary" onClick={openManualEdit}>
                编辑标签
              </Button>
            ) : (
              <Button type="primary" onClick={goEdit}>
                编辑规则标签
              </Button>
            )}
            {!isSecondaryTag && !isManualTag ? (
              <Tooltip title="按当前打标规则重新计算命中人群，更新覆盖人数与人群明细">
                <Button onClick={runAgain}>更新</Button>
              </Tooltip>
            ) : null}
            <Button
              onClick={() => {
                if (!displayMembers.length) {
                  message.warning('暂无人员可导出');
                  return;
                }
                downloadTagMembersCsv(
                  `标签人群-${tag || '未命名'}-${new Date().toISOString().slice(0, 10)}.csv`,
                  displayMembers,
                );
                message.success(`已导出 ${displayMembers.length} 条`);
              }}
            >
              导出
            </Button>
            {isManualTag ? (
              <Button danger onClick={removeManualTag}>
                删除标签
              </Button>
            ) : (
              <Button
                danger
                onClick={() => {
                  Modal.confirm({
                    title: `删除标签「${tag}」？`,
                    onOk: async () => {
                      if (isSecondaryTag) {
                        const res = await request<{ success?: boolean; errorMessage?: string }>(
                          '/api/tag-center/secondary-tags',
                          { method: 'DELETE', data: { tag } },
                        );
                        if (res?.success === false) {
                          message.error(res.errorMessage || '删除失败');
                          return;
                        }
                      }
                      deleteTag('customer', { group, tag });
                      message.success('已删除');
                      history.push('/tag-center/list');
                    },
                  });
                }}
              >
                删除
              </Button>
            )}
          </Space>
        ),
      })}
    >
      <ProCard style={{ marginBottom: 16 }}>
        <ProDescriptions column={3}>
          <ProDescriptions.Item label="标签名称">
            <Tag color={colorForGroup(group, catalog)}>{tag}</Tag>
          </ProDescriptions.Item>
          <ProDescriptions.Item label="分类">{group}</ProDescriptions.Item>
          <ProDescriptions.Item label="覆盖人数">
            {meta.count ?? members.length}
          </ProDescriptions.Item>
          <ProDescriptions.Item label="描述">{descriptionText}</ProDescriptions.Item>
          <ProDescriptions.Item label="平台">
            <CenterTags centers={meta.centers || []} />
          </ProDescriptions.Item>
          <ProDescriptions.Item label="创建人">{displayUserName(meta.creator) || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="创建时间">{meta.createdAt || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="更新时间">
            {meta.updatedAt || meta.createdAt || '—'}
          </ProDescriptions.Item>
          <ProDescriptions.Item label="来源">
            {meta.source || (isManualTag ? '手动打标' : meta.ruleId ? '规则打标' : '活动二次打标')}
          </ProDescriptions.Item>
        </ProDescriptions>
        <Tabs
          activeKey={activeDataView}
          onChange={(key) => setActiveDataView(key as 'members' | 'profile')}
          items={
            isManualTag
              ? [{ key: 'members', label: '关联会员' }]
              : [
                  { key: 'members', label: '人群明细' },
                  { key: 'profile', label: '人群画像' },
                ]
          }
          style={{ marginTop: 16, marginBottom: -8 }}
        />
      </ProCard>

      {activeDataView === 'profile' && !isManualTag ? (
        <TagAudienceProfile tag={tag} centers={meta.centers} />
      ) : (
        <MaskedPhoneScope>
          <ProTable<TagMember>
            headerTitle={isManualTag ? '关联会员列表' : '标签人群列表'}
            rowKey="id"
            columns={columns}
            dataSource={displayMembers}
            search={listSearchProps}
            pagination={listPagination as any}
            options={false}
            request={async (params) => {
              let list = [...displayMembers];
              if (params.oneId) {
                list = list.filter((x) => x.oneId.includes(String(params.oneId)));
              }
              if (params.name) {
                list = list.filter((x) => x.name.includes(String(params.name)));
              }
              if (params.phone) {
                list = list.filter((x) => x.phoneMasked.includes(String(params.phone)));
              }
              if (params.centerSearch) {
                list = list.filter((x) => x.centers.includes(String(params.centerSearch)));
              }
              return { data: list, success: true, total: list.length };
            }}
            params={{ membersLen: displayMembers.length, centersKey: (meta.centers || []).join(',') }}
          />
        </MaskedPhoneScope>
      )}
      <Modal
        title="编辑手动标签"
        open={manualEditOpen}
        okText="保存"
        cancelText="取消"
        onCancel={() => setManualEditOpen(false)}
        onOk={saveManualEdit}
        destroyOnHidden
      >
        <Typography.Text strong>标签名称</Typography.Text>
        <Input
          maxLength={60}
          style={{ marginTop: 8, marginBottom: 16 }}
          value={manualEditName}
          onChange={(event) => setManualEditName(event.target.value)}
        />
        <Typography.Text strong>描述</Typography.Text>
        <Input.TextArea
          maxLength={200}
          style={{ marginTop: 8 }}
          rows={4}
          value={manualEditDescription}
          onChange={(event) => setManualEditDescription(event.target.value)}
        />
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
          修改后，所有已关联该标签的会员都会显示新的名称和描述。
        </Typography.Paragraph>
      </Modal>
      <Modal
        title="编辑二次打标标签"
        open={secondaryEditOpen}
        onCancel={() => setSecondaryEditOpen(false)}
        onOk={saveSecondaryEdit}
        destroyOnHidden
      >
        <Typography.Text strong>标签名称</Typography.Text>
        <Input
          style={{ marginTop: 8, marginBottom: 16 }}
          value={secondaryEditName}
          onChange={(e) => setSecondaryEditName(e.target.value)}
        />
        <Typography.Text strong>描述</Typography.Text>
        <Input.TextArea
          style={{ marginTop: 8 }}
          rows={4}
          value={secondaryEditDescription}
          onChange={(e) => setSecondaryEditDescription(e.target.value)}
        />
      </Modal>
    </PageContainer>
  );
};

export default TagDetailPage;
