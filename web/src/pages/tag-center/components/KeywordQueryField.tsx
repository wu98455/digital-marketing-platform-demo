import { Button, Input, Modal, Radio, Select, Space, Tag, Typography } from 'antd';
import React, { useEffect, useState } from 'react';
import type { KeywordQueryValue } from '@/utils/tagRuleTypes';

type Props = {
  label: React.ReactNode;
  value?: KeywordQueryValue;
  onChange: (next: KeywordQueryValue | undefined) => void;
  /** 选择器宽度 */
  width?: number;
  /** 标题行右侧删除 */
  onRemove?: () => void;
};

const emptyValue = (): KeywordQueryValue => ({ logic: 'OR', keywords: [] });

const formatDisplay = (v?: KeywordQueryValue) => {
  if (!v?.keywords?.length) return undefined;
  const rel = v.logic === 'AND' ? '并且' : '或者';
  if (v.keywords.length === 1) return `${rel} · ${v.keywords[0]}`;
  return `${rel} · ${v.keywords.length} 个关键字`;
};

/**
 * 选择器触发：点击弹出关键字关系 + 关键字添删配置（对齐业务截图）
 */
const KeywordQueryField: React.FC<Props> = ({ label, value, onChange, width = 240, onRemove }) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value || emptyValue());
  const [input, setInput] = useState('');

  useEffect(() => {
    if (open) {
      setDraft(value || emptyValue());
      setInput('');
    }
  }, [open, value]);

  const addKeyword = () => {
    const t = input.trim();
    if (!t) return;
    if (draft.keywords.includes(t)) {
      setInput('');
      return;
    }
    setDraft({ ...draft, keywords: [...draft.keywords, t] });
    setInput('');
  };

  const removeKeyword = (kw: string) => {
    setDraft({ ...draft, keywords: draft.keywords.filter((x) => x !== kw) });
  };

  const display = formatDisplay(value);

  return (
    <div>
      <div
        className="tag-rule-field-own-label"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          marginBottom: 4,
          minHeight: 22,
        }}
      >
        <div style={{ fontSize: 14 }}>{label}</div>
        {onRemove ? (
          <a onClick={onRemove} style={{ fontSize: 13, flexShrink: 0 }}>
            删除
          </a>
        ) : null}
      </div>
      <Select
        allowClear
        placeholder="请选择"
        style={{ width }}
        open={false}
        value={display}
        options={display ? [{ label: display, value: display }] : []}
        onClear={() => onChange(undefined)}
        onClick={() => setOpen(true)}
      />
      <Modal
        title={typeof label === 'string' ? label : '关键字'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => {
          onChange(draft.keywords.length ? draft : undefined);
          setOpen(false);
        }}
        okText="确定"
        destroyOnHidden
        width={480}
      >
        <div style={{ marginBottom: 16 }}>
          <Typography.Text style={{ marginRight: 8 }}>关键字关系:</Typography.Text>
          <Radio.Group
            value={draft.logic}
            onChange={(e) => setDraft({ ...draft, logic: e.target.value })}
            options={[
              { label: '或者', value: 'OR' },
              { label: '并且', value: 'AND' },
            ]}
          />
        </div>
        <div style={{ marginBottom: 16 }}>
          <Typography.Text style={{ marginRight: 8 }}>关键字:</Typography.Text>
          {draft.keywords.length ? (
            <Space size={[4, 4]} wrap>
              {draft.keywords.map((kw) => (
                <Tag key={kw} closable onClose={() => removeKeyword(kw)}>
                  {kw}
                </Tag>
              ))}
            </Space>
          ) : (
            <Typography.Text type="secondary">--</Typography.Text>
          )}
        </div>
        <Space.Compact style={{ width: '100%' }}>
          <Input
            placeholder="添加关键字"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPressEnter={addKeyword}
          />
          <Button type="primary" onClick={addKeyword}>
            添加
          </Button>
        </Space.Compact>
      </Modal>
    </div>
  );
};

export default KeywordQueryField;
