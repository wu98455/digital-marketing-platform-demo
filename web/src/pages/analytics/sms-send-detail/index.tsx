import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import { request } from '@umijs/max';
import { Button, message, Typography } from 'antd';
import React, { useRef } from 'react';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import { pageHeader } from '@/utils/pageHeader';
import type { SmsSendTaskRow } from '@/utils/smsSendDetailStore';

function downloadCsv(filename: string, rows: SmsSendTaskRow[]) {
  const header = [
    '序号',
    '短信内容',
    '发送时间',
    '发送状态',
    '计费条数',
    '发送短信条数',
    '成功发送短信条数',
    '发送号码数量',
    '有效号码数量',
    '成功发送号码数量',
    '关联活动',
  ];
  const lines = rows.map((r, i) =>
    [
      i + 1,
      r.content,
      r.sentAt,
      r.status,
      r.billingUnits,
      r.smsSentCount,
      r.smsSuccessCount,
      r.phoneCount,
      r.validPhoneCount,
      r.successPhoneCount,
      r.activityName,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(','),
  );
  const csv = `\uFEFF${[header.join(','), ...lines].join('\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const STATUS_ENUM = {
  发送成功: { text: '发送成功', status: 'Success' },
  部分成功: { text: '部分成功', status: 'Warning' },
  发送失败: { text: '发送失败', status: 'Error' },
  发送中: { text: '发送中', status: 'Processing' },
};

const SmsSendDetailPage: React.FC = () => {
  const actionRef = useRef<ActionType | null>(null);
  const lastQuery = useRef<Record<string, any>>({});
  const pageMeta = useRef({ current: 1, pageSize: 10 });

  const columns: ProColumns<SmsSendTaskRow>[] = [
    {
      title: '发送时间',
      dataIndex: 'sentAtRange',
      hideInTable: true,
      valueType: 'dateRange',
      fieldProps: { placeholder: ['开始', '结束'] },
    },
    {
      title: '发送状态',
      dataIndex: 'statusFilter',
      hideInTable: true,
      valueType: 'select',
      fieldProps: { mode: 'multiple', allowClear: true, placeholder: '请选择' },
      valueEnum: STATUS_ENUM,
    },
    {
      title: '短信内容',
      dataIndex: 'contentKw',
      hideInTable: true,
      fieldProps: { placeholder: '关键词' },
    },
    {
      title: '关联活动',
      dataIndex: 'activityNameKw',
      hideInTable: true,
      fieldProps: { placeholder: '活动名称' },
    },
    {
      title: '序号',
      dataIndex: 'index',
      search: false,
      width: 64,
      align: 'center',
      render: (_: unknown, __: SmsSendTaskRow, index: number) =>
        (pageMeta.current.current - 1) * pageMeta.current.pageSize + index + 1,
    },
    {
      title: '短信内容',
      dataIndex: 'content',
      search: false,
      ellipsis: true,
      width: 280,
      render: (_, row) => (
        <Typography.Text ellipsis={{ tooltip: row.content }} style={{ maxWidth: 260 }}>
          {row.content}
        </Typography.Text>
      ),
    },
    {
      title: '发送时间',
      dataIndex: 'sentAt',
      search: false,
      width: 168,
      ellipsis: true,
    },
    {
      title: '发送状态',
      dataIndex: 'status',
      search: false,
      width: 110,
      valueEnum: STATUS_ENUM,
    },
    {
      title: '计费条数',
      dataIndex: 'billingUnits',
      search: false,
      width: 88,
      align: 'right',
    },
    {
      title: '发送短信条数',
      dataIndex: 'smsSentCount',
      search: false,
      width: 120,
      align: 'right',
    },
    {
      title: '成功发送短信条数',
      dataIndex: 'smsSuccessCount',
      search: false,
      width: 140,
      align: 'right',
    },
    {
      title: '发送号码数量',
      dataIndex: 'phoneCount',
      search: false,
      width: 120,
      align: 'right',
    },
    {
      title: '有效号码数量',
      dataIndex: 'validPhoneCount',
      search: false,
      width: 120,
      align: 'right',
    },
    {
      title: '成功发送号码数量',
      dataIndex: 'successPhoneCount',
      search: false,
      width: 140,
      align: 'right',
    },
    {
      title: '关联活动',
      dataIndex: 'activityName',
      search: false,
      ellipsis: true,
      width: 160,
    },
  ];

  return (
    <PageContainer
      header={pageHeader({
        title: '短信发送明细',
        backTo: '/analytics',
        crumbs: [
          { title: '首页', path: '/analytics' },
          { title: '短信发送明细' },
        ],
      })}
    >
      <ProTable<SmsSendTaskRow>
        rowKey="id"
        actionRef={actionRef}
        columns={columns}
        search={listSearchProps}
        pagination={listPagination as any}
        scroll={{ x: 1480 }}
        headerTitle="营销活动 · 普通短信"
        toolBarRender={() => [
          <Button
            key="export"
            onClick={async () => {
              const q = lastQuery.current;
              const sent = q.sentAtRange as string[] | undefined;
              const res = await request<{ data: SmsSendTaskRow[] }>('/api/analytics/sms-send-tasks', {
                params: {
                  ...q,
                  content: q.contentKw,
                  activityName: q.activityNameKw,
                  status: Array.isArray(q.statusFilter) ? q.statusFilter.join(',') : q.statusFilter,
                  sentAtRange: sent?.length === 2 ? sent.join(',') : q.sentAtRange,
                  current: 1,
                  pageSize: 2000,
                },
              });
              const rows = res.data || [];
              if (!rows.length) {
                message.warning('当前筛选下无数据可导出');
                return;
              }
              downloadCsv(`短信发送明细-${new Date().toISOString().slice(0, 10)}.csv`, rows);
              message.success(`已导出 ${rows.length} 条`);
            }}
          >
            导出
          </Button>,
        ]}
        request={async (params) => {
          lastQuery.current = params;
          pageMeta.current = {
            current: Number(params.current) || 1,
            pageSize: Number(params.pageSize) || 10,
          };
          const sent = params.sentAtRange as string[] | undefined;
          return request('/api/analytics/sms-send-tasks', {
            params: {
              ...params,
              content: params.contentKw,
              activityName: params.activityNameKw,
              status: Array.isArray(params.statusFilter)
                ? params.statusFilter.join(',')
                : params.statusFilter,
              sentAtRange: sent?.length === 2 ? sent.join(',') : undefined,
            },
          });
        }}
      />
    </PageContainer>
  );
};

export default SmsSendDetailPage;
