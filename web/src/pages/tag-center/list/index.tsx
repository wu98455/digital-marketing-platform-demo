import { StarFilled, StarOutlined } from '@ant-design/icons';
import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import { history, request, useModel } from '@umijs/max';
import { Button, Checkbox, Input, Modal, Space, Tabs, Tag, Tooltip, Typography, message } from 'antd';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import CenterTags from '@/components/CenterTags';
import { PageLogicTitle } from '@/components/ModuleLogic';
import TitleWithTip from '@/components/TitleWithTip';
import { colorForGroup, flattenGroups, useTagCatalog } from '@/components/Tagging';
import {
  CUSTOMER_TAG_CATEGORY_FIELD_TIP,
  CUSTOMER_TAG_DESCRIPTIONS,
} from '@/components/Tagging/catalogs';
import type { CalcStatus } from '@/utils/asyncCalc';
import { CALC_STATUS_TEXT } from '@/utils/asyncCalc';
import { MARKETING_CENTERS } from '@/utils/centers';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import {
  centersIntersect,
  isResourceOwner,
  sortByUpdatedDesc,
} from '@/utils/resourceAccess';
import {
  countManualMemberTagUsage,
  deleteManualMemberTagDefinition,
  listManualMemberTagAssignments,
  listManualMemberTagDefinitions,
  updateManualMemberTagDefinition,
  type ManualMemberTagDefinition,
} from '@/utils/entityTagStore';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import { displayUserName, isSameUser, userKeywordMatched } from '@/utils/userDisplay';
import {
  getFavoriteTagKeys,
  isFavoriteTag,
  pushRecentTag,
  tagIdentity,
  toggleFavoriteTag,
} from '@/utils/tagFavorites';

type PersonTagRow = {
  key: string;
  group: string;
  tag: string;
  count: number;
  marketingCount: number;
  description?: string;
  creator: string;
  createdAt: string;
  updatedAt?: string;
  ruleId?: string;
  centers: string[];
  scopeCenters?: string[];
  calcStatus?: CalcStatus;
  calcError?: string;
  enabled?: boolean;
};

