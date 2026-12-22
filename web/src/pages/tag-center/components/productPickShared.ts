import type { ProColumns } from '@ant-design/pro-components';
import React from 'react';
import { MARKETING_CENTERS } from '@/utils/centers';

/**
 * 商品选择弹窗与「商品标签」共用的列表行 / 筛选口径。
 * 改商品标签页筛选项或列表列时，优先改本文件并同步两端。
 */
export type ProductPickItem = {
  id: string;
  name: string;
  center?: string;
  centers?: string[];
  status: string;
  category: string;
  supplier?: string;
  classify?: string;
  /** 入库时间（与商品标签页一致；筛选用） */
  stockInAt?: string;
  tagValues?: string;
  sku?: string;
  platform?: string;
  store?: string;
  price?: string;
  syncedAt?: string;
};

/** 条件组里落库的精简引用 */
export type SelectedProductRef = {
  id: string;
  name: string;
  sku?: string;
};

export const PRODUCT_LIST_API = '/api/customer-asset/products';

export const PRODUCT_CATEGORY_OPTIONS = ['酒店类', '景区类', '电商类', '线路类', '露营类'];

export const PRODUCT_SUPPLIER_OPTIONS = [
  '安诚财产保险股份有限公司',
  '重庆市巴渝民宿集团有限公司武隆分公司',
  '北大荒集团黑龙江洪河农场有限公司',
  '国企优品重庆东站店',
  '京东',
  '天猫',
  '高德',
];

/** 弹窗表格列：与「商品标签」页对齐（弹窗不含商品标签筛选/列、无操作列） */
export function buildProductPickColumns(extra?: {
  nameOptions?: { label: string; value: string }[];
  idOptions?: { label: string; value: string }[];
  /** 平台筛选项；默认全量营销中心 */
  centerOptions?: string[];
}): ProColumns<ProductPickItem>[] {
  const nameOptions = extra?.nameOptions || [];
  const idOptions = extra?.idOptions || [];
  const centers = extra?.centerOptions?.length ? extra.centerOptions : MARKETING_CENTERS;

  return [
    // —— 筛选（名称、类别、供应商、ID、入库日期、商品状态、平台）——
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
        options: PRODUCT_CATEGORY_OPTIONS.map((v) => ({ label: v, value: v })),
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
        options: PRODUCT_SUPPLIER_OPTIONS.map((v) => ({ label: v, value: v })),
        maxTagCount: 'responsive',
        placeholder: '请选择',
      },
      order: 7,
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
      valueEnum: Object.fromEntries(centers.map((c) => [c, { text: c }])),
      order: 1,
    },
    // —— 列表列（与商品标签页对齐；弹窗不加操作列）——
    {
      title: '商品ID',
      dataIndex: 'id',
      search: false,
      width: 168,
      render: (_, row) =>
        React.createElement(
          'span',
          {
            title: row.id,
            style: {
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical' as const,
              overflow: 'hidden',
              wordBreak: 'break-all',
              lineHeight: '20px',
              maxHeight: 40,
            },
          },
          row.id,
        ),
    },
    { title: '商品名称', dataIndex: 'name', search: false, ellipsis: true, width: 140 },
    {
      title: '平台',
      dataIndex: 'center',
      search: false,
      ellipsis: true,
      width: 120,
      render: (_, row) => row.center || row.centers?.[0] || '--',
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
    { title: '类别', dataIndex: 'category', search: false, width: 100 },
    { title: '供应商', dataIndex: 'supplier', search: false, ellipsis: true, width: 140 },
  ];
}

export function toProductRef(row: ProductPickItem): SelectedProductRef {
  return { id: row.id, name: row.name, sku: row.sku };
}

/** 与商品标签页一致的客户端筛选 */
export function filterProductPickRows(
  rows: ProductPickItem[],
  params: Record<string, any>,
): ProductPickItem[] {
  let data = [...rows];
  const names = (params.nameSearch as string[]) || [];
  if (names.length) data = data.filter((x) => names.includes(x.name));
  const cats = (params.categorySearch as string[]) || [];
  if (cats.length) data = data.filter((x) => cats.includes(x.category));
  const suppliers = (params.supplierSearch as string[]) || [];
  if (suppliers.length) data = data.filter((x) => suppliers.includes(String(x.supplier)));
  const ids = (params.idSearch as string[]) || [];
  if (ids.length) data = data.filter((x) => ids.includes(x.id));
  if (params.statusSearch) data = data.filter((x) => x.status === params.statusSearch);
  if (params.centerSearch) {
    data = data.filter((x) => (x.center || x.centers?.[0]) === params.centerSearch);
  }
  const stockRange = params.stockInRange as string[] | undefined;
  if (stockRange?.[0] && stockRange?.[1]) {
    data = data.filter((x) => {
      const day = (x.stockInAt || '').slice(0, 19);
      return day && day >= stockRange[0] && day <= stockRange[1];
    });
  }
  return data;
}
