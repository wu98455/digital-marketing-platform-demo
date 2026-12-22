import type { ActionType, ProColumns, ProFormInstance } from '@ant-design/pro-components';
import {
  ModalForm,
  PageContainer,
  ProFormRadio,
  ProFormSelect,
  ProFormSwitch,
  ProFormText,
  ProFormTextArea,
  ProTable,
} from '@ant-design/pro-components';
import { request, useAccess, useModel } from '@umijs/max';
import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Modal,
  Select,
  Space,
  Tabs,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import { QuestionCircleOutlined } from '@ant-design/icons';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import type { SmsSignature, SmsTemplate } from '@/utils/smsTemplateStore';
import {
  buildSmsPreviewText,
  buildTemplateTestResult,
  calcSmsBilling,
  contentHasLink,
  getSmsTemplates,
  isValidChannelCode,
  isValidCnMobile,
  isValidSmsLink,
  normalizeChannelCode,
} from '@/utils/smsTemplateStore';

const SMS_BILLING_TIPS = [
  '当前通道单条短信字数限制 70 个字；超出 70 个字，均按 67 字一条计费。',
  '上图仅为操作预览，变量无固定长度，最终字数和计费条数以实际执行时发送为准，建议先测试执行。',
];

function genSignatureId() {
  return `SIG-${Date.now().toString(36).toUpperCase()}`;
}

const SmsBillingTip: React.FC<{ chars: number; segments: number; showCount?: boolean }> = ({
  chars,
  segments,
  showCount = true,
}) => (
  <Alert
    type="info"
    showIcon
    style={{ marginTop: 12 }}
    message={showCount && chars > 0 ? `当前 ${chars} 字，预计计费 ${segments} 条` : '计费说明'}
    description={
      <div>
        {SMS_BILLING_TIPS.map((tip, i) => (
          <div key={tip} style={{ marginTop: i ? 4 : 0 }}>
            {i + 1}. {tip}
          </div>
        ))}
      </div>
    }
  />
);

type TemplateRow = SmsTemplate & { signatureName?: string; preview?: string };

const PAGE_TIP =
  '只有测试「已通过」的模板才能在营销活动「发短信」节点中选用。短信签名在本页「签名」里维护。';

const TPL_STATUS_ENUM = {
  全部: { text: '全部' },
  测试中: { text: '测试中' },
  已通过: { text: '已通过' },
  已驳回: { text: '已驳回' },
};

const SIG_STATUS_ENUM = {
  全部: { text: '全部' },
  草稿: { text: '草稿' },
  待审批: { text: '待审批' },
  已通过: { text: '已通过' },
  已驳回: { text: '已驳回' },
};

const statusColor = (s?: string) => {
  if (s === '已通过') return 'success';
  if (s === '待审批' || s === '测试中') return 'processing';
  if (s === '已驳回') return 'error';
  return 'default';
};

const TemplateStatusTag: React.FC<{ status?: string }> = ({ status }) => (
  <Tag color={statusColor(status)}>{status || '—'}</Tag>
);

/** 「测试状态」表头右侧问号：说明只有测试已通过才可用于营销活动 */
const TplStatusTitle: React.FC = () => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
    测试状态
    <Tooltip title="只有测试「已通过」的模板才能在营销活动中使用">
      <QuestionCircleOutlined style={{ color: 'rgba(0,0,0,0.45)', cursor: 'help' }} />
    </Tooltip>
  </span>
);

async function api<T = any>(
  url: string,
  options?: Record<string, any>,
): Promise<{ success?: boolean; data?: T; total?: number; errorMessage?: string }> {
  try {
    const res = await request<any>(url, {
      ...options,
      skipErrorHandler: true,
    });
    return res || { success: true };
  } catch (e: any) {
    return {
      success: false,
      errorMessage: e?.info?.errorMessage || e?.message || '请求失败',
    };
  }
}

