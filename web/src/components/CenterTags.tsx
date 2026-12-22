import { Tooltip } from 'antd';
import React from 'react';
import { formatCenters } from '@/utils/centers';

type Props = {
  centers?: string[] | null;
  max?: number;
};

/** 列表「平台」列：纯文字展示，最多展示两个平台，完整内容悬停查看。 */
const CenterTags: React.FC<Props> = ({ centers, max = 2 }) => {
  if (!centers?.length) {
    return <span style={{ color: 'rgba(0,0,0,0.45)' }}>--</span>;
  }
  const fullText = formatCenters(centers);
  const visibleText = centers.slice(0, max).join('、');
  const text = centers.length > max ? `${visibleText}...` : visibleText;
  return (
    <Tooltip title={fullText}>
      <span
        style={{
          display: 'inline-block',
          maxWidth: '100%',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          verticalAlign: 'bottom',
        }}
      >
        {text}
      </span>
    </Tooltip>
  );
};

export default CenterTags;
