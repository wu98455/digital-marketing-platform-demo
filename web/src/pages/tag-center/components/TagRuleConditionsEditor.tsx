import {
  ProFormDigit,
  ProFormSelect,
  ProFormText,
} from '@ant-design/pro-components';
import { PlusOutlined, QuestionCircleOutlined } from '@ant-design/icons';
import { Button, Card, Cascader, DatePicker, InputNumber, Modal, Radio, Select, Space, Tabs, Tag, Tooltip, Typography, message } from 'antd';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import React, { useState } from 'react';
import type {
  ActiveDimKey,
  BehaviorProductRef,
  ConditionGroupMap,
  DimKey,
  DimLogic,
  DualModeTimeValue,
  TagRuleConditions,
} from '@/utils/tagRuleTypes';
import {
  CONDITION_OPS,
  CONSTELLATION_OPTIONS,
  COUPON_DISCOUNT_TYPE_OPTIONS,
  COUPON_WRITE_OFF_OPTIONS,
  DIM_KEYS,
  DIM_LABELS,
  MEMBER_LEVEL_OPTIONS,
  RECHARGE_OPERATION_TYPE_OPTIONS,
  RECHARGE_TYPE_OPTIONS,
  REGION_CASCADE,
  emptyGroup,
  emptyTagRuleConditions,
} from '@/utils/tagRuleTypes';
import { PRODUCT_TAG_CATALOG } from '@/components/Tagging/catalogs';
import { useTagCatalog } from '@/components/Tagging';
import {
  CAMPAIGN_BASE_FILTERS,
  CAMPAIGN_SUMMARY_FILTERS,
  DIM_FILTER_CATALOG,
  ORDER_FILTER_SECTIONS,
  STORED_VALUE_BASE_FILTERS,
  STORED_VALUE_SUMMARY_FILTERS,
  USER_BEHAVIOR_BASE_FILTERS,
  USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS,
  USER_BEHAVIOR_BROWSE_SUMMARY_KEYS,
  USER_BEHAVIOR_VISIT_SUMMARY_FILTERS,
  USER_BEHAVIOR_VISIT_SUMMARY_KEYS,
  getGroupKeys,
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

/** 条件组内筛选项标题行（右侧文字删除） */
const fieldLabel = (text: React.ReactNode, onRemove?: () => void) => (
  <div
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

function hasTimeRange(g: ConditionGroupMap['userBehavior']) {
  return !!normalizeDualModeTime(g.timeRange as DualModeTimeValue | [string, string] | undefined);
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
  '文旅惠 H5',
  '线下扫码点位',
].map((v) => ({ label: v, value: v }));

const CAMPAIGN_SPECIAL_NAME_OPTIONS = [
  '金刀峡暑期亲子专题',
  '国企优品会员日投放',
  '中秋景区联票节',
  '文创市集线下召回',
  '沉默大会员站内信唤醒',
].map((v) => ({ label: v, value: v }));

/** 优惠券 · 券名称（多选+模糊搜索，Demo 示意） */
const COUPON_NAME_OPTIONS = [
  '满减10元券',
  '景区门票9折券',
  '酒店住宿兑换券',
  '会员日专享券',
  '新客立减券',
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

/** 商品标签：一级=商品数据标签库分类，二级=标签名 */
const ORDER_PRODUCT_TAG_TREE = PRODUCT_TAG_CATALOG.map((g) => ({
  label: g.group,
  value: g.group,
  children: g.tags.map((t) => ({ label: t, value: t })),
}));

const DT_FMT = 'YYYY-MM-DD HH:mm:ss';

const addFilterBoxStyle: React.CSSProperties = {
  border: '1px dashed #d9d9d9',
  borderRadius: 8,
  padding: '16px 12px',
  textAlign: 'center',
  cursor: 'pointer',
  color: 'rgba(0,0,0,0.45)',
  background: '#fafafa',
  transition: 'border-color 0.2s, color 0.2s',
  userSelect: 'none',
};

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
  label: React.ReactNode;
  value?: { op?: string; value?: string | number; min?: number | string; max?: number | string };
  onChange: (v: {
    op?: string;
    value?: string | number;
    min?: number | string;
    max?: number | string;
  }) => void;
  onRemove?: () => void;
}> = ({ label, value, onChange, onRemove }) => (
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
      <label style={{ height: 'auto', width: '100%' }}>{fieldLabel(label, onRemove)}</label>
    </div>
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
      </Space>
    </div>
  </div>
);

function patchGroup<K extends DimKey>(
  all: TagRuleConditions,
  dim: K,
  index: number,
  patch: Partial<ConditionGroupMap[K]>,
): TagRuleConditions {
  const groups = [...(all[dim]?.groups || [emptyGroup(dim)])];
  groups[index] = { ...groups[index], ...patch };
  return { ...all, [dim]: { groups } };
}

function patchGroupKeys<K extends DimKey>(
  all: TagRuleConditions,
  dim: K,
  index: number,
  keys: string[],
  clearRemoved?: boolean,
): TagRuleConditions {
  const groups = [...(all[dim]?.groups || [emptyGroup(dim)])];
  const prev = { ...(groups[index] as Record<string, unknown>) };
  const prevKeys = getGroupKeys(prev);
  if (clearRemoved) {
    prevKeys.forEach((k) => {
      if (!keys.includes(k)) delete prev[k];
    });
    // 去掉商品类别时，同步清空联动日期
    if (dim === 'order' && !keys.includes('productCategory')) {
      delete prev.scenicPlayDateRange;
      delete prev.routePlayDateRange;
      delete prev.campingPlayDateRange;
      delete prev.checkInDateRange;
      delete prev.playDateRange; // 兼容旧字段
    }
  }
  groups[index] = { ...prev, __keys: keys } as ConditionGroupMap[K];
  return { ...all, [dim]: { groups } };
}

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
  '文旅惠 H5',
  '线下扫码注册',
].map((v) => ({ label: v, value: v }));

const MONTH_OPTIONS = Array.from({ length: 12 }, (_, i) => ({
  label: `${i + 1}月`,
  value: i + 1,
}));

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
          label={fieldLabel('会员身份', rm('memberIdentity'))}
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

const OrderFields: React.FC<{
  g: ConditionGroupMap['order'];
  onPatch: (p: Partial<ConditionGroupMap['order']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const summaryKeys =
    ORDER_FILTER_SECTIONS.find((s) => s.key === 'summary')?.items.map((i) => i.key) || [];
  const hasSummaryVisible = summaryKeys.some((k) => show(k));
  const cats = g.productCategory || [];
  const hasScenic = cats.includes('景区类');
  const hasRoute = cats.includes('线路类');
  const hasCamping = cats.includes('露营类');
  const hasHotelCategory = cats.includes('酒店类');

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
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
    <Space wrap size={[16, 12]} style={{ width: '100%' }}>
      {show('productName')
        ? cascaderField('商品名称', ORDER_PRODUCT_NAME_TREE, g.productName, (productName) =>
            onPatch({ productName }),
          320,
          rm('productName'),
          )
        : null}
      {show('productId')
        ? cascaderField('商品ID', ORDER_PRODUCT_ID_TREE, g.productId, (productId) =>
            onPatch({ productId }),
          320,
          rm('productId'),
          )
        : null}
      {show('productCategory') ? (
        <ProFormSelect
          label={fieldLabel(
            <span>
              商品类别
              <Tooltip
                title={
                  <div style={{ maxWidth: 300 }}>
                    <div>多选后会按所选类别出现对应日期（均可填不同时间）：</div>
                    <div>· 酒店类 → 入住日期</div>
                    <div>· 景区类 → 景区游玩日期</div>
                    <div>· 线路类 → 线路游玩日期</div>
                    <div>· 露营类 → 露营游玩日期</div>
                    <div>· 电商类 → 无日期</div>
                    <div style={{ marginTop: 6 }}>多个日期条件为「且」（需同时满足）</div>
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
          mode="multiple"
          options={ORDER_PRODUCT_CATEGORY_OPTIONS}
          fieldProps={{
            allowClear: true,
            value: g.productCategory,
            onChange: (v: string[] | undefined) => {
              const next = v?.length ? v : undefined;
              const patch: Partial<ConditionGroupMap['order']> = { productCategory: next };
              if (!next?.includes('景区类')) patch.scenicPlayDateRange = undefined;
              if (!next?.includes('线路类')) patch.routePlayDateRange = undefined;
              if (!next?.includes('露营类')) patch.campingPlayDateRange = undefined;
              if (!next?.includes('酒店类')) patch.checkInDateRange = undefined;
              onPatch(patch);
            },
            style: { width: 220 },
            maxTagCount: 'responsive',
          }}
        />
      ) : null}
      {show('productClassify')
        ? cascaderField(
            '商品分类',
            ORDER_PRODUCT_CLASSIFY_TREE,
            g.productClassify,
            (productClassify) => onPatch({ productClassify }),
            360,
            rm('productClassify'),
          )
        : null}
      {show('supplierId') ? (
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
        />
      ) : null}
      {show('productTags')
        ? cascaderField('商品标签', ORDER_PRODUCT_TAG_TREE, g.productTags, (productTags) =>
            onPatch({ productTags }),
            280,
            rm('productTags'),
          )
        : null}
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

      {show('orderStatus') ? (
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
        />
      ) : null}
      {show('createTimeRange')
        ? dualModeField('下单时间', g.createTimeRange, (createTimeRange) =>
            onPatch({ createTimeRange }),
          rm('createTimeRange'))
        : null}
      {show('payTimeRange')
        ? dualModeField('付款时间', g.payTimeRange, (payTimeRange) => onPatch({ payTimeRange }), rm('payTimeRange'))
        : null}
      {show('refundApplyTimeRange')
        ? dualModeField('退款申请时间', g.refundApplyTimeRange, (refundApplyTimeRange) =>
            onPatch({ refundApplyTimeRange }),
          rm('refundApplyTimeRange'))
        : null}
      {show('orderSource') ? (
        <ProFormSelect
          label={fieldLabel('订单来源', rm('orderSource'))}
          options={['线上', '线下'].map((v) => ({ label: v, value: v }))}
          fieldProps={{
            allowClear: true,
            value: g.orderSource,
            onChange: (v: string | undefined) => onPatch({ orderSource: v || undefined }),
            style: { width: 140 },
          }}
        />
      ) : null}
      {show('thirdPartyPlatforms') ? (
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
        />
      ) : null}
      {show('orderAmount') ? (
        <OpFields
          label={labelWithTip('订单金额', '单笔订单金额')}
          value={g.orderAmount}
          onChange={(orderAmount) => onPatch({ orderAmount })}
          onRemove={rm('orderAmount')}
        />
      ) : null}
      {show('orderAmountAfterRefund') ? (
        <OpFields
          label="订单金额（扣除退款）"
          value={g.orderAmountAfterRefund}
          onChange={(orderAmountAfterRefund) => onPatch({ orderAmountAfterRefund })}
          onRemove={rm('orderAmountAfterRefund')}
        />
      ) : null}
      {show('storedValuePayAmount') ? (
        <OpFields
          label="储值卡支付金额"
          value={g.storedValuePayAmount}
          onChange={(storedValuePayAmount) => onPatch({ storedValuePayAmount })}
          onRemove={rm('storedValuePayAmount')}
        />
      ) : null}
      {show('pointsDeductAmount') ? (
        <OpFields
          label="积分抵扣金额"
          value={g.pointsDeductAmount}
          onChange={(pointsDeductAmount) => onPatch({ pointsDeductAmount })}
          onRemove={rm('pointsDeductAmount')}
        />
      ) : null}
      {show('orderDiscountAmount') ? (
        <OpFields
          label={labelWithTip('订单优惠金额', '就是优惠券')}
          value={g.orderDiscountAmount}
          onChange={(orderDiscountAmount) => onPatch({ orderDiscountAmount })}
          onRemove={rm('orderDiscountAmount')}
        />
      ) : null}
      {show('buyQuantity') ? (
        <OpFields
          label="购买数量"
          value={g.buyQuantity}
          onChange={(buyQuantity) => onPatch({ buyQuantity })}
          onRemove={rm('buyQuantity')}
        />
      ) : null}
    </Space>

    {hasSummaryVisible ? (
      <div
        style={{
          width: '100%',
          paddingTop: 12,
          borderTop: '1px solid #f0f0f0',
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 12, fontSize: 14 }}>汇总</div>
        <Space wrap size={[16, 12]} style={{ width: '100%' }}>
          {show('summaryOrderAmount') ? (
            <OpFields
              label="订单金额"
              value={g.summaryOrderAmount}
              onChange={(summaryOrderAmount) => onPatch({ summaryOrderAmount })}
              onRemove={rm('summaryOrderAmount')}
            />
          ) : null}
          {show('summaryOrderAmountAfterRefund') ? (
            <OpFields
              label="订单金额(扣除退款)"
              value={g.summaryOrderAmountAfterRefund}
              onChange={(summaryOrderAmountAfterRefund) =>
                onPatch({ summaryOrderAmountAfterRefund })
              }
              onRemove={rm('summaryOrderAmountAfterRefund')}
            />
          ) : null}
          {show('successRefundAmount') ? (
            <OpFields
              label="成功退款金额"
              value={g.successRefundAmount}
              onChange={(successRefundAmount) => onPatch({ successRefundAmount })}
              onRemove={rm('successRefundAmount')}
            />
          ) : null}
          {show('avgOrderAmount') ? (
            <OpFields
              label="平均每次订单金额"
              value={g.avgOrderAmount}
              onChange={(avgOrderAmount) => onPatch({ avgOrderAmount })}
              onRemove={rm('avgOrderAmount')}
            />
          ) : null}
          {show('avgOrderAmountAfterRefund') ? (
            <OpFields
              label="平均每次订单金额(扣除退款)"
              value={g.avgOrderAmountAfterRefund}
              onChange={(avgOrderAmountAfterRefund) => onPatch({ avgOrderAmountAfterRefund })}
              onRemove={rm('avgOrderAmountAfterRefund')}
            />
          ) : null}
          {show('maxOrderAmount') ? (
            <OpFields
              label="单笔订单最大订单金额"
              value={g.maxOrderAmount}
              onChange={(maxOrderAmount) => onPatch({ maxOrderAmount })}
              onRemove={rm('maxOrderAmount')}
            />
          ) : null}
          {show('maxOrderAmountAfterRefund') ? (
            <OpFields
              label="单笔订单最大订单金额(扣除退款)"
              value={g.maxOrderAmountAfterRefund}
              onChange={(maxOrderAmountAfterRefund) => onPatch({ maxOrderAmountAfterRefund })}
              onRemove={rm('maxOrderAmountAfterRefund')}
            />
          ) : null}
          {show('firstOrderTimeRange')
            ? dualModeField('第一次下单时间', g.firstOrderTimeRange, (firstOrderTimeRange) =>
                onPatch({ firstOrderTimeRange }),
              rm('firstOrderTimeRange'))
            : null}
          {show('firstPayTimeRange')
            ? dualModeField('第一次支付时间', g.firstPayTimeRange, (firstPayTimeRange) =>
                onPatch({ firstPayTimeRange }),
              rm('firstPayTimeRange'))
            : null}
          {show('lastOrderTimeRange')
            ? dualModeField('最后一次下单时间', g.lastOrderTimeRange, (lastOrderTimeRange) =>
                onPatch({ lastOrderTimeRange }),
              rm('lastOrderTimeRange'))
            : null}
          {show('lastPayTimeRange')
            ? dualModeField('最后一次支付时间', g.lastPayTimeRange, (lastPayTimeRange) =>
                onPatch({ lastPayTimeRange }),
              rm('lastPayTimeRange'))
            : null}
          {show('purchaseCount') ? (
            <OpFields
              label="购买次数"
              value={g.purchaseCount}
              onChange={(purchaseCount) => onPatch({ purchaseCount })}
              onRemove={rm('purchaseCount')}
            />
          ) : null}
          {show('payCount') ? (
            <OpFields
              label="支付次数"
              value={g.payCount}
              onChange={(payCount) => onPatch({ payCount })}
              onRemove={rm('payCount')}
            />
          ) : null}
          {show('purchaseOrderCount') ? (
            <OpFields
              label="购买订单数"
              value={g.purchaseOrderCount}
              onChange={(purchaseOrderCount) => onPatch({ purchaseOrderCount })}
              onRemove={rm('purchaseOrderCount')}
            />
          ) : null}
          {show('payOrderCount') ? (
            <OpFields
              label="支付订单数"
              value={g.payOrderCount}
              onChange={(payOrderCount) => onPatch({ payOrderCount })}
              onRemove={rm('payOrderCount')}
            />
          ) : null}
          {show('purchaseItemCount') ? (
            <OpFields
              label="购买件数"
              value={g.purchaseItemCount}
              onChange={(purchaseItemCount) => onPatch({ purchaseItemCount })}
              onRemove={rm('purchaseItemCount')}
            />
          ) : null}
          {show('avgPurchaseItemCount') ? (
            <OpFields
              label="平均每次购买件数"
              value={g.avgPurchaseItemCount}
              onChange={(avgPurchaseItemCount) => onPatch({ avgPurchaseItemCount })}
              onRemove={rm('avgPurchaseItemCount')}
            />
          ) : null}
          {show('refundCount') ? (
            <OpFields
              label="退款次数"
              value={g.refundCount}
              onChange={(refundCount) => onPatch({ refundCount })}
              onRemove={rm('refundCount')}
            />
          ) : null}
          {show('storedValueShoppingAmount') ? (
            <OpFields
              label="储值卡购物金额"
              value={g.storedValueShoppingAmount}
              onChange={(storedValueShoppingAmount) => onPatch({ storedValueShoppingAmount })}
              onRemove={rm('storedValueShoppingAmount')}
            />
          ) : null}
        </Space>
      </div>
    ) : null}
    </div>
  );
};

const CampaignFields: React.FC<{
  g: ConditionGroupMap['campaign'];
  onPatch: (p: Partial<ConditionGroupMap['campaign']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const { getCatalog } = useTagCatalog();
  const campaignTagTree = getCatalog('campaign').map((g) => ({
    label: g.group,
    value: g.group,
    children: g.tags.map((t) => ({ label: t, value: t })),
  }));
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const summaryKeys = CAMPAIGN_SUMMARY_FILTERS.map((i) => i.key);
  const hasSummaryVisible = summaryKeys.some((k) => show(k));

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Space wrap size={[16, 12]} style={{ width: '100%' }}>
        {show('visitTimeRange')
          ? dualModeField('访问时间', g.visitTimeRange, (visitTimeRange) =>
              onPatch({ visitTimeRange }),
            rm('visitTimeRange'))
          : null}
        {show('channelCodes') ? (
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
          />
        ) : null}
        {show('channelNames') ? (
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
        {show('promoteTypes') ? (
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
          />
        ) : null}
        {show('campaignTags') ? (
          <div style={{ minWidth: 280 }}>
            <div style={{ marginBottom: 4, fontSize: 14 }}>{fieldLabel('活动标签', rm('campaignTags'))}</div>
            <Cascader
              options={campaignTagTree}
              multiple
              showSearch
              allowClear
              expandTrigger="hover"
              placeholder="请选择"
              value={g.campaignTags}
              onChange={(v) =>
                onPatch({ campaignTags: v?.length ? (v as string[][]) : undefined })
              }
              style={{ width: 280 }}
              maxTagCount="responsive"
              showCheckedStrategy={Cascader.SHOW_CHILD}
            />
          </div>
        ) : null}
        {show('hasParticipated') ? (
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
          />
        ) : null}
      </Space>

      {hasSummaryVisible ? (
        <div style={{ width: '100%', paddingTop: 12, borderTop: '1px solid #f0f0f0' }}>
          <div style={{ fontWeight: 600, marginBottom: 12, fontSize: 14 }}>汇总</div>
          <Space wrap size={[16, 12]} style={{ width: '100%' }}>
            {show('visitCount') ? (
              <OpFields
                label="访问次数"
                value={g.visitCount}
                onChange={(visitCount) => onPatch({ visitCount })}
                onRemove={rm('visitCount')}
              />
            ) : null}
            {show('participateCount') ? (
              <OpFields
                label="参与次数"
                value={g.participateCount}
                onChange={(participateCount) => onPatch({ participateCount })}
                onRemove={rm('participateCount')}
              />
            ) : null}
            {show('visitActivityCount') ? (
              <OpFields
                label={labelWithTip('访问活动的数量', '按专题名称去重计数')}
                value={g.visitActivityCount}
                onChange={(visitActivityCount) => onPatch({ visitActivityCount })}
                onRemove={rm('visitActivityCount')}
              />
            ) : null}
            {show('participateActivityCount') ? (
              <OpFields
                label={labelWithTip('参与活动的数量', '按专题名称去重计数')}
                value={g.participateActivityCount}
                onChange={(participateActivityCount) => onPatch({ participateActivityCount })}
                onRemove={rm('participateActivityCount')}
              />
            ) : null}
          </Space>
        </div>
      ) : null}
    </div>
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

/** 会员单位（储值卡绑定会员所属公司，Demo 示意） */
const MEMBER_COMPANY_OPTIONS = [
  '重庆旅游投资集团有限公司',
  '重庆市金刀峡旅游开发有限公司',
  '乐和乐都旅游发展有限公司',
  '阿依河景区管理有限公司',
  '乌江画廊旅游发展有限公司',
  '国企优品重庆运营中心',
  '巴渝民宿文化发展有限公司',
].map((v) => ({ label: v, value: v }));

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

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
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

      {hasSummaryVisible ? (
        <div style={{ width: '100%', paddingTop: 12, borderTop: '1px solid #f0f0f0' }}>
          <div style={{ fontWeight: 600, marginBottom: 12, fontSize: 14 }}>汇总</div>
          <Space wrap size={[16, 12]} style={{ width: '100%' }}>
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
}> = ({ label, tip, value, onChange, modalTitle, onRemove }) => {
  const [open, setOpen] = useState(false);
  const list = value || [];
  const display = list.length
    ? list.length === 1
      ? list[0].name
      : `已选 ${list.length} 个商品`
    : undefined;

  return (
    <div style={{ width: 240 }}>
      <div style={{ marginBottom: 4, fontSize: 14 }}>
        {fieldLabel(tip ? labelWithTip(label, tip) : label, onRemove)}
      </div>
      <Select
        allowClear
        placeholder="请选择"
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

const UserBehaviorFields: React.FC<{
  g: ConditionGroupMap['userBehavior'];
  onPatch: (p: Partial<ConditionGroupMap['userBehavior']>) => void;
  visibleKeys?: string[];
  onRemoveKey?: (key: string) => void;
}> = ({ g, onPatch, visibleKeys, onRemoveKey }) => {
  const show = (k: string) => !visibleKeys || visibleKeys.includes(k);
  const rm = (key: string) => (onRemoveKey ? () => onRemoveKey(key) : undefined);
  const browseOk = hasBrowseProducts(g);
  const timeOk = hasTimeRange(g);
  const hasBrowseSummary = USER_BEHAVIOR_BROWSE_SUMMARY_KEYS.some((k) => show(k));
  const hasVisitSummary = USER_BEHAVIOR_VISIT_SUMMARY_KEYS.some((k) => show(k));

  const clearBrowseSummary = () => {
    const patch: Partial<ConditionGroupMap['userBehavior']> = {};
    USER_BEHAVIOR_BROWSE_SUMMARY_KEYS.forEach((k) => {
      (patch as Record<string, undefined>)[k] = undefined;
    });
    onPatch(patch);
  };

  const clearVisitSummary = () => {
    const patch: Partial<ConditionGroupMap['userBehavior']> = {};
    USER_BEHAVIOR_VISIT_SUMMARY_KEYS.forEach((k) => {
      (patch as Record<string, undefined>)[k] = undefined;
    });
    onPatch(patch);
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Space wrap size={[16, 12]} style={{ width: '100%' }}>
        {show('timeRange')
          ? dualModeField('时间范围', g.timeRange, (timeRange) => {
              onPatch({ timeRange });
              if (!timeRange) clearVisitSummary();
            }, rm('timeRange'))
          : null}
        {show('browseProducts') ? (
          <ProductSelectField
            label="浏览商品详情"
            tip="按是否浏览过所选商品圈人；勾选后才可配下方「浏览商品详情汇总」"
            modalTitle="选择浏览商品"
            value={g.browseProducts}
            onChange={(browseProducts) => {
              onPatch({ browseProducts });
              if (!browseProducts?.length) clearBrowseSummary();
            }}
            onRemove={rm('browseProducts')}
          />
        ) : null}
        {show('cartProducts') ? (
          <ProductSelectField
            label="加购"
            tip="按加入购物车（不含再次购买）的所选商品圈人"
            modalTitle="选择加购商品"
            value={g.cartProducts}
            onChange={(cartProducts) => onPatch({ cartProducts })}
            onRemove={rm('cartProducts')}
          />
        ) : null}
        {show('aiAssistantKeywords') ? (
          <KeywordQueryField
            label="使用AI助手"
            value={g.aiAssistantKeywords}
            onChange={(aiAssistantKeywords) => onPatch({ aiAssistantKeywords })}
            onRemove={rm('aiAssistantKeywords')}
          />
        ) : null}
        {show('searchKeywords') ? (
          <KeywordQueryField
            label="搜索"
            value={g.searchKeywords}
            onChange={(searchKeywords) => onPatch({ searchKeywords })}
            onRemove={rm('searchKeywords')}
          />
        ) : null}
      </Space>

      {hasBrowseSummary || hasVisitSummary ? (
        <div style={{ width: '100%', paddingTop: 12, borderTop: '1px solid #f0f0f0' }}>
          {hasBrowseSummary ? (
            <div style={{ marginBottom: hasVisitSummary ? 16 : 0 }}>
              {sectionTitleWithTip(
                '浏览商品详情汇总',
                browseOk
                  ? '须先选择「浏览商品详情」后才可配置下列指标'
                  : '须先选择「浏览商品详情」后才可配置下列指标（当前未选浏览商品，指标不可用）',
              )}
              <Space wrap size={[16, 12]} style={{ width: '100%' }}>
                {show('totalBrowseDuration') ? (
                  <OpFields
                    label="总浏览时长"
                    value={browseOk ? g.totalBrowseDuration : undefined}
                    onChange={(totalBrowseDuration) =>
                      browseOk && onPatch({ totalBrowseDuration })
                    }
                    onRemove={rm('totalBrowseDuration')}
                  />
                ) : null}
                {show('browseCount') ? (
                  <OpFields
                    label="浏览次数"
                    value={browseOk ? g.browseCount : undefined}
                    onChange={(browseCount) => browseOk && onPatch({ browseCount })}
                    onRemove={rm('browseCount')}
                  />
                ) : null}
                {show('avgBrowseDuration') ? (
                  <OpFields
                    label="次均浏览时长"
                    value={browseOk ? g.avgBrowseDuration : undefined}
                    onChange={(avgBrowseDuration) =>
                      browseOk && onPatch({ avgBrowseDuration })
                    }
                    onRemove={rm('avgBrowseDuration')}
                  />
                ) : null}
                {show('maxBrowseDuration') ? (
                  <OpFields
                    label="单次最大浏览时长"
                    value={browseOk ? g.maxBrowseDuration : undefined}
                    onChange={(maxBrowseDuration) =>
                      browseOk && onPatch({ maxBrowseDuration })
                    }
                    onRemove={rm('maxBrowseDuration')}
                  />
                ) : null}
                {show('browseProductCount') ? (
                  <OpFields
                    label="浏览商品数量"
                    value={browseOk ? g.browseProductCount : undefined}
                    onChange={(browseProductCount) =>
                      browseOk && onPatch({ browseProductCount })
                    }
                    onRemove={rm('browseProductCount')}
                  />
                ) : null}
                {show('avgProductBrowseDuration') ? (
                  <OpFields
                    label="商品平均浏览时长"
                    value={browseOk ? g.avgProductBrowseDuration : undefined}
                    onChange={(avgProductBrowseDuration) =>
                      browseOk && onPatch({ avgProductBrowseDuration })
                    }
                    onRemove={rm('avgProductBrowseDuration')}
                  />
                ) : null}
                {show('maxScrollDistance') ? (
                  <OpFields
                    label="单次最大滑动距离"
                    value={browseOk ? g.maxScrollDistance : undefined}
                    onChange={(maxScrollDistance) =>
                      browseOk && onPatch({ maxScrollDistance })
                    }
                    onRemove={rm('maxScrollDistance')}
                  />
                ) : null}
              </Space>
            </div>
          ) : null}

          {hasVisitSummary ? (
            <div>
              {sectionTitleWithTip(
                '访问小程序汇总',
                timeOk
                  ? '访问次数按天计算，一天内访问多次只会记录一次，时间为首次访问时间。须先选择「时间范围」后才可配置下列指标'
                  : '访问次数按天计算，一天内访问多次只会记录一次，时间为首次访问时间。须先选择「时间范围」后才可配置下列指标（当前未选时间范围，指标不可用）',
              )}
              <Space wrap size={[16, 12]} style={{ width: '100%' }}>
                {show('totalVisitCount') ? (
                  <OpFields
                    label="总访问次数"
                    value={timeOk ? g.totalVisitCount : undefined}
                    onChange={(totalVisitCount) => timeOk && onPatch({ totalVisitCount })}
                    onRemove={rm('totalVisitCount')}
                  />
                ) : null}
                {show('totalStayDuration') ? (
                  <OpFields
                    label="总停留时长"
                    value={timeOk ? g.totalStayDuration : undefined}
                    onChange={(totalStayDuration) =>
                      timeOk && onPatch({ totalStayDuration })
                    }
                    onRemove={rm('totalStayDuration')}
                  />
                ) : null}
                {show('totalVisitPageCount') ? (
                  <OpFields
                    label="总访问页面数量"
                    value={timeOk ? g.totalVisitPageCount : undefined}
                    onChange={(totalVisitPageCount) =>
                      timeOk && onPatch({ totalVisitPageCount })
                    }
                    onRemove={rm('totalVisitPageCount')}
                  />
                ) : null}
              </Space>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
};

const DimPanel: React.FC<{
  dim: ActiveDimKey;
  value: TagRuleConditions;
  onChange: (next: TagRuleConditions) => void;
}> = ({ dim, value, onChange }) => {
  const groups = value[dim]?.groups?.length ? value[dim].groups : [emptyGroup(dim)];
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState(0);
  const [draftKeys, setDraftKeys] = useState<string[]>([]);

  const addGroup = () => {
    onChange({
      ...value,
      [dim]: { groups: [...groups, emptyGroup(dim)] },
    });
  };

  const removeGroup = (index: number) => {
    if (groups.length <= 1) return;
    const next = groups.filter((_, i) => i !== index);
    onChange({ ...value, [dim]: { groups: next } });
  };

  const openAddFilters = (index: number) => {
    const keys = getGroupKeys(groups[index] as Record<string, unknown>);
    setEditingIndex(index);
    setDraftKeys([...keys]);
    setModalOpen(true);
  };

  const confirmFilters = () => {
    onChange(patchGroupKeys(value, dim, editingIndex, draftKeys, true));
    setModalOpen(false);
  };

  const toggleDraftKey = (key: string) => {
    setDraftKeys((prev) => {
      if (prev.includes(key)) {
        let next = prev.filter((k) => k !== key);
        if (dim === 'userBehavior' && key === 'browseProducts') {
          next = next.filter((k) => !USER_BEHAVIOR_BROWSE_SUMMARY_KEYS.includes(k));
        }
        if (dim === 'userBehavior' && key === 'timeRange') {
          next = next.filter((k) => !USER_BEHAVIOR_VISIT_SUMMARY_KEYS.includes(k));
        }
        return next;
      }
      if (dim === 'userBehavior') {
        const g = groups[editingIndex] as ConditionGroupMap['userBehavior'];
        if (USER_BEHAVIOR_BROWSE_SUMMARY_KEYS.includes(key)) {
          const hasBrowse =
            prev.includes('browseProducts') || hasBrowseProducts(g);
          if (!hasBrowse) {
            message.warning('请先选择「浏览商品详情」，再配置浏览商品详情汇总');
            return prev;
          }
        }
        if (USER_BEHAVIOR_VISIT_SUMMARY_KEYS.includes(key)) {
          const hasTime = prev.includes('timeRange') || hasTimeRange(g);
          if (!hasTime) {
            message.warning('请先选择「时间范围」，再配置访问小程序汇总');
            return prev;
          }
        }
      }
      return [...prev, key];
    });
  };

  const catalog = DIM_FILTER_CATALOG[dim] || [];

  const removeFilterKey = (index: number, key: string) => {
    const g = groups[index] as Record<string, unknown>;
    const keys = getGroupKeys(g);
    let nextKeys = keys.filter((k) => k !== key);
    if (dim === 'userBehavior' && key === 'browseProducts') {
      nextKeys = nextKeys.filter((k) => !USER_BEHAVIOR_BROWSE_SUMMARY_KEYS.includes(k));
    }
    if (dim === 'userBehavior' && key === 'timeRange') {
      nextKeys = nextKeys.filter((k) => !USER_BEHAVIOR_VISIT_SUMMARY_KEYS.includes(k));
    }
    onChange(patchGroupKeys(value, dim, index, nextKeys, true));
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
      {groups.map((g, index) => {
        const keys = getGroupKeys(g as Record<string, unknown>);
        return (
          <React.Fragment key={`${dim}-${index}`}>
            {index > 0 ? (
              <div
                style={{
                  textAlign: 'center',
                  color: 'rgba(0,0,0,0.45)',
                  fontSize: 13,
                  userSelect: 'none',
                }}
              >
                或
              </div>
            ) : null}
            <Card
              size="small"
              title={`条件组 ${index + 1}`}
              style={{ width: '100%' }}
              styles={{ body: { width: '100%' } }}
              extra={
                groups.length > 1 ? (
                  <Button type="link" danger size="small" onClick={() => removeGroup(index)}>
                    删除本组
                  </Button>
                ) : null
              }
            >
              {keys.length ? (
                dim === 'member' ? (
                  <MemberFields
                    g={g as ConditionGroupMap['member']}
                    visibleKeys={keys}
                    onPatch={(p) => onChange(patchGroup(value, 'member', index, p))}
                    onRemoveKey={(key) => removeFilterKey(index, key)}
                  />
                ) : dim === 'order' ? (
                  <OrderFields
                    g={g as ConditionGroupMap['order']}
                    visibleKeys={keys}
                    onPatch={(p) => onChange(patchGroup(value, 'order', index, p))}
                    onRemoveKey={(key) => removeFilterKey(index, key)}
                  />
                ) : dim === 'userBehavior' ? (
                  <UserBehaviorFields
                    g={g as ConditionGroupMap['userBehavior']}
                    visibleKeys={keys}
                    onPatch={(p) => onChange(patchGroup(value, 'userBehavior', index, p))}
                    onRemoveKey={(key) => removeFilterKey(index, key)}
                  />
                ) : dim === 'campaign' ? (
                  <CampaignFields
                    g={g as ConditionGroupMap['campaign']}
                    visibleKeys={keys}
                    onPatch={(p) => onChange(patchGroup(value, 'campaign', index, p))}
                    onRemoveKey={(key) => removeFilterKey(index, key)}
                  />
                ) : dim === 'coupon' ? (
                  <CouponFields
                    g={g as ConditionGroupMap['coupon']}
                    visibleKeys={keys}
                    onPatch={(p) => onChange(patchGroup(value, 'coupon', index, p))}
                    onRemoveKey={(key) => removeFilterKey(index, key)}
                  />
                ) : (
                  <StoredValueFields
                    g={g as ConditionGroupMap['storedValue']}
                    visibleKeys={keys}
                    onPatch={(p) => onChange(patchGroup(value, 'storedValue', index, p))}
                    onRemoveKey={(key) => removeFilterKey(index, key)}
                  />
                )
              ) : (
                <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 8 }}>
                  尚未添加筛选条件
                </Typography.Text>
              )}
              <div
                role="button"
                tabIndex={0}
                style={{ ...addFilterBoxStyle, marginTop: keys.length ? 12 : 0 }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#1677ff';
                  e.currentTarget.style.color = '#1677ff';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = '#d9d9d9';
                  e.currentTarget.style.color = 'rgba(0,0,0,0.45)';
                }}
                onClick={() => openAddFilters(index)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') openAddFilters(index);
                }}
              >
                <PlusOutlined style={{ marginRight: 8 }} />
                添加筛选条件
              </div>
            </Card>
          </React.Fragment>
        );
      })}
      <Button type="dashed" block onClick={addGroup}>
        添加一组（组与组之间为「或」）
      </Button>
      <Modal
        title={`添加筛选条件 · ${DIM_LABELS[dim as ActiveDimKey] || dim}`}
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={confirmFilters}
        okText="确定"
        destroyOnHidden
        width={
          dim === 'order' || dim === 'campaign' || dim === 'storedValue' || dim === 'userBehavior'
            ? 640
            : 560
        }
      >
        <Typography.Paragraph type="secondary" style={{ marginBottom: 12 }}>
          点击标签切换选中/未选中，确定后写入条件组。
        </Typography.Paragraph>
        {dim === 'order' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {ORDER_FILTER_SECTIONS.map((section) => (
              <div key={section.key}>
                <div style={{ fontWeight: 600, marginBottom: 8 }}>{section.label}</div>
                {section.items.length ? (
                  <Space wrap size={[8, 8]} style={{ width: '100%' }}>
                    {section.items.map((item) => {
                      const checked = draftKeys.includes(item.key);
                      return (
                        <Tag.CheckableTag
                          key={item.key}
                          checked={checked}
                          onChange={() => toggleDraftKey(item.key)}
                          style={{
                            marginInlineEnd: 0,
                            padding: '4px 10px',
                            fontSize: 13,
                            border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                            background: checked ? undefined : '#fafafa',
                          }}
                        >
                          {item.label}
                        </Tag.CheckableTag>
                      );
                    })}
                  </Space>
                ) : (
                  <Typography.Text type="secondary" style={{ fontSize: 13 }}>
                    待配置（稍后下发）
                  </Typography.Text>
                )}
              </div>
            ))}
          </div>
        ) : dim === 'campaign' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Space wrap size={[8, 8]} style={{ width: '100%' }}>
              {CAMPAIGN_BASE_FILTERS.map((item) => {
                const checked = draftKeys.includes(item.key);
                return (
                  <Tag.CheckableTag
                    key={item.key}
                    checked={checked}
                    onChange={() => toggleDraftKey(item.key)}
                    style={{
                      marginInlineEnd: 0,
                      padding: '4px 10px',
                      fontSize: 13,
                      border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                      background: checked ? undefined : '#fafafa',
                    }}
                  >
                    {item.label}
                  </Tag.CheckableTag>
                );
              })}
            </Space>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>汇总</div>
              <Space wrap size={[8, 8]} style={{ width: '100%' }}>
                {CAMPAIGN_SUMMARY_FILTERS.map((item) => {
                  const checked = draftKeys.includes(item.key);
                  return (
                    <Tag.CheckableTag
                      key={item.key}
                      checked={checked}
                      onChange={() => toggleDraftKey(item.key)}
                      style={{
                        marginInlineEnd: 0,
                        padding: '4px 10px',
                        fontSize: 13,
                        border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                        background: checked ? undefined : '#fafafa',
                      }}
                    >
                      {item.label}
                    </Tag.CheckableTag>
                  );
                })}
              </Space>
            </div>
          </div>
        ) : dim === 'storedValue' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Space wrap size={[8, 8]} style={{ width: '100%' }}>
              {STORED_VALUE_BASE_FILTERS.map((item) => {
                const checked = draftKeys.includes(item.key);
                return (
                  <Tag.CheckableTag
                    key={item.key}
                    checked={checked}
                    onChange={() => toggleDraftKey(item.key)}
                    style={{
                      marginInlineEnd: 0,
                      padding: '4px 10px',
                      fontSize: 13,
                      border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                      background: checked ? undefined : '#fafafa',
                    }}
                  >
                    {item.label}
                  </Tag.CheckableTag>
                );
              })}
            </Space>
            <div>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>汇总</div>
              <Space wrap size={[8, 8]} style={{ width: '100%' }}>
                {STORED_VALUE_SUMMARY_FILTERS.map((item) => {
                  const checked = draftKeys.includes(item.key);
                  return (
                    <Tag.CheckableTag
                      key={item.key}
                      checked={checked}
                      onChange={() => toggleDraftKey(item.key)}
                      style={{
                        marginInlineEnd: 0,
                        padding: '4px 10px',
                        fontSize: 13,
                        border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                        background: checked ? undefined : '#fafafa',
                      }}
                    >
                      {item.label}
                    </Tag.CheckableTag>
                  );
                })}
              </Space>
            </div>
          </div>
        ) : dim === 'userBehavior' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <Space wrap size={[8, 8]} style={{ width: '100%' }}>
              {USER_BEHAVIOR_BASE_FILTERS.map((item) => {
                const checked = draftKeys.includes(item.key);
                return (
                  <Tag.CheckableTag
                    key={item.key}
                    checked={checked}
                    onChange={() => toggleDraftKey(item.key)}
                    style={{
                      marginInlineEnd: 0,
                      padding: '4px 10px',
                      fontSize: 13,
                      border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                      background: checked ? undefined : '#fafafa',
                    }}
                  >
                    {item.label}
                  </Tag.CheckableTag>
                );
              })}
            </Space>
            <div>
              {sectionTitleWithTip(
                '浏览商品详情汇总',
                '须先勾选「浏览商品详情」后才可配置下列指标',
                { marginBottom: 8, fontSize: 13 },
              )}
              <Space wrap size={[8, 8]} style={{ width: '100%' }}>
                {USER_BEHAVIOR_BROWSE_SUMMARY_FILTERS.map((item) => {
                  const checked = draftKeys.includes(item.key);
                  const enabled = draftKeys.includes('browseProducts');
                  return (
                    <Tag.CheckableTag
                      key={item.key}
                      checked={checked}
                      onChange={() => toggleDraftKey(item.key)}
                      style={{
                        marginInlineEnd: 0,
                        padding: '4px 10px',
                        fontSize: 13,
                        border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                        background: checked ? undefined : '#fafafa',
                        opacity: enabled ? 1 : 0.45,
                        cursor: enabled ? 'pointer' : 'not-allowed',
                      }}
                    >
                      {item.label}
                    </Tag.CheckableTag>
                  );
                })}
              </Space>
            </div>
            <div>
              {sectionTitleWithTip(
                '访问小程序汇总',
                '访问次数按天计算，一天内多次只记一次（首次访问时间）。须先勾选「时间范围」后才可配置下列指标',
                { marginBottom: 8, fontSize: 13 },
              )}
              <Space wrap size={[8, 8]} style={{ width: '100%' }}>
                {USER_BEHAVIOR_VISIT_SUMMARY_FILTERS.map((item) => {
                  const checked = draftKeys.includes(item.key);
                  const enabled = draftKeys.includes('timeRange');
                  return (
                    <Tag.CheckableTag
                      key={item.key}
                      checked={checked}
                      onChange={() => toggleDraftKey(item.key)}
                      style={{
                        marginInlineEnd: 0,
                        padding: '4px 10px',
                        fontSize: 13,
                        border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                        background: checked ? undefined : '#fafafa',
                        opacity: enabled ? 1 : 0.45,
                        cursor: enabled ? 'pointer' : 'not-allowed',
                      }}
                    >
                      {item.label}
                    </Tag.CheckableTag>
                  );
                })}
              </Space>
            </div>
          </div>
        ) : (
          <Space wrap size={[8, 8]} style={{ width: '100%' }}>
            {catalog.map((item) => {
              const checked = draftKeys.includes(item.key);
              return (
                <Tag.CheckableTag
                  key={item.key}
                  checked={checked}
                  onChange={() => toggleDraftKey(item.key)}
                  style={{
                    marginInlineEnd: 0,
                    padding: '4px 10px',
                    fontSize: 13,
                    border: checked ? '1px solid #1677ff' : '1px solid #d9d9d9',
                    background: checked ? undefined : '#fafafa',
                  }}
                >
                  {item.label}
                </Tag.CheckableTag>
              );
            })}
          </Space>
        )}
      </Modal>
    </div>
  );
};


const TagRuleConditionsEditor: React.FC<Props> = ({ value, onChange }) => {
  const v = value || emptyTagRuleConditions();
  const [activeKey, setActiveKey] = useState<ActiveDimKey>('userBehavior');
  const dimLogic: DimLogic = v.dimLogic === 'OR' ? 'OR' : 'AND';

  return (
    <div style={{ width: '100%', display: 'block' }}>
      <style>{`
        .tag-rule-dim-tabs {
          width: 100% !important;
          display: block !important;
        }
        .tag-rule-dim-tabs .ant-tabs-nav {
          width: 100% !important;
        }
        .tag-rule-dim-tabs .ant-tabs-nav-wrap {
          flex: 1 1 auto !important;
        }
        .tag-rule-dim-tabs .ant-tabs-content-holder,
        .tag-rule-dim-tabs .ant-tabs-content,
        .tag-rule-dim-tabs .ant-tabs-tabpane {
          width: 100% !important;
          max-width: 100% !important;
          height: auto !important;
          overflow: visible !important;
        }
        .tag-rule-dim-pane {
          width: 100% !important;
          box-sizing: border-box;
          height: auto !important;
          overflow: visible !important;
        }
        .tag-rule-dim-logic.ant-radio-group .ant-radio-button-wrapper {
          transition: none !important;
        }
        .tag-rule-dim-logic.ant-radio-group .ant-radio-button-wrapper::before {
          transition: none !important;
          display: none !important;
        }
        .ant-pro-steps-form .ant-form,
        .ant-pro-steps-form-container {
          max-width: 100% !important;
          width: 100% !important;
        }
      `}</style>
      <Tabs
        className="tag-rule-dim-tabs"
        size="small"
        activeKey={activeKey}
        onChange={(key) => setActiveKey(key as ActiveDimKey)}
        destroyInactiveTabPane={false}
        style={{ width: '100%' }}
        tabBarExtraContent={
          <Space size={8} align="center">
            <Typography.Text type="secondary" style={{ fontSize: 13 }}>
              维度之间
            </Typography.Text>
            <Radio.Group
              className="tag-rule-dim-logic"
              optionType="button"
              buttonStyle="solid"
              size="small"
              value={dimLogic}
              onChange={(e) =>
                onChange({ ...v, dimLogic: e.target.value as DimLogic })
              }
              options={[
                { label: '且', value: 'AND' },
                { label: '或', value: 'OR' },
              ]}
            />
            <Tooltip
              title={
                <div style={{ maxWidth: 280 }}>
                  控制多个维度 Tab 之间的组合关系：选「且」表示需同时满足各维度条件；选「或」表示满足任一维度即可。组内字段仍为「且」，条件组与条件组之间仍为「或」。
                </div>
              }
              placement="bottomRight"
            >
              <QuestionCircleOutlined
                style={{ color: 'rgba(0,0,0,0.45)', fontSize: 14, cursor: 'help' }}
              />
            </Tooltip>
          </Space>
        }
        items={DIM_KEYS.map((dim) => ({
          key: dim,
          label: DIM_LABELS[dim],
          children: (
            <div className="tag-rule-dim-pane" style={{ width: '100%', boxSizing: 'border-box' }}>
              <DimPanel dim={dim} value={v} onChange={onChange} />
            </div>
          ),
        }))}
      />
    </div>
  );
};

export default TagRuleConditionsEditor;
