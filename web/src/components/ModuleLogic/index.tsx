import { Button, Modal, Space, Tabs, Tooltip, Typography } from 'antd';
import React, { useState, type ReactNode } from 'react';
import {
  MODULE_LOGIC_TAB_LABELS,
  getModuleLogic,
  type LogicSection,
  type ModuleLogicDoc,
  type ModuleLogicTabKey,
} from '@/utils/moduleLogic';
import TitleWithTip from '@/components/TitleWithTip';

/** 与 Demo 强调色一致（Welcome / 画布处理节点等） */
const LOGIC_ICON_COLOR = '#fa8c16';

/**
 * 发光灯泡线稿（四射光线 + 高光 + 螺口），颜色沿用强调橙。
 */
const LogicBulbIcon: React.FC<{ size: 'small' | 'middle' }> = ({ size }) => {
  const dim = size === 'small' ? 18 : 20;
  return (
    <svg
      width={dim}
      height={dim}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      style={{ display: 'block', flexShrink: 0 }}
    >
      <g
        stroke={LOGIC_ICON_COLOR}
        strokeWidth={1.7}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M12 2.2v2.1" />
        <path d="M18.4 4.2l-1.5 1.5" />
        <path d="M21.2 10.2h-2.1" />
        <path d="M5.6 4.2l1.5 1.5" />
        <path d="M2.8 10.2h2.1" />
        <path d="M19.5 15.2l-1.4-1.1" />
        <path d="M4.5 15.2l1.4-1.1" />
        <path d="M12 5.6c-2.85 0-5.15 2.2-5.15 4.9 0 1.85 1.05 3.45 2.55 4.25V16.8c0 .45.35.8.8.8h3.6c.45 0 .8-.35.8-.8v-2.05c1.5-.8 2.55-2.4 2.55-4.25 0-2.7-2.3-4.9-5.15-4.9z" />
        <path d="M9.35 8.15c.55-.7 1.45-1.15 2.45-1.15" />
        <path d="M9.55 17.6h4.9" />
        <path d="M9.75 18.85h4.5" />
        <path d="M10.15 20.1h3.7" />
        <path d="M11.15 21.35h1.7" />
      </g>
    </svg>
  );
};

type Props = {
  moduleId: string;
  /** 按钮尺寸，列表工具栏用 small */
  size?: 'small' | 'middle';
};

function Section({
  title,
  children,
  last,
}: {
  title: string;
  children: ReactNode;
  last?: boolean;
}) {
  return (
    <div style={{ marginBottom: last ? 0 : 16 }}>
      <Typography.Title level={5} style={{ marginTop: 0, marginBottom: 8 }}>
        {title}
      </Typography.Title>
      {children}
    </div>
  );
}

function renderSection(section: LogicSection, last: boolean) {
  if (section.type === 'text') {
    return (
      <Section key={section.title} title={section.title} last={last}>
        <Typography.Paragraph style={{ marginBottom: 0 }}>{section.text}</Typography.Paragraph>
      </Section>
    );
  }
  if (section.type === 'groups') {
    return (
      <Section key={section.title} title={section.title} last={last}>
        {section.groups.map((g, gi) => (
          <div key={g.label} style={{ marginBottom: gi === section.groups.length - 1 ? 0 : 8 }}>
            <Typography.Text strong>{g.label}</Typography.Text>
            <ul style={{ margin: '6px 0 0', paddingLeft: 20 }}>
              {g.items.map((item) => (
                <li key={item} style={{ marginBottom: 4 }}>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Section>
    );
  }
  const ListTag = section.type === 'ol' ? 'ol' : 'ul';
  return (
    <Section key={section.title} title={section.title} last={last}>
      <ListTag style={{ margin: 0, paddingLeft: 20 }}>
        {section.items.map((item) => (
          <li key={item} style={{ marginBottom: 6 }}>
            {item}
          </li>
        ))}
      </ListTag>
    </Section>
  );
}

function TabPanel({ sections }: { sections: LogicSection[] }) {
  if (!sections.length) {
    return (
      <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
        本 Tab 暂无已整理内容。
      </Typography.Paragraph>
    );
  }
  return <div>{sections.map((s, i) => renderSection(s, i === sections.length - 1))}</div>;
}

function LogicBody({ doc }: { doc: ModuleLogicDoc }) {
  const [tab, setTab] = useState<ModuleLogicTabKey>('business');

  const items = (Object.keys(MODULE_LOGIC_TAB_LABELS) as ModuleLogicTabKey[]).map((key) => ({
    key,
    label: MODULE_LOGIC_TAB_LABELS[key],
    children: <TabPanel sections={doc[key]} />,
  }));

  return (
    <Tabs
      activeKey={tab}
      onChange={(k) => setTab(k as ModuleLogicTabKey)}
      items={items}
      style={{ marginTop: -4 }}
      tabBarStyle={{ marginBottom: 12, position: 'sticky', top: 0, zIndex: 1, background: '#fff' }}
    />
  );
}

/**
 * 页内「逻辑说明」入口：供开发对照本模块业务与实现逻辑（非操作手册）。
 */
const ModuleLogicButton: React.FC<Props> = ({ moduleId, size = 'middle' }) => {
  const [open, setOpen] = useState(false);
  const doc = getModuleLogic(moduleId);

  return (
    <>
      <Tooltip title="逻辑说明 · 供开发对照本模块业务与实现逻辑">
        <Button
          type="text"
          size={size}
          icon={<LogicBulbIcon size={size} />}
          onClick={() => setOpen(true)}
          aria-label="逻辑说明"
          style={{ paddingInline: 4, display: 'inline-flex', alignItems: 'center' }}
        />
      </Tooltip>
      <Modal
        title={doc ? `逻辑说明 · ${doc.title}` : '逻辑说明'}
        open={open}
        onCancel={() => setOpen(false)}
        footer={
          <Button type="primary" onClick={() => setOpen(false)}>
            关闭
          </Button>
        }
        width={800}
        destroyOnHidden
        styles={{
          body: {
            maxHeight: 'min(68vh, 520px)',
            overflowY: 'auto',
            paddingTop: 8,
          },
        }}
      >
        {doc ? (
          <LogicBody doc={doc} />
        ) : (
          <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
            本页逻辑说明待补充。操作指引请查看「帮助」。
          </Typography.Paragraph>
        )}
      </Modal>
    </>
  );
};

/** 标题旁挂逻辑说明（可选问号 tip） */
export const PageLogicTitle: React.FC<{
  title: ReactNode;
  moduleId: string;
  tip?: string;
}> = ({ title, moduleId, tip }) => (
  <Space size={4} wrap align="center">
    {tip && typeof title === 'string' ? (
      <TitleWithTip title={title} tip={tip} />
    ) : (
      title
    )}
    <ModuleLogicButton moduleId={moduleId} size="small" />
  </Space>
);

export default ModuleLogicButton;
