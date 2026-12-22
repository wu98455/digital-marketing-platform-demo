import { Tag, Tooltip, Typography } from 'antd';
import React from 'react';
import type { TagGroup, TagItem } from './types';
import { colorForGroup } from './types';

type Props = {
  tags?: TagItem[];
  /** 标签库（用于分组配色） */
  catalog?: TagGroup[];
  maxVisible?: number;
  /** 超出 maxVisible 时不展示「+N」气泡（列表仅展示最近 N 个时用） */
  hideMore?: boolean;
  /** 芯片区最大宽度；详情全宽传 false */
  maxWidth?: number | false;
  onClick?: () => void;
  /** 点击某个具体标签时的回调 */
  onTagClick?: (item: TagItem) => void;
  emptyText?: string;
  /** 仅详情展示最后打标人 */
  showLastBy?: boolean;
  /** 仅详情：预置标签虚框区分；列表不区分预置/自定义，统一样式 */
  distinguishPreset?: boolean;
};

const TagChips: React.FC<Props> = ({
  tags = [],
  catalog,
  maxVisible = 3,
  hideMore = false,
  maxWidth = 280,
  onClick,
  onTagClick,
  emptyText = '暂无标签',
  showLastBy = false,
  distinguishPreset = false,
}) => {
  if (!tags.length) {
    return (
      <Typography.Text
        type="secondary"
        style={{ cursor: onClick ? 'pointer' : undefined }}
        onClick={onClick}
      >
        {emptyText}
      </Typography.Text>
    );
  }

  const visible = tags.slice(0, maxVisible);
  const rest = hideMore ? [] : tags.slice(maxVisible);

  const chip = (item: TagItem) => {
    const clickable = Boolean(onClick || onTagClick);
    const handleTagClick = onTagClick
      ? (event: React.MouseEvent<HTMLSpanElement>) => {
          event.stopPropagation();
          onTagClick(item);
        }
      : undefined;
    // 预置标签（DWD）：仅详情用虚框区分；列表统一样式，不作区分
    if (item.preset && distinguishPreset) {
      return (
        <Tooltip key={`${item.group}::${item.tag}`} title="预置标签，不可编辑">
          <Tag
            onClick={handleTagClick}
            style={{
              borderStyle: 'dashed',
              background: '#fafafa',
              color: 'rgba(0,0,0,0.65)',
              marginInlineEnd: 0,
              cursor: clickable ? 'pointer' : undefined,
            }}
          >
            {item.tag}
          </Tag>
        </Tooltip>
      );
    }
    const node = (
      <Tag
        key={`${item.group}::${item.tag}`}
        color={colorForGroup(item.group, catalog)}
        onClick={handleTagClick}
        style={{ marginInlineEnd: 0, cursor: clickable ? 'pointer' : undefined }}
      >
        {item.tag}
        {showLastBy && item.lastBy ? (
          <span style={{ marginLeft: 4, opacity: 0.85 }}>{item.lastBy}</span>
        ) : null}
      </Tag>
    );
    return showLastBy && item.lastBy ? (
      <Tooltip key={`${item.group}::${item.tag}`} title={`最后打标人：${item.lastBy}`}>
        {node}
      </Tooltip>
    ) : (
      node
    );
  };

  const hasMore = rest.length > 0;
  // 有「+N」时把最后一个标签与它绑在同一行，保证计数不会被挤到下一行
  const headItems = hasMore ? visible.slice(0, Math.max(0, visible.length - 1)) : visible;
  const tailItem = hasMore ? visible[visible.length - 1] : null;
  const moreNode = hasMore ? (
    <Tag style={{ marginInlineEnd: 0, flexShrink: 0 }}>+{rest.length}</Tag>
  ) : null;

  const body = (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 8,
        cursor: onClick || onTagClick ? 'pointer' : undefined,
        maxWidth: maxWidth === false ? undefined : maxWidth,
        width: maxWidth === false ? '100%' : undefined,
      }}
      onClick={onClick}
    >
      {headItems.map(chip)}
      {tailItem ? (
        // 最后一个标签与「+N」绑定为一行，避免 +N 被挤到下一行单独显示
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
          {chip(tailItem)}
          {moreNode}
        </span>
      ) : (
        moreNode
      )}
    </div>
  );

  return body;
};

export default TagChips;
