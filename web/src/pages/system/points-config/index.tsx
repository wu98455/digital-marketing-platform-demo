import { PageContainer, ProCard } from '@ant-design/pro-components';
import { useModel } from '@umijs/max';
import { Alert, Button, Form, InputNumber, Select, Space, Typography, message } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import {
  getPointsConfig,
  savePointsConfig,
} from '@/utils/pointsConfigStore';
import {
  findUserByUsername,
  getOrgTree,
  getUsers,
  isSuperAdmin,
} from '@/utils/systemAdminStore';

const PointsConfigPage: React.FC = () => {
  const { initialState } = useModel('@@initialState');
  const actor = String(initialState?.currentUser?.username || 'demo');
  const actorAccess = initialState?.currentUser?.access;
  const currentUser = findUserByUsername(actor);
  const currentCompanyId = currentUser?.companyId;
  const canSelectCompany = isSuperAdmin({ username: actor, access: actorAccess });
  const companyOptions = useMemo(() => {
    const names = new Map<string, string>();
    getOrgTree().forEach((node) => {
      if (node.type === '组织') names.set(node.key, node.title);
    });
    getUsers().forEach((user) => {
      if (user.companyId && !names.has(user.companyId)) names.set(user.companyId, user.companyId);
    });
    return Array.from(names, ([value, label]) => ({ label, value }));
  }, []);
  const [targetCompanyId, setTargetCompanyId] = useState<string | undefined>(
    canSelectCompany ? undefined : currentCompanyId,
  );
  const [form] = Form.useForm<{ maxPoints?: number | null }>();
  const [maxPoints, setMaxPoints] = useState<number | null>(null);

  useEffect(() => {
    if (canSelectCompany) {
      setTargetCompanyId((value) => value || companyOptions[0]?.value);
    } else {
      setTargetCompanyId(currentCompanyId);
    }
  }, [canSelectCompany, companyOptions, currentCompanyId]);

  useEffect(() => {
    const c = getPointsConfig(targetCompanyId);
    setMaxPoints(c.maxPoints);
    form.setFieldsValue({ maxPoints: c.maxPoints ?? undefined });
  }, [form, targetCompanyId]);

  const targetCompanyName =
    companyOptions.find((option) => option.value === targetCompanyId)?.label ||
    (targetCompanyId ? targetCompanyId : '未选择公司');
  const maxPointsLabel = maxPoints == null ? '不限制' : `${maxPoints} 积分`;

  return (
    <PageContainer
      title={
        <PageLogicTitle
          title="积分配置"
          tip="配置营销画布「加积分」节点可填写的积分数量上限。"
          moduleId="points-config"
        />
      }
    >
      <ProCard>
        <div style={{ marginBottom: 24, maxWidth: 420 }}>
          {canSelectCompany ? (
            <>
              <Typography.Text strong>配置公司</Typography.Text>
              <Select
                value={targetCompanyId}
                options={companyOptions}
                placeholder="请选择公司"
                style={{ width: '100%', marginTop: 8 }}
                onChange={setTargetCompanyId}
              />
            </>
          ) : (
            <Typography.Text>
              当前公司：<Typography.Text strong>{targetCompanyName}</Typography.Text>
            </Typography.Text>
          )}
          <div style={{ marginTop: 8 }}>
            当前配置公司：<Typography.Text strong>{targetCompanyName}</Typography.Text>
          </div>
        </div>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 24 }}
          message="口径说明"
          description={
            <div>
              仅文旅荟平台有积分能力；画布节点会按本页上限限制输入（例如上限{' '}
              {maxPoints == null ? '不限制' : maxPoints} 时，节点最多填{' '}
              {maxPoints == null ? '不限制' : maxPoints}）。
            </div>
          }
        />
        <Form
          form={form}
          layout="vertical"
          style={{ maxWidth: 420 }}
          onFinish={(values) => {
            const saved = savePointsConfig(targetCompanyId, {
              maxPoints: values.maxPoints ?? null,
            });
            setMaxPoints(saved.maxPoints);
            message.success('已保存积分上限配置');
          }}
        >
          <Form.Item
            name="maxPoints"
            label="积分数量上限"
            rules={[
              {
                type: 'number',
                min: 1,
                message: '上限至少为 1',
              },
            ]}
            extra={maxPoints == null ? '未配置时不限制' : undefined}
          >
            <InputNumber
              min={1}
              max={999999}
              precision={0}
              allowClear
              placeholder="未配置时不限制"
              style={{ width: '100%' }}
              onChange={(v) => setMaxPoints(v == null ? null : Number(v))}
            />
          </Form.Item>
          <Space>
            <Button type="primary" htmlType="submit" disabled={canSelectCompany && !targetCompanyId}>
              保存
            </Button>
            <Typography.Text type="secondary">
              当前上限 {maxPointsLabel}
            </Typography.Text>
          </Space>
        </Form>
      </ProCard>
    </PageContainer>
  );
};

export default PointsConfigPage;
