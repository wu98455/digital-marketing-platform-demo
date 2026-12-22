/**
 * 服务号推送 · 信息内容富文本框（轻量自研，无第三方富文本依赖）
 *
 * 演示口径：
 * - 工具栏：加粗 / 斜体 / 下划线 / 字体颜色 / 清除格式 / 插入变量
 * - 内容以 HTML 存 meta.serviceContentHtml；同时用 stripHtml 落一份纯文本 meta.serviceContent，
 *   供节点卡片摘要、保存校验、测试运行校验使用（不解析 HTML）
 * - 使用 document.execCommand（浏览器已标记废弃但 Chromium 系仍可用），仅服务演示，不追求编辑器完备性
 * - 受控同步：外部 value 变化且非聚焦编辑时回写 innerHTML，避免光标跳动
 */
import { Button, Divider, Space, Tooltip, Typography, message } from 'antd';
import React, { useEffect, useRef } from 'react';

export type ServiceMsgVarToken = { label: string; token: string };

/** 可插入的变量（发送时由后端按收件人替换） */
export const SERVICE_MSG_VARS: ServiceMsgVarToken[] = [
  { label: '会员昵称', token: '{会员昵称}' },
  { label: '手机号后四位', token: '{手机号后四位}' },
  { label: '积分余额', token: '{积分余额}' },
  { label: '活动名称', token: '{活动名称}' },
];

const COLORS = ['#000000', '#f5222d', '#fa8c16', '#52c41a', '#1677ff', '#722ed1'];

/** HTML → 纯文本（摘要/校验用，不追求排版还原） */
export function stripServiceMsgHtml(html: string): string {
  return String(html || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

type Props = {
  /** HTML 字符串 */
  value?: string;
  onChange: (html: string) => void;
  disabled?: boolean;
  placeholder?: string;
  minHeight?: number;
};

const ServiceMsgRichText: React.FC<Props> = ({
  value = '',
  onChange,
  disabled,
  placeholder = '填写服务号推送正文',
  minHeight = 160,
}) => {
  const editorRef = useRef<HTMLDivElement | null>(null);
  /** 最近一次由本组件抛出的 HTML，用于区分「外部回填」与「自身输入」 */
  const lastEmitted = useRef<string>(value);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    if (value === lastEmitted.current) return;
    el.innerHTML = value || '';
    lastEmitted.current = value;
  }, [value]);

  /** 首次挂载及禁用切换时同步一次 */
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = value || '';
    lastEmitted.current = value;
    // 仅在挂载时运行，后续由上面的 effect 处理
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = () => {
    const el = editorRef.current;
    if (!el) return;
    const html = el.innerHTML || '';
    lastEmitted.current = html;
    onChange(html);
  };

  const exec = (command: string, arg?: string) => {
    if (disabled) return;
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    try {
      document.execCommand(command, false, arg);
    } catch {
      message.warning('当前浏览器不支持该排版操作');
    }
    emit();
  };

  const insertToken = (token: string) => {
    if (disabled) return;
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    const hasCaret = !!sel && sel.rangeCount > 0 && el.contains(sel.anchorNode);
    if (!hasCaret) {
      // 无选区时追加到末尾
      el.innerHTML = `${el.innerHTML || ''}${token}`;
      emit();
      return;
    }
    try {
      document.execCommand('insertText', false, token);
    } catch {
      el.innerHTML = `${el.innerHTML || ''}${token}`;
    }
    emit();
  };

  return (
    <div
      style={{
        border: '1px solid #d9d9d9',
        borderRadius: 8,
        background: disabled ? '#f5f5f5' : '#fff',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 4,
          padding: '6px 8px',
          borderBottom: '1px solid #f0f0f0',
          background: disabled ? '#f5f5f5' : '#fafafa',
        }}
      >
        <Tooltip title="加粗">
          <Button size="small" type="text" disabled={disabled} onClick={() => exec('bold')}>
            <span style={{ fontWeight: 700 }}>B</span>
          </Button>
        </Tooltip>
        <Tooltip title="斜体">
          <Button size="small" type="text" disabled={disabled} onClick={() => exec('italic')}>
            <span style={{ fontStyle: 'italic' }}>I</span>
          </Button>
        </Tooltip>
        <Tooltip title="下划线">
          <Button size="small" type="text" disabled={disabled} onClick={() => exec('underline')}>
            <span style={{ textDecoration: 'underline' }}>U</span>
          </Button>
        </Tooltip>
        <Divider type="vertical" style={{ margin: '0 4px' }} />
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          字色
        </Typography.Text>
        {COLORS.map((color) => (
          <Tooltip key={color} title={color}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => exec('foreColor', color)}
              style={{
                width: 18,
                height: 18,
                borderRadius: 4,
                border: '1px solid #d9d9d9',
                background: color,
                cursor: disabled ? 'not-allowed' : 'pointer',
                padding: 0,
              }}
            />
          </Tooltip>
        ))}
        <Divider type="vertical" style={{ margin: '0 4px' }} />
        <Tooltip title="清除所选文字的格式">
          <Button size="small" type="text" disabled={disabled} onClick={() => exec('removeFormat')}>
            清除格式
          </Button>
        </Tooltip>
        <Divider type="vertical" style={{ margin: '0 4px' }} />
        <Space size={4} wrap>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            插入变量
          </Typography.Text>
          {SERVICE_MSG_VARS.map((v) => (
            <Button
              key={v.token}
              size="small"
              type="link"
              disabled={disabled}
              onClick={() => insertToken(v.token)}
              style={{ padding: '0 2px', height: 22, fontSize: 12 }}
            >
              {v.label}
            </Button>
          ))}
        </Space>
      </div>
      <div style={{ position: 'relative' }}>
        <div
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label="服务号推送信息内容"
          aria-disabled={disabled}
          tabIndex={disabled ? -1 : 0}
          contentEditable={!disabled}
          suppressContentEditableWarning
          onInput={emit}
          onBlur={emit}
          style={{
            minHeight,
            maxHeight: 260,
            overflow: 'auto',
            padding: '8px 12px',
            outline: 'none',
            fontSize: 14,
            lineHeight: 1.7,
            color: 'rgba(0,0,0,0.88)',
            cursor: disabled ? 'not-allowed' : 'text',
          }}
        />
        {!stripServiceMsgHtml(value) ? (
          <span
            style={{
              position: 'absolute',
              left: 12,
              top: 8,
              fontSize: 14,
              lineHeight: 1.7,
              color: 'rgba(0,0,0,0.25)',
              pointerEvents: 'none',
            }}
          >
            {placeholder}
          </span>
        ) : null}
      </div>
    </div>
  );
};

export default ServiceMsgRichText;
