import { PageContainer, ProDescriptions } from '@ant-design/pro-components';
import { request, useModel, useParams } from '@umijs/max';
import { Button, Empty, Spin, Tabs, Timeline, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import TitleWithTip from '@/components/TitleWithTip';
import {
  TagPickerModal,
  TagScopeLegend,
  mergePresetTags,
  useTagCatalog,
  type TagItem,
} from '@/components/Tagging';
import { MARKETING_CENTERS } from '@/utils/centers';
import {
  ensureSeedTagLog,
  getStoredEntityTags,
  listEntityTagLogs,
  saveEntityTags,
  type EntityTagLog,
} from '@/utils/entityTagStore';
import { pageHeader } from '@/utils/pageHeader';
import EntityTagPanel from '../components/EntityTagPanel';

const PROMOTE_TYPE_MAP: Record<string, string> = {
  B001: '公众号',
  B002: '服务号',
  B003: '外部小程序',
  B004: '短信',
  B005: '小程序二维码',
  B006: '外部H5',
  B007: '外部app',
  B008: '线下渠道',
};

type CampaignDetail = {
  id: string;
  name: string;
  channelCode?: string;
  channelName?: string;
  channel?: string;
  status?: string;
  center?: string;
  centers?: string[];
  promoteType?: string;
  promoteTypeLabel?: string;
  tags?: TagItem[];
  type?: string;
};

const seedTags = (row: CampaignDetail): TagItem[] => {
  if (row.type?.includes('节日')) return [{ group: '活动类型', tag: '节日大促' }];
  if (row.channel?.includes('短信') || row.promoteTypeLabel === '短信') {
    return [
      { group: '触达渠道', tag: '短信' },
      { group: '目标客群', tag: '沉默召回' },
    ];
  }
  return [
    { group: '活动类型', tag: '景区专题' },
    { group: '触达渠道', tag: '小程序' },
  ];
};

const CampaignDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { initialState } = useModel('@@initialState');
  const username = String(initialState?.currentUser?.username || 'demo');
  const { getCatalog } = useTagCatalog();
  const catalog = getCatalog('campaign');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<CampaignDetail>();
  const [tags, setTags] = useState<TagItem[]>([]);
  const [logs, setLogs] = useState<EntityTagLog[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mainTab, setMainTab] = useState('tags');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    request<{ data: CampaignDetail[] }>('/api/tag-center/campaigns', {
      params: { current: 1, pageSize: 200 },
    })
      .then((res) => {
        const hit = (res.data || []).find((x) => String(x.id) === String(id));
        const row = hit || { id, name: `专题 ${id}` };
        setData(row);
        const stored = id ? getStoredEntityTags('campaign', id) : undefined;
        const base = stored || (Array.isArray(row.tags) && row.tags.length ? row.tags : seedTags(row));
        const stamped = id ? ensureSeedTagLog('campaign', id, base) : base;
        setTags(stamped);
        if (id) setLogs(listEntityTagLogs('campaign', id));
      })
      .finally(() => setLoading(false));
  }, [id]);

  const center = data?.center || data?.centers?.[0] || MARKETING_CENTERS[0];

  /** 预置标签（DWD，只读）+ 自定义标签（本页打标）合并展示；编辑只作用于自定义标签 */
  const displayTags = useMemo(
    () => mergePresetTags('campaign', String(id || ''), tags),
    [id, tags],
  );
  const promoteLabel =
    data?.promoteTypeLabel ||
    (data?.promoteType ? PROMOTE_TYPE_MAP[data.promoteType] : undefined) ||
    '-';

  return (
    <PageContainer
      {...pageHeader({
        title: (
          <TitleWithTip title="专题活动详情" tip="专题活动标签可在本页直接手动打标。" />
        ),
        backTo: '/tag-center/campaign',
        crumbs: [
          { title: '数据打标', path: '/tag-center/list' },
          { title: '专题活动', path: '/tag-center/campaign' },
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
            <ProDescriptions.Item label="专题名称">{data?.name || '-'}</ProDescriptions.Item>
            <ProDescriptions.Item label="平台">{center}</ProDescriptions.Item>
            <ProDescriptions.Item label="专题模式">{promoteLabel}</ProDescriptions.Item>
          </ProDescriptions>

          <Tabs
            activeKey={mainTab}
            onChange={setMainTab}
            tabBarExtraContent={<TagScopeLegend />}
            items={[
              { key: 'tags', label: '标签' },
              { key: 'history', label: '打标历史' },
            ]}
          />
          {mainTab === 'tags' ? (
            <div style={{ paddingTop: 8 }}>
              <EntityTagPanel catalog={catalog} tags={displayTags} onEdit={() => setPickerOpen(true)} />
            </div>
          ) : (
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
          )}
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
          const saved = saveEntityTags('campaign', id, tags, next, username);
          setTags(saved);
          setLogs(listEntityTagLogs('campaign', id));
        }}
      />
    </PageContainer>
  );
};

export default CampaignDetailPage;
