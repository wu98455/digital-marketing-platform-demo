import {
  ProFormDigit,
  ProFormSelect,
  ProFormText,
} from '@ant-design/pro-components';
import { PlusOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Card, Cascader, Checkbox, DatePicker, InputNumber, message, Modal, Select, Space, Tabs, Tag, Tooltip, Typography } from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import React, { useEffect, useState } from 'react';
import { request } from '@umijs/max';
import type {
  ActiveDimKey,
  BehaviorProductRef,
  BoundSummaryValue,
  ConditionGroupMap,
  DualModeTimeValue,
  LogicOp,
  TagRuleBuilderGroup,
  TagRuleConditions,
  TagRuleFilterSlot,
} from '@/utils/tagRuleTypes';
import {
  CONDITION_OPS,
  CONSTELLATION_OPTIONS,
  COUPON_DISCOUNT_TYPE_OPTIONS,
  COUPON_WRITE_OFF_OPTIONS,
  DIM_LABELS,
  MEMBER_LEVEL_OPTIONS,
  RECHARGE_OPERATION_TYPE_OPTIONS,
  RECHARGE_TYPE_OPTIONS,
  REGION_CASCADE,
  REGION_PROVINCE_OPTIONS,
  emptyBuilderGroup,
  newRuleId,
  normalizeTagRuleConditions,
} from '@/utils/tagRuleTypes';
import { useTagCatalog, buildScopedTagCascaderOptions } from '@/components/Tagging';
import type { ScopedTagCascaderNode } from '@/components/Tagging';
import {
  ACTIVE_PERIOD_OPTIONS,
  CAMPAIGN_BASE_FILTERS,
  CAMPAIGN_SUMMARY_FILTERS,
  CAMPAIGN_SUMMARY_UNITS,
  DIM_FILTER_CATALOG,
  MARKETING_HISTORY_FILTERS,
  ORDER_FILTER_SECTIONS,
  ORDER_PRODUCT_FILTERS,
  ORDER_SUMMARY_FILTERS,
  ORDER_SUMMARY_TIME_KEYS,
  ORDER_SUMMARY_UNITS,
  PRODUCT_BEHAVIOR_SUMMARY_OPTIONS,
  PRODUCT_ORDER_SUMMARY_OPTIONS,
  STORED_VALUE_BASE_FILTERS,
  STORED_VALUE_SUMMARY_FILTERS,
  USER_BEHAVIOR_BASE_FILTERS,
  USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS,
  USER_BEHAVIOR_BROWSE_SUMMARY_KEYS,
  USER_BEHAVIOR_SUMMARY_NO_OP_KEYS,
  USER_BEHAVIOR_SUMMARY_UNITS,
  USER_BEHAVIOR_VISIT_SUMMARY_FILTERS,
  USER_BEHAVIOR_VISIT_SUMMARY_KEYS,
  labelOfFilter,
  type FilterOption,
  type SummaryOption,
} from './tagRuleFilterCatalog';
import {
  ORDER_PRODUCT_CLASSIFY_TREE,
  ORDER_PRODUCT_ID_TREE,
  ORDER_PRODUCT_NAME_TREE,
} from './orderProductFilterTrees';
import DualModeTimeRange, { normalizeDualModeTime } from './DualModeTimeRange';
import KeywordQueryField from './KeywordQueryField';
import ProductPickModal from './ProductPickModal';

dayjs.extend(customParseFormat);

/** 各维度时间类字段：统一绝对时间 / 相对时间 */
const dualModeField = (
  label: React.ReactNode,
  value: DualModeTimeValue | [string, string] | undefined,
  onChange: (v: DualModeTimeValue | undefined) => void,
  onRemove?: () => void,
) => (
  <DualModeTimeRange
    label={label}
    value={normalizeDualModeTime(value) || value}
    onChange={onChange}
    onRemove={onRemove}
  />
);

/** 条件组内筛选项标题行（右侧文字删除）；已选态由外层左标签展示，此类标题会隐藏 */
const fieldLabel = (text: React.ReactNode, onRemove?: () => void) => (
  <div
    className="tag-rule-field-own-label"
    style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
      width: '100%',
      minHeight: 22,
    }}
  >
    <span style={{ minWidth: 0 }}>{text}</span>
    {onRemove ? (
      <a
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onRemove();
        }}
        style={{ flexShrink: 0, fontSize: 13 }}
      >
        删除
      </a>
    ) : null}
  </div>
);

function hasBrowseProducts(g: ConditionGroupMap['userBehavior']) {
  return !!g.browseProducts?.length;
}

type BirthdayValue = {
  mode: 'month' | 'monthDay';
  month?: number;
  monthDay?: string;
};

const BIRTHDAY_MMDD = 'MM-DD';
const parseMmDd = (s?: string): Dayjs | undefined => {
  if (!s) return undefined;
  const d = dayjs(s, BIRTHDAY_MMDD, true);
  return d.isValid() ? d : undefined;
};

type Props = {
  value?: TagRuleConditions;
  onChange: (next: TagRuleConditions) => void;
  /** 指定场景排除不适用的筛选项（如商品批量打标不开放会员标签专用行为）。 */
  excludedFilterKeys?: string[];
  /**
   * 「添加筛选条件」弹窗可用的维度 Tab 白名单；不传 = 全量维度（会员标签场景）。
   * 商品批量打标只允许「用户行为」「订单」「商品」三维。
   */
  dims?: ActiveDimKey[];
  /**
   * 商品分组是否留在「订单」维内（默认 true：商品组展示在订单分组上方）。
   * 仅商品标签批量打标设为 false，把商品拆成独立「商品」维度。
   */
  mergeProductGroup?: boolean;
  /** 仅指定场景需要时，在每个条件组标题中显示平台多选（如商品批量打标）。 */
  groupPlatformOptions?: { label: string; value: string }[];
  groupPlatformValues?: Record<string, string[]>;
  onGroupPlatformChange?: (groupId: string, value: string[]) => void;
  /** 每组必须至少选择一个平台 */
  platformSelectionRequired?: boolean;
  /** 固定条件组之间使用「或」 */
  forceGroupLogicOr?: boolean;
  /** 维度展示名覆盖（商品批量打标：商品行为 / 商品订单 / 商品基本信息） */
  dimLabels?: Partial<Record<ActiveDimKey, string>>;
  /** 按维度替换可选筛选项清单（商品批量打标：每维只有一个组合条件） */
  dimFilterOptions?: Partial<Record<ActiveDimKey, FilterOption[]>>;
};

/** 推广类型（码值 B%，Demo 示意） */
const CAMPAIGN_PROMOTE_TYPE_OPTIONS = [
  { label: '公众号', value: 'B001' },
  { label: '服务号', value: 'B002' },
  { label: '外部小程序', value: 'B003' },
  { label: '短信', value: 'B004' },
  { label: '小程序二维码', value: 'B005' },
  { label: '外部H5', value: 'B006' },
  { label: '外部app', value: 'B007' },
  { label: '线下渠道', value: 'B008' },
];

const CAMPAIGN_CHANNEL_CODE_OPTIONS = [
  'CH_WX_OA',
  'CH_WX_MP',
  'CH_SMS',
  'CH_H5',
  'CH_APP',
  'CH_OFFLINE',
].map((v) => ({ label: v, value: v }));

const CAMPAIGN_CHANNEL_NAME_OPTIONS = [
  '山城工惠公众号',
  '长寿工惠小程序',
  '国企优品短信通道',
  '文旅荟 H5',
  '线下扫码点位',
].map((v) => ({ label: v, value: v }));

const CAMPAIGN_SPECIAL_NAME_OPTIONS = [
  '金刀峡暑期亲子专题',
  '国企优品会员日投放',
  '中秋景区联票节',
  '文创市集线下召回',
  '沉默大会员站内信唤醒',
  '山城音乐节',
  '端午龙舟赛',
  '新春许愿',
  '五一活动分享页',
].map((v) => ({ label: v, value: v }));

const CAMPAIGN_ACTIVITY_STATUS_OPTIONS = ['进行中', '未开始', '已结束'].map((v) => ({
  label: v,
  value: v,
}));

/** 优惠券 · 券名称（多选+模糊搜索，Demo 示意） */
const COUPON_NAME_OPTIONS = [
  '满减10元券',
  '景区门票9折券',
  '酒店住宿兑换券',
  '会员日专享券',
  '会员日专属券',
  '新客立减券',
  '召回券',
].map((v) => ({ label: v, value: v }));

/** 订单维 · 供应商（多选+模糊搜索） */
const ORDER_SUPPLIER_OPTIONS = [
  '安诚财产保险股份有限公司',
  '重庆市巴渝民宿集团有限公司武隆分公司',
  '北大荒集团黑龙江洪河农场有限公司',
  '国企优品重庆东站店',
  '京东',
  '天猫',
  '高德',
].map((v) => ({ label: v, value: v }));

/** 订单维 · 商品类别（多选；驱动游玩/入住日期联动） */
const ORDER_PRODUCT_CATEGORY_OPTIONS = ['酒店类', '景区类', '电商类', '线路类', '露营类'].map((v) => ({
  label: v,
  value: v,
}));

/** 订单维 · 订单状态 */
const ORDER_STATUS_FILTER_OPTIONS = [
  '付款成功',
  '部分核销',
  '全部核销',
  '部分退款',
  '全部退款',
].map((v) => ({ label: v, value: v }));

/** 订单维 · 第三方平台 */
const ORDER_THIRD_PARTY_OPTIONS = ['京东', '天猫', '高德', '沃尔玛'].map((v) => ({
  label: v,
  value: v,
}));

const DT_FMT = 'YYYY-MM-DD HH:mm:ss';

const labelWithTip = (text: string, tip: string) => (
  <span>
    {text}
    <Tooltip title={tip}>
      <QuestionCircleOutlined
        style={{ marginLeft: 4, color: 'rgba(0,0,0,0.45)', cursor: 'help' }}
      />
    </Tooltip>
  </span>
);

/**
 * 标签筛选级联（多选带勾选）：第一列用「预置标签 / 自定义标签」标题行分隔，
 * 标题行不可点、不参与选中 —— 选中值仍是「分类 / 标签名」两位路径，不因分组多一级。
 */
const TagGroupCascader: React.FC<{
  label?: React.ReactNode;
  options: ScopedTagCascaderNode[];
  value?: string[][];
  onChange: (v: string[][] | undefined) => void;
  width?: number;
}> = ({ label, options, value, onChange, width = 280 }) => (
  <div style={{ minWidth: width }}>
    {label ? <div style={{ marginBottom: 4, fontSize: 14 }}>{label}</div> : null}
    <Cascader
      options={options as any}
      multiple
      showSearch
      allowClear
      expandTrigger="hover"
      placeholder="请选择"
      value={value}
      onChange={(v: any) => onChange(v?.length ? (v as string[][]) : undefined)}
      style={{ width }}
      maxTagCount="responsive"
      showCheckedStrategy={Cascader.SHOW_CHILD}
      /** 下拉面板（各列）固定高度 300，超出滚动 */
      styles={{ popup: { list: { height: 300, overflowY: 'auto' } } }}
      optionRender={(opt: any) =>
        opt?.isSection ? <span className="tag-cascader-section">{opt.label}</span> : opt?.label
      }
    />
  </div>
);

/** 分组标题 + 右侧问号备注（长说明收进 Tooltip，不占正文） */
const sectionTitleWithTip = (title: string, tip: string, style?: React.CSSProperties) => (
  <div style={{ fontWeight: 600, marginBottom: 12, fontSize: 14, ...style }}>
    {title}
    <Tooltip title={tip}>
      <QuestionCircleOutlined
        style={{ marginLeft: 6, color: 'rgba(0,0,0,0.45)', cursor: 'help', fontWeight: 400 }}
      />
    </Tooltip>
  </div>
);

/** 与 ProForm 字段一致：标签在上、控件在下（避免标签横排导致错位） */
const OpFields: React.FC<{
  label?: React.ReactNode;
  hideLabel?: boolean;
  /** 数值单位（如 秒 / 次 / 个），标在数值后 */
  unit?: string;
  value?: { op?: string; value?: string | number; min?: number | string; max?: number | string };
  onChange: (v: {
    op?: string;
    value?: string | number;
    min?: number | string;
    max?: number | string;
  }) => void;
  onRemove?: () => void;
}> = ({ label, hideLabel, unit, value, onChange, onRemove }) => (
  <div
    className="ant-form-item"
    style={{
      display: 'inline-flex',
      flexDirection: 'column',
      marginBottom: hideLabel ? 0 : 24,
      marginInlineEnd: hideLabel ? 0 : 16,
      verticalAlign: 'top',
    }}
  >
    {hideLabel ? null : (
      <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
        <label style={{ height: 'auto', width: '100%' }}>{fieldLabel(label, onRemove)}</label>
      </div>
    )}
    <div className="ant-form-item-control">
      <Space size={8} align="center" wrap={false}>
        <Select
          allowClear
          placeholder="运算符"
          options={CONDITION_OPS}
          value={value?.op}
          onChange={(op) => onChange({ ...value, op })}
          style={{ width: 120 }}
        />
        {value?.op === 'BETWEEN' ? (
          <>
            <InputNumber
              placeholder="最小"
              value={value?.min as number | undefined}
              onChange={(min) => onChange({ ...value, min: min ?? undefined })}
              style={{ width: 100 }}
            />
            <InputNumber
              placeholder="最大"
              value={value?.max as number | undefined}
              onChange={(max) => onChange({ ...value, max: max ?? undefined })}
              style={{ width: 100 }}
            />
          </>
        ) : (
          <InputNumber
            placeholder="数值"
            value={value?.value as number | undefined}
            onChange={(val) => onChange({ ...value, value: val ?? undefined })}
            style={{ width: 120 }}
          />
        )}
        {unit ? (
          <span style={{ color: 'rgba(0,0,0,0.45)', whiteSpace: 'nowrap' }}>{unit}</span>
        ) : null}
      </Space>
    </div>
  </div>
);

