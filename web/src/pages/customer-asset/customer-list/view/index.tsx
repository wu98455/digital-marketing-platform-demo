import { PageContainer, ProDescriptions, ProTable } from '@ant-design/pro-components';
import { history, request, useLocation, useParams } from '@umijs/max';
import { Button, Card, Checkbox, Col, Empty, Input, Modal, Row, Select, Space, Spin, Tabs, Tag, Tooltip, Typography, message } from 'antd';
import dayjs from 'dayjs';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CUSTOMER_TAG_CATALOG,
  TagChips,
  flattenGroups,
  sortTagsByTaggedAtDesc,
  useTagCatalog,
  type TagItem,
} from '@/components/Tagging';
import { MaskedPhone, MaskedPhoneScope } from '@/components/MaskedPhone';
import TitleWithTip from '@/components/TitleWithTip';
import { MARKETING_CENTERS } from '@/utils/centers';
import { listPagination } from '@/utils/listSearch';
import { pageHeader } from '@/utils/pageHeader';
import EditCustomerTagsModal, {
  type TagGroup,
} from '../components/EditCustomerTagsModal';
import {
  createManualMemberTagDefinition,
  deleteManualMemberTag,
  getManualMemberTags,
  listManualMemberTagDefinitions,
  setManualMemberTags,
} from '@/utils/entityTagStore';

type HitTag = { group: string; tag: string; taggedAt?: string };

/** 分类侧栏用：每组内标签带打标时间，便于组内按时间倒序 */
type HitTagGroup = { group: string; tags: HitTag[] };

type MarketingEvent = {
  activityId: string;
  activityName: string;
  crowdName: string;
  channel: string;
  touchStatus?: string;
  visited?: string;
  participated?: string;
  converted?: string;
  executedAt: string;
};

type DynamicRow = {
  id: string;
  time: string;
  type: string;
  content: string;
  activityId?: string;
  activityName?: string;
};

type OrderRow = {
  orderNo: string;
  /** 平台（8 大平台之一） */
  platform: string;
  /** 兼容旧字段 */
  store?: string;
  productName: string;
  amount: number;
  status: string;
  time: string;
  couponName?: string;
  reviewScore?: number;
  reviewContent?: string;
};

function orderPlatform(row: OrderRow) {
  return row.platform || row.store || '';
}

const TAG_GROUP_ORDER = (() => {
  const groups = CUSTOMER_TAG_CATALOG.map((g) => g.group);
  const secondaryIndex = groups.indexOf('二次打标');
  groups.splice(secondaryIndex >= 0 ? secondaryIndex : groups.length, 0, '手动打标');
  return groups;
})();

/** 详情内列表：默认展开 3 个常用筛选项 */
const detailListSearch = {
  labelWidth: 90 as const,
  span: 8,
  defaultColsNumber: 3,
  defaultCollapsed: true,
};

const DYN_TYPE_ENUM = {
  不限: { text: '不限' },
  登录: { text: '登录' },
  浏览: { text: '浏览' },
  加购: { text: '加购' },
  订单: { text: '订单' },
  优惠券: { text: '优惠券' },
  评价: { text: '评价' },
  积分: { text: '积分' },
  等级: { text: '等级' },
};

function groupHitTags(hits: HitTag[]): HitTagGroup[] {
  const map = new Map<string, HitTag[]>();
  for (const g of TAG_GROUP_ORDER) map.set(g, []);
  for (const t of hits) {
    if (!map.has(t.group)) map.set(t.group, []);
    const list = map.get(t.group)!;
    if (!list.some((x) => x.tag === t.tag)) list.push(t);
  }
  const ordered = TAG_GROUP_ORDER.map((group) => ({
    group,
    tags: sortTagsByTaggedAtDesc(map.get(group) || []),
  })).concat(
    [...map.keys()]
      .filter((g) => !TAG_GROUP_ORDER.includes(g))
      .map((group) => ({
        group,
        tags: sortTagsByTaggedAtDesc(map.get(group) || []),
      })),
  );
  return ordered;
}

const CustomerViewPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { getCatalog } = useTagCatalog();
  const catalog = getCatalog('customer');
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<any>();
  const [mainTab, setMainTab] = useState('tags');
  const [tagGroupKey, setTagGroupKey] = useState(TAG_GROUP_ORDER[0] || '行为类');
  const [tagEditOpen, setTagEditOpen] = useState(false);
  const [manualTagOpen, setManualTagOpen] = useState(false);
  const [manualTagSelectedIds, setManualTagSelectedIds] = useState<string[]>([]);
  const [manualTagCenters, setManualTagCenters] = useState<string[]>([]);
  const [manualTagSearch, setManualTagSearch] = useState('');
  const [createManualTagOpen, setCreateManualTagOpen] = useState(false);
  const [newManualTagName, setNewManualTagName] = useState('');
  const [newManualTagDescription, setNewManualTagDescription] = useState('');
  const [manualTagVersion, setManualTagVersion] = useState(0);

  const fromPlatformMembers =
    location.pathname.startsWith('/platform-members') ||
    location.pathname.startsWith('/tag-center/customer');
  const backPath = fromPlatformMembers
    ? '/platform-members'
    : '/customer-asset/customer-list';
  const crumbs = fromPlatformMembers
    ? [
        { title: '会员资产', path: '/platform-members' },
        { title: '会员详情' },
      ]
    : [
        { title: '客户列表', path: '/customer-asset/customer-list' },
        { title: '客户详情' },
      ];

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    request(`/api/customer-asset/customers/${id}`)
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [id]);

  /** 平台身份：平台取基本信息「平台」列，保证两处一致；只有文旅荟有会员等级，其余平台等级显示 - - */
  const platformIdentities = useMemo(() => {
    const centers: string[] = Array.from(
      new Set((data?.centers || []).map((c: string) => String(c)).filter(Boolean)),
    );
    const known = new Map<string, { level?: string; memberId?: string }>(
      (data?.platformMembers || []).map((row: { platform: string; level?: string; memberId?: string }) => [
        row.platform,
        row,
      ]),
    );
    const platforms = centers.length ? centers : Array.from(known.keys());
    const seed = String(data?.oneId || data?.id || 'member');
    const hashId = (raw: string) => {
      let h = 2166136261;
      let out = '';
      for (let i = 0; i < 32; i += 1) {
        h = ((h ^ raw.charCodeAt(i % raw.length)) * 16777619) >>> 0;
        out += (h % 16).toString(16);
      }
      return out;
    };
    return platforms.map((platform) => {
      const hit = known.get(platform);
      return {
        platform,
        level:
          platform === '文旅荟'
            ? hit?.level ||
              ['雾都新手', '火锅英雄', '桥都行者', '山城游侠', '8D宗师'][
                parseInt(hashId(seed).slice(0, 2), 16) % 5
              ]
            : '- -',
        memberId: hit?.memberId || hashId(`${seed}-${platform}`),
      };
    });
  }, [data]);

  const customTags: TagGroup[] = data?.customTags || [];
  const hitTags: HitTag[] =
    data?.tagInstances?.length > 0
      ? data.tagInstances.map(
          (t: { group: string; tag: string; taggedAt?: string }) => ({
            group: t.group,
            tag: t.tag,
            taggedAt: t.taggedAt,
          }),
        )
      : flattenGroups(customTags);

  const manualTags = useMemo(
    () => (id ? getManualMemberTags(id) : []),
    [id, manualTagVersion],
  );
  const manualTagDefinitions = useMemo(
    () => listManualMemberTagDefinitions(),
    [manualTagVersion],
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
  const tagGroups = useMemo(
    () =>
      groupHitTags([
        ...hitTags,
        ...manualTags.map((tag) => ({
          group: '手动打标',
          tag: tag.name,
          taggedAt: tag.assignedAt,
        })),
      ]),
    [hitTags, manualTags],
  );
  const activeTagGroup =
    tagGroups.find((g) => g.group === tagGroupKey) || tagGroups[0];

  const activeGroupChips: TagItem[] = useMemo(
    () =>
      (activeTagGroup?.tags || []).map((t) => ({
        group: activeTagGroup!.group,
        tag: t.tag,
        taggedAt: t.taggedAt,
      })),
    [activeTagGroup],
  );

  const editTagValue: TagGroup[] = useMemo(() => {
    if (customTags.length) return customTags;
    return tagGroups
      .filter((g) => g.tags.length)
      .map((g) => ({ group: g.group, tags: g.tags.map((t) => t.tag) }));
  }, [customTags, tagGroups]);

  const oneId =
    data?.oneId ||
    `OID20260812${String(id || '').replace(/\D/g, '').padStart(4, '0')}`;

  /** 手动打标可选平台 = 当前会员实际所属平台 */
  const memberCenters = useMemo(
    () => Array.from(new Set((data?.centers || []).filter(Boolean) as string[])),
    [data],
  );

  const openManualTagModal = () => {
    setManualTagSelectedIds(manualTags.map((tag) => tag.id));
    setManualTagCenters(memberCenters.length === 1 ? memberCenters : []);
    setManualTagSearch('');
    setManualTagOpen(true);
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
    setManualTagVersion((value) => value + 1);
    setCreateManualTagOpen(false);
    setNewManualTagName('');
    setNewManualTagDescription('');
    message.success('已新增手动标签，并加入当前选择');
  };

  const submitManualTags = () => {
    if (!id) return;
    const existingIds = manualTags.map((tag) => tag.id);
    const newlyAdded = manualTagSelectedIds.filter((tagId) => !existingIds.includes(tagId));
    if (newlyAdded.length && !manualTagCenters.length) {
      message.warning('请选择打标平台');
      return;
    }
    setManualMemberTags(String(id), manualTagSelectedIds, manualTagCenters);
    setManualTagOpen(false);
    setManualTagVersion((value) => value + 1);
    message.success('已更新当前会员的手动标签');
  };

  return (
    <PageContainer
      {...pageHeader({
        title: fromPlatformMembers ? '会员详情' : '客户详情',
        backTo: backPath,
        crumbs,
      })}
    >
      <div className="panel-surface" style={{ padding: 24 }}>
        <Spin spinning={loading}>
          <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
            基本信息
          </Typography.Text>
          <ProDescriptions column={3} size="small" style={{ marginBottom: 16 }}>
            <ProDescriptions.Item label="会员 OneID">{oneId}</ProDescriptions.Item>
            <ProDescriptions.Item label="姓名">{data?.name || '-'}</ProDescriptions.Item>
            <ProDescriptions.Item label="手机号">
              <MaskedPhoneScope>
                <MaskedPhone
                  rowKey={data?.id || 'detail'}
                  masked={data?.phoneMasked}
                  plain={(data as any)?.phone}
                />
              </MaskedPhoneScope>
            </ProDescriptions.Item>
            <ProDescriptions.Item
              label={
                <TitleWithTip title="下单数量" tip="该用户在所有平台的订单总和" />
              }
            >
              {data?.orderCount ?? '-'}
            </ProDescriptions.Item>
            <ProDescriptions.Item
              label={
                <TitleWithTip
                  title="消费金额（元）"
                  tip="历史累计消费金额（包含取消交易和待支付）"
                />
              }
            >
              {data?.consumeAmount == null
                ? '-'
                : Number(data.consumeAmount).toLocaleString(undefined, {
                    minimumFractionDigits: 2,
                  })}
            </ProDescriptions.Item>
            <ProDescriptions.Item
              label={
                <TitleWithTip
                  title="首次注册时间"
                  tip={
                    fromPlatformMembers
                      ? `取「${
                          (data?.centers || [])[0] || '首次注册所在平台'
                        }」的首次注册时间（当前绑定平台中最早注册的那个）`
                      : '该会员的首次注册时间'
                  }
                />
              }
            >
              {data?.registeredAt || '-'}
            </ProDescriptions.Item>
            <ProDescriptions.Item label="平台">
              {(data?.centers || []).join('、') || '-'}
            </ProDescriptions.Item>
          </ProDescriptions>

          <Tabs
            activeKey={mainTab}
            onChange={setMainTab}
            items={[
              { key: 'tags', label: '标签' },
              { key: 'marketing', label: '营销事件' },
              { key: 'dynamics', label: '会员动态' },
              { key: 'member', label: '平台身份' },
              { key: 'orders', label: '订单信息' },
            ]}
          />

          {mainTab === 'tags' && (
            <Row gutter={16}>
              <Col span={5}>
                <Card size="small" styles={{ body: { padding: 0 } }}>
                  {tagGroups.map((g) => (
                    <div
                      key={g.group}
                      onClick={() => setTagGroupKey(g.group)}
                      style={{
                        padding: '10px 12px',
                        cursor: 'pointer',
                        background: tagGroupKey === g.group ? '#e6f4ff' : undefined,
                        color: tagGroupKey === g.group ? '#1677ff' : undefined,
                      }}
                    >
                      {g.group}
                      {g.tags?.length ? (
                        <Typography.Text type="secondary" style={{ marginLeft: 6 }}>
                          ({g.tags.length})
                        </Typography.Text>
                      ) : null}
                    </div>
                  ))}
                </Card>
              </Col>
              <Col span={19}>
                <Card
                  size="small"
                  title={
                    <TitleWithTip
                      title={activeTagGroup?.group || '标签'}
                      tip="本分类下按打标时间排列：左边最新，右边较早；一行排满后自动换行。"
                    />
                  }
                  extra={
                    activeTagGroup?.group === '手动打标' ? (
                      <a onClick={openManualTagModal}>手动打标</a>
                    ) : fromPlatformMembers ? null : (
                      <a onClick={() => setTagEditOpen(true)}>编辑标签</a>
                    )
                  }
                >
                  {activeTagGroup?.group === '手动打标' ? (
                    manualTags.length ? (
                      <Space size={[8, 8]} wrap style={{ width: '100%' }}>
                        {manualTags.map((tag) => (
                          <Tooltip
                            key={tag.id}
                            title={
                              <div>
                                <div>{tag.description || '暂无描述'}</div>
                                <div>
                                  打标平台：
                                  {tag.centers?.length
                                    ? tag.centers.join('、')
                                    : (data?.centers || []).join('、') || '—'}
                                </div>
                              </div>
                            }
                          >
                            <Tag
                              color="blue"
                              closable
                              style={{ cursor: 'pointer' }}
                              onClick={() =>
                                history.push(
                                  `/tag-center/detail/${encodeURIComponent('手动打标')}/${encodeURIComponent(tag.name)}`,
                                )
                              }
                              onClose={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                Modal.confirm({
                                  title: `从当前会员移除「${tag.name}」？`,
                                  content: '只解除该会员与标签的关联，不会删除标签定义，也不影响其他会员。',
                                  okText: '确认移除',
                                  cancelText: '取消',
                                  okButtonProps: { danger: true },
                                  onOk: () => {
                                    deleteManualMemberTag(String(id), tag.id);
                                    setManualTagVersion((value) => value + 1);
                                    message.success('已从当前会员移除手动标签');
                                  },
                                });
                              }}
                            >
                              {tag.name}
                            </Tag>
                          </Tooltip>
                        ))}
                      </Space>
                    ) : (
                      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无手动标签" />
                    )
                  ) : activeGroupChips.length ? (
                    <TagChips
                      tags={activeGroupChips}
                      catalog={catalog}
                      onTagClick={(item) =>
                        history.push(
                          `/tag-center/detail/${encodeURIComponent(item.group)}/${encodeURIComponent(item.tag)}`,
                        )
                      }
                      maxVisible={999}
                      hideMore
                      maxWidth={false}
                    />
                  ) : (
                    <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无标签" />
                  )}
                </Card>
              </Col>
            </Row>
          )}

          {mainTab === 'marketing' && (
            <ProTable<MarketingEvent>
              search={detailListSearch}
              options={false}
              pagination={listPagination}
              params={{ ready: Boolean(data) }}
              rowKey={(r) => `${r.activityId}-${r.executedAt}-${r.channel}`}
              request={async (params) => {
                let list = [...(data?.marketingEvents || [])] as MarketingEvent[];
                const name = String(params.activityNameKw || '').trim();
                if (name) list = list.filter((x) => x.activityName.includes(name));
                if (params.channel && params.channel !== '不限') {
                  list = list.filter((x) => x.channel === params.channel);
                }
                if (params.resultFilter && params.resultFilter !== '不限') {
                  list = list.filter((x) => x.result === params.resultFilter);
                }
                return { data: list, success: true, total: list.length };
              }}
              columns={[
                { title: '活动名称', dataIndex: 'activityNameKw', hideInTable: true },
                {
                  title: '触达渠道',
                  dataIndex: 'channel',
                  hideInTable: true,
                  valueType: 'select',
                  initialValue: '不限',
                  valueEnum: {
                    不限: { text: '不限' },
                    短信: { text: '短信' },
                    小程序发券: { text: '小程序发券' },
                    小程序发券: { text: '小程序发券' },
                    加积分: { text: '加积分' },
                    充值: { text: '充值' },
                    订阅消息推送: { text: '订阅消息推送' },
                  },
                },
                {
                  title: '活动名称',
                  dataIndex: 'activityName',
                  search: false,
                  ellipsis: true,
                  render: (_, row) => (
                    <a
                      onClick={() =>
                        history.push(`/crowd-marketing/activity/report/${row.activityId}`)
                      }
                    >
                      {row.activityName}
                    </a>
                  ),
                },
                {
                  title: '触达渠道',
                  dataIndex: 'channelDisplay',
                  search: false,
                  width: 132,
                  render: (_, row) => row.channel,
                },
                { title: '会员触达状态', dataIndex: 'touchStatus', search: false, width: 132, render: (value) => <Tag color={value === '已触达' ? 'success' : 'default'}>{value || '未触达'}</Tag> },
                { title: '是否访问', dataIndex: 'visited', search: false, width: 100, render: (value) => value || '否' },
                { title: '是否参与', dataIndex: 'participated', search: false, width: 100, render: (value) => value || '否' },
                { title: '是否转化', dataIndex: 'converted', search: false, width: 100, render: (value) => value || '否' },
                { title: '运行时间', dataIndex: 'executedAt', search: false, width: 176 },
              ]}
            />
          )}

          {mainTab === 'dynamics' && (
            <ProTable<DynamicRow>
              search={detailListSearch}
              options={false}
              pagination={listPagination}
              params={{ ready: Boolean(data) }}
              rowKey="id"
              request={async (params) => {
                let list = [...(data?.dynamics || [])] as DynamicRow[];
                if (params.typeFilter && params.typeFilter !== '不限') {
                  list = list.filter((x) => x.type === params.typeFilter);
                }
                const kw = String(params.keyword || '').trim();
                if (kw) {
                  list = list.filter(
                    (x) => x.content.includes(kw) || (x.activityName || '').includes(kw),
                  );
                }
                const range = params.timeRange as string[] | undefined;
                if (range?.[0] && range?.[1]) {
                  const start = range[0].slice(0, 10);
                  const end = range[1].slice(0, 10);
                  list = list.filter((x) => {
                    const d = x.time.slice(0, 10);
                    return d >= start && d <= end;
                  });
                }
                return { data: list, success: true, total: list.length };
              }}
              columns={[
                {
                  title: '类型',
                  dataIndex: 'typeFilter',
                  hideInTable: true,
                  valueType: 'select',
                  initialValue: '不限',
                  valueEnum: DYN_TYPE_ENUM,
                },
                {
                  title: '时间（最近30天）',
                  dataIndex: 'timeRange',
                  hideInTable: true,
                  valueType: 'dateRange',
                  fieldProps: {
                    disabledDate: (current: dayjs.Dayjs) =>
                      current.isBefore(dayjs().subtract(30, 'day'), 'day') || current.isAfter(dayjs(), 'day'),
                  },
                },
                { title: '关键词', dataIndex: 'keyword', hideInTable: true },
                { title: '时间', dataIndex: 'time', hideInSearch: true, width: 170 },
                { title: '类型', dataIndex: 'type', hideInSearch: true, width: 90 },
                {
                  title: '内容',
                  dataIndex: 'content',
                  hideInSearch: true,
                  render: (_, row) => (
                    <span>
                      {row.content}
                      {row.activityId && row.activityName ? (
                        <>
                          {' '}
                          <Typography.Text type="secondary">来源：</Typography.Text>
                          <a
                            onClick={() =>
                              history.push(`/crowd-marketing/activity/report/${row.activityId}`)
                            }
                          >
                            {row.activityName}
                          </a>
                        </>
                      ) : null}
                    </span>
                  ),
                },
              ]}
            />
          )}

          {mainTab === 'member' && (
            <ProTable
              search={false}
              options={false}
              pagination={false}
              rowKey={(r) => `${r.platform}-${r.memberId}`}
              dataSource={platformIdentities}
              columns={[
                { title: '平台', dataIndex: 'platform' },
                {
                  title: (
                    <TitleWithTip
                      title="会员等级"
                      tip="只有文旅荟平台有会员等级；其他平台显示 - -，同一会员存在多个平台身份时按平台逐行展示。"
                    />
                  ),
                  dataIndex: 'level',
                  width: 120,
                },
                {
                  title: '会员ID',
                  dataIndex: 'memberId',
                  ellipsis: true,
                  render: (_, row) => (
                    <Typography.Text
                      copyable={{
                        text: row.memberId,
                        onCopy: () => message.success('已复制'),
                      }}
                    >
                      {row.memberId}
                    </Typography.Text>
                  ),
                },
              ]}
              locale={{ emptyText: '暂无会员资产信息' }}
            />
          )}

          {mainTab === 'orders' && (
            <ProTable<OrderRow>
              search={detailListSearch}
              options={{ reload: true, setting: true }}
              pagination={listPagination}
              params={{ ready: Boolean(data) }}
              rowKey="orderNo"
              request={async (params) => {
                let list = [...(data?.orders || [])] as OrderRow[];
                if (params.platformFilter && params.platformFilter !== '不限') {
                  list = list.filter(
                    (x) => orderPlatform(x) === String(params.platformFilter),
                  );
                }
                if (params.statusFilter && params.statusFilter !== '不限') {
                  list = list.filter((x) => x.status === params.statusFilter);
                }
                const product = String(params.productFilter || '').trim();
                if (product) {
                  list = list.filter(
                    (x) =>
                      x.productName.includes(product) ||
                      x.orderNo.includes(product) ||
                      (x.couponName || '').includes(product),
                  );
                }
                return { data: list, success: true, total: list.length };
              }}
              columns={[
                {
                  title: '平台',
                  dataIndex: 'platformFilter',
                  hideInTable: true,
                  valueType: 'select',
                  initialValue: '不限',
                  valueEnum: {
                    不限: { text: '不限' },
                    ...Object.fromEntries(MARKETING_CENTERS.map((c) => [c, { text: c }])),
                  },
                },
                {
                  title: '状态',
                  dataIndex: 'statusFilter',
                  hideInTable: true,
                  valueType: 'select',
                  initialValue: '不限',
                  valueEnum: {
                    不限: { text: '不限' },
                    已完成: { text: '已完成' },
                    待支付: { text: '待支付' },
                    已取消: { text: '已取消' },
                  },
                },
                { title: '商品/主订单号', dataIndex: 'productFilter', hideInTable: true },
                {
                  title: '主订单号',
                  dataIndex: 'orderNo',
                  width: 200,
                  search: false,
                  ellipsis: true,
                },
                {
                  title: '商品',
                  dataIndex: 'productName',
                  search: false,
                  ellipsis: true,
                  width: 180,
                },
                {
                  title: '平台',
                  dataIndex: 'platform',
                  hideInSearch: true,
                  width: 120,
                  render: (_, r) => orderPlatform(r) || '—',
                },
                {
                  title: '金额',
                  dataIndex: 'amount',
                  hideInSearch: true,
                  width: 90,
                  render: (_, r) => Number(r.amount).toLocaleString(),
                },
                {
                  title: '优惠券',
                  dataIndex: 'couponName',
                  search: false,
                  width: 120,
                  render: (_, r) => r.couponName || '—',
                },
                { title: '状态', dataIndex: 'status', hideInSearch: true, width: 90 },
                {
                  title: '评价',
                  dataIndex: 'review',
                  search: false,
                  width: 160,
                  render: (_, r) =>
                    r.reviewScore != null ? (
                      <span>
                        {r.reviewScore} 分
                        {r.reviewContent ? ` · ${r.reviewContent}` : ''}
                      </span>
                    ) : (
                      '—'
                    ),
                },
                { title: '下单时间', dataIndex: 'time', hideInSearch: true, width: 170 },
              ]}
            />
          )}
        </Spin>
      </div>

      <Modal
        open={manualTagOpen}
        title={
          <TitleWithTip
            title="手动打标"
            tip="选择要关联到当前会员的手动标签；取消勾选会从当前会员移除，不影响其他会员。打标时选择的平台即为该标签在该会员上的归属平台。"
          />
        }
        okText="保存"
        cancelText="取消"
        onOk={submitManualTags}
        onCancel={() => setManualTagOpen(false)}
        destroyOnClose
      >
        <div style={{ marginBottom: 6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontWeight: 500 }}>
            <span style={{ color: '#ff4d4f', marginRight: 4 }}>*</span>打标平台
          </span>
          <Checkbox
            checked={memberCenters.length > 0 && manualTagCenters.length === memberCenters.length}
            indeterminate={
              manualTagCenters.length > 0 && manualTagCenters.length < memberCenters.length
            }
            onChange={(event) =>
              setManualTagCenters(event.target.checked ? [...memberCenters] : [])
            }
          >
            全选（共 {memberCenters.length} 个）
          </Checkbox>
        </div>
        <Select
          mode="multiple"
          allowClear
          style={{ width: '100%', marginBottom: 16 }}
          value={manualTagCenters}
          onChange={(next) => setManualTagCenters(next)}
          options={memberCenters.map((center) => ({ label: center, value: center }))}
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

      <EditCustomerTagsModal
        open={tagEditOpen}
        onOpenChange={setTagEditOpen}
        value={editTagValue}
        onSave={(next) => {
          setData((prev: any) => ({
            ...prev,
            customTags: next,
            tagInstances: flattenGroups(next),
          }));
        }}
      />
    </PageContainer>
  );
};

export default CustomerViewPage;
