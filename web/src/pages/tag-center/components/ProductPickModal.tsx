import type { ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { request } from '@umijs/max';
import { Modal, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import {
  PRODUCT_LIST_API,
  buildProductPickColumns,
  filterProductPickRows,
  toProductRef,
  type ProductPickItem,
  type SelectedProductRef,
} from './productPickShared';

type Props = {
  open: boolean;
  title: string;
  value?: SelectedProductRef[];
  onCancel: () => void;
  onOk: (next: SelectedProductRef[]) => void;
};

/**
 * 商品多选弹窗：筛选/列表对齐「商品标签」页（不含商品标签与操作）。
 */
const ProductPickModal: React.FC<Props> = ({ open, title, value, onCancel, onOk }) => {
  const { centers: allowedCenters } = useAllowedCenters();
  const [selected, setSelected] = useState<SelectedProductRef[]>(value || []);
  const [nameOptions, setNameOptions] = useState<{ label: string; value: string }[]>([]);
  const [idOptions, setIdOptions] = useState<{ label: string; value: string }[]>([]);

  const columns = useMemo(
    () =>
      buildProductPickColumns({
        nameOptions,
        idOptions,
        centerOptions: allowedCenters.length ? allowedCenters : undefined,
      }) as ProColumns<ProductPickItem>[],
    [nameOptions, idOptions, allowedCenters],
  );

  useEffect(() => {
    if (open) setSelected(value || []);
  }, [open, value]);

  const selectedKeys = selected.map((x) => x.id);

  return (
    <Modal
      className="product-pick-modal"
      title={title}
      open={open}
      onCancel={onCancel}
      onOk={() => onOk(selected)}
      okText="确定"
      width={1120}
      destroyOnHidden
      styles={{
        body: {
          paddingTop: 8,
          maxHeight: 'min(72vh, 640px)',
          overflowY: 'auto',
        },
      }}
    >
      <style>{`
        .product-pick-modal .ant-pro-query-filter-collapse-button,
        .product-pick-modal .ant-pro-form-query-filter-collapse-button,
        .product-pick-modal .ant-pro-query-filter .ant-space-item > a {
          white-space: nowrap !important;
        }
        .product-pick-modal .ant-pro-query-filter-row .ant-form-item-control-input,
        .product-pick-modal .ant-pro-query-filter .ant-select,
        .product-pick-modal .ant-pro-query-filter .ant-picker {
          min-width: 0;
          width: 100%;
        }
      `}</style>
      <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
        勾选商品后确定写入条件组；筛选项与列表字段与「商品标签」页对齐（不含商品标签）。
      </Typography.Paragraph>
      <ProTable<ProductPickItem>
        rowKey="id"
        size="small"
        columns={columns}
        search={{
          ...listSearchProps,
          labelWidth: 88,
          span: 8,
          defaultColsNumber: 6,
          defaultCollapsed: true,
          collapseRender: (collapsed) => (
            <span style={{ whiteSpace: 'nowrap' }}>{collapsed ? '展开' : '收起'}</span>
          ),
        }}
        pagination={{ ...listPagination, defaultPageSize: 10 }}
        scroll={{ x: 980, y: 300 }}
        toolBarRender={false}
        options={false}
        tableAlertRender={false}
        rowSelection={{
          selectedRowKeys: selectedKeys,
          preserveSelectedRowKeys: true,
          onChange: (keys, rows) => {
            const keySet = new Set((keys as React.Key[]).map(String));
            const map = new Map<string, SelectedProductRef>();
            selected.forEach((x) => {
              if (keySet.has(x.id)) map.set(x.id, x);
            });
            rows.forEach((r) => {
              if (keySet.has(r.id)) map.set(r.id, toProductRef(r));
            });
            setSelected(
              Array.from(keySet)
                .map((k) => map.get(k))
                .filter((x): x is SelectedProductRef => !!x),
            );
          },
        }}
        request={async (params) => {
          const res = await request<{ data: ProductPickItem[]; total: number; success: boolean }>(
            PRODUCT_LIST_API,
            { params: { current: 1, pageSize: 200 } },
          );
          const all = res.data || [];
          if (!nameOptions.length && all.length) {
            setNameOptions(
              Array.from(new Set(all.map((x) => x.name))).map((v) => ({ label: v, value: v })),
            );
            setIdOptions(all.map((x) => ({ label: x.id, value: x.id })));
          }
          const filtered = filterProductPickRows(all, params);
          const current = Number(params.current) || 1;
          const pageSize = Number(params.pageSize) || 10;
          const start = (current - 1) * pageSize;
          return {
            data: filtered.slice(start, start + pageSize),
            total: filtered.length,
            success: true,
          };
        }}
      />
    </Modal>
  );
};

export default ProductPickModal;
