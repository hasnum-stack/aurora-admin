import { ReloadOutlined } from '@ant-design/icons';
import { Button, Result } from 'antd';

export function LoadError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <Result
      status="warning"
      title="加载失败"
      subTitle={error.message}
      extra={
        <Button icon={<ReloadOutlined />} onClick={retry}>
          重试
        </Button>
      }
    />
  );
}
