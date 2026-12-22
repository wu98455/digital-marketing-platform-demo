import {
  PageContainer,
  ProFormSelect,
  ProFormText,
  ProFormTextArea,
  StepsForm,
} from '@ant-design/pro-components';
import { history, request, useParams } from '@umijs/max';
import { LoadingOutlined } from '@ant-design/icons';
import { Button, Form, Input, Modal, Space, Tabs, Typography, message } from 'antd';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import TitleWithTip from '@/components/TitleWithTip';
import {
  CUSTOMER_TAG_CATEGORY_FIELD_TIP,
  isPresetTagGroup,
  useTagCatalog,
} from '@/components/Tagging';
import type { TagRule, TagRuleConditions } from '@/utils/tagRuleTypes';
import {
  emptyTagRuleConditions,
  estimateCount,
  hasAnyDimCondition,
  normalizeTagRuleConditions,
} from '@/utils/tagRuleTypes';
import { pageHeader } from '@/utils/pageHeader';
import { remapTagIdentity } from '@/utils/tagFavorites';
import { useAllowedCenters } from '@/utils/useAllowedCenters';
import TagRuleConditionsEditor from '../components/TagRuleConditionsEditor';
import { describeTagRuleForOperator } from '../components/tagRuleReadable';

type CalcPhase = 'idle' | 'spinning' | 'queued' | 'done';

function centersForGroups(conditions: TagRuleConditions, fallback: string[] = []) {
  const groups = conditions.ruleGroups || [];
  const selected = groups.flatMap((group) =>
    group.centers === undefined ? fallback : group.centers,
  );
  return Array.from(new Set(selected));
}

function withGroupCenters(conditions: TagRuleConditions, fallback: string[]): TagRuleConditions {
  return {
    ...conditions,
    ruleGroups: (conditions.ruleGroups || []).map((group) => ({
      ...group,
      centers: group.centers === undefined ? [...fallback] : [...group.centers],
    })),
  };
}

