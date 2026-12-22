import type { ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProCard, ProDescriptions, ProTable } from '@ant-design/pro-components';
import { history, request, useParams } from '@umijs/max';
import { Button, Modal, Space, Tag, Tooltip, message } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import CenterTags from '@/components/CenterTags';
import { MaskedPhone, MaskedPhoneScope } from '@/components/MaskedPhone';
import { MARKETING_CENTERS } from '@/utils/centers';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import { pageHeader } from '@/utils/pageHeader';

import { displayUserName } from '@/utils/userDisplay';
type CrowdMember = {
  id: string;
  oneId: string;
  name: string;
  phone?: string;
  phoneMasked: string;
  centers?: string[];
  source?: string;
};

function downloadCrowdMembersCsv(filename: string, rows: CrowdMember[]) {
  const header = ['人员 OneID', '姓名', '手机', '平台', '来源'];
  const lines = rows.map((r) =>
    [r.oneId, r.name, r.phoneMasked, (r.centers || []).join('、'), r.source || '']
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

const CrowdDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>();
  const [members, setMembers] = useState<CrowdMember[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await request(`/api/customer-asset/crowds/${id}`);
      setData(res.data);
      setMembers(res.data?.members || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  const recalculate = async () => {
    const res = await request<{ success: boolean; errorMessage?: string }>(
      `/api/customer-asset/crowds/${id}/recalculate`,
      { method: 'POST' },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '提交失败');
      return;
    }
    message.success('已提交计算');
    history.push('/crowd');
  };

  const centerOptions = useMemo(() => {
    const fromMeta = data?.centers?.length ? data.centers : MARKETING_CENTERS;
    return fromMeta as string[];
  }, [data?.centers]);

  const columns: ProColumns<CrowdMember>[] = useMemo(
    () => [
      { title: '人员 OneID', dataIndex: 'oneId', hideInTable: true },
      { title: '姓名', dataIndex: 'name', hideInTable: true },
      { title: '手机号', dataIndex: 'phone', hideInTable: true },
      {
        title: '平台',
        dataIndex: 'centerSearch',
        hideInTable: true,
        valueType: 'select',
        valueEnum: Object.fromEntries(centerOptions.map((c) => [c, { text: c }])),
      },
      { title: '人员 OneID', dataIndex: 'oneId', search: false, width: 160 },
      { title: '姓名', dataIndex: 'name', search: false, width: 90 },
      {
        title: '手机',
        dataIndex: 'phoneMasked',
        search: false,
        width: 150,
        render: (_, row) => (
          <MaskedPhone rowKey={row.id} masked={row.phoneMasked} plain={row.phone} />
        ),
      },
      {
        title: '平台',
        dataIndex: 'centers',
        search: false,
        width: 180,
        render: (_, row) => <CenterTags centers={row.centers || []} />,
      },
      { title: '来源', dataIndex: 'source', search: false, width: 170, ellipsis: true },
    ],
    [centerOptions],
  );

  const calculating = data?.calcStatus === 'calculating';
  const deleteDisabledReason = calculating
    ? '人群计算中，暂不可删除'
    : data?.canDelete === false
      ? data?.deleteDisabledReason || '该人群不可删除'
      : undefined;

  return (
    <PageContainer
      loading={loading}
      {...pageHeader({
        title: '人群详情',
        backTo: '/crowd',
        crumbs: [
          { title: '目标人群', path: '/crowd' },
          { title: '人群详情' },
        ],
        extra: (
          <Space>
            <Button
              type="primary"
              disabled={calculating}
              onClick={() => history.push(`/crowd/edit/${id}`)}
            >
              编辑人群
            </Button>
            <Button disabled={calculating} onClick={recalculate}>
              更新人群
            </Button>
            <Button
              onClick={() => {
                if (!members.length) {
                  message.warning('暂无人员可导出');
                  return;
                }
                downloadCrowdMembersCsv(
                  `目标人群-${data?.name || id || '未命名'}-${new Date().toISOString().slice(0, 10)}.csv`,
                  members,
                );
                message.success(`已导出 ${members.length} 条`);
              }}
            >
              导出
            </Button>
            <Tooltip title={deleteDisabledReason}>
              <Button
                danger
                disabled={Boolean(deleteDisabledReason)}
                onClick={() => {
                  Modal.confirm({
                    title: '确认删除该人群？',
                    onOk: async () => {
                      const res = await request<{ success: boolean; errorMessage?: string }>(
                        `/api/customer-asset/crowds/${id}`,
                        { method: 'DELETE' },
                      );
                      if (res?.success === false) {
                        message.error(res.errorMessage || '删除失败');
                        return;
                      }
                      message.success('已删除');
                      history.push('/crowd');
                    },
                  });
                }}
              >
                删除
              </Button>
            </Tooltip>
          </Space>
        ),
      })}
    >
      <ProCard style={{ marginBottom: 16 }}>
        <ProDescriptions column={3}>
          <ProDescriptions.Item label="人群名称">{data?.name || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="人群类型">
            {data?.type === '临时人群' ? (
              <Space size={6}>
                {data?.type}
                <Tag color="orange">临时</Tag>
              </Space>
            ) : (
              data?.type || '—'
            )}
          </ProDescriptions.Item>
          <ProDescriptions.Item label="人数">
            {calculating || data?.calcStatus === 'failed' ? '—' : data?.count ?? members.length}
          </ProDescriptions.Item>
          <ProDescriptions.Item label="描述">{data?.description?.trim() || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="平台">
            <CenterTags centers={data?.centers || []} />
          </ProDescriptions.Item>
          <ProDescriptions.Item label="创建人">{displayUserName(data?.creator) || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="创建时间">{data?.createdAt || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="更新时间">{data?.updatedAt || data?.createdAt || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="来源">{data?.source || '—'}</ProDescriptions.Item>
          <ProDescriptions.Item label="圈选规则" span={3}>
            {data?.conditions || '—'}
          </ProDescriptions.Item>
        </ProDescriptions>
      </ProCard>

      <ProCard title="包含条件" size="small" style={{ marginBottom: 16 }}>
        <Space size={[8, 8]} wrap>
          {(data?.includeTags || data?.tags || []).length ? (
            (data?.includeTags || data?.tags || []).map((t: any, i: number) => (
              <Tag key={`inc-${t?.source || ''}-${t?.group || ''}-${t?.tag || i}`} color="blue">
                {t?.tag || t?.name || '—'}
                {t?.group ? `（${t.group}）` : ''}
              </Tag>
            ))
          ) : (
            <span style={{ color: 'rgba(0,0,0,0.45)' }}>未配置</span>
          )}
        </Space>
      </ProCard>

      <ProCard title="排除条件" size="small" style={{ marginBottom: 16 }}>
        <Space size={[8, 8]} wrap>
          {(data?.excludeTags || []).length ? (
            (data?.excludeTags || []).map((t: any, i: number) => (
              <Tag key={`exc-${t?.source || ''}-${t?.group || ''}-${t?.tag || i}`} color="default">
                {t?.tag || t?.name || '—'}
                {t?.group ? `（${t.group}）` : ''}
              </Tag>
            ))
          ) : (
            <span style={{ color: 'rgba(0,0,0,0.45)' }}>无</span>
          )}
        </Space>
      </ProCard>

      <MaskedPhoneScope>
        <ProTable<CrowdMember>
          headerTitle="人群人员列表"
          rowKey="id"
          columns={columns}
          dataSource={members}
          search={listSearchProps}
          pagination={listPagination as any}
          options={false}
          request={async (params) => {
            let list = [...members];
            if (params.oneId) {
              list = list.filter((x) => x.oneId.includes(String(params.oneId)));
            }
            if (params.name) {
              list = list.filter((x) => x.name.includes(String(params.name)));
            }
            if (params.phone) {
              list = list.filter(
                (x) =>
                  x.phoneMasked.includes(String(params.phone)) ||
                  (x.phone || '').includes(String(params.phone)),
              );
            }
            if (params.centerSearch) {
              list = list.filter((x) => (x.centers || []).includes(String(params.centerSearch)));
            }
            return { data: list, success: true, total: list.length };
          }}
          params={{ membersLen: members.length }}
        />
      </MaskedPhoneScope>
    </PageContainer>
  );
};

export default CrowdDetail;
