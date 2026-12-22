import type { ActionType, ProColumns, ProFormInstance } from '@ant-design/pro-components';
import {
  ModalForm,
  PageContainer,
  ProFormSelect,
  ProFormText,
  ProTable,
} from '@ant-design/pro-components';
import { history, request, useAccess, useModel, useSearchParams } from '@umijs/max';
import { Button, Checkbox, Dropdown, Form, Modal, Space, Tag, message } from 'antd';
import { DownOutlined } from '@ant-design/icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import {
  centersIntersect,
  isResourceOwner,
  sortByExecutedThenCreated,
} from '@/utils/resourceAccess';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import { displayUserName, isSameUser } from '@/utils/userDisplay';

/** 仅正式运行过的活动展示「运行结果」入口 */
const isExecutedStatus = (status?: string) =>
  ['进行中', '已结束'].includes(status || '');

const canViewExecResult = isExecutedStatus;

/** 列表可改基本信息：未运行；正式运行后不可编辑 */
const canEditByStatus = (status?: string) =>
  ['草稿', '已驳回', '已通过'].includes(status || '');

/** 进行中不可删；其余可删 */
const canDeleteByStatus = (status?: string) => status !== '进行中';

/** 浅底色 Tag + 左侧实心圆点（对齐设计稿「校验状态」样式） */
const ACTIVITY_STATUS_TAG: Record<string, string> = {
  草稿: 'default',
  待审批: 'processing',
  已通过: 'success',
  已驳回: 'error',
  进行中: 'processing',
  已结束: 'default',
};

