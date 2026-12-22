import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import { history, request, useModel } from '@umijs/max';
import { Button, Cascader } from 'antd';
import React, { useMemo, useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import {
  TagChips,
  TagLibraryDrawer,
  TagPickerModal,
  listAllTags,
  parseFlatTags,
  remapTagInOverrides,
  removeTagFromOverrides,
  tagKey,
  useTagCatalog,
  type TagItem,
} from '@/components/Tagging';
import { MARKETING_CENTERS } from '@/utils/centers';
import { DEMO_PRODUCT_IDS } from '@/utils/demoIds';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import {
  ensureSeedTagLog,
  getStoredEntityTags,
  saveEntityTags,
} from '@/utils/entityTagStore';
import { centerAllowed } from '@/utils/resourceAccess';
import { useAllowedCenters } from '@/utils/useAllowedCenters';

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

const PRODUCT_CATEGORIES = ['酒店类', '景区类', '电商类', '线路类', '露营类'];
const PRODUCT_SUPPLIERS = [
  '安诚财产保险股份有限公司',
  '重庆市巴渝民宿集团有限公司武隆分公司',
  '北大荒集团黑龙江洪河农场有限公司',
  '国企优品重庆东站店',
  '京东',
  '天猫',
  '高德',
];

const seedTagValuesByIndex = (i: number): string =>
  i % 3 === 0 ? '热销爆款,亲子家庭' : '--';

const indexOfProductId = (id: string) => {
  const idx = DEMO_PRODUCT_IDS.indexOf(id);
  return idx >= 0 ? idx : 0;
};

const ProductTaggingPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const username = String(initialState?.currentUser?.username || 'demo');
  const { getCatalog } = useTagCatalog();
  const catalog = getCatalog('product');
  const { centers: allowedCenters } = useAllowedCenters();
  const actionRef = useRef<ActionType | null>(null);
  const [pageInfo, setPageInfo] = useState({ current: 1, pageSize: 10 });
  const [tagOverrides, setTagOverrides] = useState<Record<string, TagItem[]>>({});
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerRows, setPickerRows] = useState<ProductItem[]>([]);
  const [pickerValue, setPickerValue] = useState<TagItem[]>([]);
  const [pickerMode, setPickerMode] = useState<'replace' | 'append'>('replace');
  const [nameOptions, setNameOptions] = useState<{ label: string; value: string }[]>([]);
  const [idOptions, setIdOptions] = useState<{ label: string; value: string }[]>([]);

  const tagCascader = useMemo(
    () =>
      catalog.map((g) => ({
        label: g.group,
        value: g.group,
        children: g.tags.map((t) => ({ label: t, value: t })),
      })),
    [catalog],
  );

  const resolveFlat = (raw: string): TagItem[] =>
    parseFlatTags(raw, '销售策略').map((t) => {
      const found = catalog.find((g) => g.tags.includes(t.tag));
      return { group: found?.group || t.group, tag: t.tag };
    });

  const seedTagsByIndex = (i: number): TagItem[] => resolveFlat(seedTagValuesByIndex(i));

  const getTags = (row: ProductItem): TagItem[] => {
    const stored = getStoredEntityTags('product', row.id);
    if (stored) return stored;
    if (tagOverrides[row.id]) return tagOverrides[row.id];
    const seed =
      row.tagValues && row.tagValues !== '--'
        ? resolveFlat(row.tagValues)
        : seedTagsByIndex(indexOfProductId(row.id));
    return ensureSeedTagLog('product', row.id, seed, 'demo', '2026-07-12 10:00:00');
  };

  /**
   * 列表「标签」列：完整标签（最近打标在前，预置标签补齐）。
   * 可视 2 个，其余由 TagChips 汇总成「+N」（仅计数，不提供悬停/点击）。
   * 打标弹窗仍只操作自定义标签。
   */
  const getAllTags = (row: ProductItem): TagItem[] =>
    listAllTags('product', row.id, getTags(row));

  const countUsage = (item: TagItem) => {
    const key = tagKey(item);
    let n = 0;
    DEMO_PRODUCT_IDS.forEach((id, i) => {
      const tags = tagOverrides[id] || seedTagsByIndex(i);
      if (tags.some((t) => tagKey(t) === key)) n += 1;
    });
    return n;
  };

  const openTagPicker = (rows: ProductItem[], mode: 'replace' | 'append') => {
    if (!rows.length) return;
    setPickerRows(rows);
    setPickerMode(mode);
    setPickerValue(mode === 'replace' ? getTags(rows[0]) : []);
    setPickerOpen(true);
  };

  /** 统一落库：单条/选中批量/按规则批量共用（append 合并不去原有标签） */
  const applyTagsToRows = (
    rows: ProductItem[],
    tags: TagItem[],
    mode: 'replace' | 'append',
  ) => {
    if (!rows.length) return;
    setTagOverrides((prev) => {
      const copy = { ...prev };
      rows.forEach((row) => {
        const before = getTags(row);
        const merged =
          mode === 'append'
            ? (() => {
                const map = new Map<string, TagItem>();
                before.forEach((t) => map.set(tagKey(t), t));
                tags.forEach((t) => map.set(tagKey(t), t));
                return Array.from(map.values());
              })()
            : tags;
        copy[row.id] = saveEntityTags('product', row.id, before, merged, username);
      });
      return copy;
    });
    actionRef.current?.reload();
  };

  const columns: ProColumns<ProductItem>[] = [
    // —— 筛选（名称、类别、供应商、标签、ID、入库日期、商品状态、平台）——
    {
      title: '商品名称',
      dataIndex: 'nameSearch',
      hideInTable: true,
      valueType: 'select',
      fieldProps: {
        mode: 'multiple',
        showSearch: true,
        optionFilterProp: 'label',
        options: nameOptions,
        maxTagCount: 'responsive',
        placeholder: '请选择',
      },
      order: 9,
    },
    {
      title: '商品类别',
      dataIndex: 'categorySearch',
      hideInTable: true,
      valueType: 'select',
      fieldProps: {
        mode: 'multiple',
        options: PRODUCT_CATEGORIES.map((v) => ({ label: v, value: v })),
        maxTagCount: 'responsive',
        placeholder: '请选择',
      },
      order: 8,
    },
    {
      title: '供应商',
      dataIndex: 'supplierSearch',
      hideInTable: true,
      valueType: 'select',
      fieldProps: {
        mode: 'multiple',
        showSearch: true,
        optionFilterProp: 'label',
        options: PRODUCT_SUPPLIERS.map((v) => ({ label: v, value: v })),
        maxTagCount: 'responsive',
        placeholder: '请选择',
      },
      order: 7,
    },
    {
      title: '商品标签',
      dataIndex: 'tagPaths',
      hideInTable: true,
      renderFormItem: () => (
        <Cascader
          options={tagCascader}
          multiple
          showSearch
          allowClear
          expandTrigger="hover"
          maxTagCount="responsive"
          showCheckedStrategy={Cascader.SHOW_CHILD}
          placeholder="分类 / 标签"
        />
      ),
      order: 6,
    },
    {
      title: '商品ID',
      dataIndex: 'idSearch',
      hideInTable: true,
      valueType: 'select',
      fieldProps: {
        mode: 'multiple',
        showSearch: true,
        optionFilterProp: 'label',
        options: idOptions,
        maxTagCount: 'responsive',
        placeholder: '请选择',
      },
      order: 5,
    },
    {
      title: '入库日期',
      dataIndex: 'stockInRange',
      hideInTable: true,
      valueType: 'dateTimeRange',
      order: 4,
    },
    {
      title: '商品状态',
      dataIndex: 'statusSearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: {
        上架: { text: '上架' },
        下架: { text: '下架' },
      },
      order: 2,
    },
    {
      title: '平台',
      dataIndex: 'centerSearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        (allowedCenters.length ? allowedCenters : MARKETING_CENTERS).map((c) => [c, { text: c }]),
      ),
      order: 1,
    },
    // —— 列表列（列宽尽量均分）——
    { title: '商品ID', dataIndex: 'id', search: false, ellipsis: true, width: 140 },
    { title: '商品名称', dataIndex: 'name', search: false, ellipsis: true, width: 140 },
    {
      title: '平台',
      dataIndex: 'center',
      search: false,
      ellipsis: true,
      width: 120,
      render: (_, row) =>
        row.center ||
        row.centers?.[0] ||
        MARKETING_CENTERS[indexOfProductId(row.id) % MARKETING_CENTERS.length],
    },
    {
      title: '商品状态',
      dataIndex: 'status',
      search: false,
      width: 100,
      valueEnum: {
        上架: { text: '上架', status: 'Success' },
        下架: { text: '下架', status: 'Default' },
      },
    },
    { title: '类别', dataIndex: 'category', search: false, width: 100, ellipsis: true },
    { title: '供应商', dataIndex: 'supplier', search: false, ellipsis: true, width: 140 },
    {
      title: '标签',
      dataIndex: 'tagValues',
      search: false,
      width: 220,
      render: (_, row) => (
        <TagChips
          tags={getAllTags(row)}
          catalog={catalog}
          maxVisible={2}
          maxWidth={false}
          emptyText="暂无标签"
        />
      ),
    },
    {
      title: '操作',
      valueType: 'option',
      search: false,
      width: 120,
      render: (_, row) => [
        <a key="tag" onClick={() => openTagPicker([row], 'replace')}>
          手动打标
        </a>,
        <a key="view" onClick={() => history.push(`/tag-center/product/view/${row.id}`)}>
          详情
        </a>,
      ],
    },
  ];

  return (
    <PageContainer title={false}>
      <ProTable<ProductItem>
        headerTitle={
          <PageLogicTitle
            title="商品标签 · 打标"
            tip="「按规则打标」整页两步：先设规则再对命中商品统一打标（规则仅本次生效，不保存）；单个商品可在操作列「手动打标」，或在商品详情页打标。"
            moduleId="tag-product"
          />
        }
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={listSearchProps}
        scroll={{ x: 980 }}
        pagination={{
          ...listPagination,
          current: pageInfo.current,
          pageSize: pageInfo.pageSize,
          onChange: (current: number, pageSize: number) =>
            setPageInfo({ current, pageSize: pageSize || pageInfo.pageSize }),
        } as any}
        rowSelection={false}
        toolBarRender={() => [
          <Button key="lib" onClick={() => setLibraryOpen(true)}>
            管理标签库
          </Button>,
          <Button key="batchRule" type="primary" onClick={() => history.push('/tag-center/product/batch')}>
            按规则打标
          </Button>,
        ]}
        request={async (params) => {
          const res = await request<{ data: ProductItem[]; total: number; success: boolean }>(
            '/api/customer-asset/products',
            { params: { current: 1, pageSize: 200 } },
          );
          let data = res.data || [];
          // 仅展示当前用户有平台权限的商品；同平台下他人打的标签也可见
          data = data.filter((x) => {
            const c =
              x.center ||
              x.centers?.[0] ||
              MARKETING_CENTERS[indexOfProductId(x.id) % MARKETING_CENTERS.length];
            return centerAllowed(c, allowedCenters);
          });
          if (!nameOptions.length && data.length) {
            setNameOptions(
              Array.from(new Set(data.map((x) => x.name))).map((v) => ({ label: v, value: v })),
            );
            setIdOptions(data.map((x) => ({ label: x.id, value: x.id })));
          }

          const names = (params.nameSearch as string[]) || [];
          if (names.length) data = data.filter((x) => names.includes(x.name));
          const cats = (params.categorySearch as string[]) || [];
          if (cats.length) data = data.filter((x) => cats.includes(x.category));
          const suppliers = (params.supplierSearch as string[]) || [];
          if (suppliers.length) data = data.filter((x) => suppliers.includes(x.supplier));
          const ids = (params.idSearch as string[]) || [];
          if (ids.length) data = data.filter((x) => ids.includes(x.id));
          if (params.statusSearch) data = data.filter((x) => x.status === params.statusSearch);
          if (params.centerSearch) {
            data = data.filter((x) => {
              const c = x.center || x.centers?.[0];
              return c === params.centerSearch;
            });
          }
          const tagPaths = (params.tagPaths as string[][]) || [];
          if (tagPaths.length) {
            const want = tagPaths.map((p) => p[p.length - 1]);
            data = data.filter((row) => {
              const tags = getTags(row).map((t) => t.tag);
              return want.every((t) => tags.includes(t));
            });
          }
          const stockRange = params.stockInRange as string[] | undefined;
          if (stockRange?.[0] && stockRange?.[1]) {
            data = data.filter((x) => {
              const day = (x.stockInAt || '').slice(0, 19);
              return day && day >= stockRange[0] && day <= stockRange[1];
            });
          }

          const current = Number(params.current) || 1;
          const pageSize = Number(params.pageSize) || 10;
          const start = (current - 1) * pageSize;
          return {
            data: data.slice(start, start + pageSize),
            total: data.length,
            success: true,
          };
        }}
      />
      <TagLibraryDrawer
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        kind="product"
        countUsage={countUsage}
        onRenameApply={(from, to) => {
          setTagOverrides((prev) => {
            const base: Record<string, TagItem[]> = { ...prev };
            DEMO_PRODUCT_IDS.forEach((id, i) => {
              if (!base[id]) base[id] = seedTagsByIndex(i);
            });
            return remapTagInOverrides(base, from, to);
          });
          actionRef.current?.reload();
        }}
        onDeleteApply={(item) => {
          setTagOverrides((prev) => {
            const base: Record<string, TagItem[]> = { ...prev };
            DEMO_PRODUCT_IDS.forEach((id, i) => {
              if (!base[id]) base[id] = seedTagsByIndex(i);
            });
            return removeTagFromOverrides(base, item);
          });
          actionRef.current?.reload();
        }}
      />
      <TagPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={
          pickerRows.length > 1
            ? `手动打标 · ${pickerRows.length} 个商品`
            : `手动打标 · ${pickerRows[0]?.name || ''}`
        }
        catalog={catalog}
        mode={pickerMode}
        value={pickerValue}
        onSave={(next) => {
          if (!pickerRows.length) return;
          applyTagsToRows(pickerRows, next, pickerMode);
        }}
      />
    </PageContainer>
  );
};

export default ProductTaggingPage;