const REG_CHANNEL_CODE_OPTIONS = [
  'CH_WX_OA',
  'CH_WX_MP',
  'CH_SMS',
  'CH_H5',
  'CH_APP',
  'CH_OFFLINE',
].map((v) => ({ label: v, value: v }));

const REG_CHANNEL_NAME_OPTIONS = [
  '山城工惠公众号',
  '长寿工惠小程序',
  '国企优品短信通道',
  '文旅荟 H5',
  '线下扫码注册',
].map((v) => ({ label: v, value: v }));

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  label: `${i + 1}月`,
  value: i + 1,
}));

/** 会员单位（储值卡绑定会员所属公司，Demo 示意；会员维同口径） */
const MEMBER_COMPANY_OPTIONS = [
  '重庆旅游投资集团有限公司',
  '重庆市金刀峡旅游开发有限公司',
  '乐和乐都旅游发展有限公司',
  '阿依河景区管理有限公司',
  '乌江画廊旅游发展有限公司',
  '国企优品重庆运营中心',
  '巴渝民宿文化发展有限公司',
].map((v) => ({ label: v, value: v }));

const MemberFields: React.FC<{
  g: ConditionGroupMap['member'];
  onPatch: (p: Partial<ConditionGroupMap['member']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const birthday = g.birthday as BirthdayValue | undefined;

  return (
    <Space wrap size={[16, 12]} style={{ width: '100%' }}>
      {show('gender') ? (
        <ProFormSelect
          label={fieldLabel('性别', rm('gender'))}
          options={['未知', '男', '女'].map((v) => ({ label: v, value: v }))}
          fieldProps={{
            allowClear: true,
            value: g.gender,
            onChange: (v: string | undefined) => onPatch({ gender: v || undefined }),
            style: { width: 120 },
          }}
        />
      ) : null}
      {show('birthday') ? (
        <div
          className="ant-form-item"
          style={{
            display: 'inline-flex',
            flexDirection: 'column',
            marginBottom: 24,
            marginInlineEnd: 16,
            verticalAlign: 'top',
          }}
        >
          <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
            <label style={{ height: 'auto', width: '100%' }}>{fieldLabel('生日', rm('birthday'))}</label>
          </div>
          <div className="ant-form-item-control">
            <Space size={8} align="center" wrap={false}>
              <Select
                allowClear
                placeholder="方式"
                style={{ width: 130 }}
                options={[
                  { label: '选月份', value: 'month' },
                  { label: '选某月某天', value: 'monthDay' },
                ]}
                value={birthday?.mode}
                onChange={(mode: BirthdayValue['mode'] | undefined) => {
                  if (!mode) {
                    onPatch({ birthday: undefined });
                    return;
                  }
                  onPatch({ birthday: { mode } });
                }}
              />
              {birthday?.mode === 'month' ? (
                <Select
                  allowClear
                  placeholder="月份"
                  style={{ width: 100 }}
                  options={MONTH_OPTIONS}
                  value={birthday.month}
                  onChange={(month: number | undefined) =>
                    onPatch({ birthday: { mode: 'month', month } })
                  }
                />
              ) : null}
              {birthday?.mode === 'monthDay' ? (
                <DatePicker
                  format={BIRTHDAY_MMDD}
                  style={{ width: 140 }}
                  placeholder="月-日"
                  value={parseMmDd(birthday.monthDay)}
                  onChange={(v) => {
                    onPatch({
                      birthday: {
                        mode: 'monthDay',
                        monthDay: v ? v.format(BIRTHDAY_MMDD) : undefined,
                      },
                    });
                  }}
                />
              ) : null}
            </Space>
          </div>
        </div>
      ) : null}
      {show('age') ? (
        <OpFields label="年龄" value={g.age} onChange={(age) => onPatch({ age })}
          onRemove={rm('age')}
        />
      ) : null}
      {show('constellations') ? (
        <ProFormSelect
          label={fieldLabel('星座', rm('constellations'))}
          mode="multiple"
          options={CONSTELLATION_OPTIONS}
          fieldProps={{
            allowClear: true,
            showSearch: true,
            optionFilterProp: 'label',
            value: g.constellations,
            onChange: (v: string[] | undefined) =>
              onPatch({ constellations: v?.length ? v : undefined }),
            style: { width: 280 },
            maxTagCount: 'responsive',
          }}
        />
      ) : null}
      {show('regionPath') ? (
        <div style={{ minWidth: 280 }}>
          <div style={{ marginBottom: 4, fontSize: 14 }}>{fieldLabel('地区', rm('regionPath'))}</div>
          <Cascader
            options={REGION_CASCADE}
            multiple
            showSearch
            allowClear
            expandTrigger="hover"
            placeholder="省 / 市 / 区"
            value={g.regionPath}
            onChange={(v) =>
              onPatch({ regionPath: v?.length ? (v as string[][]) : undefined })
            }
            style={{ width: 280 }}
            maxTagCount="responsive"
            showCheckedStrategy={Cascader.SHOW_CHILD}
          />
        </div>
      ) : null}
      {show('provinces') ? (
        <ProFormSelect
          label={fieldLabel('省会', rm('provinces'))}
          mode="multiple"
          options={REGION_PROVINCE_OPTIONS}
          fieldProps={{
            allowClear: true,
            showSearch: true,
            optionFilterProp: 'label',
            placeholder: '请选择省',
            value: g.provinces,
            onChange: (v: string[] | undefined) =>
              onPatch({ provinces: v?.length ? v : undefined }),
            style: { width: 220 },
            maxTagCount: 'responsive',
          }}
        />
      ) : null}
      {show('registrationRange')
        ? dualModeField('注册时间', g.registrationRange, (registrationRange) =>
            onPatch({ registrationRange }),
          rm('registrationRange'))
        : null}
      {show('regChannelCode') ? (
        <ProFormSelect
          label={fieldLabel('注册渠道编码', rm('regChannelCode'))}
          options={REG_CHANNEL_CODE_OPTIONS}
          fieldProps={{
            allowClear: true,
            showSearch: true,
            optionFilterProp: 'label',
            value: g.regChannelCode,
            onChange: (v: string | undefined) => onPatch({ regChannelCode: v || undefined }),
            style: { width: 200 },
          }}
        />
      ) : null}
      {show('regChannelName') ? (
        <ProFormSelect
          label={fieldLabel('注册渠道名称', rm('regChannelName'))}
          options={REG_CHANNEL_NAME_OPTIONS}
          fieldProps={{
            allowClear: true,
            showSearch: true,
            optionFilterProp: 'label',
            value: g.regChannelName,
            onChange: (v: string | undefined) => onPatch({ regChannelName: v || undefined }),
            style: { width: 220 },
          }}
        />
      ) : null}
      {show('memberIdentity') ? (
        <ProFormSelect
          label={fieldLabel(
            labelWithTip(
              '会员身份',
              '仅国企优品有「会员 / 非会员」身份；本条件只会筛出国企优品用户。',
            ),
            rm('memberIdentity'),
          )}
          mode="multiple"
          options={['会员', '非会员'].map((v) => ({ label: v, value: v }))}
          fieldProps={{
            allowClear: true,
            value: g.memberIdentity,
            onChange: (v: string[] | undefined) =>
              onPatch({ memberIdentity: v?.length ? v : undefined }),
            style: { width: 180 },
            maxTagCount: 'responsive',
          }}
        />
      ) : null}
      {show('memberLevels') ? (
        <ProFormSelect
          label={fieldLabel('会员等级', rm('memberLevels'))}
          mode="multiple"
          options={MEMBER_LEVEL_OPTIONS}
          fieldProps={{
            allowClear: true,
            showSearch: true,
            optionFilterProp: 'label',
            value: g.memberLevels,
            onChange: (v: string[] | undefined) =>
              onPatch({ memberLevels: v?.length ? v : undefined }),
            style: { width: 280 },
            maxTagCount: 'responsive',
          }}
        />
      ) : null}
      {show('hasWecom') ? (
        <ProFormSelect
          label={fieldLabel('是否添加企微', rm('hasWecom'))}
          options={['是', '否'].map((v) => ({ label: v, value: v }))}
          fieldProps={{
            allowClear: true,
            value: g.hasWecom,
            onChange: (v: string | undefined) => onPatch({ hasWecom: v || undefined }),
            style: { width: 120 },
          }}
        />
      ) : null}
      {show('memberCompany') ? (
        <ProFormSelect
          label={fieldLabel(
            labelWithTip(
              '会员单位',
              '储值卡绑定在会员身上，会员属于某个单位（公司名称）',
            ),
            rm('memberCompany'),
          )}
          options={MEMBER_COMPANY_OPTIONS}
          fieldProps={{
            allowClear: true,
            showSearch: true,
            optionFilterProp: 'label',
            value: g.memberCompany,
            onChange: (v: string | undefined) => onPatch({ memberCompany: v || undefined }),
            style: { width: 280 },
          }}
        />
      ) : null}
      {show('storedValueBalance') ? (
        <OpFields
          label="储值卡余额"
          value={g.storedValueBalance}
          onChange={(storedValueBalance) => onPatch({ storedValueBalance })}
          onRemove={rm('storedValueBalance')}
        />
      ) : null}
      {show('availablePoints') ? (
        <OpFields
          label="可用积分"
          value={g.availablePoints}
          onChange={(availablePoints) => onPatch({ availablePoints })}
          onRemove={rm('availablePoints')}
        />
      ) : null}
    </Space>
  );
};

/** 商品组控件：订单维内的商品分组；商品标签批量打标时作为独立「商品」维度 */
const OrderProductFields: React.FC<{
  g: ConditionGroupMap['orderProduct'];
  onPatch: (p: Partial<ConditionGroupMap['orderProduct']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const { getCatalog } = useTagCatalog();
  /** 商品标签：级联多选，第一列用「预置标签 / 自定义标签」标题行分组 */
  const productTagOptions = buildScopedTagCascaderOptions('product', getCatalog('product'));
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const cats = g.productCategory || [];
  const hasScenic = cats.includes('景区类');
  const hasRoute = cats.includes('线路类');
  const hasCamping = cats.includes('露营类');
  const hasHotelCategory = cats.includes('酒店类');
  const gRec = g as Record<string, unknown>;
  const summary = gRec.__summary as BoundSummaryValue | undefined;
  const summaryPicker = (
    <FieldBoundSummary
      summary={summary}
      onPatch={onPatch as (p: any) => void}
      options={ORDER_SUMMARY_FILTERS}
      units={ORDER_SUMMARY_UNITS}
      timeKeys={ORDER_SUMMARY_TIME_KEYS}
    />
  );
  /** 主筛选项 + 「请选择汇总」复合行 */
  const withSummary = (control: React.ReactNode) => (
    <div className="tag-rule-bound-primary-row" style={boundRowStyle}>
      {control}
      {summaryPicker}
    </div>
  );

  const cascaderField = (
    label: string,
    options: any[],
    value: string[][] | undefined,
    onChange: (v: string[][] | undefined) => void,
    width = 320,
    onRemove?: () => void,
  ) => (
    <div style={{ minWidth: width }}>
      <div style={{ marginBottom: 4, fontSize: 14 }}>{fieldLabel(label, onRemove)}</div>
      <Cascader
        options={options}
        multiple
        showSearch
        allowClear
        expandTrigger="hover"
        placeholder="请选择"
        value={value}
        onChange={(v) => onChange(v?.length ? (v as string[][]) : undefined)}
        style={{ width }}
        maxTagCount="responsive"
        showCheckedStrategy={Cascader.SHOW_CHILD}
      />
    </div>
  );

  return (
    <Space wrap size={[16, 12]} style={{ width: '100%' }}>
      {show('productName')
        ? withSummary(
            cascaderField('商品名称', ORDER_PRODUCT_NAME_TREE, g.productName, (productName) =>
              onPatch({ productName }),
            320,
            rm('productName'),
            ),
          )
        : null}
      {show('productNameKeyword') ? (
        withSummary(
        <ProFormText
          label={fieldLabel(
            labelWithTip(
              '商品名称关键字',
              '名称里包含你填的词就算命中。例如填「亲子」，能命中「亲子票」「亲子乐园票」。与「商品名称」不同：商品名称是从列表勾选完整商品名。',
            ),
            rm('productNameKeyword'),
          )}
          fieldProps={{
            allowClear: true,
            value: g.productNameKeyword,
            onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
              const raw = e.target.value;
              onPatch({ productNameKeyword: raw.trim() ? raw : undefined });
            },
            placeholder: '如：亲子',
            style: { width: 240 },
          }}
        />,
        )
      ) : null}
      {show('productId')
        ? withSummary(
            cascaderField('商品ID', ORDER_PRODUCT_ID_TREE, g.productId, (productId) =>
              onPatch({ productId }),
            320,
            rm('productId'),
            ),
          )
        : null}
      {show('productCategory') ? (
        withSummary(
        <ProFormSelect
          label={fieldLabel(
            <span>
              商品类别
              <Tooltip
                title={
                  <div style={{ maxWidth: 300 }}>
                    <div>单选；按类别出现对应日期（可填）：</div>
                    <div>· 酒店类 → 入住日期</div>
                    <div>· 景区类 → 景区游玩日期</div>
                    <div>· 线路类 → 线路游玩日期</div>
                    <div>· 露营类 → 露营游玩日期</div>
                    <div>· 电商类 → 无日期</div>
                  </div>
                }
              >
                <QuestionCircleOutlined
                  style={{ marginLeft: 4, color: 'rgba(0,0,0,0.45)', cursor: 'help' }}
                />
              </Tooltip>
            </span>,
            rm('productCategory'),
          )}
          options={ORDER_PRODUCT_CATEGORY_OPTIONS}
          fieldProps={{
            allowClear: true,
            value: g.productCategory?.[0],
            onChange: (v: string | undefined) => {
              const next = v ? [v] : undefined;
              const patch: Partial<ConditionGroupMap['orderProduct']> = { productCategory: next };
              if (!next?.includes('景区类')) patch.scenicPlayDateRange = undefined;
              if (!next?.includes('线路类')) patch.routePlayDateRange = undefined;
              if (!next?.includes('露营类')) patch.campingPlayDateRange = undefined;
              if (!next?.includes('酒店类')) patch.checkInDateRange = undefined;
              onPatch(patch);
            },
            style: { width: 220 },
            maxTagCount: 'responsive',
          }}
        />,
        )
      ) : null}
      {show('productClassify')
        ? withSummary(
            cascaderField(
              '商品分类',
              ORDER_PRODUCT_CLASSIFY_TREE,
              g.productClassify,
              (productClassify) => onPatch({ productClassify }),
              360,
              rm('productClassify'),
            ),
          )
        : null}
      {show('supplierId') ? (
        withSummary(
        <ProFormSelect
          label={fieldLabel('供应商', rm('supplierId'))}
          mode="multiple"
          options={ORDER_SUPPLIER_OPTIONS}
          fieldProps={{
            allowClear: true,
            value: g.supplierId,
            onChange: (v: string[] | undefined) =>
              onPatch({ supplierId: v?.length ? v : undefined }),
            style: { width: 280 },
            maxTagCount: 'responsive',
            optionFilterProp: 'label',
            showSearch: true,
            placeholder: '请选择',
          }}
        />,
        )
      ) : null}
      {show('productTags') ? (
        withSummary(
        <TagGroupCascader
          label={fieldLabel('商品标签', rm('productTags'))}
          options={productTagOptions}
          value={g.productTags}
          onChange={(productTags) => onPatch({ productTags })}
        />,
        )
      ) : null}
      {hasScenic || hasRoute || hasCamping || hasHotelCategory ? (
        <div
          className="tag-rule-category-linked-dates"
          style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}
        >
          {hasScenic
            ? dualModeField('景区游玩日期', g.scenicPlayDateRange, (scenicPlayDateRange) =>
                onPatch({ scenicPlayDateRange }),
              )
            : null}
          {hasRoute
            ? dualModeField('线路游玩日期', g.routePlayDateRange, (routePlayDateRange) =>
                onPatch({ routePlayDateRange }),
              )
            : null}
          {hasCamping
            ? dualModeField('露营游玩日期', g.campingPlayDateRange, (campingPlayDateRange) =>
                onPatch({ campingPlayDateRange }),
              )
            : null}
          {hasHotelCategory
            ? dualModeField('入住日期', g.checkInDateRange, (checkInDateRange) =>
                onPatch({ checkInDateRange }),
              )
            : null}
        </div>
      ) : null}
    </Space>
  );
};

