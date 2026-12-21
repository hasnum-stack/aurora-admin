import { Alert } from 'antd';
import { isMock } from '@/services/client';

export function MockOrganizationNotice() {
  return isMock ? (
    <Alert
      type="info"
      showIcon
      title="公开预览：组织示例仅供查看。新建、授权与登录验证请使用私有连库环境。"
      style={{ marginBottom: 16 }}
    />
  ) : null;
}
