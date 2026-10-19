import { Button, DatePicker, InputNumber, Radio, Select, Space, TimePicker } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import React from 'react';
import type { DualModeTimeValue, RelativeTimeEndpoint } from '@/utils/tagRuleTypes';

const DT_FMT = 'YYYY-MM-DD HH:mm:ss';
const TIME_FMT = 'HH:mm:ss';

const DIRECTION_OPTIONS = [{ label: '前', value: 'before' as const }];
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
};

const EndpointEditor: React.FC<{
  value: RelativeTimeEndpoint;
  onChange: (next: RelativeTimeEndpoint) => void;
}> = ({ value, onChange }) => (
  <Space size={6} wrap={false} style={{ flexWrap: 'nowrap' }}>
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
      onChange={(unit) => onChange({ ...value, unit })}
      style={{ width: 64 }}
    />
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
          time: dayjs().format(TIME_FMT),
        })
      }
    >
      现在
    </Button>
  </Space>
);

/**
 * 绝对时间 / 相对时间互斥选择器（对齐订单查询「相对时间」交互）
 * 相对：以当前时刻为基准向前推算区间，两端各为「方向 + 数值 + 单位 + 时分秒」
 */
const DualModeTimeRange: React.FC<Props> = ({ label, value: rawValue, onChange, onRemove }) => {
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

  return (
    <div style={{ width: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 8,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14 }}>{label}</span>
          <Radio.Group
            value={mode}
            onChange={(e) => {
              const nextMode = e.target.value as DualModeTimeValue['mode'];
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
            }}
            options={[
              { label: '绝对时间', value: 'absolute' },
              { label: '相对时间', value: 'relative' },
            ]}
          />
        </div>
        {onRemove ? (
          <a onClick={onRemove} style={{ fontSize: 13, flexShrink: 0 }}>
            删除
          </a>
        ) : null}
      </div>

      {mode === 'absolute' ? (
        <DatePicker.RangePicker
          showTime
          format={DT_FMT}
          value={parseAbsolute(value?.absoluteRange)}
          onChange={(_, str) =>
            patch({
              absoluteRange: str?.[0] && str?.[1] ? (str as [string, string]) : undefined,
            })
          }
        />
      ) : (
        <Space size={8} align="center" wrap style={{ width: '100%' }}>
          <EndpointEditor
            value={relative.start}
            onChange={(start) => patch({ relative: { ...relative, start } })}
          />
          <span style={{ color: 'rgba(0,0,0,0.45)' }}>~</span>
          <EndpointEditor
            value={relative.end}
            onChange={(end) => patch({ relative: { ...relative, end } })}
          />
        </Space>
      )}
    </div>
  );
};

export default DualModeTimeRange;
