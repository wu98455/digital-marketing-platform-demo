import type { ProColumns } from '@ant-design/pro-components';
import { ProTable } from '@ant-design/pro-components';
import { request } from '@umijs/max';
import { Modal, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { listPagination, listSearchProps } from '@/utils/listSearch';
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
 * 商品多选弹窗：上筛选、下列表勾选。
 * 筛选项与「商品数据」页保持同步（见 productPickShared）。
 */
const ProductPickModal: React.FC<Props> = ({ open, title, value, onCancel, onOk }) => {
  const [selected, setSelected] = useState<SelectedProductRef[]>(value || []);
  const [nameOptions, setNameOptions] = useState<{ label: string; value: string }[]>([]);
  const [idOptions, setIdOptions] = useState<{ label: string; value: string }[]>([]);
  const columns = useMemo(
    () =>
      buildProductPickColumns({ nameOptions, idOptions }) as ProColumns<ProductPickItem>[],
    [nameOptions, idOptions],
  );

  useEffect(() => {
    if (open) setSelected(value || []);
  }, [open, value]);

  const selectedKeys = selected.map((x) => x.id);

  return (
    <Modal
      title={title}
      open={open}
      onCancel={onCancel}
      onOk={() => onOk(selected)}
      okText="确定"
      width={960}
      destroyOnHidden
      styles={{
        body: {
          paddingTop: 8,
          maxHeight: 'min(68vh, 560px)',
          overflowY: 'auto',
        },
      }}
    >
      <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
        勾选商品后确定写入条件组；筛选项与「商品数据」页保持同步。
      </Typography.Paragraph>
      <ProTable<ProductPickItem>
        rowKey="id"
        size="small"
        columns={columns}
        search={listSearchProps}
        pagination={{ ...listPagination, defaultPageSize: 10 }}
        scroll={{ y: 280 }}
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
