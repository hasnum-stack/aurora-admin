import { App, Button, Divider, Form, Input } from 'antd';
import { Link } from 'react-router';
import { PageHeader } from '@/components/PageHeader';
import { Panel } from '@/components/Panel';
import { resetProjects } from '@/projects/services';
import { isMock } from '@/services/client';
import { useWorkspace } from '@/store';

export default function Settings() {
  const { preferences, setPreferences } = useWorkspace();
  const { message, modal } = App.useApp();
  function reset() {
    modal.confirm({
      title: '重置本地示例数据？',
      content: '这将丢弃当前浏览器已修改的所有模拟项目。',
      okText: '确认重置',
      cancelText: '取消',
      okButtonProps: { danger: true },
      async onOk() {
        try {
          await resetProjects();
          message.success('示例已重置');
        } catch (err) {
          message.error(err instanceof Error ? err.message : '重置失败');
        }
      },
    });
  }
  return (
    <>
      <PageHeader title="系统设置" subtitle="工作空间偏好保留至当前浏览器会话结束。" />
      <div style={{ maxWidth: 680 }}>
        <Panel title="工作空间偏好">
          <Form
            layout="vertical"
            initialValues={preferences}
            onFinish={(v) => {
              setPreferences({ ...preferences, workspace: v.workspace.trim() });
              message.success('偏好已保存');
            }}
          >
            <Form.Item
              name="workspace"
              label="工作空间名称"
              rules={[{ required: true, whitespace: true }]}
            >
              <Input maxLength={30} showCount />
            </Form.Item>
            <Form.Item label="消息偏好">
              <Link to="/personal-center?tab=notifications">前往个人中心设置</Link>
            </Form.Item>
            <Button type="primary" htmlType="submit">
              保存设置
            </Button>
          </Form>
          {isMock && (
            <>
              <Divider />
              <Button danger onClick={reset}>
                重置示例数据
              </Button>
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
