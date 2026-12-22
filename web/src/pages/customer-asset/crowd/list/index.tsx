import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import { history, request, useLocation, useModel } from '@umijs/max';
import { Alert, Button, Checkbox, Dropdown, Modal, Space, Tag, Tooltip, Typography, message } from 'antd';
import React, { useEffect, useRef, useState } from 'react';
import CenterTags from '@/components/CenterTags';
import { PageLogicTitle } from '@/components/ModuleLogic';
import type { CalcStatus } from '@/utils/asyncCalc';
import { CALC_STATUS_TEXT } from '@/utils/asyncCalc';
import { MARKETING_CENTERS } from '@/utils/centers';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import {
  centersIntersect,
  isResourceOwner,
  sortByUpdatedDesc,
} from '@/utils/resourceAccess';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import { displayUserName } from '@/utils/userDisplay';

type CrowdItem = {
  id: string;
  name: string;
  description?: string;
  count: number;
  type: string;
  creator: string;
  source: string;
  createdAt: string;
  updatedAt: string;
  syncStatus: string;
  catalog: string;
  canDelete?: boolean;
  canCopy?: boolean;
  /** 不可删除时的说明 */
  deleteDisabledReason?: string;
  centers?: string[];
  calcStatus?: CalcStatus;
  calcError?: string;
};

function crowdDeleteDisabledReason(row: CrowdItem): string | undefined {
  if (row.calcStatus === 'calculating') return '人群计算中，暂不可删除';
  if (row.canDelete !== false) return undefined;
  return row.deleteDisabledReason || '该人群不可删除';
}