/** 订单维控件：订单信息 + 各筛选项右侧「请选择汇总」（商品组在弹窗里单独成组） */
const OrderFields: React.FC<{
  g: ConditionGroupMap['order'];
  onPatch: (p: Partial<ConditionGroupMap['order']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const gRec = g as Record<string, unknown>;
  const summary = gRec.__summary as BoundSummaryValue | undefined;
  const summaryPicker = (
    <FieldBoundSummary
      summary={summary}
      onPatch={onPatch as (p: any) => void}
      options={ORDER_SUMMARY_FILTERS}
      units={ORDER_SUMMARY_UNITS}
      timeKeys={ORDER_SUMMARY_TIME_KEYS}
    />
  );
  const withSummary = (control: React.ReactNode) => (
    <div className="tag-rule-bound-primary-row" style={boundRowStyle}>
      {control}
      {summaryPicker}
    </div>
  );

  return (
    <Space wrap size={[16, 12]} style={{ width: '100%' }}>
      {show('orderStatus') ? (
        withSummary(
        <ProFormSelect
          label={fieldLabel('订单状态', rm('orderStatus'))}
          mode="multiple"
          options={ORDER_STATUS_FILTER_OPTIONS}
          fieldProps={{
            allowClear: true,
            value: g.orderStatus,
            onChange: (v: string[] | undefined) =>
              onPatch({ orderStatus: v?.length ? v : undefined }),
            style: { width: 240 },
            maxTagCount: 'responsive',
          }}
        />,
        )
      ) : null}
      {show('createTimeRange')
        ? withSummary(
            dualModeField('下单时间', g.createTimeRange, (createTimeRange) =>
              onPatch({ createTimeRange }),
            rm('createTimeRange')),
          )
        : null}
      {show('payTimeRange')
        ? withSummary(
            dualModeField('付款时间', g.payTimeRange, (payTimeRange) => onPatch({ payTimeRange }), rm('payTimeRange')),
          )
        : null}
      {show('refundApplyTimeRange')
        ? withSummary(
            dualModeField('退款申请时间', g.refundApplyTimeRange, (refundApplyTimeRange) =>
              onPatch({ refundApplyTimeRange }),
            rm('refundApplyTimeRange')),
          )
        : null}
      {show('orderSource') ? (
        withSummary(
        <ProFormSelect
          label={fieldLabel('订单来源', rm('orderSource'))}
          options={['线上', '线下'].map((v) => ({ label: v, value: v }))}
          fieldProps={{
            allowClear: true,
            value: g.orderSource,
            onChange: (v: string | undefined) => onPatch({ orderSource: v || undefined }),
            style: { width: 140 },
          }}
        />,
        )
      ) : null}
      {show('thirdPartyPlatforms') ? (
        withSummary(
        <ProFormSelect
          label={fieldLabel('订单第三方平台', rm('thirdPartyPlatforms'))}
          mode="multiple"
          options={ORDER_THIRD_PARTY_OPTIONS}
          fieldProps={{
            allowClear: true,
            value: g.thirdPartyPlatforms,
            onChange: (v: string[] | undefined) =>
              onPatch({ thirdPartyPlatforms: v?.length ? v : undefined }),
            style: { width: 220 },
            maxTagCount: 'responsive',
            showSearch: true,
            optionFilterProp: 'label',
          }}
        />,
        )
      ) : null}
      {show('orderAmount') ? (
        withSummary(
        <OpFields
          label={labelWithTip('订单金额', '单笔订单金额')}
          value={g.orderAmount}
          onChange={(orderAmount) => onPatch({ orderAmount })}
          onRemove={rm('orderAmount')}
        />,
        )
      ) : null}
      {show('orderAmountAfterRefund') ? (
        withSummary(
        <OpFields
          label="订单金额（扣除退款）"
          value={g.orderAmountAfterRefund}
          onChange={(orderAmountAfterRefund) => onPatch({ orderAmountAfterRefund })}
          onRemove={rm('orderAmountAfterRefund')}
        />,
        )
      ) : null}
      {show('storedValuePayAmount') ? (
        withSummary(
        <OpFields
          label="储值卡支付金额"
          value={g.storedValuePayAmount}
          onChange={(storedValuePayAmount) => onPatch({ storedValuePayAmount })}
          onRemove={rm('storedValuePayAmount')}
        />,
        )
      ) : null}
      {show('pointsDeductAmount') ? (
        withSummary(
        <OpFields
          label="积分抵扣金额"
          value={g.pointsDeductAmount}
          onChange={(pointsDeductAmount) => onPatch({ pointsDeductAmount })}
          onRemove={rm('pointsDeductAmount')}
        />,
        )
      ) : null}
      {show('orderDiscountAmount') ? (
        withSummary(
        <OpFields
          label={labelWithTip('订单优惠金额', '就是优惠券')}
          value={g.orderDiscountAmount}
          onChange={(orderDiscountAmount) => onPatch({ orderDiscountAmount })}
          onRemove={rm('orderDiscountAmount')}
        />,
        )
      ) : null}
      {show('buyQuantity') ? (
        withSummary(
        <OpFields
          label="购买数量"
          value={g.buyQuantity}
          onChange={(buyQuantity) => onPatch({ buyQuantity })}
          onRemove={rm('buyQuantity')}
        />,
        )
      ) : null}
    </Space>
  );
};

/** 参加次数：最近 N（1-16）天/周(7天)/月(30天)，与画布「营销工具历史」一致 */
const MARKETING_JOIN_COUNT_UNITS = [
  { label: '天', value: 'day' },
  { label: '周(7天)', value: 'week' },
  { label: '月(30天)', value: 'month' },
];

const MARKETING_JOIN_AMOUNTS = Array.from({ length: 16 }, (_, i) => ({
  label: String(i + 1),
  value: i + 1,
}));

const MARKETING_JOIN_COUNT_OPS = [
  { label: '大于等于', value: 'GTE' },
  { label: '小于等于', value: 'LTE' },
  { label: '介于', value: 'BETWEEN' },
];

const marketingJoinDays = (
  unit: 'day' | 'week' | 'month' | undefined,
  amount: number,
) => (unit === 'week' ? amount * 7 : unit === 'month' ? amount * 30 : amount);

/** 已选最近 N 天/周/月换算成具体时间范围（与画布同款提示） */
const marketingJoinPreview = (v?: {
  recentAmount?: number;
  recentUnit?: 'day' | 'week' | 'month';
}) => {
  const amount = Number(v?.recentAmount);
  const unit = v?.recentUnit || 'day';
  if (!Number.isFinite(amount) || amount < 1) return '';
  const days = marketingJoinDays(unit, amount);
  const end = dayjs().endOf('day');
  const start = end.subtract(days - 1, 'day').startOf('day');
  return `已选时间范围：${start.format('YYYY/MM/DD HH:mm:ss')}~${end.format('YYYY/MM/DD HH:mm:ss')}`;
};

/** 已完成营销活动候选：取营销活动列表中的「已结束」活动 */
const useFinishedActivityOptions = (enabled: boolean) => {
  const [options, setOptions] = useState<{ label: string; value: string }[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    request<any>('/api/crowd-marketing/activities', {
      params: { status: '已结束', current: 1, pageSize: 200 },
    })
      .then((res) => {
        if (!alive) return;
        const raw = res?.data ?? res;
        const list = Array.isArray(raw) ? raw : Array.isArray(raw?.data) ? raw.data : [];
        setOptions(
          list
            .filter((x: any) => x && x.name)
            .map((x: any) => ({ label: String(x.name), value: String(x.name) })),
        );
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled]);
  return options;
};

/**
 * 营销活动历史维控件（对齐画布「营销工具历史」）：
 * 已完成的营销活动 / 参加营销活动次数 / 最后一次参加营销活动
 */
const MarketingHistoryFields: React.FC<{
  g: ConditionGroupMap['marketingHistory'];
  onPatch: (p: Partial<ConditionGroupMap['marketingHistory']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const activityOptions = useFinishedActivityOptions(show('finishedActivities'));
  const join = g.joinCount || {};
  const patchJoin = (p: Partial<NonNullable<typeof g.joinCount>>) =>
    onPatch({ joinCount: { ...join, ...p } });

  return (
    <Space wrap size={[16, 12]} style={{ width: '100%' }}>
      {show('finishedActivities') ? (
        <ProFormSelect
          label={fieldLabel('已完成的营销活动', rm('finishedActivities'))}
          mode="multiple"
          options={activityOptions}
          fieldProps={{
            allowClear: true,
            showSearch: true,
            optionFilterProp: 'label',
            placeholder: '请选择已结束的营销活动',
            value: g.finishedActivities,
            onChange: (v: string[] | undefined) =>
              onPatch({ finishedActivities: v?.length ? v : undefined }),
            style: { width: 320 },
            maxTagCount: 'responsive',
          }}
        />
      ) : null}
      {show('joinCount') ? (
        <div className="ant-form-item" style={{ display: 'inline-flex', flexDirection: 'column', verticalAlign: 'top' }}>
          <div className="ant-form-item-label" style={{ textAlign: 'left', padding: 0 }}>
            <label style={{ height: 'auto', width: '100%' }}>
              {fieldLabel('营销活动次数', rm('joinCount'))}
            </label>
          </div>
          <div className="ant-form-item-control">
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Space wrap align="center">
                <span>最近：</span>
                <Select
                  style={{ width: 72 }}
                  options={MARKETING_JOIN_AMOUNTS}
                  value={join.recentAmount ?? 1}
                  onChange={(recentAmount) => patchJoin({ recentAmount })}
                />
                <Select
                  style={{ width: 110 }}
                  options={MARKETING_JOIN_COUNT_UNITS}
                  value={join.recentUnit || 'day'}
                  onChange={(recentUnit) =>
                    patchJoin({ recentUnit: recentUnit as 'day' | 'week' | 'month' })
                  }
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {marketingJoinPreview(join)}
                </Typography.Text>
              </Space>
              <Space wrap align="center">
                <span>次数：</span>
                <Select
                  style={{ width: 110 }}
                  options={MARKETING_JOIN_COUNT_OPS}
                  value={join.op || 'BETWEEN'}
                  onChange={(op) => patchJoin({ op })}
                />
                {join.op === 'BETWEEN' || !join.op ? (
                  <>
                    <InputNumber
                      min={0}
                      precision={0}
                      value={join.min}
                      onChange={(min) =>
                        patchJoin({ min: typeof min === 'number' ? min : undefined })
                      }
                      style={{ width: 80 }}
                    />
                    <span>-</span>
                    <InputNumber
                      min={0}
                      precision={0}
                      value={join.max}
                      onChange={(max) =>
                        patchJoin({ max: typeof max === 'number' ? max : undefined })
                      }
                      style={{ width: 80 }}
                    />
                  </>
                ) : (
                  <InputNumber
                    min={0}
                    precision={0}
                    value={join.value}
                    onChange={(v) => patchJoin({ value: typeof v === 'number' ? v : undefined })}
                    style={{ width: 100 }}
                  />
                )}
                <span>次</span>
              </Space>
            </Space>
          </div>
        </div>
      ) : null}
      {show('lastJoinTimeRange')
        ? dualModeField('最后一次参加营销活动', g.lastJoinTimeRange, (lastJoinTimeRange) =>
            onPatch({ lastJoinTimeRange }),
          )
        : null}
    </Space>
  );
};

const CampaignFields: React.FC<{
  g: ConditionGroupMap['campaign'];
  onPatch: (p: Partial<ConditionGroupMap['campaign']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const { getCatalog } = useTagCatalog();
  /** 活动标签：级联多选，第一列用「预置标签 / 自定义标签」标题行分组 */
  const campaignTagOptions = buildScopedTagCascaderOptions('campaign', getCatalog('campaign'));
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const gRec = g as Record<string, unknown>;
  const summary = gRec.__summary as BoundSummaryValue | undefined;
  const summaryPicker = (
    <FieldBoundSummary
      summary={summary}
      onPatch={onPatch as (p: any) => void}
      options={CAMPAIGN_SUMMARY_FILTERS}
      units={CAMPAIGN_SUMMARY_UNITS}
    />
  );
  /** 主筛选项 + 「请选择汇总」复合行 */
  const withSummary = (control: React.ReactNode) => (
    <div className="tag-rule-bound-primary-row" style={boundRowStyle}>
      {control}
      {summaryPicker}
    </div>
  );

  return (
    <Space wrap size={[16, 12]} style={{ width: '100%' }}>
      {show('visitTimeRange')
        ? withSummary(
            dualModeField('访问时间', g.visitTimeRange, (visitTimeRange) =>
              onPatch({ visitTimeRange }),
            rm('visitTimeRange')),
          )
        : null}
      {show('channelCodes')
        ? withSummary(
        <ProFormSelect
          label={fieldLabel('渠道编码', rm('channelCodes'))}
            mode="multiple"
            options={CAMPAIGN_CHANNEL_CODE_OPTIONS}
            fieldProps={{
              allowClear: true,
              showSearch: true,
              optionFilterProp: 'label',
              value: g.channelCodes,
              onChange: (v: string[] | undefined) =>
                onPatch({ channelCodes: v?.length ? v : undefined }),
              style: { width: 240 },
              maxTagCount: 'responsive',
            }}
          />,
          )
        : null}
      {show('channelNames')
        ? withSummary(
        <ProFormSelect
          label={fieldLabel('渠道名称', rm('channelNames'))}
            mode="multiple"
            options={CAMPAIGN_CHANNEL_NAME_OPTIONS}
            fieldProps={{
              allowClear: true,
              showSearch: true,
              optionFilterProp: 'label',
              value: g.channelNames,
              onChange: (v: string[] | undefined) =>
                onPatch({ channelNames: v?.length ? v : undefined }),
              style: { width: 260 },
              maxTagCount: 'responsive',
            }}
          />,
          )
        : null}
      {show('specialNames')
        ? withSummary(
        <ProFormSelect
          label={fieldLabel('专题名称', rm('specialNames'))}
            mode="multiple"
            options={CAMPAIGN_SPECIAL_NAME_OPTIONS}
            fieldProps={{
              allowClear: true,
              showSearch: true,
              optionFilterProp: 'label',
              value: g.specialNames,
              onChange: (v: string[] | undefined) =>
                onPatch({ specialNames: v?.length ? v : undefined }),
              style: { width: 280 },
              maxTagCount: 'responsive',
            }}
          />,
          )
        : null}
      {show('promoteTypes')
        ? withSummary(
        <ProFormSelect
          label={fieldLabel('推广类型', rm('promoteTypes'))}
            mode="multiple"
            options={CAMPAIGN_PROMOTE_TYPE_OPTIONS}
            fieldProps={{
              allowClear: true,
              value: g.promoteTypes,
              onChange: (v: string[] | undefined) =>
                onPatch({ promoteTypes: v?.length ? v : undefined }),
              style: { width: 260 },
              maxTagCount: 'responsive',
            }}
          />,
          )
        : null}
      {show('campaignTags')
        ? withSummary(
          <TagGroupCascader
            label={fieldLabel('活动标签', rm('campaignTags'))}
            options={campaignTagOptions}
            value={g.campaignTags}
            onChange={(campaignTags) => onPatch({ campaignTags })}
          />,
          )
        : null}
      {show('hasParticipated')
        ? withSummary(
          <ProFormSelect
            label={fieldLabel(
              labelWithTip(
                '是否参与',
                '是：打开了活动页面并在里面点击的用户；否：只打开了活动页面，没有在里面点击、交互的用户。',
              ),
              rm('hasParticipated'),
            )}
            options={['是', '否'].map((v) => ({ label: v, value: v }))}
            fieldProps={{
              allowClear: true,
              value: g.hasParticipated,
              onChange: (v: string | undefined) => onPatch({ hasParticipated: v || undefined }),
              style: { width: 120 },
            }}
          />,
          )
        : null}
      {show('activityStatus') ? (
        <ProFormSelect
          label={fieldLabel('专题状态', rm('activityStatus'))}
          mode="multiple"
          options={CAMPAIGN_ACTIVITY_STATUS_OPTIONS}
          fieldProps={{
            allowClear: true,
            value: g.activityStatus,
            onChange: (v: string[] | undefined) =>
              onPatch({ activityStatus: v?.length ? v : undefined }),
            style: { width: 220 },
            maxTagCount: 'responsive',
          }}
        />
      ) : null}
    </Space>
  );
};

const CouponFields: React.FC<{
  g: ConditionGroupMap['coupon'];
  onPatch: (p: Partial<ConditionGroupMap['coupon']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Space wrap size={[16, 12]} style={{ width: '100%' }}>
        {show('couponNames') ? (
        <ProFormSelect
          label={fieldLabel('券名称', rm('couponNames'))}
            mode="multiple"
            options={COUPON_NAME_OPTIONS}
            fieldProps={{
              allowClear: true,
              showSearch: true,
              optionFilterProp: 'label',
              value: g.couponNames,
              onChange: (v: string[] | undefined) =>
                onPatch({ couponNames: v?.length ? v : undefined }),
              style: { width: 260 },
              maxTagCount: 'responsive',
            }}
          />
        ) : null}
        {show('discountTypes') ? (
        <ProFormSelect
          label={fieldLabel('券类型', rm('discountTypes'))}
            mode="multiple"
            options={COUPON_DISCOUNT_TYPE_OPTIONS}
            fieldProps={{
              allowClear: true,
              value: g.discountTypes,
              onChange: (v: string[] | undefined) =>
                onPatch({ discountTypes: v?.length ? v : undefined }),
              style: { width: 220 },
              maxTagCount: 'responsive',
            }}
          />
        ) : null}
        {show('writeOffStatus') ? (
        <ProFormSelect
          label={fieldLabel('是否核销', rm('writeOffStatus'))}
            options={COUPON_WRITE_OFF_OPTIONS}
            fieldProps={{
              allowClear: true,
              value: g.writeOffStatus,
              onChange: (v: string | undefined) => onPatch({ writeOffStatus: v || undefined }),
              style: { width: 140 },
            }}
          />
        ) : null}
        {show('specialNames') ? (
        <ProFormSelect
          label={fieldLabel('专题名称', rm('specialNames'))}
            mode="multiple"
            options={CAMPAIGN_SPECIAL_NAME_OPTIONS}
            fieldProps={{
              allowClear: true,
              showSearch: true,
              optionFilterProp: 'label',
              value: g.specialNames,
              onChange: (v: string[] | undefined) =>
                onPatch({ specialNames: v?.length ? v : undefined }),
              style: { width: 280 },
              maxTagCount: 'responsive',
            }}
          />
        ) : null}
        {show('receiveTimeRange')
          ? dualModeField('领取时间', g.receiveTimeRange, (receiveTimeRange) =>
              onPatch({ receiveTimeRange }),
            rm('receiveTimeRange'))
          : null}
      </Space>
      {show('expireTime')
        ? dualModeField('到期时间', g.expireTime, (expireTime) => onPatch({ expireTime }), rm('expireTime'))
        : null}
    </div>
  );
};

const StoredValueFields: React.FC<{
  g: ConditionGroupMap['storedValue'];
  onPatch: (p: Partial<ConditionGroupMap['storedValue']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const summaryKeys = STORED_VALUE_SUMMARY_FILTERS.map((i) => i.key);
  const hasSummaryVisible = summaryKeys.some((k) => show(k));
  /** 与非汇总字段同组展示时才加分隔线（单槽汇总行不需「汇总」标题） */
  const hasNonSummaryVisible = visibleKeys
    ? visibleKeys.some((k) => !summaryKeys.includes(k))
    : true;

  return (
    <div
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: hasNonSummaryVisible && hasSummaryVisible ? 16 : 0,
      }}
    >
      {hasNonSummaryVisible ? (
      <Space wrap size={[16, 12]} style={{ width: '100%' }}>
        {show('operateTimeRange')
          ? dualModeField('操作时间', g.operateTimeRange, (operateTimeRange) =>
              onPatch({ operateTimeRange }),
            rm('operateTimeRange'))
          : null}
        {show('rechargeType') ? (
        <ProFormSelect
          label={fieldLabel('充值类型', rm('rechargeType'))}
            options={RECHARGE_TYPE_OPTIONS}
            fieldProps={{
              allowClear: true,
              value: g.rechargeType,
              onChange: (v: string | undefined) => onPatch({ rechargeType: v || undefined }),
              style: { width: 140 },
            }}
          />
        ) : null}
        {show('operateTypes') ? (
        <ProFormSelect
          label={fieldLabel('操作类型', rm('operateTypes'))}
            mode="multiple"
            options={RECHARGE_OPERATION_TYPE_OPTIONS}
            fieldProps={{
              allowClear: true,
              showSearch: true,
              optionFilterProp: 'label',
              value: g.operateTypes,
              onChange: (v: string[] | undefined) =>
                onPatch({ operateTypes: v?.length ? v : undefined }),
              style: { width: 280 },
              maxTagCount: 'responsive',
            }}
          />
        ) : null}
        {show('memberCompany') ? (
          <ProFormSelect
            label={fieldLabel(
              labelWithTip(
                '会员单位',
                '储值卡绑定在会员身上，会员属于某个单位（公司名称）',
              ),
              rm('memberCompany'),
            )}
            options={MEMBER_COMPANY_OPTIONS}
            fieldProps={{
              allowClear: true,
              showSearch: true,
              optionFilterProp: 'label',
              value: g.memberCompany,
              onChange: (v: string | undefined) => onPatch({ memberCompany: v || undefined }),
              style: { width: 280 },
            }}
          />
        ) : null}
        {show('expireTimeRange')
          ? dualModeField('到期时间', g.expireTimeRange, (expireTimeRange) =>
              onPatch({ expireTimeRange }),
            rm('expireTimeRange'))
          : null}
      </Space>
      ) : null}

      {hasSummaryVisible ? (
        <div
          style={{
            width: '100%',
            paddingTop: hasNonSummaryVisible ? 12 : 0,
            borderTop: hasNonSummaryVisible ? '1px solid #f0f0f0' : undefined,
          }}
        >
          <Space wrap size={[16, 12]} style={{ width: '100%' }} align="center">
            {show('latestRechargeRange')
              ? dualModeField('最近充值时间', g.latestRechargeRange, (latestRechargeRange) =>
                  onPatch({ latestRechargeRange }),
                rm('latestRechargeRange'))
              : null}
            {show('earliestRechargeRange')
              ? dualModeField('最早充值时间', g.earliestRechargeRange, (earliestRechargeRange) =>
                  onPatch({ earliestRechargeRange }),
                rm('earliestRechargeRange'))
              : null}
          </Space>
        </div>
      ) : null}
    </div>
  );
};

/** 条件组内：选择器 → 点击弹出商品列表弹窗 */
const ProductSelectField: React.FC<{
  label: string;
  tip?: string;
  value?: BehaviorProductRef[];
  onChange: (next: BehaviorProductRef[] | undefined) => void;
  modalTitle: string;
  onRemove?: () => void;
  /** 非必填场景的占位提示（如「不选则不限商品」） */
  placeholder?: string;
}> = ({ label, tip, value, onChange, modalTitle, onRemove, placeholder = '请选择' }) => {
  const [open, setOpen] = useState(false);
  const list = value || [];
  const display = list.length
    ? list.length === 1
      ? list[0].name
      : `已选 ${list.length} 个商品`
    : undefined;

  return (
    <div style={{ width: 240 }}>
      <div className="tag-rule-field-own-label" style={{ marginBottom: 4, fontSize: 14 }}>
        {fieldLabel(tip ? labelWithTip(label, tip) : label, onRemove)}
      </div>
      <Select
        allowClear
        placeholder={placeholder}
        style={{ width: 240 }}
        open={false}
        value={display}
        options={display ? [{ label: display, value: display }] : []}
        onClear={() => onChange(undefined)}
        onClick={() => setOpen(true)}
      />
      <ProductPickModal
        open={open}
        title={modalTitle}
        value={list}
        onCancel={() => setOpen(false)}
        onOk={(next) => {
          onChange(next.length ? next : undefined);
          setOpen(false);
        }}
      />
    </div>
  );
};

type BoundOpValue = {
  op?: string;
  value?: string | number;
  min?: number | string;
  max?: number | string;
};

/** 汇总下拉宽度：按最长选项文案估算，保证选中值完整显示（中文按 14px、半角按 8px，另加内边距与箭头） */
function summarySelectWidth(options: { label: string }[], min = 168, max = 360): number {
  const widest = options.reduce((acc, o) => {
    let w = 0;
    for (const ch of o.label) w += ch.charCodeAt(0) <= 0xff ? 8 : 14;
    return Math.max(acc, w);
  }, 0);
  return Math.min(max, Math.max(min, Math.ceil(widest) + 56));
}

/**
 * 主控件右侧汇总下拉（单选）。
 * 选中一项后，在下拉右边出现该项的运算符 + 数值（无重复标签，可空）；
 * 「偏好活跃时段」无运算符，直接多选时段；订单汇总里「第一次下单时间」等直接选时间范围。
 */
const BoundSummaryPicker: React.FC<{
  options: FilterOption[];
  selectedKey?: string;
  value?: BoundOpValue | string[] | DualModeTimeValue;
  onSelectKey: (key?: string) => void;
  onChangeValue: (v: BoundOpValue | string[] | DualModeTimeValue | undefined) => void;
  /** 各汇总项单位；默认取用户行为汇总单位 */
  units?: Record<string, string>;
  /** 无运算符的汇总项（多选时段）；默认用户行为偏好时段 */
  noOpKeys?: string[];
  /** 选中后显示时间范围选择器的汇总项（订单时间类汇总） */
  timeKeys?: string[];
  /** 汇总下拉宽度（默认按最长选项文案自适应） */
  selectWidth?: number;
  /** 下拉面板最大高度（选项多时可调高，默认按选项数量自适应） */
  listHeight?: number;
}> = ({
  options,
  selectedKey,
  value,
  onSelectKey,
  onChangeValue,
  units = USER_BEHAVIOR_SUMMARY_UNITS,
  noOpKeys = USER_BEHAVIOR_SUMMARY_NO_OP_KEYS,
  timeKeys = [],
  selectWidth,
  listHeight,
}) => {
  const noOp = !!selectedKey && noOpKeys.includes(selectedKey);
  const isTime = !!selectedKey && timeKeys.includes(selectedKey);
  const width = selectWidth ?? summarySelectWidth(options);
  const panelHeight = listHeight ?? (options.length > 8 ? 480 : 256);
  return (
    <Space size={8} align="center" wrap={false} className="tag-rule-bound-summary-inline">
      <Select
        allowClear
        placeholder="请选择汇总"
        options={options.map((o) => ({ value: o.key, label: o.label }))}
        value={selectedKey}
        onChange={(key) => onSelectKey(key || undefined)}
        popupMatchSelectWidth={false}
        listHeight={panelHeight}
        style={{ width }}
      />
      {selectedKey && noOp ? (
        <Select
          mode="multiple"
          allowClear
          placeholder="选择时段（可多选）"
          options={ACTIVE_PERIOD_OPTIONS}
          value={Array.isArray(value) ? (value as string[]) : undefined}
          onChange={(v) => onChangeValue(v?.length ? (v as string[]) : undefined)}
          maxTagCount="responsive"
          style={{ minWidth: 240, maxWidth: 380 }}
        />
      ) : null}
      {selectedKey && isTime ? (
        <div className="tag-rule-bound-summary-time">
          {dualModeField(
            undefined,
            value as DualModeTimeValue | undefined,
            (next) => onChangeValue(next),
          )}
        </div>
      ) : null}
      {selectedKey && !noOp && !isTime ? (
        <OpFields
          hideLabel
          unit={units[selectedKey]}
          value={Array.isArray(value) || isTime ? undefined : (value as BoundOpValue | undefined)}
          onChange={(next) => onChangeValue(next)}
        />
      ) : null}
    </Space>
  );
};

/** 筛选项绑定的「请选择汇总」：值存在筛选项 values.__summary 中 */
const FieldBoundSummary: React.FC<{
  summary?: BoundSummaryValue;
  onPatch: (p: any) => void;
  options: FilterOption[];
  units: Record<string, string>;
  timeKeys?: string[];
}> = ({ summary, onPatch, options, units, timeKeys }) => (
  <BoundSummaryPicker
    options={options}
    selectedKey={summary?.key}
    value={summary?.value}
    units={units}
    timeKeys={timeKeys}
    onSelectKey={(key) => onPatch({ __summary: key ? { key } : undefined })}
    onChangeValue={(value) =>
      onPatch({ __summary: summary?.key ? { key: summary.key, value } : undefined })
    }
  />
);

function activeBoundKey(
  g: Record<string, unknown>,
  marker: string,
  legacyMarker: string,
  keys: string[],
): string | undefined {
  const marked = g[marker] ?? g[legacyMarker];
  if (typeof marked === 'string' && keys.includes(marked)) return marked;
  if (Array.isArray(marked)) {
    const hit = marked.find((k) => typeof k === 'string' && keys.includes(k));
    if (typeof hit === 'string') return hit;
  }
  return keys.find((k) => g[k] != null && g[k] !== '');
}

const boundRowStyle: React.CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 12,
  width: '100%',
};

/* ---------------- 商品批量打标：组合条件（浏览商品 / 订单数量） ---------------- */

type BundleValue = {
  timeRange?: DualModeTimeValue;
  products?: BehaviorProductRef[];
  memberCompany?: string;
  summaryKey?: string;
  summary?: BoundOpValue;
};

/** 组合条件的汇总下拉：选中后接「运算符 + 数值 + 单位」，括号备注放在选项第二行 */
const BundleSummaryPicker: React.FC<{
  options: SummaryOption[];
  selectedKey?: string;
  value?: BoundOpValue;
  onSelectKey: (key?: string) => void;
  onChangeValue: (v: BoundOpValue | undefined) => void;
}> = ({ options, selectedKey, value, onSelectKey, onChangeValue }) => {
  const current = options.find((o) => o.key === selectedKey);
  const width = summarySelectWidth(options, 200, 360);
  return (
    <Space size={8} align="center" wrap={false}>
      <Select
        allowClear
        placeholder="请选择汇总"
        style={{ width }}
        value={selectedKey}
        onChange={(key) => onSelectKey(key || undefined)}
        popupMatchSelectWidth={Math.max(380, width)}
        options={options.map((o) => ({ value: o.key, label: o.label }))}
        optionRender={(option) => {
          const hit = options.find((o) => o.key === option.value);
          return (
            <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.45, padding: '2px 0' }}>
              <span>{hit?.label}</span>
              {hit?.note ? (
                <span style={{ fontSize: 12, color: 'rgba(0,0,0,0.45)' }}>{hit.note}</span>
              ) : null}
            </div>
          );
        }}
      />
      {current?.note ? (
        <Tooltip title={current.note}>
          <QuestionCircleOutlined
            style={{ color: 'rgba(0,0,0,0.45)', fontSize: 13, cursor: 'help', flexShrink: 0 }}
          />
        </Tooltip>
      ) : null}
      {selectedKey ? (
        <OpFields
          hideLabel
          unit={current?.unit}
          value={value}
          onChange={(next) => onChangeValue(next)}
        />
      ) : null}
    </Space>
  );
};

