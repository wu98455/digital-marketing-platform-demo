import { QuestionCircleOutlined } from '@ant-design/icons';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { request } from '@umijs/max';
import {
  InputNumber,
  Modal,
  Radio,
  Select,
  Space,
  Tooltip,
  Typography,
} from 'antd';
import dayjs from 'dayjs';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import DualModeTimeRange, {
  normalizeDualModeTime,
} from '@/pages/tag-center/components/DualModeTimeRange';
import { listPagination } from '@/utils/listSearch';
import type { DualModeTimeValue } from '@/utils/tagRuleTypes';
import { newRuleId } from '@/utils/tagRuleTypes';

export type MhSlotKey = 'activities' | 'joinCount' | 'lastJoin';

export type MhJoinCountValue = {
  recentAmount?: number;
  recentUnit?: 'day' | 'week' | 'month';
  op?: 'GTE' | 'LTE' | 'BETWEEN';
  value?: number;
  min?: number;
  max?: number;
};

export type MhSlot =
  | {
      id: string;
      key: 'activities';
      activityIds?: string[];
      activityNames?: string[];
    }
  | {
      id: string;
      key: 'joinCount';
      joinCount?: MhJoinCountValue;
    }
  | {
      id: string;
      key: 'lastJoin';
      lastJoinTime?: DualModeTimeValue;
    };

export type MhConfigState = {
  conditionLogic: 'and' | 'or';
  slots: MhSlot[];
};

type FinishedActivity = {
  id: string;
  name: string;
  catalog: string;
  createdAt: string;
  executedAt?: string;
  status: string;
};

/** 固定展示顺序：已完成活动 → 参加次数 → 最后一次参加 */
const SLOT_ORDER: MhSlotKey[] = ['activities', 'joinCount', 'lastJoin'];

const SLOT_LABEL: Record<MhSlotKey, string> = {
  activities: '已完成的营销活动',
  joinCount: '参加营销活动次数',
  lastJoin: '最后一次参加营销活动',
};

const JOIN_OPS = [
  { label: '大于等于', value: 'GTE' },
  { label: '小于等于', value: 'LTE' },
  { label: '介于', value: 'BETWEEN' },
];

const RECENT_UNIT_OPTIONS = [
  { label: '天', value: 'day' },
  { label: '周(7天)', value: 'week' },
  { label: '月(30天)', value: 'month' },
];

const DAY_AMOUNTS = Array.from({ length: 16 }, (_, i) => ({
  label: String(i + 1),
  value: i + 1,
}));

/** 弹窗查询区：默认露出 2 项，展开后换行；label 留够宽度 */
const activityPickSearchProps = {
  labelWidth: 96 as const,
  span: 12,
  defaultColsNumber: 2,
  defaultCollapsed: true,
};

function unitDays(unit: MhJoinCountValue['recentUnit'], amount: number) {
  if (unit === 'week') return amount * 7;
  if (unit === 'month') return amount * 30;
  return amount;
}

function previewRecentRange(v?: MhJoinCountValue): string {
  const amount = Number(v?.recentAmount);
  const unit = v?.recentUnit || 'day';
  if (!Number.isFinite(amount) || amount < 1) return '';
  const days = unitDays(unit, amount);
  const end = dayjs().endOf('day');
  const start = end.subtract(days - 1, 'day').startOf('day');
  return `已选时间范围：${start.format('YYYY/MM/DD HH:mm:ss')}~${end.format('YYYY/MM/DD HH:mm:ss')}`;
}

function createDefaultSlot(key: MhSlotKey): MhSlot {
  if (key === 'activities') {
    return { id: newRuleId('mh'), key, activityIds: [], activityNames: [] };
  }
  if (key === 'joinCount') {
    return {
      id: newRuleId('mh'),
      key,
      joinCount: { recentAmount: 1, recentUnit: 'day', op: 'BETWEEN' },
    };
  }
  return { id: newRuleId('mh'), key: 'lastJoin' };
}

