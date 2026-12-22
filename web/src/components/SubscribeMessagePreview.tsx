import { Empty, Typography } from 'antd';
import React from 'react';
import type { SubscribeTemplate } from '@/utils/subscribeTemplateStore';

type Props = {
  template?: SubscribeTemplate | null;
  /** 无模板时的占位文案 */
  emptyText?: string;
  /** 是否展示模板 ID / 类型脚注 */
  showMeta?: boolean;
  /** 点击卡片后的跳转目标；不传则不展示跳转区 */
  jump?: { enabled: boolean; pagePath?: string; channelCode?: string };
};

/**
 * 订阅消息预览（只读）：模拟用户微信内收到的订阅消息卡片。
 * 模板卡片的标题来自微信模板，字段值由营销工具传给底座下发。
 */
const SubscribeMessagePreview: React.FC<Props> = ({
  template,
  emptyText = '选择消息模板后预览',
  showMeta = true,
  jump,
}) => {
  if (!template) {
    return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={emptyText} />;
  }
  return (
    <div
      style={{
        border: '1px solid #f0f0f0',
        borderRadius: 10,
        background: '#fff',
        overflow: 'hidden',
        boxShadow: '0 1px 4px rgba(0,0,0,0.04)',
      }}
    >
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid #f5f5f5',
          background: '#fafafa',
          fontWeight: 600,
        }}
      >
        {template.title}
      </div>
      <div style={{ padding: '10px 14px' }}>
        {template.fields.map((f, i) => (
          <div
            key={f.key}
            style={{
              display: 'flex',
              gap: 12,
              padding: '6px 0',
              borderTop: i ? '1px dashed #f0f0f0' : undefined,
              fontSize: 13,
            }}
          >
            <span style={{ color: 'rgba(0,0,0,0.45)', flex: '0 0 auto' }}>{f.label}</span>
            <span style={{ color: 'rgba(0,0,0,0.88)', wordBreak: 'break-all' }}>{f.value}</span>
          </div>
        ))}
      </div>
      {jump ? (
        <div style={{ padding: '8px 14px', borderTop: '1px solid #f5f5f5' }}>
          <div style={{ color: '#576b95', fontSize: 13 }}>进入小程序查看</div>
          <div
            style={{
              marginTop: 2,
              fontSize: 11,
              color: 'rgba(0,0,0,0.35)',
              wordBreak: 'break-all',
            }}
          >
            {jump.enabled && jump.pagePath
              ? `跳转 ${jump.pagePath}${jump.channelCode ? ` · 渠道码 ${jump.channelCode}` : ''}`
              : '未配置跳转，点击进入小程序首页'}
          </div>
        </div>
      ) : null}
      {showMeta ? (
        <div
          style={{
            padding: '8px 14px',
            borderTop: '1px solid #f5f5f5',
            color: 'rgba(0,0,0,0.35)',
            fontSize: 12,
          }}
        >
          {template.platform} · {template.type} · 模板 ID：{template.templateId}
        </div>
      ) : (
        <div
          style={{
            padding: '8px 14px',
            borderTop: '1px solid #f5f5f5',
            color: 'rgba(0,0,0,0.35)',
            fontSize: 12,
          }}
        >
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            以上为只读预览，字段值在「业务配置 · 订阅消息模板」维护。
          </Typography.Text>
        </div>
      )}
    </div>
  );
};

export default SubscribeMessagePreview;