/**
 * 组合条件行：时间范围 +（会员单位）+ 商品选择器 + 汇总。
 * 商品批量打标的三维里，「商品行为 · 浏览商品」「商品订单 · 订单数量」都用这一套控件。
 */
const BundleConditionFields: React.FC<{
  bundleKey: string;
  values: Record<string, unknown>;
  onPatch: (p: Record<string, unknown>) => void;
  options: SummaryOption[];
  withMemberCompany?: boolean;
  modalTitle: string;
}> = ({ bundleKey, values, onPatch, options, withMemberCompany, modalTitle }) => {
  const v = (values[bundleKey] as BundleValue | undefined) || {};
  const patch = (p: Partial<BundleValue>) => onPatch({ [bundleKey]: { ...v, ...p } });

  return (
    <Space wrap size={[16, 12]} style={{ width: '100%' }} align="start">
      {dualModeField('时间范围', v.timeRange, (timeRange) => patch({ timeRange }))}
      {withMemberCompany ? (
        <div style={{ width: 280 }}>
          <div className="tag-rule-field-own-label" style={{ marginBottom: 4, fontSize: 14 }}>
            会员单位
          </div>
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="请选择会员单位"
            style={{ width: 280 }}
            options={MEMBER_COMPANY_OPTIONS}
            value={v.memberCompany}
            onChange={(memberCompany) => patch({ memberCompany: memberCompany || undefined })}
          />
        </div>
      ) : null}
      <ProductSelectField
        label="商品"
        value={v.products}
        onChange={(products) => patch({ products })}
        modalTitle={modalTitle}
      />
      <div>
        <div className="tag-rule-field-own-label" style={{ marginBottom: 4, fontSize: 14 }}>
          请选择汇总
        </div>
        <BundleSummaryPicker
          options={options}
          selectedKey={v.summaryKey}
          value={v.summary}
          onSelectKey={(summaryKey) => patch({ summaryKey, summary: summaryKey ? v.summary : undefined })}
          onChangeValue={(summary) => patch({ summary })}
        />
      </div>
    </Space>
  );
};