const ActivityStatusTag: React.FC<{ status: string }> = ({ status }) => (
  <Tag
    color={ACTIVITY_STATUS_TAG[status] || 'default'}
    style={{ marginInlineEnd: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}
  >
    <span
      style={{
        width: 6,
        height: 6,
        borderRadius: '50%',
        background: 'currentColor',
        flexShrink: 0,
      }}
    />
    {status}
  </Tag>
);

type ActivityItem = {
  id: string;
  name: string;
  status: string;
  catalog: string;
  creator: string;
  createdAt: string;
  executedAt?: string;
  periodic?: boolean;
  approver?: string;
  canEdit?: boolean;
  canDelete?: boolean;
  pinned?: boolean;
  centers?: string[];
};

type TemplateOption = { id: string; name: string };

type ApproverProfile = {
  allowSelfApprove: boolean;
  approvers: string[];
};

/** 表单里审批人：string / number / ProFormSelect(SearchSelect) option 对象 */
function normalizeApproverValue(raw: unknown): string {
  if (raw == null || raw === '') return '';
  if (typeof raw === 'string' || typeof raw === 'number') {
    return String(raw)
      .trim()
      .replace(/（自己）$/u, '')
      .replace(/\(自己\)$/u, '');
  }
  if (Array.isArray(raw)) {
    // 多选时取第一项
    return normalizeApproverValue(raw[0]);
  }
  if (typeof raw === 'object') {
    // 跳过 React 元素（SearchSelect 的 label 可能是 ReactNode）
    if ((raw as { $$typeof?: unknown }).$$typeof) return '';
    const o = raw as Record<string, unknown>;
    // ProField SearchSelect option / labelInValue 合并结果
    const dataItem =
      o['data-item'] && typeof o['data-item'] === 'object'
        ? (o['data-item'] as Record<string, unknown>)
        : null;
    const candidates: unknown[] = [
      o.value,
      o.key,
      dataItem?.value,
      dataItem?.key,
      // 展示字段兜底（optionLabelProp 默认 label；DOM title/data_title）
      typeof o.title === 'string' || typeof o.title === 'number' ? o.title : undefined,
      typeof o.data_title === 'string' || typeof o.data_title === 'number'
        ? o.data_title
        : undefined,
      typeof o.label === 'string' || typeof o.label === 'number' ? o.label : undefined,
      typeof dataItem?.label === 'string' || typeof dataItem?.label === 'number'
        ? dataItem?.label
        : undefined,
    ];
    for (const c of candidates) {
      const n = normalizeApproverValue(c);
      if (n) return n;
    }
    return '';
  }
  return '';
}

const DEFAULT_CATALOGS = ['文旅营销', '业务目录', '未分类'];
const PROTECTED = new Set(['未分类']);

const ACTIVITY_STATUS_FILTER = [
  '全部',
  '草稿',
  '待审批',
  '已通过',
  '已驳回',
  '进行中',
  '已结束',
] as const;

const ActivityList: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const access = useAccess();
  const [searchParams] = useSearchParams();
  const CURRENT_USER = String(initialState?.currentUser?.username || 'demo');
  const { centers: allowedCenters } = useAllowedCenters();
  const canExecute = !!access.canActivityExecute;
  const actionRef = useRef<ActionType | null>(null);
  const searchFormRef = useRef<ProFormInstance>(undefined);
  const [createForm] = Form.useForm();
  /** 提交时读最新状态，避免 ModalForm 缓存旧 onFinish 闭包导致审批人永远为空 */
  const createSubmitRef = useRef({
    formMode: 'create' as 'create' | 'edit',
    approvalSettings: { allowSelfApprove: false, approvers: [] as string[] },
    currentUser: CURRENT_USER,
  });
  const statusFromQuery = searchParams.get('status') || '';
  const initialStatus = (ACTIVITY_STATUS_FILTER as readonly string[]).includes(statusFromQuery)
    ? statusFromQuery
    : '全部';
  const [catalogs, setCatalogs] = useState<string[]>(DEFAULT_CATALOGS);
  const [createOpen, setCreateOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingActivity, setEditingActivity] = useState<ActivityItem | null>(null);
  const [catalogFormOpen, setCatalogFormOpen] = useState(false);
  const [catalogFormMode, setCatalogFormMode] = useState<'create' | 'edit'>('create');
  const [editingCatalog, setEditingCatalog] = useState<string>();
  const [onlyPeriodic, setOnlyPeriodic] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);
  const [pendingApprove, setPendingApprove] = useState(false);
  const [selectedRows, setSelectedRows] = useState<ActivityItem[]>([]);
  const [templateOptions, setTemplateOptions] = useState<{ label: string; value: string }[]>([
    { label: '空白活动', value: 'blank' },
  ]);
  const [approvalSettings, setApprovalSettings] = useState<ApproverProfile>({
    allowSelfApprove: false,
    approvers: [],
  });
  const [approverCandidates, setApproverCandidates] = useState<
    { username: string; name: string }[]
  >([]);

  createSubmitRef.current = {
    formMode,
    approvalSettings,
    currentUser: CURRENT_USER,
  };

  const catalogOptions = useMemo(
    () => catalogs.map((name) => ({ label: name, value: name })),
    [catalogs],
  );

  const approverOptions = useMemo(
    () =>
      (approvalSettings.approvers || []).map((uname) => {
        const hit = approverCandidates.find((c) => c.username === uname);
        const label = hit?.name || displayUserName(uname) || uname;
        return {
          label: uname === CURRENT_USER ? `${label}（自己）` : label,
          value: uname,
        };
      }),
    [approvalSettings.approvers, approverCandidates, CURRENT_USER],
  );

  const loadTemplates = async () => {
    const res = await request<{ data: TemplateOption[] }>('/api/crowd-marketing/templates/local', {
      params: { current: 1, pageSize: 100 },
    });
    const list = res.data || [];
    setTemplateOptions([
      { label: '空白活动', value: 'blank' },
      ...list.map((t) => ({ label: t.name, value: t.id })),
    ]);
  };

  const loadApprovalSettings = async (): Promise<ApproverProfile> => {
    const res = await request<any>(
      `/api/system/users/${encodeURIComponent(CURRENT_USER)}/approver-options`,
    );
    // 兼容 { data: { approvers } } 与已解包 { approvers }
    const payload =
      res?.data && typeof res.data === 'object' && !Array.isArray(res.data) && 'approvers' in res.data
        ? res.data
        : res;
    const approvers = Array.isArray(payload?.approvers) ? payload.approvers.map(String) : [];
    const options = Array.isArray(payload?.options)
      ? payload.options
          .map((o: any) => ({ username: String(o?.username || ''), name: String(o?.name || '') }))
          .filter((o: { username: string }) => !!o.username)
      : [];
    setApproverCandidates(options);
    const next: ApproverProfile = {
      allowSelfApprove: !!payload?.allowSelfApprove,
      approvers,
    };
    setApprovalSettings(next);
    return next;
  };

  useEffect(() => {
    loadApprovalSettings();
  }, [CURRENT_USER]);

  const syncCreateFormValues = (values: Record<string, unknown>) => {
    createForm.setFieldsValue(values);
    // Modal 挂载后再写一次，避免字段尚未注册时写入丢失
    window.setTimeout(() => {
      createForm.setFieldsValue(values);
    }, 0);
  };

  const openCreateActivity = async () => {
    setFormMode('create');
    setEditingActivity(null);
    const settings = await loadApprovalSettings();
    await loadTemplates();
    if (!settings.approvers.length) {
      message.warning('当前组织暂无可用审批人，请先在「系统管理 / 组织架构」添加成员');
    }
    const values = {
      name: undefined,
      category: '未分类',
      template: 'blank',
      approver: settings.approvers[0] || undefined,
    };
    setCreateOpen(true);
    syncCreateFormValues(values);
  };

  const openEditActivity = async (row: ActivityItem) => {
    if (!canEditByStatus(row.status)) {
      message.warning('当前状态不可编辑');
      return;
    }
    setFormMode('edit');
    setEditingActivity(row);
    await loadApprovalSettings();
    const values = {
      name: row.name,
      category: row.catalog,
      approver: row.approver || undefined,
    };
    setCreateOpen(true);
    syncCreateFormValues(values);
  };

  const openCreateCatalog = () => {
    setCatalogFormMode('create');
    setEditingCatalog(undefined);
    setCatalogFormOpen(true);
  };

  const openEditCatalog = (name?: string) => {
    const target = name;
    if (!target) {
      message.warning('请先选择要编辑的分类');
      return;
    }
    if (PROTECTED.has(target)) {
      message.warning('「未分类」为系统分类，不可编辑');
      return;
    }
    setCatalogFormMode('edit');
    setEditingCatalog(target);
    setCatalogFormOpen(true);
  };

  const removeCatalog = (name?: string) => {
    const target = name;
    if (!target) {
      message.warning('请先选择要删除的分类');
      return;
    }
    if (PROTECTED.has(target)) {
      message.warning('「未分类」为系统分类，不可删除');
      return;
    }
    Modal.confirm({
      title: `确认删除分类「${target}」？`,
      content: '该分类下的活动将归入「未分类」（演示）',
      onOk: () => {
        setCatalogs((prev) => prev.filter((x) => x !== target));
        if (createForm.getFieldValue('category') === target) {
          createForm.setFieldsValue({ category: '未分类' });
        }
        message.success('已删除分类（演示）');
        actionRef.current?.reload();
      },
    });
  };

  const handleApprove = async (row: ActivityItem) => {
    const res = await request<{ success: boolean; errorMessage?: string }>(
      `/api/crowd-marketing/activities/${row.id}/approve`,
      { method: 'POST', data: { currentUser: CURRENT_USER } },
    );
    if (res?.success === false) {
      message.error(res.errorMessage || '审批失败');
      return;
    }
    message.success('已通过审批');
    actionRef.current?.reload();
  };

  const handleReject = (row: ActivityItem) => {
    Modal.confirm({
      title: `驳回活动「${row.name}」？`,
      content: '驳回后活动回到已驳回状态，创建人可修改后重新提交。',
      onOk: async () => {
        const res = await request<{ success: boolean; errorMessage?: string }>(
          `/api/crowd-marketing/activities/${row.id}/reject`,
          { method: 'POST', data: { currentUser: CURRENT_USER } },
        );
        if (res?.success === false) {
          message.error(res.errorMessage || '驳回失败');
          return;
        }
        message.success('已驳回');
        actionRef.current?.reload();
      },
    });
  };

  const handleFormalRun = (row: ActivityItem) => {
    Modal.confirm({
      title: `正式运行「${row.name}」？`,
      content: '确认后活动进入进行中，开始正式投放（演示）。',
      okText: '正式运行',
      onOk: async () => {
        const res = await request<{ success: boolean; errorMessage?: string }>(
          `/api/crowd-marketing/activities/${row.id}/formal-run`,
          { method: 'POST', data: { currentUser: CURRENT_USER } },
        );
        if (res?.success === false) {
          message.error(res.errorMessage || '须审批通过后才能正式运行');
          return;
        }
        message.success('已开始正式运行');
        actionRef.current?.reload();
      },
    });
  };

  const handleTerminate = (row: ActivityItem) => {
    Modal.confirm({
      title: `终止运行「${row.name}」？`,
      content: '终止后活动直接结束（状态变为已结束），不可恢复、不可再正式运行。',
      okText: '终止运行',
      okButtonProps: { danger: true },
      onOk: async () => {
        const res = await request<{ success: boolean; errorMessage?: string }>(
          `/api/crowd-marketing/activities/${row.id}/terminate`,
          { method: 'POST', data: { currentUser: CURRENT_USER } },
        );
        if (res?.success === false) {
          message.error(res.errorMessage || '终止失败');
          return;
        }
        message.success('已终止运行，活动已结束');
        actionRef.current?.reload();
      },
    });
  };

  const handleCopy = (row: ActivityItem) => {
    Modal.confirm({
      title: `复制活动「${row.name}」？`,
      content: '复制后会生成一个「-复制」后缀的草稿活动，画布结构一并复制，可直接接着改。',
      onOk: async () => {
        const res = await request<{ success: boolean; errorMessage?: string; data?: any }>(
          `/api/crowd-marketing/activities/${row.id}/copy`,
          { method: 'POST', data: { currentUser: CURRENT_USER } },
        );
        if (res?.success === false) {
          message.error(res.errorMessage || '复制失败');
          return;
        }
        message.success('已复制为草稿活动');
        actionRef.current?.reload();
        const newId = res?.data?.id;
        if (newId) history.push(`/crowd-marketing/activity/design/${newId}`);
      },
    });
  };

  const columns: ProColumns<ActivityItem>[] = [
    { title: '活动名称', dataIndex: 'keyword', hideInTable: true },
    {
      title: '状态',
      dataIndex: 'statusSearch',
      hideInTable: true,
      valueType: 'select',
      initialValue: initialStatus,
      valueEnum: {
        全部: { text: '全部' },
        草稿: { text: '草稿' },
        待审批: { text: '待审批' },
        已通过: { text: '已通过' },
        已驳回: { text: '已驳回' },
        进行中: { text: '进行中' },
        已结束: { text: '已结束' },
      },
    },
    {
      title: '分类',
      dataIndex: 'catalogSearch',
      hideInTable: true,
      valueType: 'select',
      initialValue: '全部',
      valueEnum: {
        全部: { text: '全部' },
        ...Object.fromEntries(catalogs.map((c) => [c, { text: c }])),
      },
    },
    { title: '创建人', dataIndex: 'creatorSearch', hideInTable: true },
    {
      title: '是否周期活动',
      dataIndex: 'periodicSearch',
      hideInTable: true,
      valueType: 'select',
      initialValue: '全部',
      valueEnum: { 全部: { text: '全部' }, 是: { text: '是' }, 否: { text: '否' } },
    },
    {
      title: '运行时间',
      dataIndex: 'executedAtRange',
      hideInTable: true,
      valueType: 'dateRange',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAtRange',
      hideInTable: true,
      valueType: 'dateRange',
    },
    {
      title: '活动名称',
      dataIndex: 'name',
      search: false,
      width: 200,
      ellipsis: true,
      render: (_, row) => (
        <Space>
          {row.pinned ? <span style={{ color: '#faad14' }}>置顶</span> : null}
          <a onClick={() => history.push(`/crowd-marketing/activity/design/${row.id}`)}>
            {row.name}
          </a>
        </Space>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      search: false,
      width: 110,
      render: (_, row) => <ActivityStatusTag status={row.status} />,
    },
    { title: '分类', dataIndex: 'catalog', search: false, width: 100 },
    {
      title: '周期活动',
      dataIndex: 'periodic',
      search: false,
      width: 90,
      render: (_, row) => (row.periodic ? '是' : '否'),
    },
    {
      title: '审批人',
      dataIndex: 'approver',
      search: false,
      width: 100,
      render: (_, row) => displayUserName(row.approver) || '—',
    },
    {
      title: '创建人',
      dataIndex: 'creator',
      search: false,
      width: 100,
      render: (_, row) => displayUserName(row.creator) || '—',
    },
    {
      title: '运行时间',
      dataIndex: 'executedAt',
      search: false,
      width: 170,
      render: (_, row) => {
        if (row.status === '已结束') {
          return row.executedAt || row.createdAt || '—';
        }
        return row.executedAt || '—';
      },
    },
    { title: '创建时间', dataIndex: 'createdAt', search: false, width: 170 },
    {
      title: '操作',
      valueType: 'option',
      width: 170,
      search: false,
      fixed: 'right',
      render: (_, row) => {
        /** 仅指定审批人可见通过/驳回 */
        const canDecide =
          row.status === '待审批' && isSameUser(row.approver, CURRENT_USER);
        const mine = isResourceOwner(row.creator, CURRENT_USER);
        const canFormalRun = canExecute && mine && row.status === '已通过';
        const canTerminate = canExecute && mine && row.status === '进行中';
        const showEdit = mine && canEditByStatus(row.status);
        const showExecResult = canViewExecResult(row.status);
        const showDelete = mine && canDeleteByStatus(row.status);
        const moreItems = [
          {
            key: 'copy',
            label: '复制',
            onClick: () => handleCopy(row),
          },
          ...(mine
            ? [
                {
                  key: 'pin',
                  label: row.pinned ? '取消置顶' : '置顶',
                  onClick: async () => {
                    const res = await request<{ success?: boolean; errorMessage?: string }>(
                      `/api/crowd-marketing/activities/${row.id}/pin`,
                      { method: 'POST' },
                    );
                    if (res?.success === false) {
                      message.error(res.errorMessage || '操作失败');
                      return;
                    }
                    message.success(row.pinned ? '已取消置顶' : '已置顶');
                    actionRef.current?.reload();
                  },
                },
              ]
            : []),
          ...(canTerminate
            ? [
                {
                  key: 'terminate',
                  label: '终止运行',
                  onClick: () => handleTerminate(row),
                },
              ]
            : []),
          ...(showDelete
            ? [
                {
                  key: 'delete',
                  label: '删除',
                  danger: true,
                  onClick: () => {
                    Modal.confirm({
                      title: '确认删除该活动？',
                      onOk: () => {
                        message.success('已删除（演示）');
                        actionRef.current?.reload();
                      },
                    });
                  },
                },
              ]
            : []),
        ];
        return (
          <div className="table-op-row">
            <a
              title={mine ? '只读查看画布（不可修改）' : '非本人创建：仅可查看与复制'}
              onClick={() =>
                history.push(`/crowd-marketing/activity/design/${row.id}?view=1`)
              }
            >
              查看
            </a>
            {canDecide ? (
              <>
                <a onClick={() => handleApprove(row)}>通过</a>
                <a onClick={() => handleReject(row)}>驳回</a>
              </>
            ) : null}
            {canFormalRun ? (
              <a onClick={() => handleFormalRun(row)}>正式运行</a>
            ) : null}
            {showEdit ? <a onClick={() => openEditActivity(row)}>编辑</a> : null}
            {showExecResult ? (
              <a onClick={() => history.push(`/crowd-marketing/activity/report/${row.id}`)}>
                运行结果
              </a>
            ) : null}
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
      <ProTable<ActivityItem>
        key={`activity-list-${initialStatus}`}
        headerTitle={<PageLogicTitle title="营销活动" moduleId="marketing-activity" />}
        actionRef={actionRef}
        formRef={searchFormRef}
        rowKey="id"
        columns={columns}
        search={listSearchProps}
        form={{ initialValues: { statusSearch: initialStatus } }}
        pagination={listPagination}
        scroll={{ x: 1400 }}
        rowSelection={{ onChange: (_, rows) => setSelectedRows(rows) }}
        toolBarRender={() => [
          <Button key="create" type="primary" onClick={openCreateActivity}>
            新建活动
          </Button>,
          <Dropdown
            key="batchMore"
            disabled={!selectedRows.length}
            menu={{
              items: [
                {
                  key: 'batchExport',
                  label: '批量导出',
                  onClick: () => message.success('已批量导出（演示）'),
                },
                {
                  key: 'batchDel',
                  label: '批量删除',
                  danger: true,
                  onClick: () => {
                    Modal.confirm({
                      title: `确认删除已选 ${selectedRows.length} 个活动？`,
                      onOk: () => {
                        message.success('已批量删除（演示）');
                        actionRef.current?.reload();
                      },
                    });
                  },
                },
              ],
            }}
          >
            <Button disabled={!selectedRows.length}>
              更多操作 <DownOutlined />
            </Button>
          </Dropdown>,
          <Checkbox
            key="periodic"
            checked={onlyPeriodic}
            onChange={(e) => {
              setOnlyPeriodic(e.target.checked);
              actionRef.current?.reload();
            }}
          >
            只看周期性活动
          </Checkbox>,
          <Checkbox
            key="mine"
            checked={onlyMine}
            onChange={(e) => {
              setOnlyMine(e.target.checked);
              actionRef.current?.reload();
            }}
          >
            只看我的活动
          </Checkbox>,
          <Checkbox
            key="approve"
            checked={pendingApprove}
            onChange={(e) => {
              setPendingApprove(e.target.checked);
              actionRef.current?.reload();
            }}
          >
            待我审批
          </Checkbox>,
        ]}
        request={async (params) => {
          const res = await request<{
            data: ActivityItem[];
            total: number;
            success: boolean;
          }>('/api/crowd-marketing/activities', {
            params: {
              ...params,
              keyword: params.keyword,
              status: params.statusSearch,
              catalog: params.catalogSearch,
              creator: params.creatorSearch,
              periodic:
                params.periodicSearch && params.periodicSearch !== '全部'
                  ? params.periodicSearch
                  : undefined,
              onlyPeriodic: onlyPeriodic ? 'true' : undefined,
              onlyMine: onlyMine ? 'true' : undefined,
              pendingApprove: pendingApprove ? 'true' : undefined,
              currentUser: CURRENT_USER,
              allowedCenters: allowedCenters.join(','),
              pageSize: 200,
              current: 1,
            },
          });
          let list = (res.data || []).filter((x) =>
            centersIntersect(x.centers, allowedCenters),
          );
          list = sortByExecutedThenCreated(list);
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
        title={formMode === 'create' ? '新建活动' : '编辑活动'}
        form={createForm}
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) {
            setEditingActivity(null);
            createForm.resetFields();
          }
        }}
        modalProps={{ destroyOnHidden: true, width: 560 }}
        onFinishFailed={() => {
          message.error('请完善必填项后再提交');
        }}
        onFinish={async (values) => {
          try {
            const { formMode: mode, approvalSettings: settings, currentUser } =
              createSubmitRef.current;
            // values 与 getFieldValue 可能不一致；两者都走 normalize，避免 ?? 遇到 ''/坏对象时短路
            let approver =
              normalizeApproverValue(values?.approver) ||
              normalizeApproverValue(createForm.getFieldValue('approver'));
            if (!approver && settings.approvers.length === 1) {
              approver = settings.approvers[0];
              createForm.setFieldsValue({ approver });
            }
            if (!approver) {
              message.error('请选择审批人');
              return false;
            }
            if (!settings.approvers.length) {
              message.error('当前组织暂无可用审批人，请先在「系统管理 / 组织架构」添加成员');
              return false;
            }
            if (!settings.approvers.includes(approver)) {
              message.error('审批人不在当前组织成员范围内，请重新选择');
              return false;
            }
            if (!settings.allowSelfApprove && approver === currentUser) {
              message.error('当前账号不允许自己审批，请选择其他审批人');
              return false;
            }
            const actName = String(values.name || '').trim();
            if (!actName) {
              message.error('请填写活动名称');
              return false;
            }
            if (mode === 'edit') {
              if (!editingActivity?.id) {
                message.error('活动不存在');
                return false;
              }
              const res: any = await request(`/api/crowd-marketing/activities/${editingActivity.id}`, {
                method: 'PUT',
                data: {
                  name: actName,
                  category: values.category,
                  catalog: values.category,
                  approver,
                },
                skipErrorHandler: true,
              });
              if (res?.success === false) {
                message.error(res.errorMessage || '更新失败');
                return false;
              }
              message.success(`已更新活动「${actName}」（演示）`);
              actionRef.current?.reload();
              return true;
            }
            const res: any = await request('/api/crowd-marketing/activities', {
              method: 'POST',
              data: {
                name: actName,
                category: values.category,
                catalog: values.category,
                template: values.template,
                approver,
                currentUser,
                creator: currentUser,
              },
              skipErrorHandler: true,
            });
            if (res?.success === false) {
              message.error(res.errorMessage || '创建失败');
              return false;
            }
            const createdId = res?.data?.id || res?.id || 'ACT202600';
            message.success(`已创建活动「${actName}」（演示）`);
            if (values.template && values.template !== 'blank') {
              message.info('已套用模板（演示）');
            }
            actionRef.current?.reload();
            history.push(`/crowd-marketing/activity/design/${createdId}`);
            return true;
          } catch (e: any) {
            message.error(e?.info?.errorMessage || e?.message || '创建失败');
            return false;
          }
        }}
      >
        <ProFormText
          name="name"
          label="活动名称"
          rules={[
            { required: true, message: '请填写活动名称' },
            {
              validator: async (_, value) => {
                const n = String(value || '').trim();
                if (!n) return;
                const res: any = await request('/api/crowd-marketing/activities', {
                  params: { current: 1, pageSize: 500 },
                  skipErrorHandler: true,
                });
                const list: ActivityItem[] = Array.isArray(res?.data) ? res.data : [];
                const dup = list.some(
                  (a) =>
                    a.name === n &&
                    !(formMode === 'edit' && editingActivity && a.id === editingActivity.id),
                );
                if (dup) {
                  return Promise.reject(new Error('活动名称已存在，请换一个名称'));
                }
              },
            },
          ]}
        />
        {formMode === 'create' ? (
          <ProFormSelect
            name="template"
            label="空版/活动模板"
            options={templateOptions}
            extra={
              <a
                onClick={(e) => {
                  e.preventDefault();
                  history.push('/crowd-marketing/template/local');
                }}
              >
                去营销活动模板管理
              </a>
            }
          />
        ) : null}
        <ProFormSelect
          name="category"
          label="分类"
          options={catalogOptions}
          rules={[{ required: true, message: '请选择分类' }]}
          extra={
            <Space size={12} style={{ marginTop: 4 }}>
              <a
                onClick={(e) => {
                  e.preventDefault();
                  openCreateCatalog();
                }}
              >
                新建分类
              </a>
              <a
                onClick={(e) => {
                  e.preventDefault();
                  openEditCatalog(createForm.getFieldValue('category'));
                }}
              >
                编辑分类
              </a>
              <a
                onClick={(e) => {
                  e.preventDefault();
                  removeCatalog(createForm.getFieldValue('category'));
                }}
              >
                删除分类
              </a>
            </Space>
          }
        />
        <ProFormSelect
          name="approver"
          label="审批人"
          options={approverOptions}
          rules={[{ required: true, message: '请选择审批人' }]}
          fieldProps={{
            allowClear: false,
            showSearch: true,
            optionFilterProp: 'label',
            filterOption: (input: string, option?: { label?: string; value?: string }) => {
              const kw = String(input || '').trim().toLowerCase();
              if (!kw) return true;
              return (
                String(option?.label || '').toLowerCase().includes(kw) ||
                String(option?.value || '').toLowerCase().includes(kw)
              );
            },
            placeholder: approverOptions.length ? '输入姓名搜索审批人' : '当前组织暂无可用审批人',
            disabled: !approverOptions.length,
            onChange: (v: unknown) => {
              createForm.setFieldsValue({ approver: normalizeApproverValue(v) });
            },
          }}
          extra={<TypographyHint allowSelf={approvalSettings.allowSelfApprove} />}
        />
      </ModalForm>

      <ModalForm
        title={catalogFormMode === 'create' ? '新建分类' : '编辑分类'}
        open={catalogFormOpen}
        onOpenChange={setCatalogFormOpen}
        modalProps={{ destroyOnHidden: true }}
        initialValues={{ name: editingCatalog }}
        onFinish={async (values) => {
          const name = String(values.name || '').trim();
          if (!name) {
            message.error('请输入分类名称');
            return false;
          }
          if (catalogFormMode === 'create') {
            if (catalogs.includes(name)) {
              message.error('分类已存在');
              return false;
            }
            setCatalogs((prev) => [...prev, name]);
            message.success(`已新建分类「${name}」（演示）`);
          } else if (editingCatalog) {
            if (name !== editingCatalog && catalogs.includes(name)) {
              message.error('分类已存在');
              return false;
            }
            setCatalogs((prev) => prev.map((x) => (x === editingCatalog ? name : x)));
            if (createForm.getFieldValue('category') === editingCatalog) {
              createForm.setFieldsValue({ category: name });
            }
            message.success(`已更新分类为「${name}」（演示）`);
          }
          return true;
        }}
      >
        <ProFormText
          name="name"
          label="分类名称"
          rules={[{ required: true, message: '请输入分类名称' }]}
          placeholder="如：节庆营销"
        />
      </ModalForm>
    </PageContainer>
  );
};

const TypographyHint: React.FC<{ allowSelf: boolean }> = ({ allowSelf }) => (
  <span style={{ color: 'rgba(0,0,0,0.45)', fontSize: 12 }}>
    {allowSelf
      ? '审批人可选当前组织的全部成员，包含自己；可选自己，仍须提交并通过'
      : '审批人可选当前组织的全部成员；当前账号不允许自己审批'}
  </span>
);

export default ActivityList;
