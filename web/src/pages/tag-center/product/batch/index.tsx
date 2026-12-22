/**
 * 商品标签 · 按规则打标 —— 整页两步流程（与「新建规则标签」同构）
 *
 * 第一步「打标规则」：直接复用新建会员标签第二步的条件组编辑器，维度只开放
 *   「用户行为」「订单」「商品」；规则只用于本次筛选，不保存为商品打标规则。
 * 第二步「筛选结果与打标」：展示规则命中的商品（可搜索 / 可勾选 / 默认全选），
 *   复用打标弹窗的标签面板（搜索 + 分类 + 标签），选「追加」或「覆盖」后一次写入。
 */
import { PageContainer, StepsForm } from '@ant-design/pro-components';
import { history, request, useModel } from '@umijs/max';
import { Alert, Button, Empty, Input, Radio, Space, Table, Tag, Typography, message } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import React, { useEffect, useMemo, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import {
  TagChips,
  TagLibraryDrawer,
  TagPickerPanel,
  listTagPreview,
  parseFlatTags,
  tagKey,
  useTagCatalog,
  type TagItem,
} from '@/components/Tagging';
import { MARKETING_CENTERS } from '@/utils/centers';
import { DEMO_PRODUCT_IDS } from '@/utils/demoIds';
import {
  ensureSeedTagLog,
  getStoredEntityTags,
  saveEntityTags,
} from '@/utils/entityTagStore';
import { centerAllowed } from '@/utils/resourceAccess';
import { pageHeader } from '@/utils/pageHeader';
import {
  emptyTagRuleConditions,
  filterSlotFilled,
  hasAnyDimCondition,
  type TagRuleConditions,
  type TagRuleFilterSlot,
} from '@/utils/tagRuleTypes';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import TagRuleConditionsEditor from '../../components/TagRuleConditionsEditor';
import {
  PRODUCT_BEHAVIOR_FILTERS,
  PRODUCT_ORDER_FILTERS,
  labelOfFilter,
} from '../../components/tagRuleFilterCatalog';

type ProductItem = {
  id: string;
  name: string;
  center: string;
  status: string;
  category: string;
  supplier: string;
  classify?: string;
  price?: string;
  stockInAt?: string;
  tagValues: string;
  centers?: string[];
  specs?: { id: string; name: string; code?: string; status?: string; stockInAt?: string }[];
};

/** 商品批量打标只开放这三个维度（商品组已从订单维独立成「商品基本信息」） */
const BATCH_RULE_DIMS = ['userBehavior', 'order', 'orderProduct'] as const;

/** 维度展示名：商品行为 / 商品订单 / 商品基本信息 */
const BATCH_DIM_LABELS = {
  userBehavior: '商品行为',
  order: '商品订单',
  orderProduct: '商品基本信息',
} as const;

/** 每个维度只保留一个组合条件 */
const BATCH_DIM_FILTER_OPTIONS = {
  userBehavior: PRODUCT_BEHAVIOR_FILTERS,
  order: PRODUCT_ORDER_FILTERS,
};

/** 能把规则落到「具体商品」的筛选项；其余（时间/金额/次数等）不缩小商品范围 */
const PRODUCT_SCOPE_KEYS = [
  'browseBundle',
  'orderCountBundle',
  'browseProducts',
  'repeatBrowseSameProduct',
  'cartProducts',
  'productName',
  'productNameKeyword',
  'productId',
  'productCategory',
  'productClassify',
  'supplierId',
  'productTags',
];

const seedTagValuesByIndex = (i: number): string =>
  i % 3 === 0 ? '热销爆款,亲子家庭' : '--';

const indexOfProductId = (id: string) => {
  const idx = DEMO_PRODUCT_IDS.indexOf(id);
  return idx >= 0 ? idx : 0;
};

const centerOf = (row: ProductItem) =>
  row.center ||
  row.centers?.[0] ||
  MARKETING_CENTERS[indexOfProductId(row.id) % MARKETING_CENTERS.length];

/** 级联多选值 → 扁平字符串（保留每一级，便于父子名都能匹配） */
const asStrings = (v: unknown): string[] => {
  if (Array.isArray(v)) {
    return v
      .flatMap((x) => (Array.isArray(x) ? x.map(String) : [String(x)]))
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return v == null || v === '' ? [] : [String(v)];
};

/** 行为商品（浏览/加购）的存储结构 */
const asProductRefs = (v: unknown): { id: string; name: string }[] =>
  Array.isArray(v)
    ? (v as any[])
        .filter((x) => x && typeof x === 'object')
        .map((x) => ({ id: String(x.id || ''), name: String(x.name || '') }))
    : [];

/** 双向包含：订单维的商品树是示例数据，与实际商品名不完全一致 */
const looseHit = (token: string, target?: string) => {
  const t = String(token || '').trim();
  const s = String(target || '').trim();
  if (!t || !s) return false;
  return s.includes(t) || t.includes(s);
};

const ProductBatchTagPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const username = String(initialState?.currentUser?.username || 'demo');
  const { getCatalog } = useTagCatalog();
  const catalog = getCatalog('product');
  const { centers: allowedCenters } = useAllowedCenters();

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [conditions, setConditions] = useState<TagRuleConditions>(emptyTagRuleConditions());
  const groupPlatformOptions = useMemo(
    () => allowedCenters.map((center) => ({ label: center, value: center })),
    [allowedCenters],
  );
  const [keyword, setKeyword] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);
  const [mode, setMode] = useState<'append' | 'replace'>('append');
  const [pickedTags, setPickedTags] = useState<TagItem[]>([]);
  /** 「管理标签库」抽屉（选标签前可先维护标签库） */
  const [libraryOpen, setLibraryOpen] = useState(false);
  /** 标签库增删改后刷新占用数 / 已选标签 */
  const [usageTick, setUsageTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    request<{ data: ProductItem[] }>('/api/customer-asset/products', {
      params: { current: 1, pageSize: 300 },
    })
      .then((res) => {
        if (!alive) return;
        // 仅保留当前用户有平台权限的商品
        setProducts((res.data || []).filter((x) => centerAllowed(centerOf(x), allowedCenters)));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [allowedCenters]);

  const resolveFlat = (raw: string): TagItem[] =>
    parseFlatTags(raw, '销售策略').map((t) => {
      const found = catalog.find((g) => g.tags.includes(t.tag));
      return { group: found?.group || t.group, tag: t.tag };
    });

  const seedTagsByIndex = (i: number): TagItem[] => resolveFlat(seedTagValuesByIndex(i));

  const getTags = (row: ProductItem): TagItem[] => {
    const stored = getStoredEntityTags('product', row.id);
    if (stored) return stored;
    const seed =
      row.tagValues && row.tagValues !== '--' ? resolveFlat(row.tagValues) : seedTagsByIndex(indexOfProductId(row.id));
    return ensureSeedTagLog('product', row.id, seed, 'demo', '2026-07-12 10:00:00');
  };

  /** 只读标签（不落库）：标签库占用统计用，避免给几百个商品写 seed 日志 */
  const peekTags = (row: ProductItem): TagItem[] => {
    const stored = getStoredEntityTags('product', row.id);
    if (stored) return stored;
    return row.tagValues && row.tagValues !== '--'
      ? resolveFlat(row.tagValues)
      : seedTagsByIndex(indexOfProductId(row.id));
  };

  /** 标签 → 被多少商品使用（抽屉打开时才统计） */
  const tagUsageMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!libraryOpen) return map;
    products.forEach((row) => {
      const seen = new Set<string>();
      peekTags(row).forEach((t) => {
        const k = tagKey(t);
        if (seen.has(k)) return;
        seen.add(k);
        map.set(k, (map.get(k) || 0) + 1);
      });
    });
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [libraryOpen, products, catalog, usageTick]);

  const countUsage = (item: TagItem) => tagUsageMap.get(tagKey(item)) || 0;

  /** 标签库改名：同步商品上已打的标签 + 已选标签 */
  const handleLibraryRename = (from: TagItem, to: TagItem) => {
    const fromKey = tagKey(from);
    products.forEach((row) => {
      if (!peekTags(row).some((t) => tagKey(t) === fromKey)) return;
      const before = getTags(row);
      const after = before.map((t) => (tagKey(t) === fromKey ? { ...to } : t));
      saveEntityTags('product', row.id, before, after, username);
    });
    setPickedTags((prev) =>
      prev.some((t) => tagKey(t) === fromKey)
        ? prev.map((t) => (tagKey(t) === fromKey ? { ...to } : t))
        : prev,
    );
    setUsageTick((n) => n + 1);
  };

  /** 标签库删除：从商品 + 已选标签里撕掉 */
  const handleLibraryDelete = (item: TagItem) => {
    const key = tagKey(item);
    products.forEach((row) => {
      if (!peekTags(row).some((t) => tagKey(t) === key)) return;
      const before = getTags(row);
      const after = before.filter((t) => tagKey(t) !== key);
      saveEntityTags('product', row.id, before, after, username);
    });
    setPickedTags((prev) => (prev.some((t) => tagKey(t) === key) ? prev.filter((t) => tagKey(t) !== key) : prev));
    setUsageTick((n) => n + 1);
  };

  /** 单个筛选项 → 商品判定；无法落到商品上的条件返回 null（不缩小范围） */
  const slotPredicate = (
    slot: TagRuleFilterSlot,
  ): ((row: ProductItem) => boolean) | null => {
    const key = String(slot.fieldKey || '');
    const val = slot.values?.[key];
    if (!key || !PRODUCT_SCOPE_KEYS.includes(key)) return null;

    if (key === 'browseBundle' || key === 'orderCountBundle') {
      // 组合条件里未选商品 = 不限商品，不缩小范围
      const refs = asProductRefs((val as { products?: unknown } | undefined)?.products);
      if (!refs.length) return null;
      return (row) =>
        refs.some((r) => (r.id && r.id === row.id) || looseHit(r.name, row.name));
    }
    if (key === 'browseProducts' || key === 'cartProducts') {
      const refs = asProductRefs(val);
      if (!refs.length) return null;
      return (row) =>
        refs.some((r) => (r.id && r.id === row.id) || looseHit(r.name, row.name));
    }
    if (key === 'repeatBrowseSameProduct') {
      // 重复浏览未选商品 = 不限商品，不缩小范围
      const refs = asProductRefs((val as { products?: unknown } | undefined)?.products);
      if (!refs.length) return null;
      return (row) =>
        refs.some((r) => (r.id && r.id === row.id) || looseHit(r.name, row.name));
    }
    if (key === 'productName') {
      const names = asStrings(val);
      if (!names.length) return null;
      return (row) => names.some((n) => looseHit(n, row.name));
    }
    if (key === 'productNameKeyword') {
      const kw = String(val || '').trim().toLowerCase();
      if (!kw) return null;
      return (row) => String(row.name || '').toLowerCase().includes(kw);
    }
    if (key === 'productId') {
      const ids = asStrings(val);
      if (!ids.length) return null;
      return (row) =>
        ids.some(
          (id) =>
            id === row.id ||
            (row.specs || []).some((s) => String(s.id) === id) ||
            looseHit(id, row.id),
        );
    }
    if (key === 'productCategory') {
      const cats = asStrings(val);
      if (!cats.length) return null;
      return (row) => cats.includes(String(row.category || ''));
    }
    if (key === 'productClassify') {
      const cls = asStrings(val);
      if (!cls.length) return null;
      return (row) => cls.some((c) => looseHit(c, row.classify));
    }
    if (key === 'supplierId') {
      const list = asStrings(val);
      if (!list.length) return null;
      return (row) => list.some((s) => looseHit(s, row.supplier));
    }
    if (key === 'productTags') {
      const list = asStrings(val);
      if (!list.length) return null;
      return (row) => {
        const names = getTags(row).map((t) => t.tag);
        return list.some((t) => names.includes(t));
      };
    }
    return null;
  };

  /** 条件组固定按「或」合并；每组内先限平台，再按组内条件关系判商品 */
  const scopePredicate = useMemo(() => {
    const groups = (conditions.ruleGroups || [])
      .map((g) => {
        const filledSlots = (g.filters || []).filter(filterSlotFilled);
        // 尚未配置筛选项的空组不参与匹配；配置过非商品维条件时仍按所选平台收敛。
        if (!filledSlots.length) return null;
        const predicates = filledSlots
          .map((f) => slotPredicate(f))
          .filter(Boolean) as ((row: ProductItem) => boolean)[];
        // 未设置过的平台默认使用首个可用平台；平台为空时本组不命中，不能退化为不限平台。
        const selectedCenters = Array.isArray(g.centers)
          ? g.centers
          : allowedCenters[0]
            ? [allowedCenters[0]]
            : [];
        return (row: ProductItem) => {
          if (!selectedCenters.length || !selectedCenters.includes(centerOf(row))) return false;
          if (!predicates.length) return true;
          return g.conditionLogic === 'OR'
            ? predicates.some((p) => p(row))
            : predicates.every((p) => p(row));
        };
      })
      .filter(Boolean) as ((row: ProductItem) => boolean)[];

    if (!groups.length) return null;
    return (row: ProductItem) => groups.some((predicate) => predicate(row));
  }, [conditions, catalog, allowedCenters]);

  const matched = useMemo(
    () => (scopePredicate ? products.filter((row) => scopePredicate(row)) : products),
    [products, scopePredicate],
  );

  /** 命中商品的 ID 签名：避免 getTags 等函数身份变化导致反复重置勾选 */
  const matchedKey = useMemo(() => matched.map((r) => r.id).join(','), [matched]);

  useEffect(() => {
    setSelectedKeys(matchedKey ? matchedKey.split(',') : []);
  }, [matchedKey]);

  const searchedRows = useMemo(() => {
    const k = keyword.trim().toLowerCase();
    if (!k) return matched;
    return matched.filter(
      (r) =>
        String(r.name || '').toLowerCase().includes(k) ||
        String(r.id || '').toLowerCase().includes(k),
    );
  }, [matched, keyword]);

  const selectedRows = useMemo(
    () => matched.filter((r) => selectedKeys.includes(r.id)),
    [matched, selectedKeys],
  );

  /** 规则里用到的筛选项（用于提示「本次规则涉及哪些条件」） */
  const ruleChips = useMemo(() => {
    const chips: string[] = [];
    (conditions.ruleGroups || []).forEach((g, gi) => {
      const groupCenters = Array.isArray(g.centers)
        ? g.centers
        : allowedCenters[0]
          ? [allowedCenters[0]]
          : [];
      chips.push(`条件组${gi + 1}·平台=${groupCenters.join(' / ') || '未选'}`);
      (g.filters || []).forEach((f) => {
        const key = String(f.fieldKey || '');
        if (!key) return;
        const values = f.values?.[key];
        const empty =
          values == null ||
          (Array.isArray(values) && !values.length) ||
          (typeof values === 'string' && !values.trim());
        if (empty) return;
        const scope = PRODUCT_SCOPE_KEYS.includes(key) ? '商品范围' : '非商品条件';
        chips.push(`条件组${gi + 1}·${labelOfFilter(f.dim || 'userBehavior', key)}（${scope}）`);
      });
    });
    return chips;
  }, [conditions, allowedCenters]);

  const columns: ColumnsType<ProductItem> = [
    { title: '商品ID', dataIndex: 'id', width: 140, ellipsis: true },
    { title: '商品名称', dataIndex: 'name', width: 200, ellipsis: true },
    {
      title: '平台',
      key: 'center',
      width: 110,
      ellipsis: true,
      render: (_: unknown, row) => centerOf(row) || '-',
    },
    { title: '类别', dataIndex: 'category', width: 90, ellipsis: true },
    {
      title: '价格',
      dataIndex: 'price',
      width: 90,
      align: 'right',
      render: (v: string) => (v ? `¥${v}` : '-'),
    },
    {
      title: '当前标签',
      key: 'tags',
      width: 180,
      render: (_: unknown, row) => (
        <TagChips
          tags={listTagPreview('product', row.id, getTags(row), 2)}
          catalog={catalog}
          maxVisible={2}
          hideMore
          emptyText="未打标"
        />
      ),
    },
  ];

  /** 写入选中商品：append 去重合并 / replace 直接替换 */
  const applyTags = () => {
    if (!selectedRows.length) {
      message.warning('请至少勾选一个商品');
      return false;
    }
    if (!pickedTags.length) {
      message.warning('请选择要打的标签');
      return false;
    }
    selectedRows.forEach((row) => {
      const before = getTags(row);
      const merged =
        mode === 'append'
          ? (() => {
              const map = new Map<string, TagItem>();
              before.forEach((t) => map.set(tagKey(t), t));
              pickedTags.forEach((t) => map.set(tagKey(t), t));
              return Array.from(map.values());
            })()
          : pickedTags;
      saveEntityTags('product', row.id, before, merged, username);
    });
    message.success(
      `已为 ${selectedRows.length} 个商品${mode === 'append' ? '追加' : '覆盖'}标签（演示）`,
    );
    history.push('/tag-center/product');
    return true;
  };

  const goList = () => history.push('/tag-center/product');

  return (
    <PageContainer
      {...pageHeader({
        title: (
          <PageLogicTitle
            title="按规则打标"
            moduleId="tag-product"
            tip="两步：先按商品行为 / 商品订单 / 商品基本信息设置打标规则，再对命中的商品统一打标；规则只用于本次筛选，不保存。"
          />
        ),
        backTo: '/tag-center/product',
        crumbs: [
          { title: '数据打标', path: '/tag-center/list' },
          { title: '商品标签', path: '/tag-center/product' },
          { title: '按规则打标' },
        ],
      })}
    >
      <StepsForm
        onFinish={async () => true}
        containerStyle={{ width: '100%', maxWidth: '100%' }}
        stepsFormRender={(dom, submitter) => (
          <div style={{ width: '100%' }}>
            {dom}
            <div
              style={{
                marginTop: 24,
                width: '100%',
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              {submitter}
            </div>
          </div>
        )}
        submitter={{
          render: (props) => {
            const { step, onPre, onSubmit } = props;
            if (step === 0) {
              return (
                <Space>
                  <Button type="primary" onClick={() => onSubmit?.()}>
                    下一步
                  </Button>
                  <Button onClick={goList}>取消</Button>
                </Space>
              );
            }
            return (
              <Space>
                <Button onClick={() => onPre?.()}>上一步</Button>
                <Button type="primary" onClick={() => onSubmit?.()}>
                  为 {selectedRows.length} 个商品打标
                </Button>
                <Button onClick={goList}>取消</Button>
              </Space>
            );
          },
        }}
      >
        <StepsForm.StepForm
          name="rule"
          title="打标规则"
          stepProps={{ description: '商品行为 / 商品订单 / 商品基本信息' }}
          style={{ width: '100%', maxWidth: '100%' }}
          onFinish={async () => {
            if (!allowedCenters.length) {
              message.warning('当前角色未配置可用平台');
              return false;
            }
            const groupsWithCenters = (conditions.ruleGroups || []).map((group) => ({
              ...group,
              centers:
                group.centers === undefined
                  ? [allowedCenters[0]]
                  : group.centers,
            }));
            if (groupsWithCenters.some((group) => !group.centers?.length)) {
              message.warning('请为每个条件组至少选择一个平台');
              return false;
            }
            if (!hasAnyDimCondition(conditions)) {
              message.warning('请至少添加一个筛选条件');
              return false;
            }
            setConditions({
              ...conditions,
              ruleGroups: groupsWithCenters,
              groupLogic: 'OR',
              dimLogic: 'OR',
            });
            return true;
          }}
        >
          <div style={{ width: '100%' }}>
            <TagRuleConditionsEditor
              value={conditions}
              onChange={setConditions}
              dims={[...BATCH_RULE_DIMS]}
              dimLabels={BATCH_DIM_LABELS}
              dimFilterOptions={BATCH_DIM_FILTER_OPTIONS}
              mergeProductGroup={false}
              groupPlatformOptions={groupPlatformOptions}
              platformSelectionRequired
              forceGroupLogicOr
            />
          </div>
        </StepsForm.StepForm>

        <StepsForm.StepForm
          name="result"
          title="筛选结果与打标"
          stepProps={{ description: '勾选商品 + 选标签' }}
          style={{ width: '100%', maxWidth: '100%' }}
          onFinish={async () => applyTags()}
        >
          <div style={{ width: '100%' }}>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message={`按规则命中 ${matched.length} 个商品，已勾选 ${selectedRows.length} 个`}
              description="默认勾选全部命中商品，可取消；打标结果会写回列表「标签」列。"
            />

            <Space size={[8, 8]} wrap style={{ marginBottom: 12 }}>
              <Input.Search
                allowClear
                placeholder="搜索商品名称 / 商品ID"
                style={{ width: 260 }}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
              <Button size="small" onClick={() => setSelectedKeys(matched.map((r) => r.id))}>
                全选命中
              </Button>
              <Button size="small" onClick={() => setSelectedKeys([])}>
                清空勾选
              </Button>
              {ruleChips.length
                ? ruleChips.map((c) => (
                    <Tag key={c} color="blue">
                      {c}
                    </Tag>
                  ))
                : null}
            </Space>

            <Table<ProductItem>
              size="small"
              rowKey="id"
              loading={loading}
              columns={columns}
              dataSource={searchedRows}
              pagination={{ pageSize: 10, showSizeChanger: false }}
              scroll={{ x: 900 }}
              rowSelection={{
                selectedRowKeys: selectedKeys,
                onChange: (keys) => setSelectedKeys(keys),
                preserveSelectedRowKeys: true,
              }}
              locale={{
                emptyText: <Empty description="没有命中商品，请返回上一步放宽规则" />,
              }}
            />

            <div style={{ marginTop: 16 }}>
              <div
                style={{
                  marginBottom: 8,
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <Typography.Text strong>打标方式</Typography.Text>
                <Radio.Group
                  value={mode}
                  onChange={(e) => setMode(e.target.value)}
                  options={[
                    { label: '追加（保留原有标签）', value: 'append' },
                    { label: '覆盖（以所选标签替换）', value: 'replace' },
                  ]}
                />
                <span
                  style={{
                    marginLeft: 'auto',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    不确定该打什么标签？可先维护标签库
                  </Typography.Text>
                  <Button
                    type="link"
                    size="small"
                    style={{ padding: 0 }}
                    onClick={() => setLibraryOpen(true)}
                  >
                    管理标签库
                  </Button>
                </span>
              </div>
              <TagPickerPanel
                catalog={catalog}
                value={pickedTags}
                onChange={setPickedTags}
                maxHeight={260}
                searchPlaceholder="搜索分类 / 标签"
                emptyHint="点下方色块选择要打的标签"
              />
            </div>
          </div>
        </StepsForm.StepForm>
      </StepsForm>

      <TagLibraryDrawer
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        kind="product"
        title="管理标签库 · 商品标签"
        countUsage={countUsage}
        onRenameApply={handleLibraryRename}
        onDeleteApply={handleLibraryDelete}
      />
    </PageContainer>
  );
};

export default ProductBatchTagPage;