const SmsTemplatesPage: React.FC = () => {
  const access = useAccess();
  const canWrite = !!access.canSmsTemplateWrite;
  const canApprove = !!access.canSmsTemplateApprove;
  const { initialState } = useModel('@@initialState');
  const actor = String((initialState?.currentUser as any)?.username || 'demo');

  const tplActionRef = useRef<ActionType | null>(null);
  /** 模板列表当前页 / 每页条数：用于「序号」跨页连续编号 */
  const pageMetaRef = useRef({ current: 1, pageSize: 10 });
  const sigActionRef = useRef<ActionType | null>(null);
  const tplFormRef = useRef<ProFormInstance | undefined>(undefined);
  const sigFormRef = useRef<ProFormInstance | undefined>(undefined);
  const sigSubmitRef = useRef(false);

  const [tab, setTab] = useState('templates');
  const [tplOpen, setTplOpen] = useState(false);
  const [editingTpl, setEditingTpl] = useState<TemplateRow | null>(null);
  const [viewTpl, setViewTpl] = useState<TemplateRow | null>(null);
  const [sigOpen, setSigOpen] = useState(false);
  const [editingSig, setEditingSig] = useState<SmsSignature | null>(null);
  const [approverOptions, setApproverOptions] = useState<{ label: string; value: string }[]>([]);
  const [approvedSigOptions, setApprovedSigOptions] = useState<{ label: string; value: string }[]>(
    [],
  );
  const [previewSig, setPreviewSig] = useState('重庆旅游云');
  const [previewContent, setPreviewContent] = useState('');
  const [previewUnsub, setPreviewUnsub] = useState(true);
  const [previewLink, setPreviewLink] = useState('');
  const [previewCode, setPreviewCode] = useState('');
  const [linkEnabled, setLinkEnabled] = useState(false);
  const [sigPendingApprove, setSigPendingApprove] = useState(false);

  const loadApprovers = useCallback(async () => {
    const res = await api<{ allowSelfApprove: boolean; approvers: string[] }>(
      `/api/system/users/${encodeURIComponent(actor)}/approver-options`,
    );
    const names = res?.data?.approvers || [];
    setApproverOptions(names.map((u) => ({ label: u, value: u })));
  }, [actor]);

  const loadApprovedSigs = useCallback(async () => {
    const res = await api<SmsSignature[]>('/api/system/sms-signatures/approved');
    const list = Array.isArray(res?.data) ? res.data : [];
    setApprovedSigOptions(list.map((s) => ({ label: `【${s.name}】`, value: s.id })));
    if (list[0]) setPreviewSig(list[0].name);
  }, []);

  useEffect(() => {
    loadApprovers();
    loadApprovedSigs();
  }, [loadApprovers, loadApprovedSigs]);

  const previewText = useMemo(
    () =>
      buildSmsPreviewText(
        previewContent,
        previewSig,
        previewUnsub,
        linkEnabled ? previewLink : undefined,
      ),
    [previewContent, previewSig, previewUnsub, linkEnabled, previewLink],
  );
  const previewBilling = useMemo(
    () => calcSmsBilling(previewText.length),
    [previewText],
  );

  const reloadTpl = () => {
    try {
      tplActionRef.current?.reload();
    } catch {
      /* ignore */
    }
  };
  const reloadSig = () => {
    try {
      sigActionRef.current?.reload();
    } catch {
      /* ignore */
    }
  };

  const openCreateTpl = () => {
    setEditingTpl(null);
    setPreviewContent('');
    setPreviewUnsub(true);
    setPreviewLink('');
    setPreviewCode('');
    setLinkEnabled(false);
    const first = approvedSigOptions[0];
    if (first) setPreviewSig(first.label.replace(/^【|】$/g, ''));
    setTplOpen(true);
  };

  const openEditTpl = (row: TemplateRow) => {
    setEditingTpl(row);
    setPreviewContent(row.content || '');
    setPreviewUnsub(!!row.unsubscribeR);
    setPreviewSig(row.signatureName || '重庆旅游云');
    setPreviewLink(row.linkUrl || '');
    setPreviewCode(row.channelCode || '');
    setLinkEnabled(!!row.linkEnabled);
    setTplOpen(true);
  };

  const pickApprover = (title: string, content: React.ReactNode, defaultApprover?: string) =>
    new Promise<string | null>((resolve) => {
      if (!approverOptions.length) {
        message.error('当前组织暂无可选审批人');
        resolve(null);
        return;
      }
      let approver = defaultApprover || approverOptions[0]?.value || '';
      Modal.confirm({
        title,
        content: (
          <div>
            {content}
            <div style={{ marginTop: 8, marginBottom: 4 }}>审批人</div>
            <Select
              style={{ width: '100%' }}
              options={approverOptions}
              defaultValue={approver}
              onChange={(v) => {
                approver = String(v);
              }}
            />
          </div>
        ),
        onOk: () => resolve(approver || null),
        onCancel: () => resolve(null),
      });
    });

  const runSigAction = async (
    row: SmsSignature,
    action: 'submit-approve' | 'approve' | 'reject' | 'withdraw' | 'delete',
  ) => {
    if (!row?.id) return;

    if (action === 'delete') {
      Modal.confirm({
        title: `删除签名「${row.name}」？`,
        onOk: async () => {
          const res = await api(`/api/system/sms-signatures/${row.id}`, {
            method: 'DELETE',
            data: { actor },
          });
          if (res.success === false) {
            message.error(res.errorMessage || '删除失败');
            return;
          }
          message.success('已删除');
          reloadSig();
          loadApprovedSigs();
        },
      });
      return;
    }

    if (action === 'submit-approve') {
      const approver = await pickApprover(
        '提交签名审批',
        <p style={{ marginBottom: 0 }}>将签名「{row.name}」提交审批。</p>,
        row.approver,
      );
      if (!approver) return;
      const res = await api(`/api/system/sms-signatures/${row.id}/submit-approve`, {
        method: 'POST',
        data: { actor, approver },
      });
      if (res.success === false) {
        message.error(res.errorMessage || '提交失败');
        return;
      }
      message.success('已提交审批');
      reloadSig();
      return;
    }

    const res = await api(`/api/system/sms-signatures/${row.id}/${action}`, {
      method: 'POST',
      data: { actor, currentUser: actor },
    });
    if (res.success === false) {
      message.error(res.errorMessage || '操作失败');
      return;
    }
    message.success(action === 'approve' ? '已通过' : action === 'reject' ? '已驳回' : '已撤回');
    reloadSig();
    if (action === 'approve') loadApprovedSigs();
  };

  const saveTemplate = async (values: any) => {
    const name = String(values?.name || '').trim();
    const content = String(values?.content || '').trim();
    const signatureId = String(values?.signatureId || '').trim();
    const testPhone = String(values?.testPhone || '').trim();
    if (!name) {
      message.error('请填写模板名称');
      return false;
    }
    if (!content) {
      message.error('请填写短信正文');
      return false;
    }
    if (contentHasLink(content)) {
      message.error('短信正文不能包含链接，请打开「打开链接」开关单独填写');
      return false;
    }
    const withLink = !!values?.linkEnabled;
    const linkUrl = withLink ? String(values?.linkUrl || '').trim() : '';
    const channelCode = withLink ? normalizeChannelCode(values?.channelCode) : '';
    if (withLink) {
      if (!linkUrl) {
        message.error('已打开链接，请填写链接');
        return false;
      }
      if (!isValidSmsLink(linkUrl)) {
        message.error('链接需以 http:// 或 https:// 开头，且不能含空格');
        return false;
      }
      if (!channelCode) {
        message.error('已打开链接，请填写渠道码');
        return false;
      }
      if (!isValidChannelCode(channelCode)) {
        message.error('渠道码为 4–20 位字母、数字、下划线或短横线');
        return false;
      }
    }
    if (!signatureId) {
      message.error('请选择已通过的短信签名');
      return false;
    }
    if (!isValidCnMobile(testPhone)) {
      message.error('请填写正确的 11 位测试手机号');
      return false;
    }
    if (!approvedSigOptions.length) {
      message.error('暂无已通过签名，请先到「签名」页创建并审批');
      setTab('signatures');
      return false;
    }

    const payload = {
      name,
      templateType: values.templateType || '营销类',
      signatureId,
      content,
      unsubscribeR: !!values.unsubscribeR,
      linkEnabled: withLink,
      linkUrl: linkUrl || undefined,
      channelCode: channelCode || undefined,
      testPhone,
      actor,
    };

    const res = editingTpl
      ? await api(`/api/system/sms-templates/${editingTpl.id}`, { method: 'PUT', data: payload })
      : await api('/api/system/sms-templates', { method: 'POST', data: payload });

    if (res.success === false) {
      message.error(res.errorMessage || '提交测试失败');
      return false;
    }

    message.success(`已向 ${testPhone} 试发，测试结果稍后刷新查看`);
    setTplOpen(false);
    setEditingTpl(null);
    reloadTpl();
    window.setTimeout(() => reloadTpl(), 2600);
    return true;
  };

  /** 删除模板：任何状态都可删，先查占用情况再弹二次确认 */
  const handleDeleteTpl = useCallback(async (row: TemplateRow) => {
    if (!row?.id) return;
    const usageRes = await api<Array<{ id?: string; name?: string; status?: string }>>(
      `/api/system/sms-templates/${row.id}/usage`,
    );
    const used = Array.isArray(usageRes?.data) ? usageRes.data : [];

    Modal.confirm({
      title: `删除模板「${row.name}」？`,
      okText: '确认删除',
      okButtonProps: { danger: true },
      width: 460,
      content: (
        <div>
          {used.length ? (
            <Typography.Paragraph style={{ marginBottom: 8 }}>
              <span style={{ color: '#ff4d4f', fontWeight: 500 }}>
                该模板正被 {used.length} 个营销活动的「发短信」节点使用：
              </span>
              <br />
              <span style={{ color: 'rgba(0,0,0,0.85)' }}>
                {used.map((a) => a.name || a.id).join('、')}
              </span>
              <br />
              <span style={{ color: 'rgba(0,0,0,0.65)' }}>
                删除后这些活动的短信节点将无法继续发送，需要重新选择模板。
              </span>
            </Typography.Paragraph>
          ) : (
            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
              当前没有营销活动使用该模板。
            </Typography.Paragraph>
          )}
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            删除后不可恢复，确定删除吗？
          </Typography.Paragraph>
        </div>
      ),
      onOk: async () => {
        const res = await api(`/api/system/sms-templates/${row.id}`, {
          method: 'DELETE',
          data: { actor },
        });
        if (res.success === false) {
          message.error(res.errorMessage || '删除失败');
          return;
        }
        message.success('已删除');
        reloadTpl();
      },
    });
  }, [actor]);

  const saveSignature = async (values: any, shouldSubmit: boolean) => {
    const name = String(values?.name || '').trim();
    if (!name) {
      message.error('请填写签名');
      return false;
    }
    if (shouldSubmit && !values.approver) {
      message.error('请选择审批人');
      return false;
    }
    const payload = {
      id: editingSig?.id || String(values?.id || '').trim(),
      name,
      remark: String(values?.remark || '').trim() || undefined,
      approver: values.approver,
      actor,
      submit: !editingSig && shouldSubmit,
    };
    const res = editingSig
      ? await api(`/api/system/sms-signatures/${editingSig.id}`, { method: 'PUT', data: payload })
      : await api('/api/system/sms-signatures', { method: 'POST', data: payload });

    if (res.success === false) {
      message.error(res.errorMessage || '保存失败');
      return false;
    }

    if (editingSig && shouldSubmit) {
      const sub = await api(`/api/system/sms-signatures/${editingSig.id}/submit-approve`, {
        method: 'POST',
        data: { actor, approver: values.approver },
      });
      if (sub.success === false) {
        message.error(sub.errorMessage || '提交失败');
        reloadSig();
        return false;
      }
    }

    message.success(shouldSubmit ? '已提交审批' : '已保存');
    setSigOpen(false);
    setEditingSig(null);
    reloadSig();
    loadApprovedSigs();
    return true;
  };

  const tplColumns: ProColumns<TemplateRow>[] = useMemo(
    () => [
      {
        title: '序号',
        dataIndex: 'index',
        search: false,
        fixed: 'left',
        width: 64,
        render: (_, __, index) =>
          (pageMetaRef.current.current - 1) * pageMetaRef.current.pageSize + index + 1,
      },
      {
        title: '名称',
        dataIndex: 'name',
        width: 140,
        ellipsis: true,
        fieldProps: { placeholder: '名称/内容' },
        render: (_, row) => row?.name || '—',
      },
      {
        title: '类型',
        dataIndex: 'templateType',
        valueType: 'select',
        valueEnum: {
          全部: { text: '全部' },
          营销类: { text: '营销类' },
          通知类: { text: '通知类' },
        },
        initialValue: '全部',
        width: 88,
        render: (_, row) => row?.templateType || '—',
      },
      {
        title: '签名',
        dataIndex: 'signatureName',
        search: false,
        /** 放宽到 200，保证「【重庆旅游云信息科技】」这类长签名一行显示 */
        width: 200,
        ellipsis: true,
        render: (_, row) => (row?.signatureName ? `【${row.signatureName}】` : '—'),
      },
      {
        title: '正文摘要',
        dataIndex: 'preview',
        search: false,
        width: 320,
        /** 单行 + 省略号；悬停 tooltip 看完整摘要（样式见 global.less .sms-tpl-summary） */
        render: (_, row) => {
          const text = row?.preview || row?.content || '—';
          return (
            <Tooltip title={text} placement="topLeft">
              <span className="sms-tpl-summary">{text}</span>
            </Tooltip>
          );
        },
      },
      {
        title: <TplStatusTitle />,
        dataIndex: 'status',
        valueType: 'select',
        valueEnum: TPL_STATUS_ENUM,
        initialValue: '全部',
        width: 112,
        render: (_, row) => <TemplateStatusTag status={row?.status} />,
      },
      {
        title: '测试结果',
        dataIndex: 'testResult',
        search: false,
        width: 280,
        render: (_, row) => {
          const result = buildTemplateTestResult(row?.status, row?.testResult);
          if (!result) return '—';
          return (
            <Tooltip title={result} placement="topLeft">
              <span
                className="sms-tpl-summary"
                style={{ color: row?.status === '已驳回' ? '#ff4d4f' : undefined }}
              >
                {result}
              </span>
            </Tooltip>
          );
        },
      },
      {
        title: '测试手机号',
        dataIndex: 'testPhone',
        search: false,
        width: 130,
        render: (_, row) => row?.testPhone || '—',
      },
      {
        title: '测试时间',
        dataIndex: 'testedAt',
        search: false,
        width: 168,
        render: (_, row) => row?.testedAt || '—',
      },
      {
        title: '创建时间',
        dataIndex: 'createdAt',
        search: false,
        width: 168,
        render: (_, row) => row?.createdAt || '—',
      },
      {
        title: '操作',
        valueType: 'option',
        width: 150,
        fixed: 'right',
        render: (_, row) => {
          if (!row) return null;
          // 测试中 / 已通过只读；已驳回可编辑后重新提交测试
          const editable = canWrite && row.status === '已驳回';
          return (
            <Space wrap size={8}>
              <a onClick={() => setViewTpl(row)}>查看</a>
              {editable ? <a onClick={() => openEditTpl(row)}>编辑</a> : null}
              {canWrite ? (
                <a style={{ color: '#ff4d4f' }} onClick={() => handleDeleteTpl(row)}>
                  删除
                </a>
              ) : null}
            </Space>
          );
        },
      },
    ],
    [canWrite, handleDeleteTpl],
  );

  const sigColumns: ProColumns<SmsSignature>[] = useMemo(
    () => [
      {
        key: 'searchKeyword',
        title: '签名',
        dataIndex: 'keyword',
        hideInTable: true,
        fieldProps: { placeholder: '签名或 ID' },
      },
      {
        key: 'searchStatus',
        title: '状态',
        dataIndex: 'status',
        valueType: 'select',
        valueEnum: SIG_STATUS_ENUM,
        initialValue: '全部',
        hideInTable: true,
      },
      {
        key: 'colId',
        title: '签名 ID',
        dataIndex: 'id',
        search: false,
        width: 160,
        ellipsis: true,
        render: (_, r) => r?.id || '—',
      },
      {
        key: 'colName',
        title: '签名',
        dataIndex: 'name',
        search: false,
        render: (_, r) => (r?.name ? `【${r.name}】` : '—'),
      },
      {
        key: 'colRemark',
        title: '备注',
        dataIndex: 'remark',
        search: false,
        width: 120,
        ellipsis: true,
        render: (_, r) => r?.remark || '—',
      },
      {
        key: 'colStatus',
        title: '状态',
        dataIndex: 'status',
        search: false,
        width: 100,
        render: (_, row) => (
          <Tag color={statusColor(row?.status)}>{row?.status || '—'}</Tag>
        ),
      },
      {
        key: 'colApprover',
        title: '审批人',
        dataIndex: 'approver',
        search: false,
        width: 100,
        render: (_, row) => row?.approver || '—',
      },
      {
        key: 'colCreatedAt',
        title: '申请时间',
        dataIndex: 'createdAt',
        search: false,
        width: 170,
        render: (_, row) => row?.createdAt || '—',
      },
      {
        key: 'colUpdatedAt',
        title: '更新时间',
        dataIndex: 'updatedAt',
        search: false,
        width: 170,
        render: (_, row) => row?.updatedAt || '—',
      },
      {
        key: 'colActions',
        title: '操作',
        valueType: 'option',
        width: 220,
        render: (_, row) => {
          if (!row) return null;
          const editable = row.status === '草稿' || row.status === '已驳回';
          const canDecide =
            canApprove && row.status === '待审批' && String(row.approver || '') === actor;
          const canWithdraw =
            canWrite && row.status === '待审批' && String(row.creator || '') === actor;
          return (
            <Space wrap size={8}>
              {canDecide ? (
                <>
                  <a onClick={() => runSigAction(row, 'approve')}>通过</a>
                  <a onClick={() => runSigAction(row, 'reject')}>驳回</a>
                </>
              ) : null}
              {canWrite && editable ? (
                <a
                  onClick={() => {
                    setEditingSig(row);
                    sigSubmitRef.current = false;
                    setSigOpen(true);
                  }}
                >
                  编辑
                </a>
              ) : null}
              {canWrite && editable ? (
                <a onClick={() => runSigAction(row, 'submit-approve')}>提交审批</a>
              ) : null}
              {canWithdraw ? <a onClick={() => runSigAction(row, 'withdraw')}>撤回</a> : null}
              {canWrite && editable ? (
                <a
                  style={{ color: '#ff4d4f' }}
                  onClick={() => runSigAction(row, 'delete')}
                >
                  删除
                </a>
              ) : null}
            </Space>
          );
        },
      },
    ],
    [actor, canApprove, canWrite, approverOptions],
  );

  return (
    <PageContainer
      title={<PageLogicTitle title="短信模板" tip={PAGE_TIP} moduleId="sms-templates" />}
    >
      <Tabs
        activeKey={tab}
        onChange={setTab}
        destroyInactiveTabPane={false}
        items={[
          {
            key: 'templates',
            label: '模板',
            children: (
              <>
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 12 }}
                  message="只有测试「已通过」的模板才能在营销活动中使用；「测试中」「已驳回」的模板不可选用。"
                />
                <ProTable<TemplateRow>
                  actionRef={tplActionRef}
                  rowKey={(r) => r?.id || String(Math.random())}
                  columns={tplColumns}
                  search={listSearchProps}
                  pagination={listPagination}
                  scroll={{ x: 1780 }}
                  params={{ currentUser: actor }}
                  toolBarRender={() =>
                    canWrite
                      ? [
                          <Button key="add" type="primary" onClick={openCreateTpl}>
                            新建模板
                          </Button>,
                        ]
                      : []
                  }
                  request={async (params) => {
                    pageMetaRef.current = {
                      current: Number(params.current) || 1,
                      pageSize: Number(params.pageSize) || 10,
                    };
                    const res = await api('/api/system/sms-templates', {
                      params: {
                        ...params,
                        currentUser: actor,
                      },
                    });
                    const data = Array.isArray(res?.data) ? res.data : [];
                    return {
                      data,
                      total: Number(res?.total) || data.length,
                      success: res?.success !== false,
                    };
                  }}
                />
              </>
            ),
          },
          {
            key: 'signatures',
            label: '签名',
            children: (
              <ProTable<SmsSignature>
                actionRef={sigActionRef}
                rowKey={(r) => r?.id || String(Math.random())}
                columns={sigColumns}
                search={listSearchProps}
                pagination={listPagination}
                scroll={{ x: 1100 }}
                params={{ pendingApprove: sigPendingApprove, currentUser: actor }}
                toolBarRender={() => [
                  ...(canWrite
                    ? [
                        <Button
                          key="add"
                          type="primary"
                          onClick={() => {
                            setEditingSig(null);
                            sigSubmitRef.current = false;
                            setSigOpen(true);
                            window.setTimeout(() => {
                              sigFormRef.current?.setFieldsValue({ id: genSignatureId() });
                            }, 0);
                          }}
                        >
                          新建签名
                        </Button>,
                      ]
                    : []),
                  <Checkbox
                    key="pending"
                    checked={sigPendingApprove}
                    onChange={(e) => setSigPendingApprove(e.target.checked)}
                  >
                    待我审批
                  </Checkbox>,
                ]}
                request={async (params) => {
                  const res = await api('/api/system/sms-signatures', {
                    params: {
                      ...params,
                      keyword: params.keyword,
                      pendingApprove: sigPendingApprove ? 'true' : undefined,
                      currentUser: actor,
                    },
                  });
                  const data = Array.isArray(res?.data) ? res.data : [];
                  return {
                    data,
                    total: Number(res?.total) || data.length,
                    success: res?.success !== false,
                  };
                }}
              />
            ),
          },
        ]}
      />

      <ModalForm
        title={editingTpl ? '编辑短信模板' : '新建短信模板'}
        formRef={tplFormRef}
        open={tplOpen}
        onOpenChange={(open) => {
          setTplOpen(open);
          if (!open) setEditingTpl(null);
        }}
        modalProps={{ destroyOnHidden: true, width: 1080, centered: true }}
        layout="vertical"
        initialValues={
          editingTpl
            ? {
                name: editingTpl.name,
                templateType: editingTpl.templateType || '营销类',
                signatureId: editingTpl.signatureId,
                content: editingTpl.content,
                unsubscribeR: !!editingTpl.unsubscribeR,
                linkEnabled: !!editingTpl.linkEnabled,
                linkUrl: editingTpl.linkUrl,
                channelCode: editingTpl.channelCode,
                testPhone: editingTpl.testPhone,
              }
            : {
                templateType: '营销类',
                signatureId: approvedSigOptions[0]?.value,
                unsubscribeR: true,
                linkEnabled: false,
              }
        }
        submitter={{
          render: (props) => (
            <Space>
              <Button onClick={() => setTplOpen(false)}>取消</Button>
              {canWrite ? (
                <Button type="primary" onClick={() => props.submit?.()}>
                  保存并测试
                </Button>
              ) : null}
            </Space>
          ),
        }}
        onFinish={async (values) => saveTemplate(values)}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: 20 }}>
          <div className="sms-tpl-form-grid">
            <ProFormText
              name="name"
              label="模板名称"
              rules={[
                { required: true, message: '请填写模板名称' },
                { max: 30, message: '不超过 30 字' },
                {
                  // 名称全局唯一：活动名同口径，编辑时排除自身
                  validator: async (_, value) => {
                    const v = String(value || '').trim();
                    if (!v) return;
                    const dup = getSmsTemplates().some(
                      (t) =>
                        t.id !== editingTpl?.id &&
                        String(t.name || '').trim().toLowerCase() === v.toLowerCase(),
                    );
                    if (dup) throw new Error(`模板名称「${v}」已存在，请换一个名称`);
                  },
                },
              ]}
              fieldProps={{ maxLength: 30, showCount: true }}
              extra="名称不可重复；保存时也会校验一次"
            />
            <ProFormRadio.Group
              name="templateType"
              label="类型"
              options={[
                { label: '营销类', value: '营销类' },
                { label: '通知类', value: '通知类' },
              ]}
              rules={[{ required: true }]}
              fieldProps={{
                onChange: (e) => {
                  if (e.target.value === '营销类') {
                    tplFormRef.current?.setFieldValue('unsubscribeR', true);
                    setPreviewUnsub(true);
                  }
                },
              }}
            />
            <ProFormSelect
              name="signatureId"
              label="短信签名"
              options={approvedSigOptions}
              rules={[{ required: true, message: '请选择已通过签名' }]}
              fieldProps={{
                placeholder: approvedSigOptions.length ? '请选择' : '暂无已通过签名',
                onChange: (id) => {
                  const opt = approvedSigOptions.find((o) => o.value === id);
                  setPreviewSig((opt?.label || '').replace(/^【|】$/g, '') || '');
                },
              }}
              extra={
                !approvedSigOptions.length ? (
                  <a
                    onClick={() => {
                      setTplOpen(false);
                      setTab('signatures');
                    }}
                  >
                    去维护签名
                  </a>
                ) : undefined
              }
            />
            <ProFormText
              name="testPhone"
              label="测试手机号"
              rules={[
                { required: true, message: '请填写测试手机号' },
                { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的 11 位手机号' },
              ]}
              fieldProps={{ maxLength: 11, placeholder: '请输入 11 位手机号' }}
              extra="模板会试发到该号码，收到且接口无报错才算测试通过"
            />
            <div className="sms-tpl-form-full">
              <ProFormTextArea
                name="content"
                label="短信正文"
                rules={[
                  { required: true, message: '请填写短信正文' },
                  {
                    validator: async (_, value) => {
                      if (contentHasLink(String(value || ''))) {
                        throw new Error('正文不能包含链接，请用下方「打开链接」填写');
                      }
                    },
                  },
                ]}
                fieldProps={{
                  rows: 3,
                  maxLength: 200,
                  showCount: true,
                  onChange: (e) => setPreviewContent(e.target.value),
                }}
              />
            </div>
            <ProFormSwitch
              name="linkEnabled"
              label="打开链接"
              tooltip="打开后必须填写链接和渠道码；链接展示在「拒收请回复 R」之前，正文里不要再写链接"
              fieldProps={{
                onChange: (v) => {
                  setLinkEnabled(!!v);
                  if (!v) {
                    setPreviewLink('');
                    setPreviewCode('');
                  }
                },
              }}
            />
            <ProFormSwitch
              name="unsubscribeR"
              label="拒收请回复 R"
              fieldProps={{
                onChange: (v) => setPreviewUnsub(!!v),
              }}
            />
            {linkEnabled ? (
              <>
                <ProFormText
                  name="linkUrl"
                  label="链接"
                  rules={[
                    { required: true, message: '请填写链接' },
                    {
                      validator: async (_, value) => {
                        const v = String(value || '').trim();
                        if (!v) return;
                        if (!isValidSmsLink(v)) {
                          throw new Error('需以 http:// 或 https:// 开头，且不含空格');
                        }
                      },
                    },
                  ]}
                  fieldProps={{
                    maxLength: 200,
                    placeholder: 'https://m.cqlyy.com/act/sms',
                    onChange: (e) => setPreviewLink(e.target.value),
                  }}
                />
                <ProFormText
                  name="channelCode"
                  label="渠道码"
                  tooltip="标识该短信入口来源；营销活动「发短信」节点选用本模板时会只读带入"
                  rules={[
                    { required: true, message: '请填写渠道码' },
                    {
                      pattern: /^[A-Za-z0-9_-]{4,20}$/,
                      message: '4–20 位字母、数字、下划线或短横线',
                    },
                  ]}
                  fieldProps={{
                    maxLength: 20,
                    placeholder: '如 HY-LINK01',
                    onChange: (e) => setPreviewCode(e.target.value),
                  }}
                />
              </>
            ) : null}
          </div>
          <div style={{ height: 'fit-content' }}>
            <div
              style={{
                border: '1px solid #f0f0f0',
                borderRadius: 8,
                padding: 12,
                background: '#fafafa',
              }}
            >
              <Typography.Text type="secondary">预览</Typography.Text>
              <div
                style={{
                  marginTop: 8,
                  minHeight: 96,
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-all',
                }}
              >
                {previewText
                  ? (() => {
                      const link = linkEnabled ? previewLink.trim() : '';
                      if (!link || !previewText.includes(link)) return previewText;
                      const idx = previewText.indexOf(link);
                      return (
                        <>
                          {previewText.slice(0, idx)}
                          <span style={{ color: '#1677ff' }}>{link}</span>
                          {previewText.slice(idx + link.length)}
                        </>
                      );
                    })()
                  : '（填写正文后预览）'}
              </div>
            </div>
            {linkEnabled ? (
              <Typography.Paragraph
                type="secondary"
                style={{ fontSize: 12, margin: '8px 0 0' }}
              >
                链接展示在「拒收请回复 R」之前；渠道码 {previewCode || '—'} 会由营销活动发短信节点只读带入。
              </Typography.Paragraph>
            ) : null}
            <SmsBillingTip chars={previewBilling.chars} segments={previewBilling.segments} />
          </div>
        </div>
      </ModalForm>

      <ModalForm
        title={editingSig ? '编辑短信签名' : '新建短信签名'}
        formRef={sigFormRef}
        open={sigOpen}
        onOpenChange={(open) => {
          setSigOpen(open);
          if (!open) {
            setEditingSig(null);
            sigSubmitRef.current = false;
          }
        }}
        modalProps={{ destroyOnHidden: true }}
        initialValues={
          editingSig
            ? {
                id: editingSig.id,
                name: editingSig.name,
                remark: editingSig.remark,
                approver: editingSig.approver || approverOptions[0]?.value,
              }
            : { id: genSignatureId(), approver: approverOptions[0]?.value }
        }
        submitter={{
          render: (props) => (
            <Space>
              <Button onClick={() => setSigOpen(false)}>取消</Button>
              <Button
                onClick={() => {
                  sigSubmitRef.current = false;
                  props.submit?.();
                }}
              >
                保存
              </Button>
              <Button
                type="primary"
                onClick={() => {
                  sigSubmitRef.current = true;
                  props.submit?.();
                }}
              >
                保存并提交审批
              </Button>
            </Space>
          ),
        }}
        onFinish={async (values) => saveSignature(values, sigSubmitRef.current)}
      >
        <ProFormText
          name="id"
          label="签名 ID"
          disabled
          extra={editingSig ? '系统生成，不可修改' : '系统自动生成'}
        />
        <ProFormText
          name="name"
          label="签名"
          rules={[
            { required: true, message: '请填写签名' },
            { min: 2, message: '至少 2 个字' },
            { max: 30, message: '不超过 30 字' },
          ]}
          fieldProps={{
            maxLength: 30,
            showCount: true,
            placeholder: '如：重庆旅游云（不含【】）',
          }}
          extra="2–30 个字，发送时展示为【签名】"
        />
        <ProFormText
          name="remark"
          label="备注"
          fieldProps={{ maxLength: 40, showCount: true, placeholder: '如：国企优品 / 文旅荟' }}
          extra="可选，说明签名对应的业务平台"
        />
        <ProFormSelect name="approver" label="审批人" options={approverOptions} />
      </ModalForm>

      <Drawer
        title="查看短信模板"
        open={!!viewTpl}
        onClose={() => {
          setViewTpl(null);
        }}
        width={480}
        destroyOnHidden
      >
        {viewTpl ? (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <div>
              <Typography.Text type="secondary">名称</Typography.Text>
              <div>{viewTpl.name}</div>
            </div>
            <div>
              <Typography.Text type="secondary">测试状态</Typography.Text>
              <div>
                <TemplateStatusTag status={viewTpl.status} />
              </div>
            </div>
            <div>
              <Typography.Text type="secondary">类型</Typography.Text>
              <div>{viewTpl.templateType || '—'}</div>
            </div>
            <div>
              <Typography.Text type="secondary">签名</Typography.Text>
              <div>{viewTpl.signatureName ? `【${viewTpl.signatureName}】` : '—'}</div>
            </div>
            <div>
              <Typography.Text type="secondary">链接 / 渠道码</Typography.Text>
              <div>
                {viewTpl.linkEnabled && viewTpl.linkUrl ? (
                  <>
                    <div style={{ wordBreak: 'break-all' }}>{viewTpl.linkUrl}</div>
                    <div style={{ color: 'rgba(0,0,0,0.65)' }}>
                      渠道码：{viewTpl.channelCode || '—'}
                    </div>
                  </>
                ) : (
                  '未开启链接'
                )}
              </div>
            </div>
            <div>
              <Typography.Text type="secondary">测试手机号</Typography.Text>
              <div>{viewTpl.testPhone || '—'}</div>
            </div>
            <div>
              <Typography.Text type="secondary">测试结果</Typography.Text>
              <div style={{ color: viewTpl.status === '已驳回' ? '#ff4d4f' : undefined }}>
                {buildTemplateTestResult(viewTpl.status, viewTpl.testResult) || '—'}
              </div>
            </div>
            <div>
              <Typography.Text type="secondary">测试时间</Typography.Text>
              <div>{viewTpl.testedAt || '—'}</div>
            </div>
            <div>
              <Typography.Text type="secondary">创建时间</Typography.Text>
              <div>{viewTpl.createdAt || '—'}</div>
            </div>
            {(() => {
              const viewPreview =
                viewTpl.preview ||
                buildSmsPreviewText(
                  viewTpl.content,
                  viewTpl.signatureName || '',
                  !!viewTpl.unsubscribeR,
                  viewTpl.linkEnabled ? viewTpl.linkUrl : undefined,
                );
              const viewBilling = calcSmsBilling(viewPreview.length);
              return (
                <>
                  <div>
                    <Typography.Text type="secondary">发送预览</Typography.Text>
                    <div
                      style={{
                        marginTop: 8,
                        padding: 12,
                        background: '#fafafa',
                        borderRadius: 8,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-all',
                      }}
                    >
                      {viewPreview}
                    </div>
                  </div>
                  {viewTpl.testPhone ? (
                    <Typography.Text type="secondary">
                      测试短信已发送至 {viewTpl.testPhone}
                      {viewTpl.status === '已通过' ? '（已收到，内容校验通过）' : ''}
                    </Typography.Text>
                  ) : null}
                  <SmsBillingTip chars={viewBilling.chars} segments={viewBilling.segments} />
                </>
              );
            })()}
          </Space>
        ) : null}
      </Drawer>
    </PageContainer>
  );
};

export default SmsTemplatesPage;
