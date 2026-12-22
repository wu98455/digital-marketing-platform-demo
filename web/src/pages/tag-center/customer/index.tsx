import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import { history, request, useLocation } from '@umijs/max';
import { Button, Cascader, Checkbox, Empty, Input, Modal, Select, Space, Tag, Tooltip, message } from 'antd';
import React, { useMemo, useRef, useState } from 'react';
import CenterTags from '@/components/CenterTags';
import { PageLogicTitle } from '@/components/ModuleLogic';
import TitleWithTip from '@/components/TitleWithTip';
import {
  TagChips,
  flattenGroups,
  sortTagsByTaggedAtDesc,
  useTagCatalog,
  type TagItem,
} from '@/components/Tagging';
import { MARKETING_CENTERS } from '@/utils/centers';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import { REGION_CASCADE } from '@/utils/tagRuleTypes';
import {
  createManualMemberTagDefinition,
  getManualMemberTags,
  listManualMemberTagDefinitions,
  setManualMemberTags,
} from '@/utils/entityTagStore';

export type CustomerItem = {
  id: string;
  customerId: string;
  customerIdMasked: string;
  oneId?: string;
  name?: string;
  age?: number;
  phone?: string;
  phoneMasked: string;
  memberPhone?: string;
  email?: string;
  province?: string;
  city?: string;
  district?: string;
  gender?: string;
  birthday?: string;
  constellation?: string;
  tags?: { group: string; tags: string[] }[];
  tagInstances?: { group: string; tag: string; source?: string; taggedAt?: string }[];
  centers?: string[];
  userType?: string;
  availablePoints?: number;
  orderCount?: number;
  consumeAmount?: number;
  pointsExchangeOrderCount?: number;
  enterWay?: string;
  registeredAt?: string;
};

const seedCenters = (id: string): string[] => {
  const n = Number(String(id).replace(/\D/g, '') || 0);
  return [MARKETING_CENTERS[n % MARKETING_CENTERS.length]];
};

/** 人员标签只读展示，来源于人群标签规则命中（演示种子） */
const seedTags = (id: string): TagItem[] => {
  const n = Number(String(id).replace(/\D/g, '') || 0);
  if (n % 5 === 0) return [];
  if (n % 3 === 0) {
    return [
      { group: '消费类', tag: '近90天订单金额大于等于500', taggedAt: '2026-10-20 14:00:00' },
      { group: '行为类', tag: '近7天有登录', taggedAt: '2026-10-18 11:00:00' },
    ];
  }
  if (n % 2 === 0) {
    return [
      { group: '基础属性', tag: 'VIP001会员', taggedAt: '2026-10-19 09:30:00' },
      { group: '节日', tag: '端午重宾粽礼意向', taggedAt: '2026-09-28 16:00:00' },
    ];
  }
  return [
    { group: '消费类', tag: '可用积分大于等于1000', taggedAt: '2026-10-15 10:00:00' },
  ];
};

type Props = {
  headerTitle?: string;
};

