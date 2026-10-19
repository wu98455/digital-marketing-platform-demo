import type { ProColumns } from '@ant-design/pro-components';
import { MARKETING_CENTERS } from '@/utils/centers';

/**
 * 商品选择弹窗 / 商品数据页共用的列表行结构。
 * 后续改商品数据页筛选项时，优先改本文件，再同步两端。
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
  playDate?: string;
  checkInDate?: string;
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

/** 弹窗表格列（与商品数据页列表对齐；筛选区同序） */
export function buildProductPickColumns(extra?: {
  nameOptions?: { label: string; value: string }[];
  idOptions?: { label: string; value: string }[];
}): ProColumns<ProductPickItem>[] {
  const nameOptions = extra?.nameOptions || [];
  const idOptions = extra?.idOptions || [];
  return [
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
      },
      order: 5,
    },
    {
      title: '游玩日期',
      dataIndex: 'playDateRange',
      hideInTable: true,
      valueType: 'dateTimeRange',
      order: 4,
    },
    {
      title: '入住日期',
      dataIndex: 'checkInDateRange',
      hideInTable: true,
      valueType: 'dateTimeRange',
      order: 3,
    },
    {
      title: '状态',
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
      valueEnum: Object.fromEntries(MARKETING_CENTERS.map((c) => [c, { text: c }])),
      order: 1,
    },
    { title: '商品ID', dataIndex: 'id', search: false, width: 90 },
    { title: '商品名称', dataIndex: 'name', search: false, ellipsis: true },
    {
      title: '平台',
      dataIndex: 'center',
      search: false,
      width: 110,
      render: (_, row) => row.center || row.centers?.[0] || '--',
    },
    {
      title: '状态',
      dataIndex: 'status',
      search: false,
      width: 80,
      valueEnum: {
        上架: { text: '上架', status: 'Success' },
        下架: { text: '下架', status: 'Default' },
      },
    },
    { title: '类别', dataIndex: 'category', search: false, width: 90 },
    { title: '供应商', dataIndex: 'supplier', search: false, ellipsis: true, width: 140 },
  ];
}

export function toProductRef(row: ProductPickItem): SelectedProductRef {
  return { id: row.id, name: row.name, sku: row.sku };
}

/** 与商品数据页一致的客户端筛选 */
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
  const playRange = params.playDateRange as string[] | undefined;
  if (playRange?.[0] && playRange?.[1]) {
    data = data.filter(
      (x) => x.playDate && x.playDate >= playRange[0] && x.playDate <= playRange[1],
    );
  }
  const checkInRange = params.checkInDateRange as string[] | undefined;
  if (checkInRange?.[0] && checkInRange?.[1]) {
    data = data.filter(
      (x) =>
        x.checkInDate &&
        x.checkInDate >= checkInRange[0] &&
        x.checkInDate <= checkInRange[1],
    );
  }
  return data;
}
