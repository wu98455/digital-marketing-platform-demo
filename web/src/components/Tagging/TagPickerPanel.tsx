import { CheckOutlined } from '@ant-design/icons';
import { Empty, Input, Space, Tag, Typography } from 'antd';
import React, { useMemo, useState } from 'react';
import type { TagGroup, TagItem } from './types';
import { colorForGroup, tagKey } from './types';

type Props = {
  catalog: TagGroup[];
  /** 当前已选标签（受控） */
  value: TagItem[];
  onChange: (next: TagItem[]) => void;
  /** 追加模式下的基准标签：已存在但未选中时展示「已有」 */
  baseline?: TagItem[];
  /** 已选区空态文案 */
  emptyHint?: string;
  searchPlaceholder?: string;
  maxHeight?: number;
  emptyText?: string;
  disabled?: boolean;
};

/**
 * 标签选择面板：已选区 + 搜索 + 分组色块。
 * 从 TagPickerModal 中抽出，供「单条/批量打标弹窗」与「按规则批量打标第二步」共用，保证两处交互一致。
 */
const TagPickerPanel: React.FC<Props> = ({
  catalog,
  value,
  onChange,
  baseline,
  emptyHint = '还没选标签，点下方色块即可贴上',
  searchPlaceholder = '搜索分类 / 标签',
  maxHeight = 400,
  emptyText = '无匹配标签',
  disabled,
}) => {
  const [keyword, setKeyword] = useState('');

  const selectedKeys = useMemo(() => new Set(value.map(tagKey)), [value]);
  const baselineKeys = useMemo(() => new Set((baseline || []).map(tagKey)), [baseline]);

  const filteredCatalog = useMemo(() => {
    const k = keyword.trim();
    if (!k) return catalog;
    return catalog
      .map((g) => ({
        group: g.group,
        tags: g.tags.filter((t) => g.group.includes(k) || t.includes(k)),
      }))
      .filter((g) => g.tags.length > 0);
  }, [catalog, keyword]);

  const toggle = (item: TagItem) => {
    if (disabled) return;
    const key = tagKey(item);
    if (selectedKeys.has(key)) {
      onChange(value.filter((x) => tagKey(x) !== key));
      return;
    }
    onChange([...value, item]);
  };

  const remove = (item: TagItem) => {
    if (disabled) return;
    onChange(value.filter((x) => tagKey(x) !== tagKey(item)));
  };

  return (
    <div>
      <div
        style={{
          marginBottom: 12,
          padding: '10px 12px',
          background: '#fafafa',
          borderRadius: 6,
          border: '1px solid #f0f0f0',
          minHeight: 44,
        }}
      >
        <Typography.Text type="secondary" style={{ marginRight: 8 }}>
          已选
        </Typography.Text>
        {value.length === 0 ? (
          <Typography.Text type="secondary">{emptyHint}</Typography.Text>
        ) : (
          <Space size={[4, 4]} wrap>
            {value.map((item) => (
              <Tag
                key={tagKey(item)}
                closable={!disabled}
                color={colorForGroup(item.group, catalog)}
                onClose={(e) => {
                  e.preventDefault();
                  remove(item);
                }}
              >
                {item.tag}
              </Tag>
            ))}
          </Space>
        )}
      </div>

      <Input.Search
        allowClear
        disabled={disabled}
        placeholder={searchPlaceholder}
        value={keyword}
        onChange={(e) => setKeyword(e.target.value)}
        style={{ marginBottom: 16 }}
      />

      {filteredCatalog.length === 0 ? (
        <Empty description={emptyText} />
      ) : (
        <div style={{ maxHeight, overflow: 'auto' }}>
          {filteredCatalog.map((g) => (
            <div key={g.group} style={{ marginBottom: 16 }}>
              <div style={{ fontWeight: 600, marginBottom: 8 }}>{g.group}</div>
              <Space wrap size={[8, 8]}>
                {g.tags.map((tag) => {
                  const item = { group: g.group, tag };
                  const key = tagKey(item);
                  const active = selectedKeys.has(key);
                  const alreadyHad = baselineKeys.has(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={disabled}
                      onClick={() => toggle(item)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 12px',
                        borderRadius: 6,
                        border: active ? '1px solid transparent' : '1px solid #d9d9d9',
                        background: active ? '#1677ff' : '#fff',
                        color: active ? '#fff' : 'rgba(0,0,0,0.88)',
                        cursor: disabled ? 'not-allowed' : 'pointer',
                        fontSize: 13,
                        lineHeight: 1.2,
                        opacity: disabled ? 0.6 : 1,
                      }}
                    >
                      {active ? <CheckOutlined /> : null}
                      <span>{tag}</span>
                      {alreadyHad && !active ? (
                        <Typography.Text type="secondary" style={{ fontSize: 11 }}>
                          已有
                        </Typography.Text>
                      ) : null}
                    </button>
                  );
                })}
              </Space>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TagPickerPanel;
