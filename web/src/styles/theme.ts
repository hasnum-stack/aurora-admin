import type { ThemeConfig } from 'antd';

export function createTheme(colorPrimary: string): ThemeConfig {
  // Keep selected surfaces consistently light; the seed palette varies noticeably by hue.
  const tint = (weight: number) =>
    `#${[1, 3, 5]
      .map((offset) => {
        const channel = Number.parseInt(colorPrimary.slice(offset, offset + 2), 16);
        return Math.round(255 + (channel - 255) * weight)
          .toString(16)
          .padStart(2, '0');
      })
      .join('')}`;
  return {
    token: {
      colorPrimary,
      colorLink: colorPrimary,
      colorPrimaryBg: tint(0.1),
      colorPrimaryBgHover: tint(0.16),
      colorPrimaryBorder: tint(0.34),
      colorSuccess: '#259b7f',
      colorText: '#1b2c47',
      colorTextSecondary: '#6a7890',
      colorBorderSecondary: '#e6ebf4',
      colorBgLayout: '#f5f7fb',
      colorBgContainer: '#ffffff',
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
        itemColor: '#53647e',
        itemBg: 'transparent',
        subMenuItemBg: 'transparent',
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
}
