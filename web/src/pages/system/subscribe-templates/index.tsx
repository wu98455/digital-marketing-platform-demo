import type { ActionType, ProColumns } from '@ant-design/pro-components';
import { PageContainer, ProTable } from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import {
  Alert,
  AutoComplete,
  Button,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Spin,
  Switch,
  Tag,
  Tooltip,
  Typography,
  message,
} from 'antd';
import { CheckCircleFilled, PlusOutlined, SafetyCertificateOutlined, SyncOutlined } from '@ant-design/icons';
import React, { useMemo, useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import SubscribeMessagePreview from '@/components/SubscribeMessagePreview';
import { listPagination, listSearchProps } from '@/utils/listSearch';
import type {
  SubscribeBaseTemplate,
  SubscribeField,
  SubscribePlatform,
  SubscribeTemplate,
} from '@/utils/subscribeTemplateStore';
import {
  SUBSCRIBE_PAGE_OPTIONS,
  SUBSCRIBE_PLATFORMS,
  addSubscribeTemplate,
  buildSubscribeTemplate,
  checkSubscribeTemplates,
  deleteSubscribeTemplate,
  fetchBaseTemplates,
  getSubscribeTemplate,
  isValidSubscribeChannelCode,
  isValidSubscribePagePath,
  listSubscribeTemplates,
  normalizeSubscribePagePath,
  subscribeFieldRule,
  subscribeJumpSummary,
  subscribeKeywords,
  subscribeStatusOf,
  validateSubscribeFieldValue,
} from '@/utils/subscribeTemplateStore';

const PAGE_TIP =
  '微信小程序后台的模板由开发同事改造好后登记在底座，各营销工具统一调底座接口读取，平台不能自建模板。新建模板时先从底座清单选一条（带出标题、订阅类型、关键词名称），再填本次要下发的内容；字段值保存即定稿，不支持编辑，营销活动「订阅消息推送」节点按平台选用这里保存的模板。';

const PLATFORM_COLOR: Record<string, string> = {
  文旅荟: 'blue',
  国企优品: 'orange',
  山城工惠: 'red',
  长寿工惠: 'green',
};

const MUTED = { color: 'rgba(0,0,0,0.45)', fontSize: 12 } as const;

/** 用微信模板标题当默认模板名称，平台内重名时自动加序号 */
const suggestLabel = (title: string, platform: SubscribePlatform) => {
  const exist = new Set(listSubscribeTemplates(platform).map((t) => t.label.trim().toLowerCase()));
  const base = String(title || '订阅消息模板').trim().slice(0, 20);
  let cur = base;
  let n = 2;
  while (exist.has(cur.toLowerCase())) {
    const suffix = `-${n}`;
    cur = `${base.slice(0, 20 - suffix.length)}${suffix}`;
    n += 1;
  }
  return cur;
};

const SubscribeTemplatesPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const actor = String((initialState?.currentUser as any)?.username || 'demo');

  const actionRef = useRef<ActionType | null>(null);
  const [form] = Form.useForm();

  const [tick, setTick] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [step, setStep] = useState<'pick' | 'fill'>('pick');
  const [picked, setPicked] = useState<SubscribeBaseTemplate | null>(null);
  const [baseList, setBaseList] = useState<SubscribeBaseTemplate[]>([]);
  const [baseLoading, setBaseLoading] = useState(false);
  const [basePlatform, setBasePlatform] = useState<string>('all');
  const [baseKeyword, setBaseKeyword] = useState('');
  const [formInit, setFormInit] = useState<Record<string, unknown>>({});
  const [fields, setFields] = useState<SubscribeField[]>([]);
  const [viewing, setViewing] = useState<SubscribeTemplate | null>(null);
  const [checking, setChecking] = useState(false);

  const reload = () => {
    actionRef.current?.reload();
    setTick((n) => n + 1);
  };

  const wLabel = Form.useWatch('label', form);
  const wJump = Form.useWatch('jumpEnabled', form);
  const wPage = Form.useWatch('pagePath', form);
  const wChannel = Form.useWatch('channelCode', form);

  const openCreate = () => {
    setStep('pick');
    setPicked(null);
    setFields([]);
    setBasePlatform('all');
    setBaseKeyword('');
    setFormInit({ label: '', jumpEnabled: false, pagePath: '', channelCode: '' });
    setCreateOpen(true);
    setBaseLoading(true);
    void fetchBaseTemplates()
      .then((list) => setBaseList(list))
      .finally(() => setBaseLoading(false));
  };

  /** 选中底座模板：标题、类型、关键词都由模板带出，运营只填字段值 */
  const pickTemplate = (tpl: SubscribeBaseTemplate) => {
    setPicked(tpl);
    setFields(tpl.fields.map((item) => ({ ...item, value: '' })));
    setFormInit({
      label: suggestLabel(tpl.title, tpl.platform),
      jumpEnabled: false,
      pagePath: '',
      channelCode: '',
    });
    setStep('fill');
  };

  const updateFieldValue = (idx: number, value: string) => {
    setFields((prev) => prev.map((row, i) => (i === idx ? { ...row, value } : row)));
  };

  const previewTpl = useMemo<SubscribeTemplate | null>(() => {
    void tick;
    if (!picked) return null;
    return {
      id: 'preview',
      platform: picked.platform,
      label: String(wLabel || '').trim(),
      title: picked.title,
      templateId: picked.templateId,
      type: picked.type,
      fields: fields.map((row) => ({ key: row.key, label: row.label, value: row.value || '—' })),
      jumpEnabled: !!wJump,
      pagePath: String(wPage || ''),
      channelCode: String(wChannel || ''),
      usedByActivities: [],
      creator: actor,
      createdAt: '',
    };
  }, [tick, picked, fields, wLabel, wJump, wPage, wChannel, actor]);

  const filteredBase = useMemo(() => {
    const kw = baseKeyword.trim().toLowerCase();
    return baseList.filter((tpl) => {
      if (basePlatform !== 'all' && tpl.platform !== basePlatform) return false;
      if (!kw) return true;
      return (
        tpl.title.toLowerCase().includes(kw) ||
        tpl.templateId.toLowerCase().includes(kw) ||
        tpl.fields.some((f) => f.label.toLowerCase().includes(kw))
      );
    });
  }, [baseList, basePlatform, baseKeyword]);

  const save = async () => {
    if (!picked) {
      message.warning('请先选择一条底座模板');
      return;
    }
    let v: {
      label: string;
      jumpEnabled?: boolean;
      pagePath?: string;
      channelCode?: string;
    };
    try {
      v = await form.validateFields();
    } catch {
      return;
    }

    if (!fields.length) {
      message.error('该模板没有可下发的关键词，请重新选择');
      return;
    }
    for (let i = 0; i < fields.length; i += 1) {
      const row = fields[i];
      const err = validateSubscribeFieldValue(row.key, String(row.value || '').trim());
      if (err) {
        message.error(`${row.label}：${err}`);
        return;
      }
    }

    const jump = !!v.jumpEnabled;
    const pagePath = jump ? normalizeSubscribePagePath(v.pagePath || '') : '';
    const channelCode = jump ? String(v.channelCode || '').trim() : '';
    if (jump) {
      if (!pagePath) {
        message.error('已打开跳转，请填写小程序页面路径');
        return;
      }
      if (!isValidSubscribePagePath(pagePath)) {
        message.error(
          '页面路径只能是小程序内路径（如 pages/coupon/detail），不能是 http 链接、不能含空格或 #',
        );
        return;
      }
      if (!channelCode) {
        message.error('已打开跳转，请填写渠道码');
        return;
      }
      if (!isValidSubscribeChannelCode(channelCode)) {
        message.error('渠道码为 4–20 位字母、数字、下划线或短横线');
        return;
      }
    }

    const tpl = buildSubscribeTemplate({
      platform: picked.platform,
      label: v.label,
      title: picked.title,
      templateId: picked.templateId,
      type: picked.type,
      fields,
      jumpEnabled: jump,
      pagePath,
      channelCode,
      creator: actor,
    });
    const res = addSubscribeTemplate(tpl);
    if (!res.ok) {
      message.warning(res.message || '保存失败');
      return;
    }
    message.success('模板已创建，字段值已定稿；如需修改请删除后重新新建');
    setCreateOpen(false);
    reload();
  };

  /** 校验状态：调底座接口再同步一次，底座已删除的模板标记为「不可用」 */
  const runCheck = async () => {
    setChecking(true);
    try {
      const res = await checkSubscribeTemplates();
      if (!res.total) {
        message.info('当前没有可校验的模板');
      } else if (res.invalid) {
        message.warning(
          `校验完成：${res.valid} 条正常、${res.invalid} 条不可用（${res.invalidLabels.join(
            '、',
          )}）。不可用的模板在画布中不能再选用，请删除后重新新建。`,
          6,
        );
      } else {
        message.success(`校验完成：${res.total} 条模板在底座均存在，状态正常`);
      }
      reload();
    } finally {
      setChecking(false);
    }
  };

  const removeTemplate = (row: SubscribeTemplate) => {    const used = row.usedByActivities || [];
    Modal.confirm({
      title: `删除模板「${row.label}」？`,
      width: 480,
      okText: '确认删除',
      okButtonProps: { danger: true },
      content: (
        <div>
          {used.length ? (
            <Typography.Paragraph style={{ marginBottom: 8 }}>
              <span style={{ color: '#ff4d4f', fontWeight: 500 }}>
                该模板正被 {used.length} 个营销活动的「订阅消息推送」节点使用：
              </span>
              <br />
              {used.join('、')}
              <br />
              <span style={{ color: 'rgba(0,0,0,0.65)' }}>
                删除后这些节点将无法继续下发，需要重新选择模板。
              </span>
            </Typography.Paragraph>
          ) : (
            <Typography.Paragraph type="secondary" style={{ marginBottom: 8 }}>
              当前没有营销活动使用该模板。
            </Typography.Paragraph>
          )}
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            删除只删平台记录，底座与微信侧的模板不受影响。
          </Typography.Paragraph>
        </div>
      ),
      onOk: () => {
        deleteSubscribeTemplate(row.id);
        message.success('已删除');
        reload();
      },
    });
  };

  const columns: ProColumns<SubscribeTemplate>[] = [
    {
      title: '模板名称',
      dataIndex: 'label',
      width: 200,
      fieldProps: { placeholder: '模板名称 / 微信标题 / 模板 ID' },
      render: (_, row) => (
        <div>
          <div style={{ fontWeight: 500 }}>{row.label}</div>
          <div style={MUTED}>{row.title}</div>
          <div style={{ ...MUTED, color: row.jumpEnabled ? '#1677ff' : 'rgba(0,0,0,0.35)' }}>
            {row.jumpEnabled ? '已配跳转' : '未配跳转'}
          </div>
        </div>
      ),
    },
    {
      title: '平台',
      dataIndex: 'platform',
      width: 110,
      valueType: 'select',
      valueEnum: {
        文旅荟: { text: '文旅荟' },
        国企优品: { text: '国企优品' },
        山城工惠: { text: '山城工惠' },
        长寿工惠: { text: '长寿工惠' },
      },
      render: (_, row) => <Tag color={PLATFORM_COLOR[row.platform]}>{row.platform}</Tag>,
    },
    {
      title: '内容项',
      dataIndex: 'keywords',
      width: 200,
      ellipsis: true,
      search: false,
      render: (_, row) => (
        <Tooltip
          title={row.fields.map((item) => `${item.label}：${item.value}`).join('；')}
          placement="topLeft"
        >
          <span>{subscribeKeywords(row)}</span>
        </Tooltip>
      ),
    },
    {
      title: '模板 ID',
      dataIndex: 'templateId',
      width: 176,
      ellipsis: true,
      search: false,
      render: (_, row) => (
        <Typography.Text copyable={{ text: row.templateId }} style={{ fontSize: 12 }}>
          {row.templateId}
        </Typography.Text>
      ),
    },
    {
      title: '类型',
      dataIndex: 'type',
      width: 108,
      valueType: 'select',
      valueEnum: {
        一次性订阅: { text: '一次性订阅' },
        长期性订阅: { text: '长期性订阅' },
      },
      render: (_, row) => (
        <Tag color={row.type === '长期性订阅' ? 'purple' : 'default'}>{row.type}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 92,
      valueType: 'select',
      valueEnum: {
        normal: { text: '正常' },
        invalid: { text: '不可用' },
      },
      render: (_, row) => {
        const invalid = subscribeStatusOf(row) === 'invalid';
        return (
          <Tooltip
            title={
              invalid
                ? '底座已查不到该模板（微信后台可能已删除），画布不能再选用；请删除后重新新建'
                : '底座清单中存在该模板，画布可正常选用'
            }
          >
            <Tag color={invalid ? 'red' : 'green'} style={{ marginInlineEnd: 0 }}>
              {invalid ? '不可用' : '正常'}
            </Tag>
          </Tooltip>
        );
      },
    },
    {
      title: '创建人',
      dataIndex: 'creator',
      width: 96,
      search: false,
      render: (_, row) => row.creator || '—',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      width: 166,
      search: false,
      render: (_, row) => row.createdAt || '—',
    },
    {
      title: '操作',
      valueType: 'option',
      width: 100,
      search: false,
      render: (_, row) => (
        <Space size={8}>
          <a onClick={() => setViewing(getSubscribeTemplate(row.id) || row)}>查看</a>
          <a style={{ color: '#ff4d4f' }} onClick={() => removeTemplate(row)}>
            删除
          </a>
        </Space>
      ),
    },
  ];

  return (
    <PageContainer
      title={<PageLogicTitle title="订阅消息模板" tip={PAGE_TIP} moduleId="subscribe-templates" />}
    >
      <ProTable<SubscribeTemplate>
        actionRef={actionRef}
        rowKey="id"
        columns={columns}
        search={{ ...listSearchProps, defaultColsNumber: 3 }}
        pagination={listPagination as any}
        scroll={{ x: 1300 }}
        toolBarRender={() => [
          <Button
            key="check"
            icon={<SafetyCertificateOutlined />}
            loading={checking}
            onClick={() => void runCheck()}
          >
            校验状态
          </Button>,
          <Button key="create" type="primary" icon={<PlusOutlined />} onClick={openCreate}>
            新建模板
          </Button>,
        ]}
        request={async (params) => {
          const keyword = String(
            (params as { label?: string }).label || '',
          )
            .trim()
            .toLowerCase();
          let data = listSubscribeTemplates();
          if (keyword) {
            data = data.filter(
              (t) =>
                t.label.toLowerCase().includes(keyword) ||
                t.title.toLowerCase().includes(keyword) ||
                t.templateId.toLowerCase().includes(keyword),
            );
          }
          if (params.platform) data = data.filter((t) => t.platform === params.platform);
          if (params.type) data = data.filter((t) => t.type === params.type);
          if (params.status) data = data.filter((t) => subscribeStatusOf(t) === params.status);
          return { data, total: data.length, success: true };
        }}
      />

      <Modal
        title={
          <span>
            新建模板
            <span style={{ color: 'rgba(0,0,0,0.45)', fontWeight: 400, marginLeft: 8 }}>
              {step === 'pick' ? '第 1 步 · 选择底座模板' : '第 2 步 · 填写下发内容'}
            </span>
            {step === 'fill' && picked ? (
              <Tag color={PLATFORM_COLOR[picked.platform]} style={{ marginLeft: 8 }}>
                {picked.platform}
              </Tag>
            ) : null}
          </span>
        }
        open={createOpen}
        onCancel={() => setCreateOpen(false)}
        width={step === 'pick' ? 920 : 1060}
        style={{ top: 24 }}
        styles={{
          body: {
            maxHeight: 'calc(100vh - 200px)',
            overflowY: 'auto',
            overflowX: 'hidden',
            paddingRight: 8,
          },
        }}
        destroyOnHidden
        maskClosable={false}
        footer={
          step === 'pick'
            ? [
                <Button key="cancel" onClick={() => setCreateOpen(false)}>
                  取消
                </Button>,
              ]
            : [
                <Button key="back" onClick={() => setStep('pick')}>
                  上一步
                </Button>,
                <Button key="ok" type="primary" onClick={() => void save()}>
                  保存
                </Button>,
              ]
        }
      >
        {step === 'pick' ? (
          <div>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12 }}
              message="以下模板由底座同步"
              description="来自微信后台已改造好的模板，标题、订阅类型、关键词结构都不可修改；平台归属由模板决定，选中后进入下一步填写字段值。"
            />
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <Select
                value={basePlatform}
                onChange={(v) => setBasePlatform(v)}
                style={{ width: 150 }}
                options={[
                  { label: '全部平台', value: 'all' },
                  ...SUBSCRIBE_PLATFORMS.map((p) => ({ label: p, value: p })),
                ]}
              />
              <Input.Search
                allowClear
                placeholder="搜模板标题 / 模板 ID / 关键词"
                value={baseKeyword}
                onChange={(e) => setBaseKeyword(e.target.value)}
                style={{ flex: 1 }}
              />
              <Button
                icon={<SyncOutlined />}
                loading={baseLoading}
                onClick={() => {
                  setBaseLoading(true);
                  void fetchBaseTemplates()
                    .then((list) => setBaseList(list))
                    .finally(() => setBaseLoading(false));
                }}
              >
                立即同步
              </Button>
            </div>
            <Spin spinning={baseLoading}>
              <div
                style={{
                  maxHeight: 420,
                  overflowY: 'auto',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  paddingRight: 4,
                }}
              >
                {filteredBase.map((tpl) => (
                  <div
                    key={tpl.id}
                    style={{
                      border: '1px solid #f0f0f0',
                      borderRadius: 8,
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          marginBottom: 4,
                          flexWrap: 'wrap',
                        }}
                      >
                        <span style={{ fontWeight: 500 }}>{tpl.title}</span>
                        <Tag color={PLATFORM_COLOR[tpl.platform]} style={{ marginInlineEnd: 0 }}>
                          {tpl.platform}
                        </Tag>
                        <Tag
                          color={tpl.type === '长期性订阅' ? 'purple' : 'default'}
                          style={{ marginInlineEnd: 0 }}
                        >
                          {tpl.type}
                        </Tag>
                      </div>
                      <div style={MUTED}>
                        关键词：{tpl.fields.map((f) => f.label).join(' / ')}（{tpl.fields.length}
                        项）
                      </div>
                      <div style={{ ...MUTED, fontFamily: 'monospace' }}>
                        {tpl.templateId} · 底座同步于 {tpl.syncedAt}
                      </div>
                    </div>
                    <Button type="primary" ghost onClick={() => pickTemplate(tpl)}>
                      选用
                    </Button>
                  </div>
                ))}
                {!baseLoading && !filteredBase.length ? (
                  <Empty description="没有匹配的模板" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                ) : null}
              </div>
            </Spin>
          </div>
        ) : null}

        {step === 'fill' && picked ? (
          <Form form={form} layout="vertical" initialValues={formInit}>
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 12 }}
              message="内容保存后不可编辑"
              description="标题、订阅类型、关键词名称由底座模板带出，不能修改；字段值保存即定稿，如需调整只能删除后重新新建。"
            />
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                flexWrap: 'wrap',
                background: '#f6ffed',
                border: '1px solid #b7eb8f',
                borderRadius: 6,
                padding: '8px 12px',
                marginBottom: 16,
                fontSize: 12,
                color: 'rgba(0,0,0,0.65)',
              }}
            >
              <CheckCircleFilled style={{ color: '#52c41a' }} />
              <span>已选模板</span>
              <Tag color={PLATFORM_COLOR[picked.platform]} style={{ marginInlineEnd: 0 }}>
                {picked.platform}
              </Tag>
              <Tag
                color={picked.type === '长期性订阅' ? 'purple' : 'default'}
                style={{ marginInlineEnd: 0 }}
              >
                {picked.type}
              </Tag>
              <span>
                {picked.title} · 共 {fields.length} 个字段
              </span>
            </div>

            <div
              style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 320px', gap: 20 }}
            >
              <div>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: 6,
                  }}
                >
                  <span style={{ fontWeight: 500 }}>关键词与字段值</span>
                  <span style={MUTED}>只需填写字段值</span>
                </div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '132px minmax(0, 1fr)',
                    gap: 8,
                    ...MUTED,
                    marginBottom: 6,
                  }}
                >
                  <span>名称（不可改）</span>
                  <span>字段值</span>
                </div>
                {fields.map((row, idx) => (
                  <div
                    key={row.key}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '132px minmax(0, 1fr)',
                      gap: 8,
                      alignItems: 'center',
                      marginBottom: 8,
                    }}
                  >
                    <span
                      title={row.label}
                      style={{
                        fontSize: 13,
                        color: 'rgba(0,0,0,0.75)',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.label}
                    </span>
                    <Input
                      value={row.value}
                      onChange={(e) => updateFieldValue(idx, e.target.value)}
                      placeholder={subscribeFieldRule(row.key).hint}
                    />
                  </div>
                ))}

                <Form.Item
                  name="label"
                  label="模板名称"
                  style={{ marginTop: 12 }}
                  rules={[
                    { required: true, message: '请填写模板名称' },
                    { max: 20, message: '不超过 20 个字' },
                    {
                      validator: async (_, value) => {
                        const v = String(value || '').trim();
                        if (!v) return;
                        const dup = listSubscribeTemplates(picked.platform).some(
                          (t) => t.label.trim().toLowerCase() === v.toLowerCase(),
                        );
                        if (dup) throw new Error(`模板名称「${v}」在该平台已存在，请换一个`);
                      },
                    },
                  ]}
                  extra="默认取模板标题；同一模板可建多条（不同活动用不同文案），名称在平台内唯一"
                >
                  <Input maxLength={20} showCount placeholder="如 卡券到账-春日踏青" />
                </Form.Item>

                <Form.Item
                  name="jumpEnabled"
                  label="点击卡片跳转"
                  valuePropName="checked"
                  extra="关闭时用户点击进入小程序首页（底部「进入小程序查看」为微信固定文案，不可自定义）"
                >
                  <Switch />
                </Form.Item>
                {wJump ? (
                  <>
                    <Form.Item
                      name="pagePath"
                      label="小程序页面路径"
                      rules={[
                        { required: true, message: '请填写小程序页面路径' },
                        {
                          validator: async (_, value) => {
                            const v = String(value || '').trim();
                            if (!v) return;
                            if (!isValidSubscribePagePath(v)) {
                              throw new Error(
                                '只能填小程序内路径（如 pages/coupon/detail），不能是 http 链接、不能含空格或 #',
                              );
                            }
                          },
                        },
                      ]}
                      extra="可从常用页面选择，也可手填；路径写错微信不报错，用户点了才发现进不去"
                    >
                      <AutoComplete
                        options={SUBSCRIBE_PAGE_OPTIONS}
                        filterOption={(input, option) =>
                          String(option?.value || '').includes(String(input || ''))
                        }
                        placeholder="pages/coupon/detail?couponId=889"
                      />
                    </Form.Item>
                    <Form.Item
                      name="channelCode"
                      label="渠道码"
                      rules={[
                        { required: true, message: '请填写渠道码' },
                        {
                          pattern: /^[A-Za-z0-9_-]{4,20}$/,
                          message: '4–20 位字母、数字、下划线或短横线',
                        },
                      ]}
                      extra="随跳转链接带入，用于归因；建议与活动一一对应"
                    >
                      <Input maxLength={20} placeholder="如 WX_ACT01" />
                    </Form.Item>
                  </>
                ) : null}
              </div>

              <div style={{ height: 'fit-content' }}>
                <Typography.Text type="secondary">消息预览</Typography.Text>
                <div style={{ marginTop: 8 }}>
                  <SubscribeMessagePreview
                    template={previewTpl}
                    showMeta={false}
                    jump={{
                      enabled: !!wJump && !!wPage,
                      pagePath: String(wPage || ''),
                      channelCode: String(wChannel || ''),
                    }}
                  />
                </div>
                <Typography.Paragraph type="secondary" style={{ fontSize: 12, marginTop: 10 }}>
                  预览为下发到用户微信的效果；金额只收数字和小数点（不要带「元」），日期需为合法时间格式，否则微信侧会拒绝。
                </Typography.Paragraph>
              </div>
            </div>
          </Form>
        ) : null}
      </Modal>

      <Drawer
        title="查看订阅消息模板"
        open={!!viewing}
        onClose={() => setViewing(null)}
        width={520}
        destroyOnHidden
      >
        {viewing ? (
          <Space direction="vertical" size={14} style={{ width: '100%' }}>
            <div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{viewing.label}</div>
              <Space size={6} style={{ marginTop: 6 }} wrap>
                <Tag color={PLATFORM_COLOR[viewing.platform]}>{viewing.platform}</Tag>
                <Tag color={viewing.type === '长期性订阅' ? 'purple' : 'default'}>
                  {viewing.type}
                </Tag>
              </Space>
            </div>

            <div>
              <div style={MUTED}>微信模板标题</div>
              <div style={{ marginTop: 2 }}>{viewing.title}</div>
            </div>

            <div>
              <div style={MUTED}>模板 ID</div>
              <Typography.Text copyable={{ text: viewing.templateId }} style={{ fontSize: 12 }}>
                {viewing.templateId}
              </Typography.Text>
            </div>

            <div>
              <div style={MUTED}>状态</div>
              <div style={{ marginTop: 4 }}>
                {subscribeStatusOf(viewing) === 'invalid' ? (
                  <Tag color="red">不可用</Tag>
                ) : (
                  <Tag color="green">正常</Tag>
                )}
              </div>
            </div>

            <div>
              <div style={{ ...MUTED, marginBottom: 6 }}>关键词与字段值</div>
              {viewing.fields.map((item) => (
                <div
                  key={item.key}
                  style={{
                    display: 'flex',
                    gap: 12,
                    padding: '6px 0',
                    borderBottom: '1px solid rgba(0,0,0,0.06)',
                    fontSize: 13,
                  }}
                >
                  <span style={{ width: 116, color: 'rgba(0,0,0,0.55)' }}>{item.label}</span>
                  <span style={{ flex: 1, wordBreak: 'break-all' }}>{item.value}</span>
                </div>
              ))}
            </div>

            <div>
              <div style={MUTED}>点击跳转</div>
              <div style={{ marginTop: 2, fontSize: 13 }}>{subscribeJumpSummary(viewing)}</div>
            </div>

            <div>
              <div style={MUTED}>引用该模板的活动</div>
              <div style={{ marginTop: 2, fontSize: 13 }}>
                {viewing.usedByActivities.length ? viewing.usedByActivities.join('、') : '暂无'}
              </div>
            </div>

            <div style={{ ...MUTED }}>
              由 {viewing.creator} 创建于 {viewing.createdAt}
            </div>

            {subscribeStatusOf(viewing) === 'invalid' ? (
              <Alert
                type="error"
                showIcon
                message="该模板在当前底座清单中已不存在"
                description="微信后台可能已删除该模板，画布「订阅消息推送」节点不能再选用它；请删除本记录后从底座重新选用可用模板。"
              />
            ) : null}

            <Alert
              type="warning"
              showIcon
              message="保存后不可编辑"
              description="如需修改字段值或跳转，请删除后重新新建；底座与微信侧的模板本身不会被删除。"
            />
          </Space>
        ) : null}
      </Drawer>
    </PageContainer>
  );
};

export default SubscribeTemplatesPage;