const UserBehaviorFields: React.FC<{
  g: ConditionGroupMap['userBehavior'];
  onPatch: (p: Partial<ConditionGroupMap['userBehavior']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);

  const gRec = g as Record<string, unknown>;
  const repeatBrowse = g.repeatBrowseSameProduct || {};
  const visitKey = activeBoundKey(
    gRec,
    '__visitSummaryKey',
    '__visitSummaryKeys',
    USER_BEHAVIOR_VISIT_SUMMARY_KEYS,
  );
  const browseKey = activeBoundKey(
    gRec,
    '__browseSummaryKey',
    '__browseSummaryKeys',
    USER_BEHAVIOR_BROWSE_SUMMARY_KEYS,
  );

  const clearBound = (keys: string[], marker: string, legacyMarker: string) => {
    const patch: Record<string, undefined> = { [marker]: undefined, [legacyMarker]: undefined };
    keys.forEach((k) => {
      patch[k] = undefined;
    });
    onPatch(patch as Partial<ConditionGroupMap['userBehavior']>);
  };

  const selectBound = (allKeys: string[], marker: string, legacyMarker: string, key?: string) => {
    const patch: Record<string, unknown> = { [marker]: key, [legacyMarker]: undefined };
    allKeys.forEach((k) => {
      if (k !== key) patch[k] = undefined;
    });
    onPatch(patch as Partial<ConditionGroupMap['userBehavior']>);
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Space wrap size={[16, 12]} style={{ width: '100%' }}>
        {show('timeRange') ? (
          <div
            className="tag-rule-bound-primary-row"
            style={boundRowStyle}
          >
            {dualModeField('访问小程序', g.timeRange, (timeRange) => {
              onPatch({ timeRange });
              if (!timeRange) {
                clearBound(USER_BEHAVIOR_VISIT_SUMMARY_KEYS, '__visitSummaryKey', '__visitSummaryKeys');
              }
            }, rm('timeRange'))}
            <BoundSummaryPicker
              options={USER_BEHAVIOR_VISIT_SUMMARY_FILTERS}
              selectedKey={visitKey}
              value={
                visitKey ? (gRec[visitKey] as BoundOpValue | string[] | undefined) : undefined
              }
              onSelectKey={(key) =>
                selectBound(
                  USER_BEHAVIOR_VISIT_SUMMARY_KEYS,
                  '__visitSummaryKey',
                  '__visitSummaryKeys',
                  key,
                )
              }
              onChangeValue={(v) => {
                if (!visitKey) return;
                onPatch({ [visitKey]: v } as any);
              }}
            />
          </div>
        ) : null}
        {show('browseProducts') ? (
          <div
            className="tag-rule-bound-primary-row"
            style={boundRowStyle}
          >
            <ProductSelectField
              label="浏览商品详情"
              tip="按是否浏览所选商品圈人，右侧可填时间和汇总"
              modalTitle="选择浏览商品"
              value={g.browseProducts}
              onChange={(browseProducts) => {
                onPatch({ browseProducts });
                if (!browseProducts?.length) {
                  clearBound(
                    USER_BEHAVIOR_BROWSE_SUMMARY_KEYS,
                    '__browseSummaryKey',
                    '__browseSummaryKeys',
                  );
                }
              }}
              onRemove={rm('browseProducts')}
            />
            {dualModeField('时间范围', g.browseTimeRange, (browseTimeRange) =>
              onPatch({ browseTimeRange }),
            )}
            <BoundSummaryPicker
              options={USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS}
              selectedKey={browseKey}
              value={
                browseKey ? (gRec[browseKey] as BoundOpValue | string[] | undefined) : undefined
              }
              onSelectKey={(key) =>
                selectBound(
                  USER_BEHAVIOR_BROWSE_SUMMARY_KEYS,
                  '__browseSummaryKey',
                  '__browseSummaryKeys',
                  key,
                )
              }
              onChangeValue={(v) => {
                if (!browseKey) return;
                onPatch({ [browseKey]: v } as any);
              }}
            />
          </div>
        ) : null}
        {show('repeatBrowseSameProduct') ? (
          <div className="tag-rule-bound-primary-row" style={boundRowStyle}>
            <ProductSelectField
              label="同一商品重复浏览"
              tip="商品可不选（不选 = 不限商品），按同一商品被同一会员浏览的次数筛选；右侧可填时间范围。"
              modalTitle="选择重复浏览商品"
              placeholder="不选则不限商品"
              value={repeatBrowse.products}
              onChange={(products) =>
                onPatch({
                  repeatBrowseSameProduct: { ...repeatBrowse, products },
                })
              }
              onRemove={rm('repeatBrowseSameProduct')}
            />
            <OpFields
              hideLabel
              unit="次"
              value={repeatBrowse.count}
              onChange={(count) =>
                onPatch({
                  repeatBrowseSameProduct: { ...repeatBrowse, count },
                })
              }
            />
            {dualModeField('时间范围', repeatBrowse.timeRange, (timeRange) =>
              onPatch({
                repeatBrowseSameProduct: { ...repeatBrowse, timeRange },
              }),
            )}
          </div>
        ) : null}
        {show('cartProducts') ? (
          <div className="tag-rule-bound-primary-row" style={boundRowStyle}>
            <ProductSelectField
              label="加购"
              tip="按加入购物车（不含再次购买）的所选商品圈人，右侧可填时间"
              modalTitle="选择加购商品"
              value={g.cartProducts}
              onChange={(cartProducts) => onPatch({ cartProducts })}
              onRemove={rm('cartProducts')}
            />
            {dualModeField('时间范围', g.cartTimeRange, (cartTimeRange) =>
              onPatch({ cartTimeRange }),
            )}
          </div>
        ) : null}
        {show('aiAssistantKeywords') ? (
          <div className="tag-rule-bound-primary-row" style={boundRowStyle}>
            <KeywordQueryField
              label="使用AI助手"
              value={g.aiAssistantKeywords}
              onChange={(aiAssistantKeywords) => onPatch({ aiAssistantKeywords })}
              onRemove={rm('aiAssistantKeywords')}
            />
            {dualModeField('时间范围', g.aiAssistantTimeRange, (aiAssistantTimeRange) =>
              onPatch({ aiAssistantTimeRange }),
            )}
          </div>
        ) : null}
        {show('searchKeywords') ? (
          <div className="tag-rule-bound-primary-row" style={boundRowStyle}>
            <KeywordQueryField
              label="搜索"
              value={g.searchKeywords}
              onChange={(searchKeywords) => onPatch({ searchKeywords })}
              onRemove={rm('searchKeywords')}
            />
            {dualModeField('时间范围', g.searchTimeRange, (searchTimeRange) =>
              onPatch({ searchTimeRange }),
            )}
          </div>
        ) : null}
      </Space>
    </div>
  );
};

