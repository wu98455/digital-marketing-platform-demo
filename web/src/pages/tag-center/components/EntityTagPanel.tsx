import { Card, Col, Empty, Row, Typography } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { TagChips, type TagGroup, type TagItem } from '@/components/Tagging';

type Props = {
  catalog: TagGroup[];
  tags: TagItem[];
  onEdit?: () => void;
};

/**
 * 详情「标签」Tab：左侧分组、右侧当前分组下的标签（对齐会员资产详情）
 */
const EntityTagPanel: React.FC<Props> = ({ catalog, tags, onEdit }) => {
  const groups = useMemo(() => {
    const map = new Map<string, TagItem[]>();
    catalog.forEach((g) => map.set(g.group, []));
    tags.forEach((t) => {
      if (!map.has(t.group)) map.set(t.group, []);
      const list = map.get(t.group)!;
      if (!list.some((x) => x.tag === t.tag)) list.push(t);
    });
    const ordered = catalog.map((g) => ({ group: g.group, tags: map.get(g.group) || [] }));
    const extra = [...map.keys()]
      .filter((g) => !catalog.some((c) => c.group === g))
      .map((group) => ({ group, tags: map.get(group) || [] }));
    return [...ordered, ...extra];
  }, [catalog, tags]);

  const [groupKey, setGroupKey] = useState(groups[0]?.group || '');

  useEffect(() => {
    if (!groups.some((g) => g.group === groupKey)) {
      setGroupKey(groups[0]?.group || '');
    }
  }, [groups, groupKey]);

  const active = groups.find((g) => g.group === groupKey) || groups[0];

  return (
    <Row gutter={16}>
      <Col span={5}>
        <Card size="small" styles={{ body: { padding: 0 } }}>
          {groups.map((g) => (
            <div
              key={g.group}
              onClick={() => setGroupKey(g.group)}
              style={{
                padding: '10px 12px',
                cursor: 'pointer',
                background: g.group === active?.group ? '#e6f4ff' : undefined,
                color: g.group === active?.group ? '#1677ff' : undefined,
              }}
            >
              {g.group}
              {g.tags.length ? (
                <Typography.Text type="secondary" style={{ marginLeft: 6 }}>
                  ({g.tags.length})
                </Typography.Text>
              ) : null}
            </div>
          ))}
        </Card>
      </Col>
      <Col span={19}>
        <Card
          size="small"
          title={active?.group || '标签'}
          extra={onEdit ? <a onClick={onEdit}>编辑标签</a> : null}
        >
          {active?.tags?.length ? (
            <TagChips tags={active.tags} catalog={catalog} maxVisible={99} showLastBy distinguishPreset />
          ) : (
            <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无标签" />
          )}
        </Card>
      </Col>
    </Row>
  );
};

export default EntityTagPanel;