const CustomerTaggingList: React.FC<Props> = ({ headerTitle }) => {
  const location = useLocation();
  const isPlatformMembers =
    location.pathname.startsWith('/platform-members') ||
    location.pathname.startsWith('/tag-center/customer');
  const resolvedTitle = headerTitle || (isPlatformMembers ? '会员资产' : '会员标签');
  const titleTip = isPlatformMembers
    ? '按账号平台权限展示对应平台会员；规则标签只读，列表可从手动标签库多选打标，详情仅在「手动打标」分类维护当前会员关联。'
    : '标签由人群标签规则命中产生，本页只读，不可手动打标。';
  const { getCatalog } = useTagCatalog();
  const catalog = getCatalog('customer');
  const actionRef = useRef<ActionType | null>(null);
  const [pageInfo, setPageInfo] = useState({ current: 1, pageSize: 10 });
  const [manualTagRow, setManualTagRow] = useState<CustomerItem | null>(null);
  const [manualTagSelectedIds, setManualTagSelectedIds] = useState<string[]>([]);
  const [manualTagCenters, setManualTagCenters] = useState<string[]>([]);
  const [manualTagSearch, setManualTagSearch] = useState('');
  const [manualCatalogVersion, setManualCatalogVersion] = useState(0);
  const [createManualTagOpen, setCreateManualTagOpen] = useState(false);
  const [newManualTagName, setNewManualTagName] = useState('');
  const [newManualTagDescription, setNewManualTagDescription] = useState('');

  const manualTagDefinitions = useMemo(
    () => listManualMemberTagDefinitions(),
    [manualCatalogVersion],
  );
  const filteredManualTagDefinitions = useMemo(() => {
    const keyword = manualTagSearch.trim().toLocaleLowerCase();
    if (!keyword) return manualTagDefinitions;
    return manualTagDefinitions.filter(
      (tag) =>
        tag.name.toLocaleLowerCase().includes(keyword) ||
        tag.description.toLocaleLowerCase().includes(keyword),
    );
  }, [manualTagDefinitions, manualTagSearch]);

  const viewBase = location.pathname.startsWith('/customer-asset')
    ? '/customer-asset/customer-list'
    : '/platform-members';

  const getTags = (row: CustomerItem): TagItem[] => {
    let list: TagItem[] = getManualMemberTags(row.id).map((tag) => ({
      group: '手动打标',
      tag: tag.name,
      taggedAt: tag.assignedAt,
    }));
    if (row.tagInstances?.length) {
      list = [...list, ...row.tagInstances.map((t) => ({
        group: t.group,
        tag: t.tag,
        taggedAt: t.taggedAt,
      }))];
    } else if (row.tags?.length) {
      list = [...list, ...flattenGroups(row.tags)];
    } else {
      list = [...list, ...seedTags(row.id)];
    }
    return sortTagsByTaggedAtDesc(list);
  };

  /** 手动打标可选平台 = 当前会员实际所属平台 */
  const manualTagCenterOptions = useMemo(() => {
    if (!manualTagRow) return [];
    const list = manualTagRow.centers?.length ? manualTagRow.centers : seedCenters(manualTagRow.id);
    return Array.from(new Set(list.filter(Boolean)));
  }, [manualTagRow]);

  const openManualTag = (row: CustomerItem) => {
    setManualTagRow(row);
    setManualTagSelectedIds(getManualMemberTags(row.id).map((tag) => tag.id));
    const centers = Array.from(
      new Set((row.centers?.length ? row.centers : seedCenters(row.id)).filter(Boolean)),
    );
    // 只有一个平台时默认选中；多平台需用户自行指定，避免误打在全平台身份上
    setManualTagCenters(centers.length === 1 ? centers : []);
    setManualTagSearch('');
  };

  const saveManualTag = () => {
    if (!manualTagRow) return;
    const existingIds = getManualMemberTags(manualTagRow.id).map((tag) => tag.id);
    const newlyAdded = manualTagSelectedIds.filter((id) => !existingIds.includes(id));
    if (newlyAdded.length && !manualTagCenters.length) {
      message.warning('请选择打标平台');
      return;
    }
    setManualMemberTags(manualTagRow.id, manualTagSelectedIds, manualTagCenters);
    setManualTagRow(null);
    actionRef.current?.reload();
    message.success('已更新该会员的手动标签');
  };

  const createManualTag = () => {
    const normalizedName = newManualTagName.trim().toLocaleLowerCase();
    if (flattenGroups(catalog).some((tag) => tag.tag.toLocaleLowerCase() === normalizedName)) {
      message.warning('该名称已被其他会员标签使用');
      return;
    }
    const result = createManualMemberTagDefinition({
      name: newManualTagName,
      description: newManualTagDescription,
    });
    if (result.error || !result.item) {
      message.warning(result.error || '新增手动标签失败');
      return;
    }
    setManualTagSelectedIds((prev) => [...new Set([...prev, result.item!.id])]);
    setManualCatalogVersion((version) => version + 1);
    setCreateManualTagOpen(false);
    setNewManualTagName('');
    setNewManualTagDescription('');
    message.success('已新增手动标签，并加入当前选择');
  };

  const tagCascadeOptions = useMemo(() => {
    const options = catalog.map((g) => ({
      label: g.group,
      value: g.group,
      children: g.tags.map((t) => ({ label: t, value: t })),
    }));
    if (manualTagDefinitions.length) {
      options.push({
        label: '手动打标',
        value: '手动打标',
        children: manualTagDefinitions.map((tag) => ({ label: tag.name, value: tag.name })),
      });
    }
    return options;
  }, [catalog, manualTagDefinitions]);

  const columns: ProColumns<CustomerItem>[] = [
    // —— 筛选顺序：手机号 → OneID → 标签 → 平台 → 姓名 → 地区 ——
    {
      title: '手机号',
      dataIndex: 'phone',
      hideInTable: true,
      fieldProps: { placeholder: '请输入手机号' },
      order: 9,
    },
    {
      title: '会员 OneID',
      dataIndex: 'oneIdSearch',
      hideInTable: true,
      fieldProps: { placeholder: '如 OID202608120001' },
      order: 8,
    },
    {
      title: '标签',
      dataIndex: 'tagPaths',
      hideInTable: true,
      valueType: 'cascader',
      order: 7,
      fieldProps: {
        multiple: true,
        allowClear: true,
        changeOnSelect: false,
        expandTrigger: 'hover',
        showSearch: true,
        maxTagCount: 'responsive',
        placeholder: '分类 / 标签（可多选、可搜索）',
        options: tagCascadeOptions,
        showCheckedStrategy: Cascader.SHOW_CHILD,
        popupClassName: 'platform-members-tag-cascader-popup',
      },
    },
    {
      title: '平台',
      dataIndex: 'centerSearch',
      hideInTable: true,
      valueType: 'select',
      order: 5,
      valueEnum: Object.fromEntries(MARKETING_CENTERS.map((c) => [c, { text: c }])),
    },
    {
      title: '姓名',
      dataIndex: 'nameSearch',
      hideInTable: true,
      fieldProps: { placeholder: '请输入姓名' },
      order: 4,
    },
    {
      title: '地区',
      dataIndex: 'regionPaths',
      hideInTable: true,
      valueType: 'cascader',
      order: 1,
      fieldProps: {
        multiple: true,
        allowClear: true,
        changeOnSelect: true,
        expandTrigger: 'hover',
        showSearch: true,
        maxTagCount: 'responsive',
        placeholder: '请选择省 / 市 / 区（可多选）',
        options: REGION_CASCADE,
        showCheckedStrategy: Cascader.SHOW_CHILD,
      },
    },
    // —— 列表列 ——
    {
      title: '序号',
      dataIndex: 'index',
      search: false,
      width: 64,
      fixed: 'left',
      render: (_, __, index) => (pageInfo.current - 1) * pageInfo.pageSize + index + 1,
    },
    {
      title: '会员 OneID',
      dataIndex: 'oneId',
      search: false,
      width: 150,
      fixed: 'left',
      render: (_, row) =>
        row.oneId || `OID20260812${String(row.id).replace(/\D/g, '').padStart(4, '0')}`,
    },
    {
      title: '姓名',
      dataIndex: 'name',
      search: false,
      width: 88,
      render: (v) => v || '--',
    },
    {
      title: '手机号',
      dataIndex: 'phoneMasked',
      search: false,
      width: 150,
      render: (_, row) => row.phoneMasked || '--',
    },
    {
      title: '平台',
      dataIndex: 'centers',
      search: false,
      width: 160,
      render: (_, row) => (
        <CenterTags centers={row.centers?.length ? row.centers : seedCenters(row.id)} />
      ),
    },
    {
      title: (
        <TitleWithTip
          title="标签"
          tip="列表显示最近打上的 3 个标签，其余以「+N」汇总；点进详情可看该会员的全部标签。"
        />
      ),
      dataIndex: 'tags',
      search: false,
      width: 340,
      render: (_, row) => (
        <TagChips
          tags={getTags(row)}
          catalog={catalog}
          maxWidth={false}
          onTagClick={(item) =>
            history.push(
              `/tag-center/detail/${encodeURIComponent(item.group)}/${encodeURIComponent(item.tag)}`,
            )
          }
          maxVisible={3}
          emptyText="暂无标签"
        />
      ),
    },
    {
      title: '操作',
      valueType: 'option',
      search: false,
      width: 150,
      fixed: 'right',
      render: (_, row) => [
        <Space key="actions" size={12}>
          <a onClick={() => history.push(`${viewBase}/view/${row.id}`)}>详情</a>
          <a onClick={() => openManualTag(row)}>手动打标</a>
        </Space>,
      ],
    },
  ];

  return (
    <PageContainer title={false}>
      <style>{`
        .platform-members-tag-cascader-popup .ant-cascader-menu {
          height: 240px !important;
          max-height: 240px !important;
          min-width: max-content;
          width: auto;
        }
        .platform-members-tag-cascader-popup .ant-cascader-menu-item {
          white-space: nowrap;
        }
      `}      </style>
      <ProTable<CustomerItem>
        headerTitle={
          isPlatformMembers ? (
            <PageLogicTitle title={resolvedTitle} tip={titleTip} moduleId="platform-members" />
          ) : (
            <TitleWithTip title={resolvedTitle} tip={titleTip} />
          )
        }
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={{ ...listSearchProps, defaultColsNumber: 8 }}
        scroll={{ x: 1200 }}
        pagination={{
          ...listPagination,
          current: pageInfo.current,
          pageSize: pageInfo.pageSize,
          onChange: (current: number, pageSize: number) =>
            setPageInfo({ current, pageSize: pageSize || pageInfo.pageSize }),
        } as any}
        request={async (params) => {
          const tagPaths = (params.tagPaths as string[][] | undefined) || [];
          const tagKeys = tagPaths
            .filter((p) => p?.length >= 2)
            .map((p) => `${p[0]}::${p[p.length - 1]}`);
          const regionPaths = (params.regionPaths as string[][] | undefined) || [];
          const res = await request<{
            data: CustomerItem[];
            total: number;
            success: boolean;
          }>('/api/customer-asset/customers', {
            params: {
              ...params,
              name: params.nameSearch || params.name,
              phone: params.phone,
              oneId: params.oneIdSearch,
              center: params.centerSearch,
              tagKeys: tagKeys.join(','),
              regionPath: regionPaths.map((p) => p.join('/')).join('|'),
            },
          });
          let data = res.data || [];
          if (tagKeys.length) {
            data = data.filter((row) => {
              const set = new Set(getTags(row).map((t) => `${t.group}::${t.tag}`));
              return tagKeys.every((k) => set.has(k));
            });
          }
          return { ...res, data, total: tagKeys.length ? data.length : res.total };
        }}
      />
      <Modal
        open={!!manualTagRow}
        title={
          manualTagRow ? (
            <TitleWithTip
              title={`手动打标 · ${manualTagRow.name || manualTagRow.customerIdMasked}`}
              tip="选择要关联到当前会员的手动标签；取消勾选会从当前会员移除，不影响其他会员。打标时选择的平台即为该标签在该会员上的归属平台。"
            />
          ) : (
            '手动打标'
          )
        }
        okText="保存"
        cancelText="取消"
        onOk={saveManualTag}
        onCancel={() => setManualTagRow(null)}
        destroyOnClose
      >
        <div style={{ marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 500 }}>
            <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>打标平台
          </span>
          <Checkbox
            checked={
              manualTagCenterOptions.length > 0 && manualTagCenters.length === manualTagCenterOptions.length
            }
            indeterminate={
              manualTagCenters.length > 0 && manualTagCenters.length < manualTagCenterOptions.length
            }
            onChange={(event) =>
              setManualTagCenters(event.target.checked ? [...manualTagCenterOptions] : [])
            }
          >
            全选（共 {manualTagCenterOptions.length} 个）
          </Checkbox>
        </div>
        <Select
          mode="multiple"
          allowClear
          style={{ width: '100%', marginBottom: 16 }}
          value={manualTagCenters}
          onChange={(next) => setManualTagCenters(next)}
          options={manualTagCenterOptions.map((center) => ({ label: center, value: center }))}
          placeholder="请选择该标签归属的平台（可多选）"
          maxTagCount="responsive"
        />
        <Input.Search
          allowClear
          value={manualTagSearch}
          onChange={(event) => setManualTagSearch(event.target.value)}
          placeholder="搜索手动标签名称或描述"
        />
        <div style={{ marginTop: 16, maxHeight: 300, overflowY: 'auto' }}>
          {filteredManualTagDefinitions.length ? (
            <Space size={[8, 8]} wrap>
              {filteredManualTagDefinitions.map((tag) => {
                const checked = manualTagSelectedIds.includes(tag.id);
                return (
                  <Tooltip key={tag.id} title={tag.description || undefined}>
                    <Tag.CheckableTag
                      checked={checked}
                      onChange={(nextChecked) =>
                        setManualTagSelectedIds((prev) =>
                          nextChecked
                            ? [...new Set([...prev, tag.id])]
                            : prev.filter((id) => id !== tag.id),
                        )
                      }
                      style={{
                        margin: 0,
                        padding: '4px 10px',
                        border: checked ? '1px solid #1677ff' : '1px solid rgba(127,127,127,0.3)',
                        borderRadius: 16,
                      }}
                    >
                      {tag.name}
                    </Tag.CheckableTag>
                  </Tooltip>
                );
              })}
            </Space>
          ) : (
            <Empty
              image={Empty.PRESENTED_IMAGE_SIMPLE}
              description={manualTagDefinitions.length ? '没有匹配的手动标签' : '暂无手动标签，请先新增'}
            />
          )}
        </div>
        <Space style={{ marginTop: 12 }}>
          <Button type="link" style={{ paddingInline: 0 }} onClick={() => setCreateManualTagOpen(true)}>
            新增手动标签
          </Button>
          <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
            新增后会进入会员标签列表的「手动打标」分类
          </span>
        </Space>
      </Modal>
      <Modal
        open={createManualTagOpen}
        title="新增手动标签"
        okText="新增并选中"
        cancelText="取消"
        onOk={createManualTag}
        onCancel={() => setCreateManualTagOpen(false)}
        destroyOnClose
      >
        <div style={{ marginBottom: 8, fontWeight: 500 }}>标签名称</div>
        <Input
          maxLength={60}
          value={newManualTagName}
          onChange={(event) => setNewManualTagName(event.target.value)}
          placeholder="请输入标签名称"
          style={{ marginBottom: 16 }}
        />
        <div style={{ marginBottom: 8, fontWeight: 500 }}>描述</div>
        <Input.TextArea
          maxLength={200}
          value={newManualTagDescription}
          onChange={(event) => setNewManualTagDescription(event.target.value)}
          placeholder="请输入标签描述（选填）"
          rows={3}
        />
      </Modal>
    </PageContainer>
  );
};

export default CustomerTaggingList;