/** 条件组 + 弹窗勾选筛选项（按维 Tab）+ 组内/组间且或（复用上方 *Fields） */

const FILTER_DIM_TAB_ORDER: ActiveDimKey[] = [
  'userBehavior',
  'member',
  'order',
  'orderProduct',
  'campaign',
  'marketingHistory',
  'coupon',
  'storedValue',
];

type DraftFilterRef = { dim: ActiveDimKey; key: string };

const draftRefId = (r: DraftFilterRef) => `${r.dim}::${r.key}`;

const checkableTagStyle = (checked: boolean, enabled = true): React.CSSProperties => ({
  marginInlineEnd: 0,
  padding: '4px 10px',
  fontSize: 13,
  border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
  background: checked ? undefined : '#fafafa',
  opacity: enabled ? 1 : 0.45,
  cursor: enabled ? 'pointer' : 'not-allowed',
});

/** 外层左标签旁问号（与字段控件内 tip 对齐；已选态不重复显示控件内标题） */
const FILTER_FIELD_TIPS: Record<string, string> = {
  timeRange: '右侧汇总可选填。总访问次数按天计，一天多次只记 1 次。',
  browseProducts: '按是否浏览所选商品圈人，右侧可填时间和汇总。',
  repeatBrowseSameProduct: '按同一商品的浏览次数筛选；商品可不选（不选 = 不限商品），次数支持比较和区间，右侧可填时间范围。',
  keyPageAreaBrowse: '灰度预览项，当前暂无数据，不可选择。',
  cartProducts: '按加购所选商品圈人（不含再次购买），右侧可填时间。',
  aiAssistantKeywords: '右侧可填时间。',
  searchKeywords: '右侧可填时间。',
  orderAmount: '单笔订单金额',
  orderDiscountAmount: '就是优惠券',
  visitActivityCount: '按专题名称去重计数',
  participateActivityCount: '按专题名称去重计数',
  memberCompany: '储值卡绑定在会员身上，会员属于某个单位（公司名称）',
  memberIdentity: '仅国企优品有「会员 / 非会员」身份；本条件只会筛出国企优品用户。',
  productNameKeyword:
    '名称里包含你填的词就算命中。例如填「亲子」，能命中「亲子票」「亲子乐园票」。与「商品名称」不同：商品名称是从列表勾选完整商品名。',
};

const BOUND_SUMMARY_KEYS = [
  ...USER_BEHAVIOR_VISIT_SUMMARY_KEYS,
  ...USER_BEHAVIOR_BROWSE_SUMMARY_KEYS,
];

/** 历史独立汇总槽并入主筛选项；汇总不再单独成行 */
function coalesceBoundSummarySlots(filters: TagRuleFilterSlot[]): TagRuleFilterSlot[] {
  const visitExtras: Record<string, unknown> = {};
  const browseExtras: Record<string, unknown> = {};
  const legacySummaries: TagRuleFilterSlot[] = [];
  const kept: TagRuleFilterSlot[] = [];
  filters.forEach((f) => {
    if (f.dim === 'userBehavior' && f.fieldKey) {
      if (USER_BEHAVIOR_VISIT_SUMMARY_KEYS.includes(f.fieldKey)) {
        const v = f.values?.[f.fieldKey];
        if (v !== undefined) visitExtras[f.fieldKey] = v;
        return;
      }
      if (USER_BEHAVIOR_BROWSE_SUMMARY_KEYS.includes(f.fieldKey)) {
        const v = f.values?.[f.fieldKey];
        if (v !== undefined) browseExtras[f.fieldKey] = v;
        return;
      }
    }
    /** 专题 / 订单：旧规则里的独立汇总槽并入同维主筛选项的 __summary */
    if (
      f.fieldKey &&
      ((f.dim === 'campaign' && CAMPAIGN_SUMMARY_FILTERS.some((i) => i.key === f.fieldKey)) ||
        ((f.dim === 'order' || f.dim === 'orderProduct') &&
          ORDER_SUMMARY_FILTERS.some((i) => i.key === f.fieldKey)))
    ) {
      legacySummaries.push(f);
      return;
    }
    kept.push(f);
  });
  let merged = kept;
  if (legacySummaries.length) {
    const pending = [...legacySummaries];
    merged = merged.map((f) => {
      const idx = pending.findIndex((s) => s.dim === f.dim && !f.values?.__summary);
      if (idx < 0) return f;
      const s = pending[idx];
      pending.splice(idx, 1);
      return {
        ...f,
        values: {
          ...f.values,
          __summary: { key: s.fieldKey, value: s.values?.[s.fieldKey!] },
        },
      };
    });
    merged = [...merged, ...pending];
  }
  if (!Object.keys(visitExtras).length && !Object.keys(browseExtras).length) return merged;
  let visitMerged = !Object.keys(visitExtras).length;
  let browseMerged = !Object.keys(browseExtras).length;
  return merged.map((f) => {
    if (!visitMerged && f.dim === 'userBehavior' && f.fieldKey === 'timeRange') {
      visitMerged = true;
      return { ...f, values: { ...f.values, ...visitExtras } };
    }
    if (!browseMerged && f.dim === 'userBehavior' && f.fieldKey === 'browseProducts') {
      browseMerged = true;
      return { ...f, values: { ...f.values, ...browseExtras } };
    }
    return f;
  });
}

const CheckableFilterTags: React.FC<{
  items: FilterOption[];
  dim: ActiveDimKey;
  draft: DraftFilterRef[];
  onToggle: (dim: ActiveDimKey, key: string) => void;
  enabledFor?: (key: string) => boolean;
}> = ({ items, dim, draft, onToggle, enabledFor }) => (
  <Space wrap size={[8, 8]} style={{ width: '100%' }}>
    {items.map((item) => {
      const checked = draft.some((d) => d.dim === dim && d.key === item.key);
      const enabled = !item.disabled && (enabledFor ? enabledFor(item.key) : true);
      return (
        <Tag.CheckableTag
          key={item.key}
          checked={checked}
          onChange={() => {
            if (!enabled && !checked) return;
            onToggle(dim, item.key);
          }}
          style={checkableTagStyle(checked, enabled || checked)}
        >
          <span>{item.label}</span>
          {item.gray ? (
            <Tooltip title="当前暂无数据，暂不可配置筛选条件">
              <Tag
                bordered
                style={{
                  marginInlineStart: 6,
                  marginInlineEnd: 0,
                  paddingInline: 4,
                  color: '#8c8c8c',
                  borderColor: '#d9d9d9',
                  background: '#f5f5f5',
                  fontSize: 11,
                  lineHeight: '16px',
                }}
              >
                灰度
              </Tag>
            </Tooltip>
          ) : null}
        </Tag.CheckableTag>
      );
    })}
  </Space>
);

