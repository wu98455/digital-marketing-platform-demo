import { EyeOutlined } from '@ant-design/icons';
import { Button, DatePicker, InputNumber, Select, Space, TimePicker, Tooltip, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React from 'react';
import type { DualModeTimeValue, RelativeTimeEndpoint } from '@/utils/tagRuleTypes';

const DT_FMT = 'YYYY-MM-DD HH:mm:ss';
const TIME_FMT = 'HH:mm:ss';

const DIRECTION_OPTIONS = [
  { label: '前', value: 'before' as const },
  { label: '后', value: 'after' as const },
];
const UNIT_OPTIONS = [
  { label: '天', value: 'day' as const },
  { label: '月', value: 'month' as const },
];

const defaultEndpoint = (time: string): RelativeTimeEndpoint => ({
  direction: 'before',
  amount: undefined,
  unit: 'day',
  time,
});

const defaultRelative = (): NonNullable<DualModeTimeValue['relative']> => ({
  start: defaultEndpoint('00:00:00'),
  end: defaultEndpoint('23:59:59'),
});

const parseAbsolute = (range?: [string, string]): [Dayjs, Dayjs] | undefined => {
  if (!range?.[0] || !range?.[1]) return undefined;
  const a = dayjs(range[0]);
  const b = dayjs(range[1]);
  if (!a.isValid() || !b.isValid()) return undefined;
  return [a, b];
};

const parseTime = (t?: string): Dayjs | undefined => {
  if (!t) return undefined;
  const d = dayjs(t, TIME_FMT, true);
  return d.isValid() ? d : undefined;
};

function formatRelativeEndpointPreview(e?: RelativeTimeEndpoint): string {
  if (!e) return '—';
  const dir = e.direction === 'after' ? '后' : '前';
  const amount = Number(e.amount ?? 0);
  const time = e.time || '00:00:00';
  if (amount === 0) return `现在 ${time}`;
  if (e.unit === 'month') {
    const day = e.dayOfMonth != null ? `第${e.dayOfMonth}日` : '未选日';
    return `${dir}${amount}个月 ${day} ${time}`;
  }
  return `${dir}${amount}天 ${time}`;
}

function previewRelativeRange(
  relative?: DualModeTimeValue['relative'],
): string | undefined {
  if (!relative?.start || !relative?.end) return undefined;
  // 有任一端填了数值就出预览；两端都空则不出
  if (relative.start.amount == null && relative.end.amount == null) return undefined;
  return `从 ${formatRelativeEndpointPreview(relative.start)} 到 ${formatRelativeEndpointPreview(relative.end)}`;
}

/** 兼容旧数据：纯区间数组 → DualModeTimeValue */
export function normalizeDualModeTime(
  value?: DualModeTimeValue | [string, string] | null,
): DualModeTimeValue | undefined {
  if (!value) return undefined;
  if (Array.isArray(value)) {
    if (value[0] && value[1]) {
      return { mode: 'absolute', absoluteRange: [value[0], value[1]] };
    }
    return undefined;
  }
  if (value.mode === 'relative' || value.mode === 'absolute') {
    const { segmentByPeriod: _ignored, ...rest } = value as DualModeTimeValue & {
      segmentByPeriod?: boolean;
    };
    return rest;
  }
  return undefined;
}

type Props = {
  label: React.ReactNode;
  value?: DualModeTimeValue | [string, string];
  onChange: (next: DualModeTimeValue | undefined) => void;
  /** 标题行右侧删除（条件组内移除该筛选项） */
  onRemove?: () => void;
  /** 隐藏相对时间旁的「预览」图标（默认显示；营销历史末次参加等场景关闭） */
  hideRelativePreview?: boolean;
  /**
   * 相对时间编辑器后展示「已选时间范围：起~止」（按当前时刻折算）。
   * 默认关闭；勿在打标规则等其它页打开。
   */
  showResolvedRangeHint?: boolean;
};

function resolveRelativeEndpoint(e: RelativeTimeEndpoint, now: Dayjs): Dayjs {
  const amount = Number(e.amount ?? 0);
  const parts = String(e.time || '00:00:00').split(':').map((x) => Number(x) || 0);
  const hh = parts[0] ?? 0;
  const mm = parts[1] ?? 0;
  const ss = parts[2] ?? 0;
  let base = now;
  if (e.unit === 'month') {
    base = e.direction === 'after' ? now.add(amount, 'month') : now.subtract(amount, 'month');
    if (e.dayOfMonth != null) {
      base = base.date(Math.min(e.dayOfMonth, base.daysInMonth()));
    }
  } else {
    base = e.direction === 'after' ? now.add(amount, 'day') : now.subtract(amount, 'day');
  }
  return base.hour(hh).minute(mm).second(ss).millisecond(0);
}

function formatResolvedRelativeRange(
  relative?: DualModeTimeValue['relative'],
): string | undefined {
  if (!relative?.start || !relative?.end) return undefined;
  if (relative.start.amount == null && relative.end.amount == null) return undefined;
  const now = dayjs();
  const start = resolveRelativeEndpoint(
    { ...relative.start, amount: relative.start.amount ?? 0 },
    now,
  );
  const end = resolveRelativeEndpoint(
    { ...relative.end, amount: relative.end.amount ?? 0 },
    now,
  );
  const a = start.isBefore(end) ? start : end;
  const b = start.isBefore(end) ? end : start;
  return `已选时间范围：${a.format('YYYY/MM/DD HH:mm:ss')}~${b.format('YYYY/MM/DD HH:mm:ss')}`;
}

const EndpointEditor: React.FC<{
  value: RelativeTimeEndpoint;
  onChange: (next: RelativeTimeEndpoint) => void;
}> = ({ value, onChange }) => (
  <Space size={6} wrap style={{ maxWidth: '100%' }}>
    <Select
      options={DIRECTION_OPTIONS}
      value={value.direction}
      onChange={(direction) => onChange({ ...value, direction })}
      style={{ width: 64 }}
    />
    <InputNumber
      min={0}
      precision={0}
      value={value.amount}
      onChange={(amount) =>
        onChange({ ...value, amount: typeof amount === 'number' ? amount : undefined })
      }
      style={{ width: 64 }}
      placeholder=""
    />
    <Select
      options={UNIT_OPTIONS}
      value={value.unit}
      onChange={(unit) => {
        if (unit === 'month') {
          onChange({
            ...value,
            unit,
            dayOfMonth: value.dayOfMonth ?? dayjs().date(),
          });
        } else {
          const { dayOfMonth: _drop, ...rest } = value;
          onChange({ ...rest, unit });
        }
      }}
      style={{ width: 64 }}
    />
    {value.unit === 'month' ? (
      <InputNumber
        min={1}
        max={31}
        precision={0}
        value={value.dayOfMonth}
        onChange={(dayOfMonth) =>
          onChange({
            ...value,
            dayOfMonth: typeof dayOfMonth === 'number' ? dayOfMonth : undefined,
          })
        }
        style={{ width: 72 }}
        placeholder="日"
        addonAfter="日"
      />
    ) : null}
    <TimePicker
      value={parseTime(value.time)}
      format={TIME_FMT}
      allowClear={false}
      onChange={(_, str) => onChange({ ...value, time: (str as string) || '00:00:00' })}
      style={{ width: 110 }}
    />
    <Button
      type="link"
      size="small"
      style={{ paddingInline: 0 }}
      onClick={() =>
        onChange({
          ...value,
          amount: 0,
          unit: 'day',
          dayOfMonth: undefined,
          time: dayjs().format(TIME_FMT),
        })
      }
    >
      现在
    </Button>
  </Space>
);

/**
 * 绝对时间 / 相对时间互斥选择器
 * 相对：前/后 + 数值 + 天/月（选月时再填多少日）+ 时分秒；两端前/后、天/月、日同步
 */
const DualModeTimeRange: React.FC<Props> = ({
  label,
  value: rawValue,
  onChange,
  onRemove,
  hideRelativePreview = false,
  showResolvedRangeHint = false,
}) => {
  const value = normalizeDualModeTime(rawValue);
  const mode = value?.mode || 'absolute';
  const relative = value?.relative || defaultRelative();

  const patch = (partial: Partial<DualModeTimeValue>) => {
    const next: DualModeTimeValue = {
      mode,
      ...value,
      ...partial,
    };
    onChange(next);
  };

  /** 前/后、天/月、多少日两端保持一致；数值和时刻各自独立 */
  const patchEndpoint = (which: 'start' | 'end', next: RelativeTimeEndpoint) => {
    const current = relative[which];
    const otherKey = which === 'start' ? 'end' : 'start';
    const other = { ...relative[otherKey] };
    if (next.direction !== current.direction) other.direction = next.direction;
    if (next.unit !== current.unit) {
      other.unit = next.unit;
      if (next.unit === 'month') {
        other.dayOfMonth = next.dayOfMonth ?? other.dayOfMonth ?? dayjs().date();
      } else {
        other.dayOfMonth = undefined;
      }
    }
    if (next.unit === 'month' && next.dayOfMonth !== current.dayOfMonth) {
      other.dayOfMonth = next.dayOfMonth;
    }
    patch({
      relative: {
        ...relative,
        [which]: next,
        [otherKey]: other,
      },
    });
  };

  const relativePreview = mode === 'relative' ? previewRelativeRange(relative) : undefined;
  const resolvedRangeHint =
    mode === 'relative' && showResolvedRangeHint
      ? formatResolvedRelativeRange(relative)
      : undefined;

  const switchMode = (nextMode: DualModeTimeValue['mode']) => {
    if (nextMode === 'absolute') {
      onChange({
        mode: 'absolute',
        absoluteRange: value?.absoluteRange,
      });
    } else {
      onChange({
        mode: 'relative',
        relative: value?.relative || defaultRelative(),
      });
    }
  };

  return (
    <div
      className="dual-mode-time-range"
      style={{
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 8,
        width: '100%',
      }}
    >
      {label ? (
        <span className="dual-mode-time-range-label" style={{ fontSize: 14, flexShrink: 0 }}>
          {label}
        </span>
      ) : null}
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          flexShrink: 0,
          flexWrap: 'wrap',
          maxWidth: '100%',
        }}
      >
        <Select
          className="dual-mode-time-range-mode"
          value={mode}
          style={{ width: 110, flexShrink: 0 }}
          options={[
            { label: '绝对时间', value: 'absolute' },
            { label: '相对时间', value: 'relative' },
          ]}
          onChange={(v) => switchMode(v as DualModeTimeValue['mode'])}
        />
        {/* 仅营销历史末次参加：已选范围放在「相对时间」下拉右侧 */}
        {showResolvedRangeHint && mode === 'relative' && resolvedRangeHint ? (
          <Typography.Text type="secondary" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
            {resolvedRangeHint}
          </Typography.Text>
        ) : null}
      </div>
      <div
        className="dual-mode-time-range-body"
        style={{
          /* 营销历史相对时间：编辑器换到「相对时间 + 已选范围」下一行 */
          flex: showResolvedRangeHint && mode === 'relative' ? '1 1 100%' : '1 1 auto',
          minWidth: 0,
        }}
      >
        {mode === 'absolute' ? (
          <DatePicker.RangePicker
            showTime
            format={DT_FMT}
            value={parseAbsolute(value?.absoluteRange)}
            onChange={(dates) =>
              patch({
                absoluteRange:
                  dates?.[0] && dates?.[1]
                    ? [dates[0].format(DT_FMT), dates[1].format(DT_FMT)]
                    : undefined,
              })
            }
          />
        ) : (
          <Space size={8} align="center" wrap>
            <EndpointEditor
              value={relative.start}
              onChange={(start) => patchEndpoint('start', start)}
            />
            <span style={{ color: 'rgba(0,0,0,0.45)' }}>~</span>
            <EndpointEditor
              value={relative.end}
              onChange={(end) => patchEndpoint('end', end)}
            />
            {!hideRelativePreview ? (
              <Tooltip
                title={relativePreview || '填写相对时间后可预览'}
                placement="topLeft"
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    color: relativePreview ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.25)',
                    cursor: 'help',
                    fontSize: 13,
                    userSelect: 'none',
                  }}
                >
                  <EyeOutlined />
                  预览
                </span>
              </Tooltip>
            ) : null}
          </Space>
        )}
      </div>
      {onRemove ? (
        <a onClick={onRemove} style={{ fontSize: 13, flexShrink: 0 }}>
          删除
        </a>
      ) : null}
    </div>
  );
};

export default DualModeTimeRange;