const TagCreatePage: React.FC = () => {
  const params = useParams<{ group?: string; tag?: string }>();
  const isEdit = Boolean(params.group && params.tag);
  const editGroup = params.group ? decodeURIComponent(params.group) : '';
  const editTag = params.tag ? decodeURIComponent(params.tag) : '';

  const { getCatalog, addGroup, renameGroup, deleteGroup, addTag, renameTag } = useTagCatalog();
  const catalog = getCatalog('customer');
  const { options: centerOptions } = useAllowedCenters();
  /** 预设分类（二次打标 / 手动打标）不在新建标签的可选范围内 */
  const groupOptions = useMemo(
    () =>
      catalog
        .filter((g) => !isPresetTagGroup(g.group))
        .map((g) => ({ label: g.group, value: g.group })),
    [catalog],
  );

  const [category, setCategory] = useState(editGroup || groupOptions[0]?.value || '行为类');
  const [tagName, setTagName] = useState(editTag || '');
  const [tagNameError, setTagNameError] = useState<string>();
  const [description, setDescription] = useState('');
  const [centers, setCenters] = useState<string[]>(
    centerOptions.length ? [centerOptions[0].value] : [],
  );
  const [ruleId, setRuleId] = useState<string>();
  const [conditions, setConditions] = useState<TagRuleConditions>(emptyTagRuleConditions());
  const [initialConditions, setInitialConditions] = useState<TagRuleConditions | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [categoryModal, setCategoryModal] = useState<{
    mode: 'add' | 'edit';
    open: boolean;
    name: string;
  }>({ mode: 'add', open: false, name: '' });

  const [calcPhase, setCalcPhase] = useState<CalcPhase>('idle');
  const [calcCount, setCalcCount] = useState<number | null>(null);
  const [resultTick, setResultTick] = useState(0);
  const calcTimers = useRef<number[]>([]);

  const checkTagNameDup = (raw: string) => {
    const n = raw.trim();
    if (!n) {
      setTagNameError(undefined);
      return false;
    }
    const dup = catalog.some((g) => {
      if (!g.tags.includes(n)) return false;
      if (isEdit && n === editTag) return false;
      return true;
    });
    setTagNameError(dup ? '标签名称已存在，请换一个名称' : undefined);
    return dup;
  };

  const resolvedCategory = category;

  const conditionsChanged = useMemo(() => {
    if (!isEdit) return true;
    if (!initialConditions) return true;
    return (
      JSON.stringify(normalizeTagRuleConditions(conditions)) !==
      JSON.stringify(normalizeTagRuleConditions(initialConditions))
    );
  }, [isEdit, conditions, initialConditions]);

  const defaultCenter = centerOptions[0]?.value;
  const defaultGroupCenters = useMemo(
    () => (defaultCenter ? [defaultCenter] : []),
    [defaultCenter],
  );
  const effectiveCenters = useMemo(
    () => centersForGroups(conditions, defaultGroupCenters),
    [conditions, defaultGroupCenters],
  );

  const conditionReadable = useMemo(
    () => describeTagRuleForOperator(conditions, effectiveCenters),
    [effectiveCenters, conditions],
  );

  useEffect(() => {
    if (!centers.length && centerOptions.length) {
      setCenters([centerOptions[0].value]);
    }
  }, [centerOptions, centers.length]);

  useEffect(() => {
    if (!isEdit) return;
    request<{ data: TagRule[] }>('/api/tag-center/rules', {
      params: { current: 1, pageSize: 100 },
    }).then((res) => {
      const hit = (res.data || []).find(
        (r) => r.targetTag.group === editGroup && r.targetTag.tag === editTag,
      );
      if (hit) {
        setRuleId(hit.id);
        setDescription(hit.description || '');
        const legacyCenters = hit.centers?.length
          ? hit.centers
          : centerOptions[0]
            ? [centerOptions[0].value]
            : [];
        setCenters(legacyCenters);
        const normalized = normalizeTagRuleConditions(hit.conditions);
        const migrated = withGroupCenters(normalized, legacyCenters);
        setConditions(migrated);
        setInitialConditions(migrated);
      }
    });
  }, [isEdit, editGroup, editTag, centerOptions]);

  useEffect(() => {
    calcTimers.current.forEach((id) => window.clearTimeout(id));
    calcTimers.current = [];
    if (!resultTick) {
      setCalcPhase('idle');
      setCalcCount(null);
      return;
    }
    setCalcPhase('spinning');
    setCalcCount(null);
    const tQueue = window.setTimeout(() => setCalcPhase('queued'), 2800);
    const tDone = window.setTimeout(() => {
      const fallback = () =>
        estimateCount(conditions) * Math.max(1, effectiveCenters.length);
      const previewConditions = withGroupCenters(conditions, defaultGroupCenters);
      // 走接口按正式规则同口径预估，避免第三步人数与列表「覆盖人数」不一致
      request<{ data?: { count?: number } }>('/api/tag-center/rules/preview', {
        method: 'POST',
        data: {
          conditions: previewConditions,
          centers: centersForGroups(previewConditions, defaultGroupCenters),
        },
      })
        .then((res) => {
          const count = Number(res?.data?.count);
          setCalcCount(Number.isFinite(count) ? count : fallback());
        })
        .catch(() => setCalcCount(fallback()))
        .finally(() => setCalcPhase('done'));
    }, 5200);
    calcTimers.current = [tQueue, tDone];
    return () => {
      calcTimers.current.forEach((id) => window.clearTimeout(id));
      calcTimers.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 仅在进入结果步时按当时条件估算
  }, [resultTick]);

  const saveTagRule = async (formValues?: Record<string, any>) => {
    const finalTagName = String(formValues?.tagName || tagName || '').trim();
    const finalCategory = String(formValues?.category || resolvedCategory || '').trim();
    const defaultCenter = centerOptions[0]?.value;
    const savedConditions = withGroupCenters(
      conditions,
      defaultCenter ? [defaultCenter] : [],
    );
    const finalCenters = centersForGroups(savedConditions);

    if (!finalCategory) {
      message.warning('请选择分类');
      return false;
    }
    if (!finalTagName) {
      message.warning('请填写标签名称');
      return false;
    }
    if (checkTagNameDup(finalTagName)) {
      message.error('标签名称已存在，请换一个名称');
      return false;
    }
    if (!finalCenters.length || savedConditions.ruleGroups?.some((group) => !group.centers?.length)) {
      message.warning('请为每个条件组至少选择一个平台');
      return false;
    }
    if (savedConditions.ruleGroups?.some((group) =>
      group.centers?.some((center) => !centerOptions.some((option) => option.value === center)),
    )) {
      message.warning('条件组包含当前账号无权限的平台，请重新选择');
      return false;
    }
    if (!hasAnyDimCondition(savedConditions)) {
      message.warning('请至少填写一个筛选条件');
      return false;
    }

    const identityChanged =
      isEdit && (finalCategory !== editGroup || finalTagName !== editTag);
    const shouldStartCalc = !isEdit || conditionsChanged;

    setSubmitting(true);
    try {
      if (!isEdit) {
        const err = addTag('customer', finalCategory, finalTagName);
        if (err) {
          message.error(err);
          return false;
        }
      } else if (identityChanged) {
        const err = renameTag(
          'customer',
          { group: editGroup, tag: editTag },
          { group: finalCategory, tag: finalTagName },
        );
        if (err) {
          message.error(err);
          return false;
        }
        remapTagIdentity(
          { group: editGroup, tag: editTag },
          { group: finalCategory, tag: finalTagName },
        );
      }

      const targetTag = { group: finalCategory, tag: finalTagName };
      const ruleName = `${finalTagName}打标规则`;
      let currentRuleId = ruleId;
      if (currentRuleId) {
        const saveRes = await request<{ success: boolean; errorMessage?: string }>(
          `/api/tag-center/rules/${currentRuleId}`,
          {
            method: 'PUT',
            data: {
              name: ruleName,
              targetTag,
              description: description.trim() || undefined,
              conditions: savedConditions,
              centers: finalCenters,
              startCalc: shouldStartCalc,
            },
            skipErrorHandler: true,
          } as any,
        );
        if (saveRes?.success === false) {
          message.error(saveRes.errorMessage || '提交失败');
          return false;
        }
      } else {
        const saveRes = await request<{
          success: boolean;
          data?: TagRule;
          errorMessage?: string;
        }>('/api/tag-center/rules', {
          method: 'POST',
          data: {
            name: ruleName,
            targetTag,
            description: description.trim() || undefined,
            conditions: savedConditions,
            centers: finalCenters,
            startCalc: true,
          },
          skipErrorHandler: true,
        } as any);
        if (saveRes?.success === false) {
          message.error(saveRes.errorMessage || '提交失败');
          return false;
        }
        currentRuleId = saveRes.data?.id;
        if (currentRuleId) setRuleId(currentRuleId);
      }

      message.success(shouldStartCalc ? '已提交计算' : '已保存');
      setResultTick((n) => n + 1);
      return true;
    } catch (e: any) {
      message.error(e?.info?.errorMessage || e?.message || '提交失败');
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const openAddCategory = () => setCategoryModal({ mode: 'add', open: true, name: '' });
  const openEditCategory = () => {
    if (!category) {
      message.warning('请先选择要编辑的分类');
      return;
    }
    if (isPresetTagGroup(category)) {
      message.warning(`「${category}」为预设分类，不可编辑`);
      return;
    }
    setCategoryModal({ mode: 'edit', open: true, name: category });
  };
  const submitCategoryModal = () => {
    const name = categoryModal.name.trim();
    if (!name) {
      message.warning('请输入分类名');
      return;
    }
    if (categoryModal.mode === 'add') {
      if (isPresetTagGroup(name)) {
        message.error(`「${name}」为预设分类，不可新增`);
        return;
      }
      const err = addGroup('customer', name);
      if (err) {
        message.error(err);
        return;
      }
      setCategory(name);
      message.success('已新增分类');
    } else {
      const err = renameGroup('customer', category, name);
      if (err) {
        message.error(err);
        return;
      }
      setCategory(name);
      message.success('已修改分类');
    }
    setCategoryModal((s) => ({ ...s, open: false }));
  };
  const handleDeleteCategory = () => {
    if (!category) {
      message.warning('请先选择分类');
      return;
    }
    if (isPresetTagGroup(category)) {
      message.warning(`「${category}」为预设分类，不可删除`);
      return;
    }
    const remain = catalog.filter((g) => g.group !== category && !isPresetTagGroup(g.group));
    Modal.confirm({
      title: `删除分类「${category}」？`,
      content: '仅允许删除空分类（无下属标签）。',
      onOk: () => {
        const err = deleteGroup('customer', category);
        if (err) {
          message.error(err);
          return;
        }
        setCategory(remain[0]?.group || '');
        message.success('已删除分类');
      },
    });
  };

  const goList = () => history.push('/tag-center/list?tab=all');

  return (
    <PageContainer
      {...pageHeader({
        title: (
          <PageLogicTitle
            title={isEdit ? '编辑规则标签' : '新建规则标签'}
            moduleId="tag-create"
          />
        ),
        backTo: '/tag-center/list',
        crumbs: [
          { title: '数据打标', path: '/tag-center/list' },
          { title: '会员标签', path: '/tag-center/list' },
          { title: isEdit ? '编辑规则标签' : '新建规则标签' },
        ],
      })}
    >
      <StepsForm
        onFinish={async () => {
          goList();
          return true;
        }}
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
                justifyContent: 'center',
              }}
            >
              {submitter}
            </div>
          </div>
        )}
        submitter={{
          render: (props) => {
            const { step, onPre, onSubmit } = props;
            if (step === 2) {
              return (
                <Space>
                  <Button type="primary" onClick={() => goList()}>
                    关闭
                  </Button>
                </Space>
              );
            }
            return (
              <Space>
                {step > 0 ? <Button onClick={() => onPre?.()}>上一步</Button> : null}
                {step < 1 ? (
                  <Button type="primary" onClick={() => props.onSubmit?.()}>
                    下一步
                  </Button>
                ) : (
                  <Button type="primary" loading={submitting} onClick={() => onSubmit?.()}>
                    {isEdit && !conditionsChanged ? '保存' : '提交计算'}
                  </Button>
                )}
                <Button onClick={() => history.push('/tag-center/list')}>取消</Button>
              </Space>
            );
          },
        }}
      >
        <StepsForm.StepForm
          name="basic"
          title="标签信息"
          stepProps={{ description: '名称与分类' }}
          style={{ width: '100%' }}
          initialValues={{
            category: editGroup || groupOptions[0]?.value,
            tagName: editTag || '',
            description: '',
          }}
          onFinish={async (values) => {
            const cat = String(values.category || category || '').trim();
            const name = String(values.tagName || tagName || '').trim();
            if (!name) {
              message.warning('请填写标签名称');
              return false;
            }
            if (!cat) {
              message.warning('请选择分类');
              return false;
            }
            if (checkTagNameDup(name)) {
              message.error('标签名称已存在，请换一个名称');
              return false;
            }
            setCategory(cat);
            setTagName(name);
            setDescription(String(values.description || ''));
            return true;
          }}
        >
          <div style={{ width: '100%', display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: '100%', maxWidth: 520 }}>
              <Form.Item
                label="标签名称"
                required
                validateStatus={tagNameError ? 'error' : undefined}
                help={tagNameError || undefined}
              >
                <Input
                  value={tagName}
                  placeholder="如：沉睡召回"
                  status={tagNameError ? 'error' : undefined}
                  allowClear
                  onChange={(e) => {
                    const v = e.target.value;
                    setTagName(v);
                    checkTagNameDup(v);
                  }}
                  onBlur={() => checkTagNameDup(tagName)}
                  style={{ maxWidth: 328 }}
                />
              </Form.Item>
              <ProFormText
                name="tagName"
                hidden
                fieldProps={{ value: tagName }}
                formItemProps={{ style: { display: 'none' } }}
              />
              <div style={{ marginBottom: 24 }}>
                <div style={{ marginBottom: 8 }}>
                  <TitleWithTip
                    title={
                      <Typography.Text>
                        分类 <Typography.Text type="danger">*</Typography.Text>
                      </Typography.Text>
                    }
                    tip={
                      <div style={{ whiteSpace: 'pre-line', maxWidth: 360 }}>
                        {CUSTOMER_TAG_CATEGORY_FIELD_TIP}
                      </div>
                    }
                  />
                </div>
                <Space wrap align="center">
                  <ProFormSelect
                    name="category"
                    noStyle
                    options={groupOptions}
                    rules={[{ required: true, message: '请选择分类' }]}
                    width="md"
                    fieldProps={{
                      value: category,
                      onChange: (v: string) => setCategory(v),
                      placeholder: '请选择分类',
                      style: { width: 280 },
                    }}
                  />
                  <Space size={8} wrap={false}>
                    <Button onClick={openAddCategory}>新增分类</Button>
                    <Button
                      onClick={openEditCategory}
                      disabled={isPresetTagGroup(category)}
                      title={
                        isPresetTagGroup(category) ? '预设分类，不可编辑' : undefined
                      }
                    >
                      编辑分类
                    </Button>
                    <Button
                      danger
                      onClick={handleDeleteCategory}
                      disabled={isPresetTagGroup(category)}
                      title={
                        isPresetTagGroup(category) ? '预设分类，不可删除' : undefined
                      }
                    >
                      删除分类
                    </Button>
                  </Space>
                </Space>
              </div>
              <ProFormTextArea
                name="description"
                label="描述"
                placeholder="可选"
                fieldProps={{
                  rows: 3,
                  value: description,
                  onChange: (e) => setDescription(e.target.value),
                }}
                width="xl"
              />
            </div>
          </div>
        </StepsForm.StepForm>

        <StepsForm.StepForm
          name="rule"
          title="打标规则"
          stepProps={{ description: '按维度筛选人' }}
          style={{ width: '100%', maxWidth: '100%' }}
          onFinish={async () => {
            if (!centerOptions.length) {
              message.warning('当前角色未配置可用平台');
              return false;
            }
            const groupScopedConditions = withGroupCenters(
              conditions,
              centerOptions[0] ? [centerOptions[0].value] : [],
            );
            if (groupScopedConditions.ruleGroups?.some((group) => !group.centers?.length)) {
              message.warning('请为每个条件组至少选择一个平台');
              return false;
            }
            if (groupScopedConditions.ruleGroups?.some((group) =>
              group.centers?.some((center) => !centerOptions.some((option) => option.value === center)),
            )) {
              message.warning('条件组包含当前账号无权限的平台，请重新选择');
              return false;
            }
            if (!hasAnyDimCondition(groupScopedConditions)) {
              message.warning('请至少填写一个筛选条件');
              return false;
            }
            setConditions(groupScopedConditions);
            setCenters(centersForGroups(groupScopedConditions));
            return saveTagRule();
          }}
        >
          <div style={{ width: '100%' }}>
            <TagRuleConditionsEditor
              value={conditions}
              onChange={(next) => {
                setConditions(next);
                setCenters(centersForGroups(next, defaultGroupCenters));
              }}
              groupPlatformOptions={centerOptions}
              platformSelectionRequired
            />
          </div>
        </StepsForm.StepForm>

        <StepsForm.StepForm
          name="result"
          title="计算结果"
          stepProps={{ description: '人数预览' }}
          style={{ width: '100%', maxWidth: '100%' }}
        >
          <div style={{ width: '100%', maxWidth: 880, margin: '0 auto' }}>
            <div
              style={{
                textAlign: 'center',
                padding: '36px 24px 28px',
                marginBottom: 24,
                background: 'linear-gradient(180deg, #f7fbff 0%, #ffffff 100%)',
                border: '1px solid #eef2f7',
                borderRadius: 12,
              }}
            >
              <Typography.Text type="secondary">预估命中人数</Typography.Text>
              <div style={{ marginTop: 12, minHeight: 72 }}>
                {calcPhase === 'done' && calcCount != null ? (
                  <Typography.Title
                    level={1}
                    style={{ margin: 0, fontSize: 56, lineHeight: 1.1, color: '#1677ff' }}
                  >
                    {calcCount.toLocaleString()}
                    <Typography.Text style={{ fontSize: 18, marginLeft: 8, color: '#666' }}>
                      人
                    </Typography.Text>
                  </Typography.Title>
                ) : (
                  <div>
                    <LoadingOutlined style={{ fontSize: 40, color: '#1677ff' }} spin />
                    <div style={{ marginTop: 16 }}>
                      <Typography.Text>
                        {calcPhase === 'queued'
                          ? '当前计算排队较长，系统仍在处理，请稍候…'
                          : '正在异步计算人数…'}
                      </Typography.Text>
                    </div>
                    {calcPhase === 'queued' ? (
                      <Typography.Paragraph
                        type="secondary"
                        style={{ marginTop: 8, marginBottom: 0 }}
                      >
                        高峰时段可能需要等待数分钟，您也可先关闭本页，稍后在会员标签列表查看进度。
                      </Typography.Paragraph>
                    ) : null}
                  </div>
                )}
              </div>
            </div>

            <Tabs
              items={[
                {
                  key: 'conditions',
                  label: '条件明细',
                  children: (
                    <div>
                      <Typography.Paragraph style={{ marginBottom: 8 }}>
                        <Typography.Text strong>平台范围：</Typography.Text>
                        {conditionReadable.centersText}
                      </Typography.Paragraph>
                      <Typography.Paragraph type="secondary" style={{ marginBottom: 16 }}>
                        {conditionReadable.dimLogicText}
                        。各条件组内的且/或以组内配置为准。
                      </Typography.Paragraph>
                      {!conditionReadable.dims.length ? (
                        <Typography.Text type="secondary">暂无筛选条件</Typography.Text>
                      ) : (
                        conditionReadable.dims.map((dim, di) => (
                          <React.Fragment key={dim.dimKey}>
                            {di > 0 ? (
                              <div
                                style={{
                                  textAlign: 'center',
                                  margin: '8px 0 16px',
                                  color: '#1677ff',
                                  fontWeight: 600,
                                }}
                              >
                                {conditionReadable.dimLogicText.includes('且') ? '且' : '或'}
                              </div>
                            ) : null}
                            <div
                              style={{
                                marginBottom: 16,
                                padding: '12px 14px',
                                border: '1px solid #f0f0f0',
                                borderRadius: 8,
                                background: '#fafafa',
                              }}
                            >
                              <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 4 }}>
                                {dim.dimLabel}
                              </Typography.Title>
                              <Typography.Paragraph type="secondary" style={{ marginBottom: 8, fontSize: 12 }}>
                                平台：{dim.centers?.length ? dim.centers.join('、') : '未选择'}
                              </Typography.Paragraph>
                              <Typography.Paragraph
                                type="secondary"
                                style={{ marginBottom: 12, fontSize: 12 }}
                              >
                                {dim.betweenGroupsLogic}
                              </Typography.Paragraph>
                              {dim.groups.map((g) => (
                                <div
                                  key={`${dim.dimKey}-${g.index}`}
                                  style={{
                                    background: '#fff',
                                    borderRadius: 6,
                                    padding: '10px 12px',
                                    border: '1px solid #eee',
                                  }}
                                >
                                  <ul style={{ margin: 0, paddingLeft: 20 }}>
                                    {g.fields.map((f) => (
                                      <li key={`${g.index}-${f.label}`} style={{ marginBottom: 4 }}>
                                        <Typography.Text strong>{f.label}：</Typography.Text>
                                        <Typography.Text>{f.value}</Typography.Text>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </React.Fragment>
                        ))
                      )}
                    </div>
                  ),
                },
              ]}
            />
          </div>
        </StepsForm.StepForm>
      </StepsForm>

      <Modal
        title={categoryModal.mode === 'add' ? '新增分类' : '编辑分类'}
        open={categoryModal.open}
        onCancel={() => setCategoryModal((s) => ({ ...s, open: false }))}
        onOk={submitCategoryModal}
        destroyOnClose
      >
        <Input
          placeholder="分类名称"
          value={categoryModal.name}
          onChange={(e) => setCategoryModal((s) => ({ ...s, name: e.target.value }))}
        />
      </Modal>
    </PageContainer>
  );
};

export default TagCreatePage;