/** 始终补齐固定三行（兼容旧数据缺项/乱序） */
export function ensureMhSlots(state: MhConfigState): MhConfigState {
  const byKey = new Map(state.slots.map((s) => [s.key, s]));
  return {
    conditionLogic: state.conditionLogic === 'or' ? 'or' : 'and',
    slots: SLOT_ORDER.map((key) => byKey.get(key) || createDefaultSlot(key)),
  };
}

export function emptyMhConfig(): MhConfigState {
  return ensureMhSlots({ conditionLogic: 'and', slots: [] });
}

export function parseMhConfig(meta?: Record<string, string>): MhConfigState {
  try {
    const raw = meta?.mhConfigJson;
    if (!raw) return emptyMhConfig();
    const parsed = JSON.parse(raw) as MhConfigState;
    if (!parsed || !Array.isArray(parsed.slots)) return emptyMhConfig();
    return ensureMhSlots({
      conditionLogic: parsed.conditionLogic === 'or' ? 'or' : 'and',
      slots: parsed.slots.filter((s) => s && s.id && s.key),
    });
  } catch {
    return emptyMhConfig();
  }
}

export function serializeMhConfig(state: MhConfigState): string {
  return JSON.stringify(ensureMhSlots(state));
}

export function hasMhCondition(state: MhConfigState): boolean {
  return ensureMhSlots(state).slots.some((s) => {
    if (s.key === 'activities') return !!(s.activityIds && s.activityIds.length);
    if (s.key === 'lastJoin') {
      const t = normalizeDualModeTime(s.lastJoinTime);
      if (!t) return false;
      if (t.mode === 'absolute') return !!(t.absoluteRange?.[0] && t.absoluteRange?.[1]);
      return t.relative?.start?.amount != null || t.relative?.end?.amount != null;
    }
    if (s.key === 'joinCount') {
      const c = s.joinCount;
      if (!c?.recentAmount || !c.op) return false;
      if (c.op === 'BETWEEN') return c.min != null && c.max != null;
      return c.value != null;
    }
    return false;
  });
}

export function formatMhConfigSummary(state: MhConfigState): string {
  const slots = ensureMhSlots(state).slots;
  const parts: string[] = [];
  slots.forEach((s) => {
    if (s.key === 'activities' && s.activityIds?.length) {
      parts.push(`已完成活动 ${s.activityIds.length} 个`);
    }
    if (s.key === 'joinCount') {
      const c = s.joinCount;
      if (!c?.op) return;
      if (c.op === 'BETWEEN' && (c.min == null || c.max == null)) return;
      if (c.op !== 'BETWEEN' && c.value == null) return;
      const unit =
        c.recentUnit === 'week' ? '周' : c.recentUnit === 'month' ? '月' : '天';
      parts.push(`最近${c.recentAmount ?? 1}${unit}次数`);
    }
    if (s.key === 'lastJoin') {
      const t = normalizeDualModeTime(s.lastJoinTime);
      if (!t) return;
      if (t.mode === 'absolute' && !(t.absoluteRange?.[0] && t.absoluteRange?.[1])) return;
      if (
        t.mode === 'relative' &&
        t.relative?.start?.amount == null &&
        t.relative?.end?.amount == null
      ) {
        return;
      }
      parts.push('末次参加时间');
    }
  });
  if (!parts.length) return '请配置营销历史条件';
  const joiner = state.conditionLogic === 'or' ? ' 或 ' : ' 且 ';
  return `营销历史：${parts.join(joiner)}`;
}

type FinishedActivityPickModalProps = {
  open: boolean;
  value?: string[];
  onCancel: () => void;
  onOk: (rows: FinishedActivity[]) => void;
};

