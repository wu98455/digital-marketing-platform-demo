import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons';
import { useAccess } from '@umijs/max';
import React, { createContext, useContext, useMemo, useState } from 'react';

/** Demo：仅有掩码时用 0000 填充中间四位，便于点开验证明文交互 */
export function demoPlainFromMasked(masked?: string): string {
  if (!masked) return '';
  if (!masked.includes('****')) return masked;
  return masked.replace('****', '0000');
}

export function maskPhoneDisplay(phone?: string): string {
  const p = String(phone || '').trim();
  if (!p) return '--';
  if (p.includes('*')) return p;
  if (p.length < 7) return p;
  return `${p.slice(0, 3)}****${p.slice(-4)}`;
}

type ScopeCtx = {
  openKey: string | null;
  setOpenKey: (key: string | null) => void;
};

const MaskedPhoneScopeContext = createContext<ScopeCtx | null>(null);

/** 包裹一张表/一组列表：同一时刻只允许一只眼睛打开 */
export const MaskedPhoneScope: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const value = useMemo(() => ({ openKey, setOpenKey }), [openKey]);
  return (
    <MaskedPhoneScopeContext.Provider value={value}>{children}</MaskedPhoneScopeContext.Provider>
  );
};

type MaskedPhoneProps = {
  /** 行唯一键（列表内互斥） */
  rowKey: string;
  /** 脱敏展示值；可不传，由 plain 生成 */
  masked?: string;
  /** 明文；有「查看脱敏数据」权限时可点开 */
  plain?: string;
};

/**
 * 手机号脱敏展示 + 可选眼睛揭开明文。
 * - 无 sensitive.view：只显示脱敏，无眼睛
 * - 有权限：悬停字段区域才显示眼睛；点击切换明文/脱敏；同 Scope 内仅一只打开
 */
export const MaskedPhone: React.FC<MaskedPhoneProps> = ({ rowKey, masked, plain }) => {
  const access = useAccess() as { canViewSensitive?: boolean };
  const scope = useContext(MaskedPhoneScopeContext);
  const [hover, setHover] = useState(false);

  const maskedText = masked || maskPhoneDisplay(plain) || '--';
  const plainText = (plain && !plain.includes('*') ? plain : '') || demoPlainFromMasked(maskedText);
  const canView = !!access.canViewSensitive && !!plainText && plainText !== '--';
  const revealed = canView && scope?.openKey === rowKey;
  const showEye = canView && hover;

  const onToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!scope || !canView) return;
    scope.setOpenKey(revealed ? null : rowKey);
  };

  return (
    <span
      className="masked-phone"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        minHeight: 22,
        fontVariantNumeric: 'tabular-nums',
      }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <span>{revealed ? plainText : maskedText}</span>
      {showEye ? (
        <button
          type="button"
          aria-label={revealed ? '隐藏明文' : '查看明文'}
          onClick={onToggle}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 0,
            margin: 0,
            cursor: 'pointer',
            color: '#1677ff',
            display: 'inline-flex',
            lineHeight: 1,
          }}
        >
          {revealed ? <EyeInvisibleOutlined /> : <EyeOutlined />}
        </button>
      ) : null}
    </span>
  );
};

export default MaskedPhone;
