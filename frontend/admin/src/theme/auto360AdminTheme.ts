import type { CSSProperties } from 'react';
import { theme, type ThemeConfig } from 'antd';
import { ADMIN_MOTION_EASE, adminMotionCssVars } from './adminMotion';

/**
 * Dual-Mode AUTO360 Admin Palette (aligned with docs/DESIGN_SYSTEM.md §1.4 & §6.4):
 * - Deep Obsidian sidebar (#08090B) with Racing Red active rail (#D71920)
 * - Crisp Platinum Light Workspace (#F3F5F8) with elevated White data cards (#FFFFFF)
 * - High-contrast WCAG AAA dark ink (#0E1116) for fast operational scanning
 */
export const adminColors = {
  obsidian: '#08090B',
  obsidianHover: '#161920',
  obsidianBorder: '#1F232C',
  workspace: '#F3F5F8',
  panel: '#FFFFFF',
  elevated: '#FFFFFF',
  subtleBg: '#F8F9FB',
  border: '#E2E6EE',
  borderStrong: '#CBD2DF',
  text: '#0E1116',
  muted: '#4B5565',
  subtle: '#6B7280',
  sidebarText: '#F5F5F5',
  sidebarMuted: '#A7ADB7',
  sidebarSubtle: '#7A818E',
  red: '#D71920',
  redBright: '#E11D25',
  success: '#15803D',
  successBg: '#ECFDF3',
  successBorder: '#BBF7D0',
  warning: '#B45309',
  warningBg: '#FFFBEB',
  warningBorder: '#FDE68A',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',
  info: '#1D4ED8',
  infoBg: '#EFF6FF',
  infoBorder: '#BFDBFE',
} as const;

const c = adminColors;
export const adminSurfaceStyles = {
  ...adminMotionCssVars,
  '--admin-obsidian': c.obsidian,
  '--admin-obsidian-hover': c.obsidianHover,
  '--admin-obsidian-border': c.obsidianBorder,
  '--admin-workspace': c.workspace,
  '--admin-panel': c.panel,
  '--admin-elevated': c.elevated,
  '--admin-subtle-bg': c.subtleBg,
  '--admin-border': c.border,
  '--admin-border-strong': c.borderStrong,
  '--admin-text': c.text,
  '--admin-muted': c.muted,
  '--admin-subtle': c.subtle,
  '--admin-sidebar-text': c.sidebarText,
  '--admin-sidebar-muted': c.sidebarMuted,
  '--admin-sidebar-subtle': c.sidebarSubtle,
  '--admin-red': c.red,
  '--admin-red-bright': c.redBright,
  '--admin-success': c.success,
  '--admin-success-bg': c.successBg,
  '--admin-success-border': c.successBorder,
  '--admin-warning': c.warning,
  '--admin-warning-bg': c.warningBg,
  '--admin-warning-border': c.warningBorder,
  '--admin-danger-bg': c.dangerBg,
  '--admin-danger-border': c.dangerBorder,
  '--admin-info': c.info,
  '--admin-info-bg': c.infoBg,
  '--admin-info-border': c.infoBorder,
} as CSSProperties;

export const auto360AdminTheme: ThemeConfig = {
  algorithm: theme.defaultAlgorithm,
  token: {
    colorPrimary: c.red,
    colorError: c.red,
    colorSuccess: c.success,
    colorWarning: c.warning,
    colorInfo: c.info,
    colorBgLayout: c.workspace,
    colorBgContainer: c.panel,
    colorBgElevated: c.elevated,
    colorText: c.text,
    colorTextSecondary: c.muted,
    colorBorder: c.border,
    colorBorderSecondary: '#ECEFF5',
    borderRadius: 6,
    fontFamily: '"Be Vietnam Pro", system-ui, -apple-system, sans-serif',
    motionDurationFast: '0.15s',
    motionDurationMid: '0.22s',
    motionDurationSlow: '0.26s',
    motionEaseOut: ADMIN_MOTION_EASE.out,
    motionEaseInOut: ADMIN_MOTION_EASE.soft,
  },
  components: {
    Button: {
      primaryColor: '#FFFFFF',
      colorPrimaryHover: '#B9141A',
      colorPrimaryActive: '#9F1217',
      primaryShadow: 'none',
      controlHeight: 36,
    },
    Table: {
      headerBg: '#F8F9FB',
      headerColor: '#374151',
      rowHoverBg: '#F6F8FB',
      borderColor: c.border,
      cellPaddingBlock: 11,
      cellPaddingInline: 12,
    },
    Card: {
      colorBgContainer: c.panel,
      colorBorderSecondary: c.border,
    },
    Drawer: {
      colorBgElevated: c.panel,
    },
    Modal: {
      contentBg: c.panel,
      headerBg: c.panel,
    },
    Input: {
      colorBgContainer: '#FFFFFF',
      activeBorderColor: c.red,
      hoverBorderColor: c.borderStrong,
      activeShadow: '0 0 0 2px rgba(215, 25, 32, 0.14)',
    },
    Select: {
      colorBgContainer: '#FFFFFF',
      optionSelectedBg: 'rgba(215, 25, 32, 0.08)',
      activeBorderColor: c.red,
      hoverBorderColor: c.borderStrong,
    },
    Tabs: {
      inkBarColor: c.red,
      itemActiveColor: c.text,
      itemSelectedColor: c.red,
      itemHoverColor: c.text,
    },
    Tag: {
      borderRadiusSM: 4,
    },
  },
};
