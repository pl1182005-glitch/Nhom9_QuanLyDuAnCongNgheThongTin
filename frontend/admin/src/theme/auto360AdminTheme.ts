import type { ThemeConfig } from 'antd';

export const auto360AdminTheme: ThemeConfig = {
  token: {
    colorPrimary: '#141518',
    colorError: '#D71920',
    colorBgLayout: '#F5F5F5',
    colorBgContainer: '#FFFFFF',
    colorTextBase: '#141518',
    borderRadius: 6,
    fontFamily: '"Be Vietnam Pro", system-ui, -apple-system, sans-serif',
  },
  components: {
    Layout: {
      siderBg: '#08090B',
      headerBg: '#FFFFFF',
      triggerBg: '#141518',
    },
    Menu: {
      darkItemBg: '#08090B',
      darkSubMenuItemBg: '#141518',
      darkItemSelectedBg: '#1E2025',
      darkItemSelectedColor: '#F5F5F5',
      darkItemColor: '#BFC3C9',
    },
  },
};