const FinishedActivityPickModal: React.FC<FinishedActivityPickModalProps> = ({
  open,
  value,
  onCancel,
  onOk,
}) => {
  const actionRef = useRef<ActionType | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, FinishedActivity>>({});
  const [catalogOptions, setCatalogOptions] = useState<Record<string, { text: string }>>({
    全部: { text: '全部' },
  });

  useEffect(() => {
    if (!open) return;
    const keys = value || [];
    setSelectedKeys(keys);
    request<{ data: FinishedActivity[] }>('/api/crowd-marketing/activities', {
      params: { current: 1, pageSize: 200, status: '已结束' },
    }).then((res) => {
      const list = res.data || [];
      const map: Record<string, FinishedActivity> = {};
      list.forEach((r) => {
        if (keys.includes(r.id)) map[r.id] = r;
      });
      setSelectedMap((prev) => ({ ...prev, ...map }));
      const cats: Record<string, { text: string }> = { 全部: { text: '全部' } };
      list.forEach((r) => {
        const c = r.catalog || '未分类';
        cats[c] = { text: c };
      });
      setCatalogOptions(cats);
    });
  }, [open, value]);

  const columns: ProColumns<FinishedActivity>[] = [
    {
      title: '活动名称',
      dataIndex: 'keyword',
      hideInTable: true,
      fieldProps: { placeholder: '请输入活动名称' },
    },
    {
      title: '分类',
      dataIndex: 'catalog',
      hideInTable: true,
      valueType: 'select',
      valueEnum: catalogOptions,
      initialValue: '全部',
      fieldProps: { placeholder: '请选择分类' },
    },
    {
      title: '运行时间',
      dataIndex: 'executedAtRange',
      hideInTable: true,
      valueType: 'dateRange',
      fieldProps: { style: { width: '100%' } },
    },
    {
      title: '创建时间',
      dataIndex: 'createdAtRange',
      hideInTable: true,
      valueType: 'dateRange',
      fieldProps: { style: { width: '100%' } },
    },
    { title: '活动名称', dataIndex: 'name', search: false, ellipsis: true },
    { title: '分类', dataIndex: 'catalog', search: false, width: 120 },
    {
      title: '运行时间',
      dataIndex: 'executedAt',
      search: false,
      width: 170,
      render: (_, r) => r.executedAt || '—',
    },
    { title: '创建时间', dataIndex: 'createdAt', search: false, width: 170 },
  ];

  return (
    <Modal
      title="选择已完成的营销活动"
      open={open}
      onCancel={onCancel}
      width={960}
      destroyOnHidden
      onOk={() => {
        const rows = selectedKeys
          .map((k) => selectedMap[String(k)])
          .filter(Boolean) as FinishedActivity[];
        onOk(rows);
      }}
    >
      <ProTable<FinishedActivity>
        actionRef={actionRef}
        rowKey="id"
        size="middle"
        search={activityPickSearchProps}
        pagination={{ ...listPagination, pageSize: 10, defaultPageSize: 10 }}
        options={false}
        toolBarRender={false}
        columns={columns}
        rowSelection={{
          selectedRowKeys: selectedKeys,
          onChange: (keys, rows) => {
            setSelectedKeys(keys);
            setSelectedMap((prev) => {
              const next = { ...prev };
              rows.forEach((r) => {
                if (r) next[r.id] = r;
              });
              return next;
            });
          },
          preserveSelectedRowKeys: true,
        }}
        tableAlertRender={({ selectedRowKeys }) => (
          <span>已选 {selectedRowKeys.length} 个活动</span>
        )}
        request={async (params) => {
          const catalog =
            params.catalog && params.catalog !== '全部' ? params.catalog : undefined;
          const res = await request<{
            data: FinishedActivity[];
            total?: number;
          }>('/api/crowd-marketing/activities', {
            params: {
              current: params.current,
              pageSize: params.pageSize,
              status: '已结束',
              keyword: params.keyword,
              catalog,
              createdAtRange: params.createdAtRange,
              executedAtRange: params.executedAtRange,
            },
          });
          const list = res.data || [];
          setSelectedMap((prev) => {
            const next = { ...prev };
            list.forEach((r) => {
              if (selectedKeys.includes(r.id) || prev[r.id]) next[r.id] = r;
            });
            return next;
          });
          return { data: list, success: true, total: res.total ?? list.length };
        }}
      />
    </Modal>
  );
};

