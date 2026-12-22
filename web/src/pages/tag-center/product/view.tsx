import { PageContainer, ProDescriptions, ProTable } from '@ant-design/pro-components';
import { request, useModel, useParams } from '@umijs/max';
import { Button, Empty, Spin, Tabs, Timeline, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import TitleWithTip from '@/components/TitleWithTip';
import {
  TagPickerModal,
  TagScopeLegend,
  mergePresetTags,
  parseFlatTags,
  useTagCatalog,
  type TagItem,
} from '@/components/Tagging';
import {
  ensureSeedTagLog,
  getStoredEntityTags,
  listEntityTagLogs,
  saveEntityTags,
  type EntityTagLog,
} from '@/utils/entityTagStore';
import { listPagination } from '@/utils/listSearch';
import { pageHeader } from '@/utils/pageHeader';
import EntityTagPanel from '../components/EntityTagPanel';

type SpecRow = {
  id: string;
  name: string;
  code?: string;
  status?: string;
  stockInAt?: string;
};

type ProductDetail = {
  id: string;
  name: string;
  center?: string;
  centers?: string[];
  status?: string;
  category?: string;
  supplier?: string;
  classify?: string;
  tagValues?: string;
  tags?: TagItem[];
  specs?: SpecRow[];
};

const ProductDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { initialState } = useModel('@@initialState');
  const username = String(initialState?.currentUser?.username || 'demo');
  const { getCatalog } = useTagCatalog();
  const catalog = getCatalog('product');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ProductDetail>();
  const [tags, setTags] = useState<TagItem[]>([]);
  const [logs, setLogs] = useState<EntityTagLog[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mainTab, setMainTab] = useState('tags');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    request<{ data: ProductDetail[] }>('/api/customer-asset/products', {
      params: { current: 1, pageSize: 200 },
    })
      .then((res) => {
        const hit = (res.data || []).find((x) => String(x.id) === String(id));
        const row = hit || { id, name: `商品 ${id}` };
        setData(row);
        const stored = id ? getStoredEntityTags('product', id) : undefined;
        const base =
          stored ||
          (Array.isArray(row.tags) && row.tags.length
            ? row.tags
            : typeof row.tagValues === 'string' && row.tagValues && row.tagValues !== '--'
              ? parseFlatTags(row.tagValues, '销售策略').map((t) => {
                  const found = catalog.find((g) => g.tags.includes(t.tag));
                  return { group: found?.group || t.group, tag: t.tag };
                })
              : []);
        const stamped = id ? ensureSeedTagLog('product', id, base) : base;
        setTags(stamped);
        if (id) setLogs(listEntityTagLogs('product', id));
      })
      .finally(() => setLoading(false));
  }, [id, catalog]);

  const center = data?.center || data?.centers?.[0] || '-';

  /** 预置标签（DWD，只读）+ 自定义标签（本页打标）合并展示；编辑只作用于自定义标签 */
  const displayTags = useMemo(
    () => mergePresetTags('product', String(id || ''), tags),
    [id, tags],
  );

  return (
    <PageContainer
      {...pageHeader({
        title: <TitleWithTip title="商品详情" tip="商品标签可在本页直接手动打标。" />,
        backTo: '/tag-center/product',
        crumbs: [
          { title: '数据打标', path: '/tag-center/list' },
          { title: '商品标签', path: '/tag-center/product' },
          { title: '详情' },
        ],
        extra: (
          <Button type="primary" onClick={() => setPickerOpen(true)}>
            手动打标
          </Button>
        ),
      })}
    >
      <div className="panel-surface" style={{ padding: 24 }}>
        <Spin spinning={loading}>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
            基本信息
          </Typography.Text>
          <ProDescriptions column={3} size="small" style={{ marginBottom: 16 }}>
            <ProDescriptions.Item label="商品ID">{data?.id || id}</ProDescriptions.Item>
            <ProDescriptions.Item label="商品名称">{data?.name || '-'}</ProDescriptions.Item>
            <ProDescriptions.Item label="平台">{center}</ProDescriptions.Item>
            <ProDescriptions.Item label="商品状态">{data?.status || '-'}</ProDescriptions.Item>
            <ProDescriptions.Item label="类别">{data?.category || '-'}</ProDescriptions.Item>
            <ProDescriptions.Item label="供应商">{data?.supplier || '-'}</ProDescriptions.Item>
            <ProDescriptions.Item label="商品分类" span={3}>
              {data?.classify || '-'}
            </ProDescriptions.Item>
          </ProDescriptions>

          <Tabs
            activeKey={mainTab}
            onChange={setMainTab}
            tabBarExtraContent={<TagScopeLegend />}
            items={[
              { key: 'tags', label: '标签' },
              { key: 'history', label: '打标历史' },
              { key: 'specs', label: '子规格' },
            ]}
          />

          {mainTab === 'tags' ? (
            <div style={{ paddingTop: 8 }}>
              <EntityTagPanel
                catalog={catalog}
                tags={displayTags}
                onEdit={() => setPickerOpen(true)}
              />
            </div>
          ) : null}

          {mainTab === 'history' ? (
            <div style={{ paddingTop: 8 }}>
              {logs.length ? (
                <Timeline
                  items={logs.map((item) => ({
                    children: (
                      <div>
                        <Typography.Text type="secondary">{item.at}</Typography.Text>
                        <div>
                          {item.actor} {item.action}
                          {item.detail ? `：${item.detail}` : ''}
                        </div>
                      </div>
                    ),
                  }))}
                />
              ) : (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无打标记录" />
              )}
            </div>
          ) : null}

          {mainTab === 'specs' ? (
            <ProTable<SpecRow>
              rowKey="id"
              search={false}
              options={false}
              toolBarRender={false}
              pagination={{ ...listPagination, defaultPageSize: 10 }}
              dataSource={data?.specs || []}
              columns={[
                { title: '子规格ID', dataIndex: 'id', width: 140 },
                { title: '子规格编码', dataIndex: 'code', width: 140 },
                { title: '子规格名称', dataIndex: 'name' },
                { title: '子规格状态', dataIndex: 'status', width: 120 },
                { title: '子规格入库时间', dataIndex: 'stockInAt', width: 180 },
              ]}
            />
          ) : null}
        </Spin>
      </div>
      <TagPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={`手动打标 · ${data?.name || ''}`}
        catalog={catalog}
        mode="replace"
        value={tags}
        onSave={(next) => {
          if (!id) return;
          const saved = saveEntityTags('product', id, tags, next, username);
          setTags(saved);
          setLogs(listEntityTagLogs('product', id));
        }}
      />
    </PageContainer>
  );
};

export default ProductDetailPage;
