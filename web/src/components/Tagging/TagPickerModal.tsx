import { Modal, Typography, message } from 'antd';
import React, { useEffect, useState } from 'react';
import TagPickerPanel from './TagPickerPanel';
import type { TagGroup, TagItem } from './types';
import { tagKey } from './types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  catalog: TagGroup[];
  /** 当前已打标签（单行编辑为完整集合；批量追加时作为基准合并） */
  value?: TagItem[];
  /**
   * replace：覆盖为所选（单行）
   * append：在原有基础上追加所选新增项（批量）
   */
  mode?: 'replace' | 'append';
  /** 成功提示；传 false 则不提示 */
  successMessage?: string | false;
  onSave: (next: TagItem[]) => void;
};

const TagPickerModal: React.FC<Props> = ({
  open,
  onOpenChange,
  title = '手动打标',
  catalog,
  value = [],
  mode = 'replace',
  successMessage,
  onSave,
}) => {
  const [selected, setSelected] = useState<TagItem[]>([]);

  useEffect(() => {
    if (!open) return;
    setSelected(mode === 'append' ? [] : [...value]);
  }, [open, value, mode]);

  const handleOk = () => {
    let next: TagItem[];
    if (mode === 'append') {
      const map = new Map<string, TagItem>();
      value.forEach((x) => map.set(tagKey(x), x));
      selected.forEach((x) => map.set(tagKey(x), x));
      next = Array.from(map.values());
    } else {
      next = selected;
    }
    onSave(next);
    if (successMessage !== false) {
      message.success(
        successMessage ||
          (mode === 'append' ? '已追加标签（演示）' : '已保存标签（演示）'),
      );
    }
    onOpenChange(false);
  };

  return (
    <Modal
      title={title}
      open={open}
      onCancel={() => onOpenChange(false)}
      onOk={handleOk}
      width={720}
      destroyOnHidden
      okText="确定"
      cancelText="取消"
    >
      <TagPickerPanel
        catalog={catalog}
        value={selected}
        onChange={setSelected}
        baseline={mode === 'append' ? value : undefined}
        emptyHint={
          mode === 'append'
            ? '点下方色块追加贴纸（不会去掉原有标签）'
            : '还没选标签，点下方色块即可贴上'
        }
      />

      <Typography.Paragraph style={{ marginTop: 12, marginBottom: 0, fontSize: 12 }} type="secondary">
        标签像贴纸：点一下贴上，再点撕下。一条数据可贴多个。
      </Typography.Paragraph>
    </Modal>
  );
};

export default TagPickerModal;
