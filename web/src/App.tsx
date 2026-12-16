import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { RouterProvider } from 'react-router';
import { defaultAppearance } from './appearance/model';
import { router } from './router';
import { createTheme } from './styles/theme';

const defaultTheme = createTheme(defaultAppearance.theme.colorPrimary);

export default function App() {
  return (
    <ConfigProvider locale={zhCN} theme={defaultTheme}>
      <RouterProvider router={router} />
    </ConfigProvider>
  );
}