const TagListPage: React.FC = () => {
  const actionRef = useRef<ActionType | null>(null);
  const { initialState } = useModel('@@initialState');
  const username = initialState?.currentUser?.username as string | undefined;
  const { centers: allowedCenters } = useAllowedCenters();
  const { getCatalog, deleteTag, renameTag } = useTagCatalog();
  const catalog = getCatalog('customer');
  const categoryOptions = useMemo(() => {
    const m: Record<string, { text: string }> = {};
    catalog.forEach((g) => {
      m[g.group] = { text: g.group };
    });
    m['手动打标'] = { text: '手动打标' };
    return m;
  }, [catalog]);
  const [pageInfo, setPageInfo] = useState({ current: 1, pageSize: 10 });
  const [tab, setTab] = useState<'all' | 'fav'>(() => {
    if (typeof window === 'undefined') return 'all';
    const q = new URLSearchParams(window.location.search || '');
    const t = q.get('tab');
    if (t === 'all' || t === 'fav') return t;
    return 'all';
  });
  const [favTick, setFavTick] = useState(0);
  const [hasCalculating, setHasCalculating] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [secondaryEdit, setSecondaryEdit] = useState<PersonTagRow | null>(null);
  const [secondaryEditName, setSecondaryEditName] = useState('');
  const [secondaryEditDescription, setSecondaryEditDescription] = useState('');
  const [manualTagEditing, setManualTagEditing] = useState<ManualMemberTagDefinition | null>(null);
  const [manualTagEditName, setManualTagEditName] = useState('');
  const [manualTagEditDescription, setManualTagEditDescription] = useState('');
  const [manualTagListVersion, setManualTagListVersion] = useState(0);

  useEffect(() => {
    if (!hasCalculating) return undefined;
    const timer = window.setInterval(() => {
      actionRef.current?.reload();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasCalculating]);

  const recalculate = async (row: PersonTagRow) => {
    let id = row.ruleId;
    if (!id) {
      const res = await request<{
        data: { id: string; targetTag: { group: string; tag: string } }[];
      }>('/api/tag-center/rules', { params: { current: 1, pageSize: 100 } });
      id = (res.data || []).find((r) => r.targetTag.tag === row.tag && r.targetTag.group === row.group)
        ?.id;
    }
    if (!id) {
      message.warning('该标签还没有打标规则，请先编辑');
      history.push(
        `/tag-center/edit/${encodeURIComponent(row.group)}/${encodeURIComponent(row.tag)}`,
      );
      return;
    }
    const res = await request<{ success: boolean; errorMessage?: string }>(
      `/api/tag-center/rules/${id}/run`,
      { method: 'POST' },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '提交失败');
      return;
    }
    message.success('已提交更新，正在重新计算');
    actionRef.current?.reload();
  };

  const removeRow = (row: PersonTagRow) => {
    Modal.confirm({
      title: `删除标签「${row.tag}」？`,
      okButtonProps: { danger: true },
      onOk: async () => {
        if (row.group === '二次打标') {
          const res = await request<{ success?: boolean; errorMessage?: string }>(
            '/api/tag-center/secondary-tags',
            { method: 'DELETE', data: { tag: row.tag } },
          );
          if (res?.success === false) {
            message.error(res.errorMessage || '删除失败');
            return;
          }
        } else if (row.ruleId) {
          await request(`/api/tag-center/rules/${row.ruleId}`, { method: 'DELETE' });
        }
        deleteTag('customer', { group: row.group, tag: row.tag });
        message.success('已删除');
        actionRef.current?.reload();
      },
    });
  };

  const openSecondaryEdit = (row: PersonTagRow) => {
    setSecondaryEdit(row);
    setSecondaryEditName(row.tag);
    setSecondaryEditDescription(row.description || '');
  };

  const saveSecondaryEdit = async () => {
    if (!secondaryEdit) return;
    const name = secondaryEditName.trim();
    if (!name) {
      message.warning('请填写标签名称');
      return;
    }
    const res = await request<{ success?: boolean; errorMessage?: string }>(
      '/api/tag-center/secondary-tags',
      {
        method: 'PUT',
        data: {
          currentTag: secondaryEdit.tag,
          tag: name,
          description: secondaryEditDescription.trim(),
        },
      },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '保存失败');
      return;
    }
    renameTag(
      'customer',
      { group: '二次打标', tag: secondaryEdit.tag },
      { group: '二次打标', tag: name },
    );
    setSecondaryEdit(null);
    message.success('已保存');
    actionRef.current?.reload();
  };

  const saveManualTagEdit = () => {
    if (!manualTagEditing) return;
    const normalizedName = manualTagEditName.trim().toLocaleLowerCase();
    if (flattenGroups(catalog).some((item) => item.tag.toLocaleLowerCase() === normalizedName)) {
      message.warning('该名称已被其他会员标签使用');
      return;
    }
    const result = updateManualMemberTagDefinition(manualTagEditing.id, {
      name: manualTagEditName,
      description: manualTagEditDescription,
    });
    if (result.error) {
      message.warning(result.error);
      return;
    }
    setManualTagEditing(null);
    setManualTagListVersion((version) => version + 1);
    actionRef.current?.reload();
    message.success('已更新手动标签');
  };

  const removeManualTagDefinition = (row: PersonTagRow) => {
    const tagId = row.ruleId;
    if (!tagId) return;
    const usage = countManualMemberTagUsage(tagId);
    Modal.confirm({
      title: `删除手动标签「${row.tag}」？`,
      content: usage
        ? `该标签已关联 ${usage} 位会员。删除后将从所有会员身上移除，且不可恢复，是否继续？`
        : '删除后将无法再为会员选择该标签，且不可恢复，是否继续？',
      okText: '确认删除',
      cancelText: '取消',
      okButtonProps: { danger: true },
      onOk: () => {
        deleteManualMemberTagDefinition(tagId);
        setManualTagListVersion((version) => version + 1);
        actionRef.current?.reload();
        message.success('已删除手动标签');
      },
    });
  };

  const columns: ProColumns<PersonTagRow>[] = [
    { title: '标签名称', dataIndex: 'keyword', hideInTable: true },
    {
      title: '分类',
      dataIndex: 'categorySearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: categoryOptions,
    },
    {
      title: '创建人',
      dataIndex: 'creatorSearch',
      hideInTable: true,
    },
    {
      title: '平台',
      dataIndex: 'centerSearch',
      hideInTable: true,
      valueType: 'select',
      valueEnum: Object.fromEntries(
        (allowedCenters.length ? allowedCenters : MARKETING_CENTERS).map((c) => [c, { text: c }]),
      ),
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
      title: '更新时间',
      dataIndex: 'updatedAtRange',
      hideInTable: true,
      valueType: 'dateRange',
    },
    {
      title: '序号',
      dataIndex: 'index',
      search: false,
      width: 72,
      render: (_, __, index) => (pageInfo.current - 1) * pageInfo.pageSize + index + 1,
    },
    {
      title: '标签名称',
      dataIndex: 'tag',
      search: false,
      width: 220,
      render: (_, row) => {
        const fav = isFavoriteTag(row.group, row.tag, username);
        const locked = row.calcStatus === 'calculating';
        const tagNode = (
          <Tag
            color={colorForGroup(row.group, catalog)}
            style={{
              marginInlineEnd: 0,
              maxWidth: '100%',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              verticalAlign: 'bottom',
            }}
          >
            {row.tag}
          </Tag>
        );
        return (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              maxWidth: '100%',
              minWidth: 0,
            }}
          >
            <a
              onClick={(e) => {
                e.preventDefault();
                if (locked) return;
                toggleFavoriteTag(row.group, row.tag, username);
                setFavTick((t) => t + 1);
              }}
              title={fav ? '取消收藏' : '收藏'}
              style={{
                flexShrink: 0,
                lineHeight: 1,
                ...(locked ? { pointerEvents: 'none', opacity: 0.4 } : null),
              }}
            >
              {fav ? <StarFilled style={{ color: '#faad14' }} /> : <StarOutlined />}
            </a>
            <Tooltip title={row.tag}>
              <span style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                {locked ? (
                  tagNode
                ) : (
                  <a
                    onClick={() => {
                      pushRecentTag(row.group, row.tag, username);
                      history.push(
                        `/tag-center/detail/${encodeURIComponent(row.group)}/${encodeURIComponent(row.tag)}`,
                      );
                    }}
                    style={{ display: 'block', maxWidth: '100%', overflow: 'hidden' }}
                  >
                    {tagNode}
                  </a>
                )}
              </span>
            </Tooltip>
          </div>
        );
      },
    },
    {
      title: (
        <TitleWithTip
          title="分类"
          tip={
            <div style={{ whiteSpace: 'pre-line', maxWidth: 360 }}>
              {CUSTOMER_TAG_CATEGORY_FIELD_TIP}
            </div>
          }
        />
      ),
      dataIndex: 'group',
      search: false,
      width: 120,
    },
    {
      title: '覆盖人数',
      dataIndex: 'count',
      search: false,
      sorter: true,
      width: 100,
      render: (_, row) =>
        row.calcStatus === 'calculating' || row.calcStatus === 'failed' ? '—' : row.count,
    },
    {
      title: <TitleWithTip title="营销次数" tip="该标签被营销活动使用的次数" />,
      dataIndex: 'marketingCount',
      search: false,
      sorter: true,
      width: 130,
    },
    {
      title: '描述',
      dataIndex: 'description',
      search: false,
      width: 240,
      ellipsis: true,
      render: (_, row) => {
        const text = row.description || '—';
        return <Tooltip title={text}>{text}</Tooltip>;
      },
    },
    {
      title: '平台',
      dataIndex: 'centers',
      search: false,
      width: 200,
      render: (_, row) => <CenterTags centers={row.centers} />,
    },
    {
      title: '创建人',
      dataIndex: 'creator',
      search: false,
      width: 110,
      render: (_, row) => displayUserName(row.creator) || '—',
    },
    {
      title: '更新时间',
      dataIndex: 'updatedAt',
      search: false,
      sorter: true,
      width: 170,
      render: (_, row) => row.updatedAt || row.createdAt || '—',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      search: false,
      sorter: true,
      width: 170,
    },
    {
      title: '操作',
      valueType: 'option',
      width: 150,
      fixed: 'right',
      render: (_, row) => {
        const status = row.calcStatus || 'success';
        const mine = isResourceOwner(row.creator, username);
        const isManualTag = row.group === '手动打标';
        const isSecondaryTag = row.group === '二次打标';
        if (isManualTag) {
          return (
            <Space size={8}>
              <a
                onClick={() => {
                  pushRecentTag(row.group, row.tag, username);
                  history.push(
                    `/tag-center/detail/${encodeURIComponent(row.group)}/${encodeURIComponent(row.tag)}`,
                  );
                }}
              >
                详情
              </a>
              <a
                onClick={() => {
                  setManualTagEditing({
                    id: row.ruleId || '',
                    name: row.tag,
                    description: row.description || '',
                    createdAt: row.createdAt,
                    updatedAt: row.updatedAt || row.createdAt,
                  });
                  setManualTagEditName(row.tag);
                  setManualTagEditDescription(row.description || '');
                }}
              >
                编辑
              </a>
              <a style={{ color: '#ff4d4f' }} onClick={() => removeManualTagDefinition(row)}>
                删除
              </a>
            </Space>
          );
        }
        if (isSecondaryTag) {
          return (
            <Space size={8}>
              <a
                onClick={() => {
                  pushRecentTag(row.group, row.tag, username);
                  history.push(
                    `/tag-center/detail/${encodeURIComponent(row.group)}/${encodeURIComponent(row.tag)}`,
                  );
                }}
              >
                详情
              </a>
              <a onClick={() => openSecondaryEdit(row)}>编辑</a>
              <a style={{ color: '#ff4d4f' }} onClick={() => removeRow(row)}>
                删除
              </a>
            </Space>
          );
        }
        if (status === 'calculating') {
          return (
            <Button type="link" size="small" loading disabled style={{ padding: 0 }}>
              计算中
            </Button>
          );
        }
        if (status === 'failed') {
          return (
            <Space size={8} direction="vertical" style={{ width: '100%' }}>
              {row.calcError ? (
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {row.calcError}
                </Typography.Text>
              ) : null}
              <Space size={8}>
                <Tooltip title="按当前打标规则重新计算命中人群，更新覆盖人数与人群明细">
                  <Button type="primary" size="small" onClick={() => recalculate(row)}>
                    更新
                  </Button>
                </Tooltip>
                {mine ? (
                  <Button danger size="small" onClick={() => removeRow(row)}>
                    删除
                  </Button>
                ) : null}
              </Space>
            </Space>
          );
        }
        return (
          <Space size={8}>
            <a
              onClick={() => {
                pushRecentTag(row.group, row.tag, username);
                history.push(
                  `/tag-center/detail/${encodeURIComponent(row.group)}/${encodeURIComponent(row.tag)}`,
                );
              }}
            >
              详情
            </a>
            {mine ? (
              <a
                onClick={() => {
                  pushRecentTag(row.group, row.tag, username);
                  history.push(
                    `/tag-center/edit/${encodeURIComponent(row.group)}/${encodeURIComponent(row.tag)}`,
                  );
                }}
              >
                编辑
              </a>
            ) : null}
            <Tooltip title="按当前打标规则重新计算命中人群，更新覆盖人数与人群明细">
              <a onClick={() => recalculate(row)}>更新</a>
            </Tooltip>
            {mine ? (
              <a style={{ color: '#ff4d4f' }} onClick={() => removeRow(row)}>
                删除
              </a>
            ) : null}
          </Space>
        );
      },
    },
  ];

  return (
    <PageContainer title={false}>
      <Tabs
        activeKey={tab}
        onChange={(k) => {
          setTab(k as typeof tab);
          actionRef.current?.reload();
        }}
        items={[
          { key: 'all', label: '总标签库' },
          { key: 'fav', label: '个人收藏' },
        ]}
        style={{ marginBottom: 8 }}
      />
      <ProTable<PersonTagRow>
        headerTitle={<PageLogicTitle title="会员标签" moduleId="tag-list" />}
        actionRef={actionRef}
        rowKey="key"
        columns={columns}
        params={{ tab, favTick, onlyMine, manualTagListVersion, allowedCentersKey: allowedCenters.join(',') }}
        search={listSearchProps}
        pagination={{
          ...listPagination,
          current: pageInfo.current,
          pageSize: pageInfo.pageSize,
          onChange: (current: number, pageSize: number) =>
            setPageInfo({ current, pageSize: pageSize || pageInfo.pageSize }),
        } as any}
        scroll={{ x: 1600 }}
        toolBarRender={() => [
          <Button key="new" type="primary" onClick={() => history.push('/tag-center/create')}>
            新建规则标签
          </Button>,
          <Checkbox
            key="mine"
            checked={onlyMine}
            onChange={(e) => {
              setOnlyMine(e.target.checked);
              actionRef.current?.reload();
            }}
          >
            只看我的标签
          </Checkbox>,
        ]}
        request={async (params, sort) => {
          const res = await request<{
            data: {
              group: string;
              tag: string;
              count: number;
              marketingCount?: number;
              description?: string;
              ruleId?: string;
              updatedAt?: string;
              creator?: string;
              createdAt?: string;
              centers?: string[];
              scopeCenters?: string[];
              calcStatus?: CalcStatus;
              calcError?: string;
              enabled?: boolean;
            }[];
          }>('/api/tag-center/person-tags');
          const cover: Record<
            string,
            {
              count: number;
              marketingCount?: number;
              description?: string;
              ruleId?: string;
              updatedAt?: string;
              creator?: string;
              createdAt?: string;
              centers?: string[];
              scopeCenters?: string[];
              calcStatus?: CalcStatus;
              calcError?: string;
              enabled?: boolean;
            }
          > = {};
          (res.data || []).forEach((row) => {
            cover[`${row.group}::${row.tag}`] = row;
            cover[`::${row.tag}`] = row;
          });

          let list: PersonTagRow[] = flattenGroups(getCatalog('customer')).map((t, i) => {
            const key = `${t.group}::${t.tag}`;
            const c = cover[key] || cover[`::${t.tag}`];
            const creators = ['demo', 'WangSiyi', 'JiangYajuan'];
            return {
              key,
              group: t.group,
              tag: t.tag,
              count: c?.count ?? 0,
              marketingCount: c?.marketingCount ?? ((i * 3) % 8),
              description: c?.description || CUSTOMER_TAG_DESCRIPTIONS[key],
              creator: c?.creator || creators[i % 3],
              createdAt: c?.createdAt || `2026-0${(i % 6) + 1}-12 10:00:00`,
              updatedAt: c?.updatedAt,
              ruleId: c?.ruleId,
              centers: c?.centers || [],
              scopeCenters:
                c?.scopeCenters?.length
                  ? c.scopeCenters
                  : [MARKETING_CENTERS[i % MARKETING_CENTERS.length]],
              calcStatus: c?.calcStatus || 'success',
              calcError: c?.calcError,
              enabled: c?.enabled,
            };
          });
          // 新建但尚未进 catalog 的规则行也展示（兜底）
          (res.data || []).forEach((row) => {
            const key = `${row.group}::${row.tag}`;
            if (!list.some((x) => x.key === key)) {
              list.unshift({
                key,
                group: row.group,
                tag: row.tag,
                count: row.count,
                marketingCount: row.marketingCount ?? 0,
                description: row.description,
                creator: row.creator || 'demo',
                createdAt: row.createdAt || '',
                updatedAt: row.updatedAt,
                ruleId: row.ruleId,
                centers: row.centers || [],
                scopeCenters: row.scopeCenters || row.centers || [MARKETING_CENTERS[0]],
                calcStatus: row.calcStatus || 'success',
                calcError: row.calcError,
                enabled: row.enabled,
              });
            }
          });
          // 手动标签的平台列：按关联会员实际所属平台汇总，与详情页同口径
          const memberCenterMap = new Map<string, string[]>();
          try {
            const customerRes = (await request('/api/customer-asset/customers', {
              params: { current: 1, pageSize: 5000 },
              skipErrorHandler: true,
            } as any)) as any;
            (customerRes?.data || []).forEach((row: { id: string; centers?: string[] }) => {
              memberCenterMap.set(String(row.id), (row.centers || []).filter(Boolean) as string[]);
            });
          } catch {
            // 取会员平台失败时保持空平台，不阻塞列表
          }
          listManualMemberTagDefinitions().forEach((item) => {
            const key = `manual::${item.id}`;
            if (list.some((row) => row.key === key)) return;
            const assignedCenters = Array.from(
              new Set(
                listManualMemberTagAssignments(item.id).flatMap((assignment) =>
                  assignment.centers?.length
                    ? assignment.centers
                    : memberCenterMap.get(String(assignment.memberId)) || [],
                ),
              ),
            );
            list.push({
              key,
              group: '手动打标',
              tag: item.name,
              count: countManualMemberTagUsage(item.id),
              marketingCount: 0,
              description: item.description,
              creator: username || 'demo',
              createdAt: item.createdAt,
              updatedAt: item.updatedAt,
              ruleId: item.id,
              centers: assignedCenters,
              scopeCenters: [...MARKETING_CENTERS],
              calcStatus: 'success',
            });
          });
          setHasCalculating(list.some((x) => x.calcStatus === 'calculating'));
          // 可见范围按规则配置的平台过滤；表格「平台」列只展示实际命中会员的平台
          list = list
            .filter((x) => centersIntersect(x.scopeCenters || x.centers, allowedCenters))
            .map((x) => ({
              ...x,
              centers: (x.centers || []).filter((center) => (allowedCenters as string[]).includes(center)),
            }));
          if (onlyMine && username) {
            list = list.filter((x) => x.group === '手动打标' || isSameUser(x.creator, username));
          }
          if (params.keyword) {
            const k = String(params.keyword);
            list = list.filter((x) => x.tag.includes(k));
          }
          if (params.categorySearch) {
            list = list.filter((x) => x.group === params.categorySearch);
          }
          if (params.creatorSearch) {
            list = list.filter((x) => userKeywordMatched(x.creator, params.creatorSearch));
          }
          if (params.centerSearch) {
            list = list.filter((x) => x.centers.includes(String(params.centerSearch)));
          }
          if (params.calcStatusSearch && params.calcStatusSearch !== '不限') {
            list = list.filter(
              (x) => (x.calcStatus || 'success') === String(params.calcStatusSearch),
            );
          }
          const inRange = (value: string | undefined, range?: string[]) => {
            if (!range?.[0] || !range?.[1]) return true;
            const day = (value || '').slice(0, 10);
            if (!day) return false;
            return day >= range[0] && day <= range[1];
          };
          if (params.createdAtRange) {
            list = list.filter((x) => inRange(x.createdAt, params.createdAtRange as string[]));
          }
          if (params.updatedAtRange) {
            list = list.filter((x) =>
              inRange(x.updatedAt || x.createdAt, params.updatedAtRange as string[]),
            );
          }
          if (tab === 'fav') {
            const fav = new Set(getFavoriteTagKeys(username));
            list = list.filter((x) => fav.has(tagIdentity(x.group, x.tag)));
          }
          const sorterFromParams = params.sorter as
            | Record<string, 'ascend' | 'descend' | null>
            | undefined;
          const effectiveSort =
            sort && Object.keys(sort).length
              ? (sort as Record<string, 'ascend' | 'descend' | null>)
              : sorterFromParams || {};
          const sortField = Object.keys(effectiveSort)[0];
          const direction = sortField ? effectiveSort[sortField] : undefined;
          const sortValue = (row: PersonTagRow): number | string => {
            if (sortField === 'count') return row.count ?? 0;
            if (sortField === 'marketingCount') return row.marketingCount ?? 0;
            if (sortField === 'updatedAt') return row.updatedAt || row.createdAt || '';
            if (sortField === 'createdAt') return row.createdAt || '';
            return String((row as any)[sortField || 'updatedAt'] || '');
          };
          if (direction) {
            const factor = direction === 'ascend' ? 1 : -1;
            list = [...list].sort((a, b) => {
              const av = sortValue(a);
              const bv = sortValue(b);
              const result =
                typeof av === 'number' && typeof bv === 'number'
                  ? av - bv
                  : String(av).localeCompare(String(bv));
              return factor * result;
            });
          } else {
            // 默认排序：按更新时间倒序（首次更新时间即创建时间）
            list = sortByUpdatedDesc(list);
          }
          return { data: list, success: true, total: list.length };
        }}
      />
      <Modal
        title="编辑二次打标标签"
        open={!!secondaryEdit}
        onCancel={() => setSecondaryEdit(null)}
        onOk={saveSecondaryEdit}
        destroyOnHidden
      >
        <Typography.Text strong>标签名称</Typography.Text>
        <Input
          style={{ marginTop: 8, marginBottom: 16 }}
          value={secondaryEditName}
          onChange={(e) => setSecondaryEditName(e.target.value)}
        />
        <Typography.Text strong>描述</Typography.Text>
        <Input.TextArea
          style={{ marginTop: 8 }}
          rows={4}
          value={secondaryEditDescription}
          onChange={(e) => setSecondaryEditDescription(e.target.value)}
        />
      </Modal>
      <Modal
        title="编辑手动标签"
        open={!!manualTagEditing}
        okText="保存"
        cancelText="取消"
        onCancel={() => setManualTagEditing(null)}
        onOk={saveManualTagEdit}
        destroyOnHidden
      >
        <Typography.Text strong>标签名称</Typography.Text>
        <Input
          maxLength={60}
          style={{ marginTop: 8, marginBottom: 16 }}
          value={manualTagEditName}
          onChange={(e) => setManualTagEditName(e.target.value)}
        />
        <Typography.Text strong>描述</Typography.Text>
        <Input.TextArea
          maxLength={200}
          style={{ marginTop: 8 }}
          rows={4}
          value={manualTagEditDescription}
          onChange={(e) => setManualTagEditDescription(e.target.value)}
        />
        <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
          修改后，所有已关联该标签的会员都会显示新的名称和描述。
        </Typography.Paragraph>
      </Modal>
    </PageContainer>
  );
};

export default TagListPage;