type Props = {
  value: MhConfigState;
  onChange: (next: MhConfigState) => void;
  disabled?: boolean;
};

/** 营销历史：固定三行条件 + 右上角且/或（对齐选人·人群标签） */
const MarketingHistoryConfig: React.FC<Props> = ({ value, onChange, disabled }) => {
  const state = useMemo(() => ensureMhSlots(value), [value]);
  const [pickOpen, setPickOpen] = useState(false);

  const activities = state.slots.find((s) => s.key === 'activities') as Extract<
    MhSlot,
    { key: 'activities' }
  >;
  const joinCount = state.slots.find((s) => s.key === 'joinCount') as Extract<
    MhSlot,
    { key: 'joinCount' }
  >;
  const lastJoin = state.slots.find((s) => s.key === 'lastJoin') as Extract<
    MhSlot,
    { key: 'lastJoin' }
  >;

  const patchByKey = (key: MhSlotKey, patch: Partial<MhSlot>) => {
    onChange(
      ensureMhSlots({
        ...state,
        slots: state.slots.map((s) => (s.key === key ? ({ ...s, ...patch } as MhSlot) : s)),
      }),
    );
  };

  const activityOptions = (activities.activityIds || []).map((id, i) => ({
    value: id,
    label: activities.activityNames?.[i] || id,
  }));

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          marginBottom: 12,
        }}
      >
        <Radio.Group
          size="small"
          disabled={disabled}
          value={state.conditionLogic === 'and' ? 'and' : 'or'}
          onChange={(e) => {
            onChange({
              ...state,
              conditionLogic: e.target.value === 'and' ? 'and' : 'or',
            });
          }}
          options={[
            { value: 'and', label: '且' },
            { value: 'or', label: '或' },
          ]}
        />
      </div>

      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        {/* 1. 已完成的营销活动 */}
        <div
          style={{
            border: '1px solid #f0f0f0',
            borderRadius: 6,
            padding: '10px 12px',
            background: '#fafafa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
            <div
              style={{
                flex: '0 0 auto',
                width: 160,
                lineHeight: '32px',
                fontSize: 14,
                whiteSpace: 'nowrap',
              }}
            >
              {SLOT_LABEL.activities}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Select
                mode="multiple"
                allowClear
                disabled={disabled}
                placeholder="请选择"
                style={{ width: '100%', maxWidth: 520 }}
                open={false}
                value={activities.activityIds || []}
                options={activityOptions}
                maxTagCount="responsive"
                onClick={() => {
                  if (!disabled) setPickOpen(true);
                }}
                onDropdownVisibleChange={() => {
                  if (!disabled) setPickOpen(true);
                }}
                onClear={() =>
                  patchByKey('activities', { activityIds: [], activityNames: [] })
                }
                onDeselect={(id: string) => {
                  const ids = activities.activityIds || [];
                  const names = activities.activityNames || [];
                  const idx = ids.indexOf(id);
                  patchByKey('activities', {
                    activityIds: ids.filter((x) => x !== id),
                    activityNames: names.filter((_, i) => i !== idx),
                  });
                }}
              />
            </div>
          </div>
        </div>

        {/* 2. 参加营销活动次数 */}
        <div
          style={{
            border: '1px solid #f0f0f0',
            borderRadius: 6,
            padding: '10px 12px',
            background: '#fafafa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
            <div
              style={{
                flex: '0 0 auto',
                width: 160,
                lineHeight: '32px',
                fontSize: 14,
                whiteSpace: 'nowrap',
              }}
            >
              {SLOT_LABEL.joinCount}
              <Tooltip title="按「最近 N 天/周/月」统计参加次数，再与运算符比较">
                <QuestionCircleOutlined
                  style={{ marginLeft: 4, color: 'rgba(0,0,0,0.45)', cursor: 'help' }}
                />
              </Tooltip>
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <Space direction="vertical" size={10} style={{ width: '100%' }}>
                <Space wrap align="center">
                  <span>最近：</span>
                  <Select
                    disabled={disabled}
                    style={{ width: 72 }}
                    options={DAY_AMOUNTS}
                    value={joinCount.joinCount?.recentAmount ?? 1}
                    onChange={(recentAmount) =>
                      patchByKey('joinCount', {
                        joinCount: { ...joinCount.joinCount, recentAmount },
                      })
                    }
                  />
                  <Select
                    disabled={disabled}
                    style={{ width: 110 }}
                    options={RECENT_UNIT_OPTIONS}
                    value={joinCount.joinCount?.recentUnit || 'day'}
                    onChange={(recentUnit: MhJoinCountValue['recentUnit']) =>
                      patchByKey('joinCount', {
                        joinCount: { ...joinCount.joinCount, recentUnit },
                      })
                    }
                  />
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {previewRecentRange(joinCount.joinCount)}
                  </Typography.Text>
                </Space>
                <Space wrap align="center">
                  <span>参加活动次数：</span>
                  <Select
                    disabled={disabled}
                    style={{ width: 110 }}
                    options={JOIN_OPS}
                    value={joinCount.joinCount?.op || 'BETWEEN'}
                    onChange={(op: MhJoinCountValue['op']) =>
                      patchByKey('joinCount', {
                        joinCount: { ...joinCount.joinCount, op },
                      })
                    }
                  />
                  {joinCount.joinCount?.op === 'BETWEEN' ? (
                    <>
                      <InputNumber
                        disabled={disabled}
                        min={0}
                        precision={0}
                        value={joinCount.joinCount?.min}
                        onChange={(min) =>
                          patchByKey('joinCount', {
                            joinCount: {
                              ...joinCount.joinCount,
                              min: typeof min === 'number' ? min : undefined,
                            },
                          })
                        }
                        style={{ width: 80 }}
                      />
                      <span>-</span>
                      <InputNumber
                        disabled={disabled}
                        min={0}
                        precision={0}
                        value={joinCount.joinCount?.max}
                        onChange={(max) =>
                          patchByKey('joinCount', {
                            joinCount: {
                              ...joinCount.joinCount,
                              max: typeof max === 'number' ? max : undefined,
                            },
                          })
                        }
                        style={{ width: 80 }}
                      />
                    </>
                  ) : (
                    <InputNumber
                      disabled={disabled}
                      min={0}
                      precision={0}
                      value={joinCount.joinCount?.value}
                      onChange={(val) =>
                        patchByKey('joinCount', {
                          joinCount: {
                            ...joinCount.joinCount,
                            value: typeof val === 'number' ? val : undefined,
                          },
                        })
                      }
                      style={{ width: 100 }}
                    />
                  )}
                  <span>次</span>
                </Space>
              </Space>
            </div>
          </div>
        </div>

        {/* 3. 最后一次参加营销活动 */}
        <div
          style={{
            border: '1px solid #f0f0f0',
            borderRadius: 6,
            padding: '10px 12px',
            background: '#fafafa',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, minWidth: 0 }}>
            <div
              style={{
                flex: '0 0 auto',
                width: 160,
                lineHeight: '32px',
                fontSize: 14,
                whiteSpace: 'nowrap',
              }}
            >
              {SLOT_LABEL.lastJoin}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <DualModeTimeRange
                label=""
                value={lastJoin.lastJoinTime}
                onChange={(lastJoinTime) => patchByKey('lastJoin', { lastJoinTime })}
                hideRelativePreview
                showResolvedRangeHint
              />
            </div>
          </div>
        </div>
      </Space>

      <FinishedActivityPickModal
        open={pickOpen}
        value={activities.activityIds}
        onCancel={() => setPickOpen(false)}
        onOk={(rows) => {
          patchByKey('activities', {
            activityIds: rows.map((r) => r.id),
            activityNames: rows.map((r) => r.name),
          });
          setPickOpen(false);
        }}
      />
    </div>
  );
};

export default MarketingHistoryConfig;