/** 弹窗内某一维的筛选项清单（对齐打标规则版本1.0） */
const DimFilterPickerBody: React.FC<{
  dim: ActiveDimKey;
  draft: DraftFilterRef[];
  onToggle: (dim: ActiveDimKey, key: string) => void;
  excludedFilterKeys?: string[];
  /** 商品分组是否合并展示在「订单」维内（默认合并；商品标签批量打标拆成独立维度） */
  mergeProductGroup?: boolean;
  /** 该维改用指定清单（商品批量打标：每维只有一个组合条件） */
  dimFilterOptions?: Partial<Record<ActiveDimKey, FilterOption[]>>;
}> = ({ dim, draft, onToggle, excludedFilterKeys = [], mergeProductGroup = true, dimFilterOptions }) => {
  const overridden = dimFilterOptions?.[dim];
  if (overridden?.length) {
    return <CheckableFilterTags items={overridden} dim={dim} draft={draft} onToggle={onToggle} />;
  }
  if (dim === 'order') {
    const sections = ORDER_FILTER_SECTIONS.filter(
      (section) => mergeProductGroup || section.key !== 'product',
    );
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {sections.map((section) => (
          <div key={section.key}>
            <div style={{ fontWeight: 600, marginBottom: 8 }}>{section.label}</div>
            {section.items.length ? (
              <CheckableFilterTags
                items={section.items}
                /* 商品分组内的筛选项仍以「商品」维度落库，便于商品范围判定 */
                dim={section.key === 'product' ? 'orderProduct' : dim}
                draft={draft}
                onToggle={onToggle}
              />
            ) : (
              <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                待配置（稍后下发）
              </Typography.Text>
            )}
          </div>
        ))}
      </div>
    );
  }

  if (dim === 'orderProduct') {
    return (
      <CheckableFilterTags items={ORDER_PRODUCT_FILTERS} dim={dim} draft={draft} onToggle={onToggle} />
    );
  }

  if (dim === 'campaign') {
    return <CheckableFilterTags items={CAMPAIGN_BASE_FILTERS} dim={dim} draft={draft} onToggle={onToggle} />;
  }

  if (dim === 'storedValue') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <CheckableFilterTags
          items={STORED_VALUE_BASE_FILTERS}
          dim={dim}
          draft={draft}
          onToggle={onToggle}
        />
        <div>
          <div style={{ fontWeight: 600, marginBottom: 8 }}>汇总</div>
          <CheckableFilterTags
            items={STORED_VALUE_SUMMARY_FILTERS}
            dim={dim}
            draft={draft}
            onToggle={onToggle}
          />
        </div>
      </div>
    );
  }

    if (dim === 'userBehavior') {
      return (
        <CheckableFilterTags
          items={USER_BEHAVIOR_BASE_FILTERS.filter((item) => !excludedFilterKeys.includes(item.key))}
          dim={dim}
          draft={draft.filter((item) => !excludedFilterKeys.includes(item.key))}
          onToggle={onToggle}
        />
      );
    }

    if (dim === 'marketingHistory') {
      return (
        <CheckableFilterTags
          items={MARKETING_HISTORY_FILTERS}
          dim={dim}
          draft={draft}
          onToggle={onToggle}
        />
      );
    }

  const catalog = DIM_FILTER_CATALOG[dim] || [];
  return <CheckableFilterTags items={catalog} dim={dim} draft={draft} onToggle={onToggle} />;
};

/**
 * 组织架构式连线：横线接到每个容器垂直中线；
 * 且/或为可点击切换（非下拉），叠在竖线正中。
 */
