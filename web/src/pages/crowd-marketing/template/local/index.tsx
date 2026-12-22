import type { ActionType, ProColumns } from '@ant-design/pro-components';
import {
  ModalForm,
  PageContainer,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { history, request, useModel } from '@umijs/max';
import { Button, Checkbox, Modal, message } from 'antd';
import React, { useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import {
  centersIntersect,
  isResourceOwner,
  sortByUpdatedDesc,
} from '@/utils/resourceAccess';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import { displayUserName } from '@/utils/userDisplay';

type TemplateItem = {
  id: string;
  name: string;
  catalog: string;
  category: string;
  creator: string;
  createdAt: string;
  updatedAt?: string;
  remark?: string;
  centers?: string[];
};

const CATALOGS = ['文旅营销', '业务目录', '未分类'];

const LocalTemplatePage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const username = initialState?.currentUser?.username as string | undefined;
  const { centers: allowedCenters } = useAllowedCenters();
  const actionRef = useRef<ActionType | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editing, setEditing] = useState<TemplateItem | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [selectedRows, setSelectedRows] = useState<TemplateItem[]>([]);

  const openCreate = () => {
    setFormMode('create');
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (row: TemplateItem) => {
    setFormMode('edit');
    setEditing(row);
    setFormOpen(true);
  };

  const columns: ProColumns<TemplateItem>[] = [
    { title: '模板名称', dataIndex: 'keyword', hideInTable: true },
    {
      title: '分类',
      dataIndex: 'catalogSearch',
      hideInTable: true,
      valueType: 'select',
      initialValue: '全部',
      valueEnum: {
        全部: { text: '全部' },
        ...Object.fromEntries(CATALOGS.map((c) => [c, { text: c }])),
      },
    },
    {
      title: '模板名称',
      dataIndex: 'name',
      search: false,
      width: 200,
      ellipsis: true,
      render: (_, row) => (
        <a onClick={() => history.push(`/crowd-marketing/template/local/design/${row.id}`)}>
          {row.name}
        </a>
      ),
    },
    { title: '分类', dataIndex: 'catalog', search: false, width: 100 },
    {
      title: '备注',
      dataIndex: 'remark',
      search: false,
      width: 220,
      ellipsis: true,
      render: (_, row) => row.remark || '—',
    },
    {
      title: '创建人',
      dataIndex: 'creator',
      search: false,
      width: 100,
      render: (_, row) => displayUserName(row.creator) || '—',
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      search: false,
      width: 170,
      render: (_, row) => row.updatedAt || row.createdAt || '—',
    },
    { title: '创建时间', dataIndex: 'createdAt', search: false, width: 170 },
    {
      title: '操作',
      valueType: 'option',
      width: 120,
      search: false,
      fixed: 'right',
      render: (_, row) => {
        const mine = isResourceOwner(row.creator, username);
        if (!mine) return '—';
        return (
          <div className="table-op-row">
            <a key="edit" onClick={() => openEdit(row)}>
              编辑
            </a>
            <a
              key="delete"
              style={{ color: '#ff4d4f' }}
              onClick={() => {
                Modal.confirm({
                  title: '确认删除模板？',
                  onOk: async () => {
                    await request(`/api/crowd-marketing/templates/local/${row.id}`, {
                      method: 'DELETE',
                    });
                    message.success('已删除（演示）');
                    actionRef.current?.reload();
                  },
                });
              }}
            >
              删除
            </a>
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer title={false}>
      <ProTable<TemplateItem>
        headerTitle={<PageLogicTitle title="营销活动模板" moduleId="marketing-template" />}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={listSearchProps}
        pagination={listPagination}
        scroll={{ x: 1000 }}
        rowSelection={{ onChange: (_, rows) => setSelectedRows(rows) }}
        toolBarRender={() => [
          <Button key="create" type="primary" onClick={openCreate}>
            新建模板
          </Button>,
          <Button
            key="batchDel"
            disabled={!selectedRows.length}
            onClick={() =>
              Modal.confirm({
                title: `确认删除已选 ${selectedRows.length} 个模板？`,
                onOk: () => {
                  message.success('已批量删除（演示）');
                  actionRef.current?.reload();
                },
              })
            }
          >
            批量删除
          </Button>,
          <Checkbox
            key="mine"
            checked={onlyMine}
            onChange={(e) => {
              setOnlyMine(e.target.checked);
              actionRef.current?.reload();
            }}
          >
            只看我创建的
          </Checkbox>,
        ]}
        request={async (params) => {
          const res = await request<{
            data: TemplateItem[];
            total: number;
            success: boolean;
          }>('/api/crowd-marketing/templates/local', {
            params: {
              ...params,
              keyword: params.keyword,
              catalog: params.catalogSearch,
              onlyMine: onlyMine ? 'true' : undefined,
              pageSize: 200,
              current: 1,
            },
          });
          let list = (res.data || []).filter((x) =>
            centersIntersect(x.centers, allowedCenters),
          );
          list = sortByUpdatedDesc(list);
          const current = Number(params.current) || 1;
          const pageSize = Number(params.pageSize) || 10;
          const start = (current - 1) * pageSize;
          return {
            ...res,
            data: list.slice(start, start + pageSize),
            total: list.length,
          };
        }}
      />

      <ModalForm
        title={formMode === 'create' ? '新建模板' : '编辑模板'}
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        modalProps={{ destroyOnHidden: true }}
        initialValues={
          formMode === 'edit' && editing
            ? {
                name: editing.name,
                catalog: editing.catalog,
                remark: editing.remark || '',
              }
            : {
                catalog: '未分类',
              }
        }
        onFinish={async (values) => {
          if (formMode === 'edit' && editing) {
            await request(`/api/crowd-marketing/templates/local/${editing.id}`, {
              method: 'PUT',
              data: values,
            });
            message.success(`已更新模板「${values.name}」（演示）`);
            actionRef.current?.reload();
            return true;
          }
          await request('/api/crowd-marketing/templates/local', {
            method: 'POST',
            data: values,
          });
          message.success(`已创建模板「${values.name}」（演示）`);
          actionRef.current?.reload();
          return true;
        }}
      >
        <ProFormText name="name" label="名称" rules={[{ required: true }]} />
        <ProFormSelect
          name="catalog"
          label="分类"
          options={CATALOGS.map((c) => ({ label: c, value: c }))}
        />
        <ProFormTextArea name="remark" label="备注" />
      </ModalForm>
    </PageContainer>
  );
};

export default LocalTemplatePage;
