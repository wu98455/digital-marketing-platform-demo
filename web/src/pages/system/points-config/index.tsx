import { PageContainer, ProCard } from '@ant-design/pro-components';
import { Alert, Button, Form, InputNumber, Space, Typography, message } from 'antd';
import React, { useEffect, useState } from 'react';
import { PageLogicTitle } from '@/components/ModuleLogic';
import {
  POINTS_PER_YUAN,
  formatPointsYuanHint,
  getPointsConfig,
  savePointsConfig,
} from '@/utils/pointsConfigStore';

const PointsConfigPage: React.FC = () => {
  const [form] = Form.useForm<{ maxPoints: number }>();
  const [maxPoints, setMaxPoints] = useState(getPointsConfig().maxPoints);

  useEffect(() => {
    const c = getPointsConfig();
    setMaxPoints(c.maxPoints);
    form.setFieldsValue({ maxPoints: c.maxPoints });
  }, [form]);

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
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 24 }}
          message="口径说明"
          description={
            <div>
              <div>兑换比例：{POINTS_PER_YUAN} 积分 = 1 元。</div>
              <div>
                仅文旅惠平台有积分能力；画布节点会按本页上限限制输入（例如上限 {maxPoints}{' '}
                时，节点最多填 {maxPoints}）。
              </div>
            </div>
          }
        />
        <Form
          form={form}
          layout="vertical"
          style={{ maxWidth: 420 }}
          onFinish={(values) => {
            const saved = savePointsConfig({ maxPoints: values.maxPoints });
            setMaxPoints(saved.maxPoints);
            message.success('已保存积分上限配置');
          }}
        >
          <Form.Item
            name="maxPoints"
            label="积分数量上限"
            rules={[
              { required: true, message: '请填写上限' },
              {
                type: 'number',
                min: 1,
                message: '上限至少为 1',
              },
            ]}
            extra={formatPointsYuanHint(maxPoints)}
          >
            <InputNumber
              min={1}
              max={999999}
              precision={0}
              style={{ width: '100%' }}
              onChange={(v) => setMaxPoints(Number(v) || 1)}
            />
          </Form.Item>
          <Space>
            <Button type="primary" htmlType="submit">
              保存
            </Button>
            <Typography.Text type="secondary">
              当前上限 {maxPoints} 积分（{formatPointsYuanHint(maxPoints)}）
            </Typography.Text>
          </Space>
        </Form>
      </ProCard>
    </PageContainer>
  );
};

export default PointsConfigPage;