const LogicRail: React.FC<{
  multi: boolean;
  logic: LogicOp;
  onChange: (v: LogicOp) => void;
  children: React.ReactNode;
  compact?: boolean;
  lockedOr?: boolean;
}> = ({ multi, logic, onChange, children, compact, lockedOr }) => {
  const items = React.Children.toArray(children).filter(Boolean);
  if (!multi || items.length < 2) {
    return <div className="tag-rule-org-single">{items}</div>;
  }
  return (
    <div className={`tag-rule-org${compact ? ' compact' : ''}`}>
      {lockedOr ? (
        <span
          className={`tag-rule-logic-toggle${compact ? ' is-compact' : ''} is-or`}
          title="条件组之间固定为或"
          aria-label="条件组之间固定为或"
          style={{
            cursor: 'default',
            pointerEvents: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxSizing: 'border-box',
            textAlign: 'center',
          }}
        >
          或
        </span>
      ) : (
        <button
          type="button"
          className={`tag-rule-logic-toggle${logic === 'OR' ? ' is-or' : ' is-and'}`}
          title="点击切换且 / 或"
          onClick={() => onChange(logic === 'AND' ? 'OR' : 'AND')}
        >
          {logic === 'OR' ? '或' : '且'}
        </button>
      )}
      <div className="tag-rule-org-rows">
        {items.map((child, i) => {
          const rail = i === 0 ? 'first' : i === items.length - 1 ? 'last' : 'mid';
          return (
            <div
              key={(child as React.ReactElement)?.key ?? i}
              className="tag-rule-org-row"
              data-rail={rail}
            >
              <div className="tag-rule-org-elbow" aria-hidden />
              <div className="tag-rule-org-body">{child}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

function ensureBuilder(value?: TagRuleConditions): TagRuleConditions {
  return normalizeTagRuleConditions(value);
}

function commitBuilder(
  prev: TagRuleConditions,
  patch: Partial<Pick<TagRuleConditions, 'groupLogic' | 'ruleGroups'>>,
): TagRuleConditions {
  const groupLogic = patch.groupLogic ?? prev.groupLogic ?? 'OR';
  return {
    ...prev,
    version: 2,
    groupLogic,
    dimLogic: groupLogic,
    ruleGroups: patch.ruleGroups ?? prev.ruleGroups ?? [emptyBuilderGroup()],
  };
}

const SlotFields: React.FC<{
  dim: ActiveDimKey;
  fieldKey: string;
  values: Record<string, unknown>;
  onPatch: (p: Record<string, unknown>) => void;
}> = ({ dim, fieldKey, values, onPatch }) => {
  const g = { ...values, __keys: [fieldKey] } as any;
  const visibleKeys = [fieldKey];
  const handlePatch = (p: Record<string, unknown>) => onPatch({ ...values, ...p });
  /** 行级已有删除，字段内不再挂 onRemoveKey */
  const fieldsProps = {
    g,
    visibleKeys,
    onPatch: handlePatch,
  };

  /** 商品批量打标：两个组合条件（各维只此一项） */
  if (fieldKey === 'browseBundle') {
    return (
      <BundleConditionFields
        bundleKey="browseBundle"
        values={values}
        onPatch={handlePatch}
        options={PRODUCT_BEHAVIOR_SUMMARY_OPTIONS}
        modalTitle="选择浏览商品"
      />
    );
  }
  if (fieldKey === 'orderCountBundle') {
    return (
      <BundleConditionFields
        bundleKey="orderCountBundle"
        values={values}
        onPatch={handlePatch}
        options={PRODUCT_ORDER_SUMMARY_OPTIONS}
        withMemberCompany
        modalTitle="选择订单商品"
      />
    );
  }

  if (dim === 'member') {
    return <MemberFields {...fieldsProps} />;
  }
  if (dim === 'order') {
    return <OrderFields {...fieldsProps} />;
  }
  if (dim === 'orderProduct') {
    return <OrderProductFields {...fieldsProps as any} />;
  }
  if (dim === 'userBehavior') {
    return <UserBehaviorFields {...fieldsProps} />;
  }
  if (dim === 'campaign') {
    return <CampaignFields {...fieldsProps} />;
  }
  if (dim === 'marketingHistory') {
    return <MarketingHistoryFields {...fieldsProps} />;
  }
  if (dim === 'coupon') {
    return <CouponFields {...fieldsProps} />;
  }
  if (dim === 'storedValue') {
    return <StoredValueFields {...fieldsProps} />;
  }
  return (
    <Typography.Text type="secondary">暂不支持该维度控件</Typography.Text>
  );
};

/** 已写入条件组的筛选项：一行一条（左标签 · 右控件） */
const FilterSlotRow: React.FC<{
  slot: TagRuleFilterSlot;
  canDelete: boolean;
  onChangeSlot: (next: TagRuleFilterSlot) => void;
  onRemove: () => void;
  /** 商品合并进订单时，标签显示为「订单 · xxx」 */
  mergeProductGroup?: boolean;
  /** 维度展示名覆盖（商品批量打标） */
  dimLabels?: Partial<Record<ActiveDimKey, string>>;
}> = ({ slot, canDelete, onChangeSlot, onRemove, mergeProductGroup = true, dimLabels }) => {
  if (!slot.dim || !slot.fieldKey) return null;
  const orderSummaryKeys = ORDER_SUMMARY_FILTERS.map((i) => i.key);
  const campaignSummaryKeys = CAMPAIGN_SUMMARY_FILTERS.map((i) => i.key);
  const storedValueSummaryKeys = STORED_VALUE_SUMMARY_FILTERS.map((i) => i.key);
  const isDimSummary =
    (slot.dim === 'order' && orderSummaryKeys.includes(slot.fieldKey)) ||
    (slot.dim === 'campaign' && campaignSummaryKeys.includes(slot.fieldKey)) ||
    (slot.dim === 'storedValue' && storedValueSummaryKeys.includes(slot.fieldKey));
  const labelDim =
    mergeProductGroup && slot.dim === 'orderProduct' ? 'order' : (slot.dim as ActiveDimKey);
  const fieldTitle = `${dimLabels?.[labelDim] || DIM_LABELS[labelDim] || labelDim} · ${labelOfFilter(
    labelDim,
    slot.fieldKey,
  )}${isDimSummary ? ' · 汇总' : ''}`;

  return (
    <div
      className="tag-rule-filter-row"
      style={{
        border: '1px solid #f0f0f0',
        borderRadius: 6,
        padding: '10px 12px',
        background: '#fafafa',
        minWidth: 0,
      }}
    >
      <div
        className="tag-rule-picked-line"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          minWidth: 0,
        }}
      >
        <div
          className="tag-rule-picked-label"
          style={{
            flex: '0 0 auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            maxWidth: isDimSummary ? 300 : 260,
            height: 32,
            lineHeight: '32px',
            fontSize: 14,
            color: 'rgba(0,0,0,0.88)',
            whiteSpace: 'nowrap',
          }}
        >
          <span
            title={fieldTitle}
            style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}
          >
            {fieldTitle}
          </span>
          {FILTER_FIELD_TIPS[slot.fieldKey] ? (
            <Tooltip title={FILTER_FIELD_TIPS[slot.fieldKey]}>
              <QuestionCircleOutlined
                style={{ color: 'rgba(0,0,0,0.45)', fontSize: 13, cursor: 'help' }}
              />
            </Tooltip>
          ) : null}
        </div>
        <div className="tag-rule-slot-fields-picked" style={{ flex: 1, minWidth: 0 }}>
          <SlotFields
            dim={slot.dim as ActiveDimKey}
            fieldKey={slot.fieldKey}
            values={slot.values || {}}
            onPatch={(values) => onChangeSlot({ ...slot, values })}
          />
        </div>
        {canDelete ? (
          <Button type="link" danger size="small" onClick={onRemove} style={{ flexShrink: 0 }}>
            删除
          </Button>
        ) : null}
      </div>
    </div>
  );
};

const BuilderGroupCard: React.FC<{
  group: TagRuleBuilderGroup;
  index: number;
  canRemoveGroup: boolean;
  dims: ActiveDimKey[];
  excludedFilterKeys?: string[];
  mergeProductGroup?: boolean;
  dimLabels?: Partial<Record<ActiveDimKey, string>>;
  dimFilterOptions?: Partial<Record<ActiveDimKey, FilterOption[]>>;
  groupPlatformOptions?: { label: string; value: string }[];
  groupPlatformValues?: Record<string, string[]>;
  onGroupPlatformChange?: (groupId: string, value: string[]) => void;
  platformSelectionRequired?: boolean;
  onChangeGroup: (next: TagRuleBuilderGroup) => void;
  onRemoveGroup: () => void;
}> = ({
  group,
  index,
  canRemoveGroup,
  dims,
  excludedFilterKeys,
  mergeProductGroup = true,
  dimLabels,
  dimFilterOptions,
  groupPlatformOptions,
  groupPlatformValues,
  onGroupPlatformChange,
  platformSelectionRequired,
  onChangeGroup,
  onRemoveGroup,
}) => {
  const filters = coalesceBoundSummarySlots(
    (group.filters || []).filter((f) => f.dim && f.fieldKey),
  );
  const multi = filters.length > 1;

  const [modalOpen, setModalOpen] = useState(false);
  const [modalDim, setModalDim] = useState<ActiveDimKey>('userBehavior');
  const [draft, setDraft] = useState<DraftFilterRef[]>([]);

  const updateFilters = (nextFilters: TagRuleFilterSlot[]) => {
    onChangeGroup({
      ...group,
      filters: coalesceBoundSummarySlots(nextFilters),
    });
  };

  const openAddFilters = () => {
    setDraft(
      filters
        .filter(
          (f) =>
            !(
              f.dim === 'userBehavior' &&
              f.fieldKey &&
              BOUND_SUMMARY_KEYS.includes(f.fieldKey)
            ),
        )
        .map((f) => ({
          dim: f.dim as ActiveDimKey,
          key: f.fieldKey!,
        })),
    );
    const firstRaw = filters[0]?.dim as ActiveDimKey | undefined;
    const firstDim = firstRaw === 'orderProduct' && mergeProductGroup ? 'order' : firstRaw;
    setModalDim(firstDim && dims.includes(firstDim) ? firstDim : dims[0] || 'userBehavior');
    setModalOpen(true);
  };

  const toggleDraft = (dim: ActiveDimKey, key: string) => {
    if (dim === 'userBehavior' && BOUND_SUMMARY_KEYS.includes(key)) {
      return;
    }
    setDraft((prev) => {
      const exists = prev.some((d) => d.dim === dim && d.key === key);
      if (exists) {
        return prev.filter((d) => !(d.dim === dim && d.key === key));
      }
      return [...prev, { dim, key }];
    });
  };

  const confirmFilters = () => {
    const prevMap = new Map(
      filters.map((f) => [draftRefId({ dim: f.dim as ActiveDimKey, key: f.fieldKey! }), f]),
    );
    const next: TagRuleFilterSlot[] = draft
      .filter((ref) => !(ref.dim === 'userBehavior' && BOUND_SUMMARY_KEYS.includes(ref.key)))
      .map((ref) => {
        const hit = prevMap.get(draftRefId(ref));
        if (hit) return hit;
        return {
          id: newRuleId('f'),
          dim: ref.dim,
          fieldKey: ref.key,
          values: {},
        };
      });
    updateFilters(next);
    setModalOpen(false);
  };

  const showPlatformPicker = groupPlatformOptions !== undefined;
  /** 未设置过的组默认首个平台；必填模式下不能清空最后一个平台 */
  const groupPlatformValue = group.centers ?? groupPlatformValues?.[group.id];
  const platformValue =
    groupPlatformValue === undefined
      ? groupPlatformOptions?.[0]?.value
        ? [groupPlatformOptions[0].value]
        : []
      : groupPlatformValue;
  const handlePlatformChange = (next: string[]) => {
    if (platformSelectionRequired && !next.length) {
      message.warning('每个条件组至少选择一个平台');
      return;
    }
    onGroupPlatformChange?.(group.id, next);
    onChangeGroup({ ...group, centers: next });
  };
  const allPlatformsSelected = Boolean(
    groupPlatformOptions?.length &&
      groupPlatformOptions.every((option) => platformValue.includes(option.value)),
  );

  return (
    <Card
      size="small"
      title={
        showPlatformPicker ? (
          <Space size={12} wrap>
            <Typography.Text strong>条件组 {index + 1}</Typography.Text>
              <Space size={6}>
                <Typography.Text type="secondary">
                  平台{platformSelectionRequired ? <Typography.Text type="danger"> *</Typography.Text> : null}
                </Typography.Text>
              <Select
                mode="multiple"
                showSearch
                optionFilterProp="label"
                placeholder={platformSelectionRequired ? '至少选择一个平台' : '请选择平台'}
                style={{ width: 280 }}
                maxTagCount="responsive"
                disabled={!groupPlatformOptions?.length}
                value={platformValue}
                options={groupPlatformOptions}
                onChange={handlePlatformChange}
                dropdownRender={(menu) => (
                  <>
                    <div style={{ padding: '8px 12px', borderBottom: '1px solid #f0f0f0' }}>
                      <Checkbox
                        checked={allPlatformsSelected}
                        indeterminate={platformValue.length > 0 && !allPlatformsSelected}
                        onChange={(event) => {
                          if (!event.target.checked && platformSelectionRequired) {
                            message.warning('每个条件组至少选择一个平台');
                            return;
                          }
                          handlePlatformChange(
                            event.target.checked
                              ? (groupPlatformOptions || []).map((option) => option.value)
                              : [],
                          );
                        }}
                      >
                        全选
                      </Checkbox>
                    </div>
                    {menu}
                  </>
                )}
              />
            </Space>
          </Space>
        ) : (
          `条件组 ${index + 1}`
        )
      }
      style={{ width: '100%' }}
      styles={{ body: { width: '100%' } }}
      extra={
        <Space size={4}>
          <Button type="link" size="small" onClick={openAddFilters}>
            添加筛选
          </Button>
          {canRemoveGroup ? (
            <Button type="link" danger size="small" onClick={onRemoveGroup}>
              删除本组
            </Button>
          ) : null}
        </Space>
      }
    >
      {filters.length ? (
        <LogicRail
          multi={multi}
          compact
          logic={group.conditionLogic === 'OR' ? 'OR' : 'AND'}
          onChange={(v) => onChangeGroup({ ...group, conditionLogic: v })}
        >
          {filters.map((slot) => (
            <FilterSlotRow
              key={slot.id}
              slot={slot}
              canDelete
              mergeProductGroup={mergeProductGroup}
              dimLabels={dimLabels}
              onChangeSlot={(next) => {
                updateFilters(filters.map((f) => (f.id === slot.id ? next : f)));
              }}
              onRemove={() => updateFilters(filters.filter((f) => f.id !== slot.id))}
            />
          ))}
        </LogicRail>
      ) : (
        <Typography.Text type="secondary" style={{ display: 'block' }}>
          尚未添加筛选条件
        </Typography.Text>
      )}

      <Modal
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            添加筛选条件
            <Tooltip
              title={
                <div style={{ maxWidth: 320 }}>
                  <div>按维度切换 Tab，点击标签勾选筛选项；确定后写入本条件组（每项一行）。</div>
                  <div style={{ marginTop: 6 }}>
                    景区酒店类非小程序订单仅支持查询近 18 月内订单。
                  </div>
                </div>
              }
            >
              <QuestionCircleOutlined
                style={{ color: 'rgba(0,0,0,0.45)', fontSize: 14, cursor: 'help' }}
              />
            </Tooltip>
          </span>
        }
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={confirmFilters}
        okText="确定"
        destroyOnHidden
        width={640}
      >
        <Tabs
          activeKey={modalDim}
          onChange={(k) => setModalDim(k as ActiveDimKey)}
          items={dims.map((dim) => ({
            key: dim,
            label: dimLabels?.[dim] || DIM_LABELS[dim],
            children: (
              <DimFilterPickerBody
                dim={dim}
                draft={draft}
                onToggle={toggleDraft}
                excludedFilterKeys={excludedFilterKeys}
                mergeProductGroup={mergeProductGroup}
                dimFilterOptions={dimFilterOptions}
              />
            ),
          }))}
        />
      </Modal>
    </Card>
  );
};

const TagRuleConditionsEditor: React.FC<Props> = ({
  value,
  onChange,
  dims,
  mergeProductGroup = true,
  excludedFilterKeys,
  groupPlatformOptions,
  groupPlatformValues,
  onGroupPlatformChange,
  platformSelectionRequired = false,
  forceGroupLogicOr = false,
  dimLabels,
  dimFilterOptions,
}) => {
  const allDims = dims?.length ? dims : FILTER_DIM_TAB_ORDER;
  /** 商品合并进订单时，弹窗不再出现独立「商品」Tab */
  const dimTabs = mergeProductGroup ? allDims.filter((d) => d !== 'orderProduct') : allDims;
  const v = ensureBuilder(value);
  const groups = v.ruleGroups?.length ? v.ruleGroups : [emptyBuilderGroup()];
  const groupLogic: LogicOp = forceGroupLogicOr ? 'OR' : v.groupLogic === 'AND' ? 'AND' : 'OR';
  const multiGroup = groups.length > 1;

  const setGroups = (next: TagRuleBuilderGroup[]) => {
    onChange(commitBuilder(v, { ruleGroups: next, groupLogic }));
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
      <style>{`
        .ant-pro-steps-form .ant-form,
        .ant-pro-steps-form-container {
          max-width: 100% !important;
          width: 100% !important;
        }
        /* 组织架构式：横线接到容器垂直中线；竖干不超出首/末横线（不出头） */
        .tag-rule-org {
          position: relative;
          width: 100%;
        }
        .tag-rule-org-single {
          width: 100%;
        }
        .tag-rule-org-rows {
          width: 100%;
        }
        .tag-rule-org-row {
          display: grid;
          grid-template-columns: 44px 1fr;
          align-items: stretch;
          min-width: 0;
        }
        .tag-rule-org-row + .tag-rule-org-row {
          margin-top: 12px;
        }
        .tag-rule-org-elbow {
          position: relative;
          pointer-events: none;
        }
        /* 接到容器垂直中线的横线 */
        .tag-rule-org-elbow::before {
          content: '';
          position: absolute;
          top: 50%;
          left: 50%;
          right: 0;
          height: 2px;
          margin-top: -1px;
          background: #91caff;
        }
        /* 竖干：必须用「>」子选择器，避免外层条件组的 data-rail 盖住组内首行方向 */
        .tag-rule-org-elbow::after {
          content: '';
          position: absolute;
          left: 50%;
          width: 2px;
          margin-left: -1px;
          background: #91caff;
          bottom: auto;
        }
        /* 首行：从中线只往下画 */
        .tag-rule-org-row[data-rail='first'] > .tag-rule-org-elbow::after {
          top: 50%;
          height: calc(50% + 12px);
        }
        /* 末行：从顶接到中线 */
        .tag-rule-org-row[data-rail='last'] > .tag-rule-org-elbow::after {
          top: 0;
          height: 50%;
        }
        /* 中间行：整高 + 行间距 */
        .tag-rule-org-row[data-rail='mid'] > .tag-rule-org-elbow::after {
          top: 0;
          height: calc(100% + 12px);
        }
        .tag-rule-org.compact .tag-rule-org-elbow::before,
        .tag-rule-org.compact .tag-rule-org-elbow::after {
          background: #b7eb8f;
        }
        .tag-rule-org-body {
          min-width: 0;
        }
        /* 且/或：点击切换，叠在竖干正中 */
        .tag-rule-logic-toggle {
          position: absolute;
          left: 22px;
          top: 50%;
          z-index: 3;
          transform: translate(-50%, -50%);
          width: 32px;
          height: 28px;
          padding: 0;
          border-radius: 6px;
          border: 1px solid #b7eb8f;
          background: #f6ffed;
          color: #389e0d;
          font-size: 13px;
          font-weight: 600;
          line-height: 1;
          cursor: pointer;
          box-shadow: 0 0 0 3px #fff;
        }
        .tag-rule-logic-toggle:hover {
          filter: brightness(0.97);
        }
        .tag-rule-logic-toggle.is-or {
          border-color: #ffd591;
          background: #fff7e6;
          color: #d46b08;
        }
        .tag-rule-org.compact .tag-rule-logic-toggle {
          left: 22px;
          width: 30px;
          height: 26px;
          font-size: 12px;
        }
        /* 已选：左标签右控件；隐藏控件内重复标题（避免「用户行为·浏览商品详情」旁再出「浏览商品详情」） */
        .tag-rule-slot-fields-picked .ant-form-item {
          margin-bottom: 0 !important;
          margin-inline-end: 0 !important;
        }
        .tag-rule-slot-fields-picked .ant-form-item-label,
        .tag-rule-slot-fields-picked .tag-rule-field-own-label,
        .tag-rule-slot-fields-picked .dual-mode-time-range-label {
          display: none !important;
        }
        /* 商品类别联动日期：须显示「入住日期 / 景区游玩日期」等标签 */
        .tag-rule-slot-fields-picked .tag-rule-category-linked-dates .dual-mode-time-range-label {
          display: inline !important;
          margin-right: 4px;
          flex-shrink: 0;
        }
        /* 主控件按内容宽度，汇总三件套跟在同一行；相对时间变宽后整组换行 */
        .tag-rule-bound-primary-row > .dual-mode-time-range {
          width: auto !important;
          max-width: 100%;
          flex: 0 1 auto;
        }
        .tag-rule-bound-primary-row > .dual-mode-time-range .dual-mode-time-range-body {
          flex: 0 0 auto !important;
        }
        .tag-rule-bound-primary-row > .tag-rule-bound-summary-inline {
          flex: 0 0 auto;
        }
        /* 绑定汇总（访问小程序 / 浏览商品详情）：主控件右侧显示字段名与问号 */
        .tag-rule-slot-fields-picked .tag-rule-bound-summary-inline .ant-form-item {
          margin-bottom: 0 !important;
          margin-inline-end: 8px !important;
        }
        .tag-rule-slot-fields-picked .tag-rule-bound-summary-inline .ant-form-item-label,
        .tag-rule-slot-fields-picked .tag-rule-bound-summary-inline .tag-rule-field-own-label {
          display: flex !important;
        }
      `}</style>

      <LogicRail
        multi={multiGroup}
        logic={groupLogic}
        lockedOr={forceGroupLogicOr}
        onChange={(val) => {
          if (forceGroupLogicOr) return;
          onChange(commitBuilder(v, { groupLogic: val, ruleGroups: groups }));
        }}
      >
        {groups.map((g, gi) => (
          <BuilderGroupCard
            key={g.id}
            group={g}
            index={gi}
            canRemoveGroup={groups.length > 1}
            dims={dimTabs}
            mergeProductGroup={mergeProductGroup}
            excludedFilterKeys={excludedFilterKeys}
            dimLabels={dimLabels}
            dimFilterOptions={dimFilterOptions}
            groupPlatformOptions={groupPlatformOptions}
            groupPlatformValues={groupPlatformValues}
            onGroupPlatformChange={onGroupPlatformChange}
            platformSelectionRequired={platformSelectionRequired}
            onChangeGroup={(next) => {
              setGroups(groups.map((x, i) => (i === gi ? next : x)));
            }}
            onRemoveGroup={() => {
              if (groups.length <= 1) return;
              setGroups(groups.filter((_, i) => i !== gi));
            }}
          />
        ))}
      </LogicRail>

      <Button
        type="dashed"
        block
        icon={<PlusOutlined />}
        onClick={() => setGroups([...groups, emptyBuilderGroup()])}
        style={{ marginLeft: multiGroup ? 44 : 0, width: multiGroup ? 'calc(100% - 44px)' : '100%' }}
      >
        添加条件组
      </Button>
    </div>
  );
};

export default TagRuleConditionsEditor;