const CrowdList: React.FC = () => {
  const actionRef = useRef<ActionType | null>(null);
  const [onlyMine, setOnlyMine] = useState(false);
  const [hasCalculating, setHasCalculating] = useState(false);
  const location = useLocation();
  const { initialState } = useModel('@@initialState');
  const username = initialState?.currentUser?.username as string | undefined;
  const { centers: allowedCenters } = useAllowedCenters();

  useEffect(() => {
    const q = new URLSearchParams(location.search || '');
    if (q.get('create') === '1') {
      history.replace('/crowd/create');
    }
  }, [location.search]);

  useEffect(() => {
    if (!hasCalculating) return undefined;
    const timer = window.setInterval(() => {
      actionRef.current?.reload();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasCalculating]);

  const recalculate = async (row: CrowdItem) => {
    const res = await request<{ success: boolean; errorMessage?: string }>(
      `/api/customer-asset/crowds/${row.id}/recalculate`,
      { method: 'POST' },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '提交失败');
      return;
    }
    message.success('已提交计算');
    actionRef.current?.reload();
  };

  const removeRow = (row: CrowdItem) => {
    Modal.confirm({
      title: '确认删除该人群？',
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request<{ success: boolean; errorMessage?: string }>(
          `/api/customer-asset/crowds/${row.id}`,
          { method: 'DELETE' },
        );
        if (res?.success === false) {
          message.error(res.errorMessage || '删除失败');
          return;
        }
        message.success('已删除');
        actionRef.current?.reload();
      },
    });
  };

  const columns: ProColumns<CrowdItem>[] = [
    {
      title: '人群名称/ID',
      dataIndex: 'keyword',
      hideInTable: true,
    },
    {
      title: '创建人',
      dataIndex: 'creatorSearch',
      hideInTable: true,
    },
    {
      title: '人群类型',
      dataIndex: 'typeSearch',
      hideInTable: true,
      valueType: 'select',
      initialValue: '不限',
      valueEnum: {
        不限: { text: '不限' },
        静态人群: { text: '静态人群' },
        条件人群: { text: '条件人群' },
        临时人群: { text: '临时人群' },
      },
    },
    {
      title: '平台',
      dataIndex: 'centerSearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: Object.fromEntries(MARKETING_CENTERS.map((c) => [c, { text: c }])),
    },
    {
      title: '计算状态',
      dataIndex: 'calcStatusSearch',
      hideInTable: true,
      valueType: 'select',
      initialValue: '不限',
      valueEnum: {
        不限: { text: '不限' },
        calculating: { text: CALC_STATUS_TEXT.calculating },
        success: { text: CALC_STATUS_TEXT.success },
        failed: { text: CALC_STATUS_TEXT.failed },
      },
    },
    {
      title: '创建时间',
      dataIndex: 'createdAtRange',
      hideInTable: true,
      valueType: 'dateRange',
    },
    {
      title: '序号',
      valueType: 'index',
      width: 72,
      search: false,
    },
    {
      title: '人群名称',
      dataIndex: 'name',
      search: false,
      width: 200,
      ellipsis: true,
      render: (_, row) =>
        row.calcStatus === 'calculating' ? (
          <span title={row.name}>
            {row.name}
            {row.type === '临时人群' ? (
              <Tag color="orange" style={{ marginLeft: 6 }}>
                临时
              </Tag>
            ) : null}
          </span>
        ) : (
          <a title={row.name} onClick={() => history.push(`/crowd/detail/${row.id}`)}>
            {row.name}
            {row.type === '临时人群' ? (
              <Tag color="orange" style={{ marginLeft: 6 }}>
                临时
              </Tag>
            ) : null}
          </a>
        ),
    },
    {
      title: '人群类型',
      dataIndex: 'type',
      search: false,
      width: 120,
    },
    {
      title: '人数',
      dataIndex: 'count',
      search: false,
      width: 100,
      render: (_, row) =>
        row.calcStatus === 'calculating' || row.calcStatus === 'failed' ? '—' : row.count,
    },
    {
      title: '描述',
      dataIndex: 'description',
      search: false,
      width: 200,
      ellipsis: true,
      render: (_, row) => row.description?.trim() || '—',
    },
    {
      title: '平台',
      dataIndex: 'centers',
      search: false,
      width: 200,
      render: (_, row) => {
        const n = Number(String(row.id).replace(/\D/g, '') || 0);
        const fallback = [MARKETING_CENTERS[n % MARKETING_CENTERS.length]];
        return <CenterTags centers={row.centers?.length ? row.centers : fallback} />;
      },
    },
    {
      title: '创建人',
      dataIndex: 'creator',
      search: false,
      width: 110,
      ellipsis: true,
      render: (_, row) => displayUserName(row.creator) || '—',
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      search: false,
      width: 170,
      ellipsis: true,
      render: (_, row) => row.updatedAt || row.createdAt || '—',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      search: false,
      width: 170,
      ellipsis: true,
    },
    {
      title: '操作',
      valueType: 'option',
      search: false,
      width: 150,
      fixed: 'right',
      render: (_, row) => {
        const status = row.calcStatus || 'success';
        const mine = isResourceOwner(row.creator, username);
        if (status === 'calculating') {
          return (
            <Button type="link" size="small" loading disabled style={{ padding: 0 }}>
              计算中
            </Button>
          );
        }
        if (status === 'failed') {
          const deleteReason = crowdDeleteDisabledReason(row);
          return (
            <Space size={8} direction="vertical">
              {row.calcError ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {row.calcError}
                </Typography.Text>
              ) : null}
              <div className="table-op-row">
                <a onClick={() => recalculate(row)}>更新</a>
                {mine ? (
                  deleteReason ? (
                    <Tooltip title={deleteReason}>
                      <Typography.Text type="secondary" style={{ cursor: 'not-allowed' }}>
                        删除
                      </Typography.Text>
                    </Tooltip>
                  ) : (
                    <a onClick={() => removeRow(row)}>删除</a>
                  )
                ) : null}
              </div>
            </Space>
          );
        }
        if (!mine) {
          return (
            <div className="table-op-row">
              <a onClick={() => history.push(`/crowd/detail/${row.id}`)}>详情</a>
              <a onClick={() => recalculate(row)}>更新</a>
            </div>
          );
        }
        const moreItems = [
          {
            key: 'copy',
            label: '复制',
            disabled: row.canCopy === false,
            onClick: () => {
              if (row.canCopy === false) return;
              history.push(
                `/crowd/create?copyName=${encodeURIComponent(`${row.name}（副本）`)}`,
              );
            },
          },
          (() => {
            const deleteReason = crowdDeleteDisabledReason(row);
            const deleteDisabled = Boolean(deleteReason);
            return {
              key: 'delete',
              danger: true,
              disabled: deleteDisabled,
              title: deleteReason,
              label: deleteDisabled ? (
                <Tooltip title={deleteReason}>
                  <span>删除</span>
                </Tooltip>
              ) : (
                '删除'
              ),
              onClick: () => {
                if (deleteDisabled) return;
                removeRow(row);
              },
            };
          })(),
        ];
        return (
          <div className="table-op-row">
            <a onClick={() => history.push(`/crowd/detail/${row.id}`)}>详情</a>
            <a onClick={() => recalculate(row)}>更新</a>
            <a onClick={() => history.push(`/crowd/edit/${row.id}`)}>编辑</a>
            <Dropdown menu={{ items: moreItems }}>
              <a>更多</a>
            </Dropdown>
          </div>
        );
      },
    },
  ];

  return (
    <PageContainer title={false}>
      <Alert
        type="info"
        showIcon
        closable
        style={{ marginBottom: 16 }}
        message={
          <span>
            还没有合适的标签？
            <a onClick={() => history.push('/tag-center/list')} style={{ marginLeft: 4 }}>
              先去人群标签
            </a>
            ，再回来新建目标人群。
          </span>
        }
      />
      <ProTable<CrowdItem>
        headerTitle={<PageLogicTitle title="目标人群" moduleId="crowd-list" />}
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={listSearchProps}
        pagination={listPagination}
        scroll={{ x: 1600 }}
        toolBarRender={() => [
          <Button key="create" type="primary" onClick={() => history.push('/crowd/create')}>
            新建目标人群
          </Button>,
          <Checkbox
            key="mine"
            checked={onlyMine}
            onChange={(e) => {
              setOnlyMine(e.target.checked);
              actionRef.current?.reload();
            }}
          >
            只显示我创建的
          </Checkbox>,
        ]}
        request={async (params) => {
          const range = params.createdAtRange as string[] | undefined;
          const res = await request<{ data: CrowdItem[]; total: number; success: boolean }>(
            '/api/customer-asset/crowds',
            {
              params: {
                ...params,
                keyword: params.keyword,
                creator: params.creatorSearch || params.creator,
                type: params.typeSearch || params.type,
                center: params.centerSearch,
                calcStatus:
                  params.calcStatusSearch && params.calcStatusSearch !== '不限'
                    ? params.calcStatusSearch
                    : undefined,
                createdAtRange: range?.length === 2 ? range.join(',') : undefined,
                onlyMine: onlyMine ? 'true' : undefined,
                currentUser: username,
                allowedCenters: allowedCenters.join(','),
              },
            },
          );
          let data = (res.data || []).filter((x) => {
            const n = Number(String(x.id).replace(/\D/g, '') || 0);
            const centers = x.centers?.length
              ? x.centers
              : [MARKETING_CENTERS[n % MARKETING_CENTERS.length]];
            return centersIntersect(centers, allowedCenters);
          });
          data = sortByUpdatedDesc(data);
          setHasCalculating(data.some((x) => x.calcStatus === 'calculating'));
          return { ...res, data, total: data.length };
        }}
      />
    </PageContainer>
  );
};

export default CrowdList;
