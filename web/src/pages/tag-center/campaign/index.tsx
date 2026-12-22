import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import { history, request, useModel } from '@umijs/max';
import { Button, Cascader } from 'antd';
import React, { useMemo, useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import {
  TagChips,
  TagLibraryDrawer,
  TagPickerModal,
  listAllTags,
  remapTagInOverrides,
  removeTagFromOverrides,
  tagKey,
  useTagCatalog,
  type TagItem,
} from '@/components/Tagging';
import { MARKETING_CENTERS } from '@/utils/centers';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import {
  ensureSeedTagLog,
  getStoredEntityTags,
  saveEntityTags,
} from '@/utils/entityTagStore';
import { centerAllowed } from '@/utils/resourceAccess';
import { useAllowedCenters } from '@/utils/useAllowedCenters';

type CampaignItem = {
  id: string;
  name: string;
  channelCode?: string;
  channelName?: string;
  promoteType?: string;
  promoteTypeLabel?: string;
  status: string;
  center?: string;
  centers?: string[];
  tags?: TagItem[];
  createdAt?: string;
  /** 兼容旧字段 */
  type?: string;
  channel?: string;
};

const PROMOTE_TYPE_OPTIONS = [
  { label: '公众号', value: 'B001' },
  { label: '服务号', value: 'B002' },
  { label: '外部小程序', value: 'B003' },
  { label: '短信', value: 'B004' },
  { label: '小程序二维码', value: 'B005' },
  { label: '外部H5', value: 'B006' },
  { label: '外部app', value: 'B007' },
  { label: '线下渠道', value: 'B008' },
];

const SEED_CAMPAIGN_ROWS: Pick<CampaignItem, 'id' | 'type' | 'channel'>[] = [
  { id: 'A1001', type: '专题', channel: '小程序' },
  { id: 'A1002', type: '渠道投放', channel: '短信' },
  { id: 'A1003', type: '节日', channel: '小程序' },
  { id: 'A1004', type: '专题', channel: '线下' },
  { id: 'A1005', type: '渠道投放', channel: '站内信' },
];

const seedTags = (row: Pick<CampaignItem, 'type' | 'channel' | 'promoteTypeLabel'>): TagItem[] => {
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

const seedTagsById = (id: string): TagItem[] => {
  const row = SEED_CAMPAIGN_ROWS.find((c) => c.id === id);
  return row ? seedTags(row) : [];
};

const CampaignTaggingPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const username = String(initialState?.currentUser?.username || 'demo');
  const { getCatalog } = useTagCatalog();
  const catalog = getCatalog('campaign');
  const { centers: allowedCenters } = useAllowedCenters();
  const actionRef = useRef<ActionType | null>(null);
  const [pageInfo, setPageInfo] = useState({ current: 1, pageSize: 10 });
  const [tagOverrides, setTagOverrides] = useState<Record<string, TagItem[]>>({});
  const [selectedRows, setSelectedRows] = useState<CampaignItem[]>([]);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerRows, setPickerRows] = useState<CampaignItem[]>([]);
  const [pickerValue, setPickerValue] = useState<TagItem[]>([]);
  const [pickerMode, setPickerMode] = useState<'replace' | 'append'>('replace');
  const [nameOptions, setNameOptions] = useState<{ label: string; value: string }[]>([]);

  const tagCascader = useMemo(
    () =>
      catalog.map((g) => ({
        label: g.group,
        value: g.group,
        children: g.tags.map((t) => ({ label: t, value: t })),
      })),
    [catalog],
  );

  const getTags = (row: CampaignItem) => {
    const stored = getStoredEntityTags('campaign', row.id);
    if (stored) return stored;
    if (tagOverrides[row.id]) return tagOverrides[row.id];
    return ensureSeedTagLog('campaign', row.id, row.tags || seedTags(row), 'demo', '2026-07-12 10:00:00');
  };

  /**
   * 列表「标签」列：完整标签（最近打标在前，预置标签补齐）。
   * 可视 2 个，其余由 TagChips 汇总成「+N」（仅计数，不提供悬停/点击）。
   */
  const getAllTags = (row: CampaignItem): TagItem[] =>
    listAllTags('campaign', row.id, getTags(row));

  const countUsage = (item: TagItem) => {
    const key = tagKey(item);
    let n = 0;
    SEED_CAMPAIGN_ROWS.forEach(({ id }) => {
      const tags = tagOverrides[id] || seedTagsById(id);
      if (tags.some((t) => tagKey(t) === key)) n += 1;
    });
    return n;
  };

  const openTagPicker = (rows: CampaignItem[], mode: 'replace' | 'append') => {
    if (!rows.length) return;
    setPickerRows(rows);
    setPickerMode(mode);
    setPickerValue(mode === 'replace' ? getTags(rows[0]) : []);
    setPickerOpen(true);
  };

  const resolveCenter = (row: CampaignItem, idx: number) =>
    row.center ||
    row.centers?.[0] ||
    MARKETING_CENTERS[idx % MARKETING_CENTERS.length];

  const columns: ProColumns<CampaignItem>[] = [
    {
      title: '专题名称',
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
      order: 4,
    },
    {
      title: '专题模式',
      dataIndex: 'promoteTypes',
      hideInTable: true,
      valueType: 'select',
      fieldProps: {
        mode: 'multiple',
        options: PROMOTE_TYPE_OPTIONS,
        maxTagCount: 'responsive',
      },
      order: 3,
    },
    {
      title: '创建时间',
      dataIndex: 'createdAtRange',
      hideInTable: true,
      valueType: 'dateTimeRange',
      order: 2,
    },
    {
      title: '活动标签',
      dataIndex: 'tagPaths',
      hideInTable: true,
      renderFormItem: () => (
        <Cascader
          options={tagCascader}
          multiple
          showSearch
          allowClear
          expandTrigger="hover"
          maxTagCount="responsive"
          showCheckedStrategy={Cascader.SHOW_CHILD}
          placeholder="分类 / 标签"
        />
      ),
      order: 1,
    },
    // —— 列表列 ——
    { title: '专题名称', dataIndex: 'name', search: false, ellipsis: true, width: 160 },
    {
      title: '平台',
      dataIndex: 'center',
      search: false,
      ellipsis: true,
      width: 120,
      render: (_, row, index) => resolveCenter(row, index),
    },
    {
      title: '专题模式',
      dataIndex: 'promoteTypeLabel',
      search: false,
      width: 140,
      render: (_, row) =>
        row.promoteTypeLabel ||
        PROMOTE_TYPE_OPTIONS.find((o) => o.value === row.promoteType)?.label ||
        '--',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      search: false,
      width: 170,
      render: (_, row) => row.createdAt || '--',
    },
    {
      title: '标签',
      dataIndex: 'tags',
      search: false,
      width: 200,
      render: (_, row) => (
        <TagChips
          tags={getAllTags(row)}
          catalog={catalog}
          maxVisible={2}
          maxWidth={false}
          emptyText="暂无标签"
        />
      ),
    },
    {
      title: '操作',
      valueType: 'option',
      search: false,
      width: 100,
      render: (_, row) => [
        <a key="tag" onClick={() => openTagPicker([row], 'replace')}>
          打标
        </a>,
        <a key="view" onClick={() => history.push(`/tag-center/campaign/view/${row.id}`)}>
          详情
        </a>,
      ],
    },
  ];

  return (
    <PageContainer title={false}>
      <ProTable<CampaignItem>
        headerTitle={
          <PageLogicTitle
            title="专题活动 · 打标"
            tip="专题活动标签可在本页直接手动打标。自动化触达请到「营销管理 · 营销活动」画布配置。"
            moduleId="tag-campaign"
          />
        }
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={listSearchProps}
        scroll={{ x: 1070 }}
        pagination={{
          ...listPagination,
          current: pageInfo.current,
          pageSize: pageInfo.pageSize,
          onChange: (current: number, pageSize: number) =>
            setPageInfo({ current, pageSize: pageSize || pageInfo.pageSize }),
        } as any}
        rowSelection={{ onChange: (_, rows) => setSelectedRows(rows) }}
        toolBarRender={() => [
          <Button key="lib" onClick={() => setLibraryOpen(true)}>
            管理标签库
          </Button>,
          <Button
            key="batchTag"
            type="primary"
            disabled={!selectedRows.length}
            onClick={() => openTagPicker(selectedRows, 'append')}
          >
            手动打标{selectedRows.length ? `（${selectedRows.length}）` : ''}
          </Button>,
        ]}
        request={async (params) => {
          const res = await request<{ data: CampaignItem[]; total: number; success: boolean }>(
            '/api/tag-center/campaigns',
            { params: { current: 1, pageSize: 200 } },
          );
          let data = res.data || [];
          // 仅展示当前用户有平台权限的专题；同平台下他人打的标签也可见
          data = data.filter((x, idx) =>
            centerAllowed(resolveCenter(x, idx), allowedCenters),
          );
          if (!nameOptions.length && data.length) {
            setNameOptions(data.map((x) => ({ label: x.name, value: x.name })));
          }

          const specialNames = (params.nameSearch as string[]) || [];
          if (specialNames.length) data = data.filter((x) => specialNames.includes(x.name));
          const promoteTypes = (params.promoteTypes as string[]) || [];
          if (promoteTypes.length) {
            data = data.filter((x) => promoteTypes.includes(String(x.promoteType)));
          }
          const createdRange = params.createdAtRange as string[] | undefined;
          if (createdRange?.[0] && createdRange?.[1]) {
            data = data.filter((x) => {
              const day = (x.createdAt || '').slice(0, 19);
              return day && day >= createdRange[0] && day <= createdRange[1];
            });
          }
          const tagPaths = (params.tagPaths as string[][]) || [];
          if (tagPaths.length) {
            const want = tagPaths.map((p) => p[p.length - 1]);
            data = data.filter((row) => {
              const tags = getTags(row).map((t) => t.tag);
              return want.every((t) => tags.includes(t));
            });
          }

          const current = Number(params.current) || 1;
          const pageSize = Number(params.pageSize) || 10;
          const start = (current - 1) * pageSize;
          return {
            data: data.slice(start, start + pageSize),
            total: data.length,
            success: true,
          };
        }}
      />
      <TagLibraryDrawer
        open={libraryOpen}
        onOpenChange={setLibraryOpen}
        kind="campaign"
        countUsage={countUsage}
        onRenameApply={(from, to) => {
          setTagOverrides((prev) => {
            const base: Record<string, TagItem[]> = { ...prev };
            SEED_CAMPAIGN_ROWS.forEach(({ id }) => {
              if (!base[id]) base[id] = seedTagsById(id);
            });
            return remapTagInOverrides(base, from, to);
          });
          actionRef.current?.reload();
        }}
        onDeleteApply={(item) => {
          setTagOverrides((prev) => {
            const base: Record<string, TagItem[]> = { ...prev };
            SEED_CAMPAIGN_ROWS.forEach(({ id }) => {
              if (!base[id]) base[id] = seedTagsById(id);
            });
            return removeTagFromOverrides(base, item);
          });
          actionRef.current?.reload();
        }}
      />
      <TagPickerModal
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        title={
          pickerRows.length > 1
            ? `手动打标 · ${pickerRows.length} 个专题`
            : `手动打标 · ${pickerRows[0]?.name || ''}`
        }
        catalog={catalog}
        mode={pickerMode}
        value={pickerValue}
        onSave={(next) => {
          if (!pickerRows.length) return;
          setTagOverrides((prev) => {
            const copy = { ...prev };
            pickerRows.forEach((row) => {
              const before = getTags(row);
              const merged =
                pickerMode === 'append'
                  ? (() => {
                      const map = new Map<string, TagItem>();
                      before.forEach((t) => map.set(tagKey(t), t));
                      next.forEach((t) => map.set(tagKey(t), t));
                      return Array.from(map.values());
                    })()
                  : next;
              copy[row.id] = saveEntityTags('campaign', row.id, before, merged, username);
            });
            return copy;
          });
          actionRef.current?.reload();
        }}
      />
    </PageContainer>
  );
};

export default CampaignTaggingPage;
