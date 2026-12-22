import { Tag } from 'antd';
import React from 'react';

/**
 * 「预置标签 / 自定义标签」图例。
 * 挂在商品标签 / 专题活动 详情「标签」Tab 右侧，说明两类标签的来源与可否编辑。
 */
const TagScopeLegend: React.FC = () => (
  <span
    style={{
      display: 'inline-flex',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
      fontSize: 12,
      color: 'rgba(0,0,0,0.45)',
    }}
  >
    <Tag
      style={{
        marginInlineEnd: 0,
        borderStyle: 'dashed',
        background: '#fafafa',
        color: 'rgba(0,0,0,0.65)',
      }}
    >
      预置标签
    </Tag>
    <span>只读不可编辑</span>
    <span style={{ color: 'rgba(0,0,0,0.25)' }}>|</span>
    <Tag color="blue" style={{ marginInlineEnd: 0 }}>
      自定义标签
    </Tag>
    <span>本系统打标产生，标签后为打标人，可编辑</span>
  </span>
);

export default TagScopeLegend;
