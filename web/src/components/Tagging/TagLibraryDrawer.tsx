import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons';
import {
  Button,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tag,
  Typography,
  message,
} from 'antd';
import React, { useMemo, useState } from 'react';
import type { CatalogKind } from './TagCatalogContext';
import { useTagCatalog } from './TagCatalogContext';
import type { TagItem } from './types';
import { colorForGroup, tagKey } from './types';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: CatalogKind;
  title?: string;
  /** 统计某标签被多少条源数据使用 */
  countUsage: (item: TagItem) => number;
  /** 改名确认后同步业务数据上的贴纸 */
  onRenameApply?: (from: TagItem, to: TagItem) => void;
  /** 删除确认后从业务数据撕标 */
  onDeleteApply?: (item: TagItem) => void;
};

const KIND_LABEL: Record<CatalogKind, string> = {
  customer: '人群标签',
  product: '商品标签',
  campaign: '专题活动',
};

type CategoryModalState = {
  open: boolean;
  mode: 'add' | 'edit';
  /** 从哪个弹窗发起的分类操作：新增标签 / 编辑标签 */
  scope: 'add' | 'edit';
  from: string;
  name: string;
};

const TagLibraryDrawer: React.FC<Props> = ({
  open,
  onOpenChange,
  kind,
  title,
  countUsage,
  onRenameApply,
  onDeleteApply,
}) => {
  const { getCatalog, addGroup, renameGroup, deleteGroup, addTag, renameTag, deleteTag } =
    useTagCatalog();
  const catalog = getCatalog(kind);
  const [keyword, setKeyword] = useState('');
  const [addOpen, setAddOpen] = useState(false);
  const [editItem, setEditItem] = useState<TagItem | null>(null);
  const [addCategory, setAddCategory] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [categoryModal, setCategoryModal] = useState<CategoryModalState>({
    open: false,
    mode: 'add',
    scope: 'add',
    from: '',
    name: '',
  });
  const [form] = Form.useForm();
  const [editForm] = Form.useForm();

  const filtered = useMemo(() => {
    const k = keyword.trim();
    if (!k) return catalog;
    return catalog
      .map((g) => ({
        group: g.group,
        tags: g.tags.filter((t) => g.group.includes(k) || t.includes(k)),
      }))
      .filter((g) => g.tags.length > 0 || g.group.includes(k));
  }, [catalog, keyword]);

  const groupOptions = catalog.map((g) => ({ label: g.group, value: g.group }));

  const tagsOfCategory = (name: string) =>
    catalog.find((g) => g.group === name)?.tags.length || 0;

  const openAdd = () => {
    setAddCategory(catalog[0]?.group || '');
    setAddOpen(true);
  };

  const openCategoryModal = (mode: 'add' | 'edit', scope: 'add' | 'edit', from: string) => {
    if (mode === 'edit' && !from) {
      message.warning('请先选择要编辑的分类');
      return;
    }
    setCategoryModal({
      open: true,
      mode,
      scope,
      from,
      name: mode === 'edit' ? from : '',
    });
  };

  const submitCategoryModal = () => {
    const name = categoryModal.name.trim();
    if (!name) {
      message.warning('请输入分类名');
      return;
    }
    if (categoryModal.mode === 'add') {
      const err = addGroup(kind, name);
      if (err) {
        message.error(err);
        return;
      }
      if (categoryModal.scope === 'edit') {
        editForm.setFieldsValue({ group: name });
        setEditCategory(name);
      } else {
        form.setFieldsValue({ group: name });
        setAddCategory(name);
      }
      message.success('已新增分类');
    } else {
      const from = categoryModal.from;
      const tagsInCategory = catalog.find((g) => g.group === from)?.tags || [];
      if (name !== from) {
        const err = renameGroup(kind, from, name);
        if (err) {
          message.error(err);
          return;
        }
        // 已打在数据上的标签同步改到新分类下
        tagsInCategory.forEach((tag) =>
          onRenameApply?.({ group: from, tag }, { group: name, tag }),
        );
      }
      if (form.getFieldValue('group') === from) {
        form.setFieldsValue({ group: name });
        setAddCategory(name);
      }
      if (editForm.getFieldValue('group') === from) {
        editForm.setFieldsValue({ group: name });
        setEditCategory(name);
      }
      if (editItem?.group === from) setEditItem({ group: name, tag: editItem.tag });
      message.success('已修改分类');
    }
    setCategoryModal((s) => ({ ...s, open: false }));
  };

  const handleDeleteCategory = (scope: 'add' | 'edit', name: string) => {
    if (!name) {
      message.warning('请先选择分类');
      return;
    }
    const count = tagsOfCategory(name);
    if (count > 0) {
      message.error(`分类「${name}」下还有 ${count} 个标签，请先删除或移走标签后再删除分类`);
      return;
    }
    const remain = catalog.filter((g) => g.group !== name);
    Modal.confirm({
      title: `删除分类「${name}」？`,
      content: '仅允许删除空分类（无下属标签）。',
      okText: '删除',
      okButtonProps: { danger: true },
      onOk: () => {
        const err = deleteGroup(kind, name);
        if (err) {
          message.error(err);
          return;
        }
        const next = remain[0]?.group || '';
        if (scope === 'edit') {
          editForm.setFieldsValue({ group: next });
          setEditCategory(next);
        } else {
          form.setFieldsValue({ group: next });
          setAddCategory(next);
        }
        message.success('已删除分类');
      },
    });
  };

  const categoryActions = (scope: 'add' | 'edit', current: string) => (
    <Space size={8} wrap style={{ marginTop: -8, marginBottom: 16 }}>
      <Button size="small" onClick={() => openCategoryModal('add', scope, '')}>
        新增分类
      </Button>
      <Button size="small" onClick={() => openCategoryModal('edit', scope, current)}>
        编辑分类
      </Button>
      <Button size="small" danger onClick={() => handleDeleteCategory(scope, current)}>
        删除分类
      </Button>
    </Space>
  );

  const handleAdd = async () => {
    const values = await form.validateFields();
    const group = String(values.group || '').trim();
    if (!group) {
      message.warning('请选择分类');
      return;
    }
    const err = addTag(kind, group, values.tag);
    if (err) {
      message.error(err);
      return;
    }
    message.success('已新增标签');
    setAddOpen(false);
    form.resetFields();
    setAddCategory('');
  };

  const confirmEdit = async () => {
    if (!editItem) return;
    const values = await editForm.validateFields();
    const to: TagItem = { group: values.group, tag: values.tag.trim() };
    const usage = countUsage(editItem);
    const apply = () => {
      const err = renameTag(kind, editItem, to);
      if (err) {
        message.error(err);
        return;
      }
      onRenameApply?.(editItem, to);
      message.success('已更新标签');
      setEditItem(null);
      setEditCategory('');
    };
    if (usage > 0) {
      Modal.confirm({
        title: '标签已被使用',
        content: `标签「${editItem.tag}」已被 ${usage} 条${KIND_LABEL[kind]}数据使用。改名后这些数据上的展示将同步为新名称，是否继续？`,
        okText: '继续修改',
        okButtonProps: { danger: true },
        onOk: apply,
      });
    } else {
      apply();
    }
  };

  const confirmDelete = (item: TagItem) => {
    const usage = countUsage(item);
    const apply = () => {
      deleteTag(kind, item);
      onDeleteApply?.(item);
      message.success('已删除标签');
    };
    if (usage > 0) {
      Modal.confirm({
        title: '标签已被使用',
        content: `标签「${item.tag}」已被 ${usage} 条${KIND_LABEL[kind]}数据使用。删除后将从这些数据上移除该标签，是否继续？`,
        okText: '继续删除',
        okButtonProps: { danger: true },
        onOk: apply,
      });
    } else {
      Modal.confirm({
        title: '确认删除该标签？',
        content: `将从${KIND_LABEL[kind]}标签库删除「${item.tag}」。`,
        okText: '删除',
        okButtonProps: { danger: true },
        onOk: apply,
      });
    }
  };

  return (
    <>
      <Drawer
        title={title || `管理标签库 · ${KIND_LABEL[kind]}`}
        open={open}
        onClose={() => onOpenChange(false)}
        width={480}
        destroyOnHidden
        extra={
          <Button type="primary" icon={<PlusOutlined />} onClick={openAdd}>
            新增标签
          </Button>
        }
      >
        <Input.Search
          allowClear
          placeholder="搜索分类 / 标签"
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          style={{ marginBottom: 16 }}
        />
        {filtered.length === 0 ? (
          <Empty description="暂无标签" />
        ) : (
          filtered.map((g) => (
            <div key={g.group} style={{ marginBottom: 20 }}>
              <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
                {g.group}
              </Typography.Text>
              <Space wrap size={[8, 8]}>
                {g.tags.length === 0 ? (
                  <Typography.Text type="secondary">本分类暂无标签</Typography.Text>
                ) : (
                  g.tags.map((tag) => {
                    const item = { group: g.group, tag };
                    const usage = countUsage(item);
                    return (
                      <Tag
                        key={tagKey(item)}
                        color={colorForGroup(g.group, catalog)}
                        style={{ paddingInlineEnd: 4 }}
                      >
                        <span style={{ marginRight: 6 }}>{tag}</span>
                        {usage > 0 ? (
                          <Typography.Text
                            type="secondary"
                            style={{ fontSize: 11, marginRight: 4, color: 'inherit', opacity: 0.85 }}
                          >
                            {usage}
                          </Typography.Text>
                        ) : null}
                        <EditOutlined
                          style={{ cursor: 'pointer', marginRight: 4 }}
                          onClick={() => {
                            setEditItem(item);
                            setEditCategory(item.group);
                            editForm.setFieldsValue({ group: item.group, tag: item.tag });
                          }}
                        />
                        <DeleteOutlined
                          style={{ cursor: 'pointer' }}
                          onClick={() => confirmDelete(item)}
                        />
                      </Tag>
                    );
                  })
                )}
              </Space>
            </div>
          ))
        )}
        <Typography.Paragraph type="secondary" style={{ marginTop: 16, fontSize: 12 }}>
          数字表示当前会话中已使用该标签的数据条数。编辑/删除占用中的标签会弹窗警示；分类下还有标签时不可删除该分类。
        </Typography.Paragraph>
      </Drawer>

      <Modal
        title="新增标签"
        open={addOpen}
        onCancel={() => setAddOpen(false)}
        onOk={handleAdd}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          style={{ marginTop: 8 }}
          preserve={false}
          initialValues={{ group: addCategory || catalog[0]?.group }}
        >
          <Form.Item name="group" label="分类" rules={[{ required: true, message: '请选择分类' }]}>
            <Select
              options={groupOptions}
              placeholder="请选择分类"
              onChange={(v: string) => setAddCategory(v)}
            />
          </Form.Item>
          {categoryActions('add', addCategory)}
          <Form.Item name="tag" label="标签名称" rules={[{ required: true, message: '请输入标签名' }]}>
            <Input placeholder="例如：高价值" />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title="编辑标签"
        open={!!editItem}
        onCancel={() => {
          setEditItem(null);
          setEditCategory('');
        }}
        onOk={confirmEdit}
        destroyOnHidden
      >
        <Form
          form={editForm}
          layout="vertical"
          style={{ marginTop: 8 }}
          preserve={false}
          initialValues={{ group: editItem?.group, tag: editItem?.tag }}
        >
          <Form.Item name="group" label="分类" rules={[{ required: true, message: '请选择分类' }]}>
            <Select
              options={groupOptions}
              placeholder="请选择分类"
              onChange={(v: string) => setEditCategory(v)}
            />
          </Form.Item>
          {categoryActions('edit', editCategory)}
          <Form.Item name="tag" label="标签名称" rules={[{ required: true, message: '请输入标签名' }]}>
            <Input />
          </Form.Item>
        </Form>
      </Modal>

      <Modal
        title={categoryModal.mode === 'add' ? '新增分类' : '编辑分类'}
        open={categoryModal.open}
        onCancel={() => setCategoryModal((s) => ({ ...s, open: false }))}
        onOk={submitCategoryModal}
        destroyOnHidden
      >
        <Input
          placeholder="分类名称"
          value={categoryModal.name}
          onChange={(e) => setCategoryModal((s) => ({ ...s, name: e.target.value }))}
          onPressEnter={submitCategoryModal}
        />
      </Modal>
    </>
  );
};

export default TagLibraryDrawer;
