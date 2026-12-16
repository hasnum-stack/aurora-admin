import type { ThemeConfig } from 'antd';

export const theme: ThemeConfig = {
  token: {
    colorPrimary: '#3e63ec',
    colorSuccess: '#259b7f',
    colorText: '#1b2c47',
    colorTextSecondary: '#6a7890',
    colorBorderSecondary: '#e6ebf4',
    colorBgLayout: '#f5f7fb',
    borderRadius: 8,
    borderRadiusLG: 13,
    controlHeight: 36,
    fontFamily:
      'Inter,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif',
  },
  components: {
    Menu: {
      itemHeight: 43,
      itemBorderRadius: 9,
      itemSelectedBg: '#eaf0ff',
      itemSelectedColor: '#345bdf',
      itemColor: '#53647e',
      itemHoverBg: '#f3f6fb',
      iconSize: 17,
      groupTitleFontSize: 12,
    },
    Table: {
      headerBg: '#f6f8fc',
      headerColor: '#64738a',
      borderColor: '#edf0f6',
      cellPaddingBlock: 13,
      cellFontSize: 13,
    },
    Card: { headerHeight: 64, headerFontSize: 16, bodyPadding: 20, headerPadding: 20 },
  },
};
