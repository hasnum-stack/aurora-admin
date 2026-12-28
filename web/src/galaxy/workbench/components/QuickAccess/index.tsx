import { RightOutlined } from '@ant-design/icons';
import { App, Button, Checkbox, Empty, Modal } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router';
import { Panel } from '@/components/Panel';
import { type User, useWorkspace } from '@/store';
import { availableShortcuts, defaultShortcuts } from '../../constants';
import { saveShortcuts } from '../../services';
import styles from './index.module.css';

export function QuickAccess({
  user,
  selected,
  onChanged,
}: {
  user: User;
  selected: string[] | null;
  onChanged: () => void;
}) {
  const { message } = App.useApp();
  const options = availableShortcuts(user);
  const keys = (selected ?? defaultShortcuts).filter((key) =>
    options.some((item) => item.key === key),
  );
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const submit = async () => {
    if (useWorkspace.getState().user?.id !== user.id) return;
    setSaving(true);
    try {
      await saveShortcuts(draft);
      setOpen(false);
      onChanged();
    } catch (error) {
      message.error(error instanceof Error ? error.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };
  return (
    <Panel
      title="常用应用"
      extra={
        <Button
          type="link"
          onClick={() => {
            setDraft(keys);
            setOpen(true);
          }}
        >
          管理快捷入口 <RightOutlined />
        </Button>
      }
    >
      <div className={styles.grid}>
        {keys.flatMap((key) => {
          const item = options.find((option) => option.key === key);
          if (!item) return [];
          const Icon = item.icon;
          return (
            <Link to={`/${item.key}`} className={styles.tile} key={key}>
              <span className={styles.icon} style={{ color: item.color }}>
                <Icon />
              </span>
              <span className={styles.label}>
                <strong>{item.label}</strong>
                <small>{item.detail}</small>
              </span>
              <RightOutlined className={styles.arrow} />
            </Link>
          );
        })}
      </div>
      {!keys.length && (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="尚未设置常用应用" />
      )}
      <Modal
        title="管理快捷入口"
        open={open}
        confirmLoading={saving}
        okText="保存"
        cancelText="取消"
        onOk={submit}
        onCancel={() => {
          if (!saving) setOpen(false);
        }}
      >
        <p className={styles.hint}>选择有权限访问的页面，在工作台快速打开。</p>
        <Checkbox.Group
          options={options.map(({ label, key }) => ({ label, value: key }))}
          value={draft}
          onChange={(values) => setDraft(values as string[])}
          className={styles.choices}
        />
      </Modal>
    </Panel>
  );
}
