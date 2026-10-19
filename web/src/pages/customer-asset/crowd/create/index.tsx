import {
  PageContainer,
  ProFormTextArea,
  StepsForm,
} from '@ant-design/pro-components';
import { history, request, useParams, useSearchParams } from '@umijs/max';
import { Button, Card, Form, Input, Space, Typography, message } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import {
  MultiLibraryTagPicker,
  libraryTagKey,
  type LibraryTagItem,
} from '@/components/Tagging';
import { PageLogicTitle } from '@/components/ModuleLogic';
import TitleWithTip from '@/components/TitleWithTip';
import { pageHeader } from '@/utils/pageHeader';

const CrowdCreatePage: React.FC = () => {
  const { id: editId } = useParams<{ id?: string }>();
  const isEdit = Boolean(editId);
  const [searchParams] = useSearchParams();
  const copyName = searchParams.get('copyName') || '';

  const [loading, setLoading] = useState(isEdit);
  const [name, setName] = useState(copyName);
  const [nameError, setNameError] = useState<string>();
  const [description, setDescription] = useState('');
  const [existingNames, setExistingNames] = useState<string[]>([]);
  const [includeTags, setIncludeTags] = useState<LibraryTagItem[]>([]);
  const [excludeTags, setExcludeTags] = useState<LibraryTagItem[]>([]);
  const [includeError, setIncludeError] = useState<string>();
  const [excludeError, setExcludeError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);
  const [estimating, setEstimating] = useState(false);
  const [estimateCount, setEstimateCount] = useState<number | null>(null);
  const [originalName, setOriginalName] = useState('');

  useEffect(() => {
    if (copyName && !isEdit) setName(copyName);
  }, [copyName, isEdit]);

  useEffect(() => {
    request<{ data: { id: string; name: string }[] }>('/api/customer-asset/crowds', {
      params: { current: 1, pageSize: 200 },
    }).then((res) => {
      setExistingNames((res.data || []).map((x) => x.name));
    });
  }, []);

  useEffect(() => {
    if (!isEdit || !editId) return;
    setLoading(true);
    request<{
      data: {
        name?: string;
        description?: string;
        tags?: LibraryTagItem[];
        includeTags?: LibraryTagItem[];
        excludeTags?: LibraryTagItem[];
      };
    }>(`/api/customer-asset/crowds/${editId}`)
      .then((res) => {
        const d = res.data || {};
        setName(d.name || '');
        setOriginalName(d.name || '');
        setDescription(d.description || '');
        const include =
          (Array.isArray(d.includeTags) && d.includeTags.length
            ? d.includeTags
            : d.tags) || [];
        setIncludeTags(include as LibraryTagItem[]);
        setExcludeTags(
          Array.isArray(d.excludeTags) ? (d.excludeTags as LibraryTagItem[]) : [],
        );
        setEstimateCount(null);
      })
      .finally(() => setLoading(false));
  }, [isEdit, editId]);

  const overlapKeys = useMemo(() => {
    const includeSet = new Set(includeTags.map(libraryTagKey));
    return excludeTags.filter((t) => includeSet.has(libraryTagKey(t))).map(libraryTagKey);
  }, [includeTags, excludeTags]);

  const checkNameDup = (raw: string) => {
    const n = raw.trim();
    if (!n) {
      setNameError(undefined);
      return false;
    }
    const dup = existingNames.some((x) => {
      if (isEdit && x === originalName) return false;
      return x === n;
    });
    setNameError(dup ? '人群名称已存在，请换一个名称' : undefined);
    return dup;
  };

  const handleEstimate = async () => {
    if (!includeTags.length) {
      message.warning('请先在第二步选择包含条件标签');
      return;
    }
    if (overlapKeys.length) {
      setExcludeError('同一标签不能同时出现在包含与排除条件中');
      message.error('同一标签不能同时出现在包含与排除条件中');
      return;
    }
    setExcludeError(undefined);
    setEstimating(true);
    try {
      const res = await request<{
        success?: boolean;
        errorMessage?: string;
        data?: { count?: number };
      }>('/api/customer-asset/crowds/estimate', {
        method: 'POST',
        data: { includeTags, excludeTags },
        skipErrorHandler: true,
      });
      if (res?.success === false) {
        message.error(res.errorMessage || '估数失败');
        return;
      }
      setEstimateCount(Number(res?.data?.count) || 0);
    } catch (e: any) {
      message.error(e?.message || '估数失败');
    } finally {
      setEstimating(false);
    }
  };

  const handleFinish = async () => {
    if (!name.trim()) {
      message.warning('请填写人群名称');
      return false;
    }
    if (checkNameDup(name)) {
      message.error('人群名称已存在，请换一个名称');
      return false;
    }
    if (!includeTags.length) {
      setIncludeError('请至少选择一个包含条件标签');
      message.warning('请至少选择一个包含条件标签');
      return false;
    }
    if (overlapKeys.length) {
      setExcludeError('同一标签不能同时出现在包含与排除条件中');
      message.error('同一标签不能同时出现在包含与排除条件中');
      return false;
    }
    setExcludeError(undefined);
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim() || undefined,
        type: '条件人群',
        includeTags,
        excludeTags,
        tags: includeTags,
        startCalc: true,
      };
      const res = isEdit
        ? await request<{ success: boolean; errorMessage?: string }>(
            `/api/customer-asset/crowds/${editId}`,
            { method: 'PUT', data: payload },
          )
        : await request<{ success: boolean; errorMessage?: string }>(
            '/api/customer-asset/crowds',
            { method: 'POST', data: payload },
          );
      if (res?.success === false) {
        message.error(res.errorMessage || '提交失败');
        return false;
      }
      message.success(isEdit ? '已保存并提交计算' : '已提交计算，请在列表查看进度');
      history.push('/crowd');
      return true;
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <PageContainer
      loading={loading}
      {...pageHeader({
        title: (
          <PageLogicTitle
            title={isEdit ? '编辑目标人群' : '新建目标人群'}
            moduleId="crowd-create"
          />
        ),
        backTo: '/crowd',
        crumbs: [
          { title: '目标人群', path: '/crowd' },
          { title: isEdit ? '编辑目标人群' : '新建目标人群' },
        ],
      })}
    >
      <StepsForm
        key={isEdit ? `edit-${editId}-${loading ? '0' : '1'}` : 'create'}
        onFinish={handleFinish}
        containerStyle={{ width: '100%', maxWidth: '100%' }}
        style={{ width: '100%' }}
        stepsFormRender={(dom, submitter) => (
          <div style={{ width: '100%' }}>
            {dom}
            <div
              style={{
                marginTop: 24,
                width: '100%',
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'center',
                alignItems: 'center',
                gap: 16,
              }}
            >
              {submitter}
            </div>
          </div>
        )}
        submitter={{
          render: (props) => {
            const { step, onPre, onSubmit } = props;
            return (
              <Space wrap>
                {step > 0 ? <Button onClick={() => onPre?.()}>上一步</Button> : null}
                {step < 2 ? (
                  <Button type="primary" onClick={() => props.onSubmit?.()}>
                    下一步
                  </Button>
                ) : (
                  <>
                    <Button loading={estimating} onClick={handleEstimate}>
                      计算人数
                    </Button>
                    <Button type="primary" loading={submitting} onClick={() => onSubmit?.()}>
                      保存并计算
                    </Button>
                    {estimateCount !== null ? (
                      <Typography.Text type="secondary">
                        预估约{' '}
                        <Typography.Text strong>
                          {estimateCount.toLocaleString()}
                        </Typography.Text>{' '}
                        人（仅预览，不落库）
                      </Typography.Text>
                    ) : null}
                  </>
                )}
                <Button onClick={() => history.push('/crowd')}>取消</Button>
              </Space>
            );
          },
        }}
      >
        <StepsForm.StepForm
          name="basic"
          title="基本信息"
          stepProps={{ description: '名称与描述' }}
          initialValues={{
            name: name || copyName || '',
            description: description || '',
          }}
          onFinish={async (values) => {
            const nextName = String(values.name || name || '').trim();
            if (!nextName) {
              message.warning('请填写人群名称');
              return false;
            }
            if (checkNameDup(nextName)) {
              message.error('人群名称已存在，请换一个名称');
              return false;
            }
            setName(nextName);
            setDescription(String(values.description ?? description).trim());
            return true;
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: '100%', maxWidth: 520 }}>
              <Form.Item
                label="人群名称"
                required
                validateStatus={nameError ? 'error' : undefined}
                help={nameError || undefined}
              >
                <Input
                  value={name}
                  placeholder="如：近30天访问酒店页面未购买"
                  maxLength={40}
                  status={nameError ? 'error' : undefined}
                  onChange={(e) => {
                    setName(e.target.value);
                    checkNameDup(e.target.value);
                  }}
                  onBlur={() => checkNameDup(name)}
                />
              </Form.Item>
              <ProFormTextArea
                name="description"
                label="描述"
                placeholder="可选，说明圈选用途或业务口径"
                fieldProps={{
                  rows: 3,
                  maxLength: 200,
                  showCount: true,
                  value: description,
                  onChange: (e) => setDescription(e.target.value),
                }}
                width="xl"
              />
            </div>
          </div>
        </StepsForm.StepForm>

        <StepsForm.StepForm
          name="include"
          title="包含条件"
          stepProps={{ description: '选择人群标签' }}
          style={{ width: '100%', maxWidth: '100%' }}
          onFinish={async () => {
            if (!includeTags.length) {
              setIncludeError('请至少选择一个包含条件标签');
              message.warning('请至少选择一个包含条件标签');
              return false;
            }
            setIncludeError(undefined);
            return true;
          }}
        >
          <div style={{ width: '100%' }}>
            <Card
              size="small"
              title={
                <TitleWithTip
                  title="包含条件"
                  tip="命中以下任一标签即可进入人群（组内为「或」）。至少选一个。"
                />
              }
            >
              <div style={{ marginBottom: 8, color: 'rgba(0,0,0,0.45)', fontSize: 13 }}>
                人群标签
              </div>
              <MultiLibraryTagPicker
                value={includeTags}
                required
                error={includeError}
                onChange={(next) => {
                  setIncludeTags(next);
                  setEstimateCount(null);
                  if (next.length) setIncludeError(undefined);
                }}
              />
            </Card>
          </div>
        </StepsForm.StepForm>

        <StepsForm.StepForm
          name="exclude"
          title="排除条件"
          stepProps={{ description: '可选，从结果中减去' }}
          style={{ width: '100%', maxWidth: '100%' }}
          onFinish={async () => {
            if (overlapKeys.length) {
              setExcludeError('同一标签不能同时出现在包含与排除条件中');
              message.error('同一标签不能同时出现在包含与排除条件中');
              return false;
            }
            setExcludeError(undefined);
            return true;
          }}
        >
          <div style={{ width: '100%' }}>
            <Card
              size="small"
              title={
                <TitleWithTip
                  title="排除条件"
                  tip="从包含结果中去掉命中以下任一标签的人（组内为「或」）。可不选。"
                />
              }
            >
              <div style={{ marginBottom: 8, color: 'rgba(0,0,0,0.45)', fontSize: 13 }}>
                人群标签
              </div>
              <MultiLibraryTagPicker
                value={excludeTags}
                error={excludeError}
                onChange={(next) => {
                  setExcludeTags(next);
                  setEstimateCount(null);
                  setExcludeError(undefined);
                }}
              />
            </Card>
          </div>
        </StepsForm.StepForm>
      </StepsForm>
    </PageContainer>
  );
};

export default CrowdCreatePage;
