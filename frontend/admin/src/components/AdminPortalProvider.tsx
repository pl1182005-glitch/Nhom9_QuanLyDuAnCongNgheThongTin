'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AppstoreOutlined,
  BarChartOutlined,
  CalendarOutlined,
  CarOutlined,
  CrownOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuOutlined,
  MenuUnfoldOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App as AntApp, Button, ConfigProvider, Drawer, Result, Tag, Tooltip } from 'antd';
import viVN from 'antd/locale/vi_VN';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { AdminLogin, AdminWordmark } from '../AdminLogin';
import { Dashboard, GatewayStatus, useGatewayHealth } from '../Dashboard';
import { adminReturnTo } from '../adminReturnTo';
import {
  hasAnyPermission,
  restoreAdminSession,
  signInAdmin,
  signOutAdmin,
  type AdminAccess,
  type AdminUserProfile,
} from '../services/adminSession';
import { getMobileNavStaggerStyle } from '../theme/adminMotion';
import { adminSurfaceStyles, auto360AdminTheme } from '../theme/auto360AdminTheme';

type AuthorizedAccess = Extract<AdminAccess, { status: 'authorized' }>;

interface AdminSessionContextValue {
  access: AdminAccess;
  queryClient: QueryClient;
  returnTo: string;
  setReturnTo: (value: string) => void;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  retry: () => void;
}

interface AdminWorkspaceContextValue {
  access: AuthorizedAccess;
  hasPermission: (perm: string | string[]) => boolean;
}

const AdminSessionContext = createContext<AdminSessionContextValue | null>(null);
const AdminWorkspaceContext = createContext<AdminWorkspaceContextValue | null>(null);

export function useAdminSession() {
  const ctx = useContext(AdminSessionContext);
  if (!ctx) throw new Error('useAdminSession must be used inside AdminPortalProvider');
  return ctx;
}

export function useAdminWorkspace() {
  const ctx = useContext(AdminWorkspaceContext);
  if (!ctx) throw new Error('useAdminWorkspace must be used inside AdminProtectedPage');
  return ctx;
}

interface NavItemDef {
  name: string;
  href: string;
  icon: typeof CrownOutlined;
  permissions: string[];
}

const navigationGroups: Array<{ name: string; items: NavItemDef[] }> = [
  {
    name: 'Vận hành hôm nay',
    items: [
      { name: 'Báo giá & đơn hàng', href: '/orders/', icon: ShoppingCartOutlined, permissions: ['order.view', 'payment.view'] },
      { name: 'Lịch lái thử', href: '/appointments/', icon: CalendarOutlined, permissions: ['appointment.manage'] },
      { name: 'Kho xe VIN', href: '/inventory/', icon: DatabaseOutlined, permissions: ['inventory.view'] },
      { name: 'Khách hàng', href: '/customers/', icon: TeamOutlined, permissions: ['customer.manage', 'user.manage'] },
    ],
  },
  {
    name: 'Danh mục & 3D Studio',
    items: [
      { name: 'Mẫu xe & phiên bản', href: '/cars/', icon: CarOutlined, permissions: ['vehicle.view'] },
      { name: 'Thương hiệu', href: '/brands/', icon: CrownOutlined, permissions: ['brand.view'] },
      { name: 'Cấu hình xe', href: '/options/', icon: SettingOutlined, permissions: ['option.view'] },
      { name: 'Asset 3D', href: '/assets3d/', icon: AppstoreOutlined, permissions: ['asset3d.view'] },
      { name: 'Chi nhánh showroom', href: '/showrooms/', icon: ShopOutlined, permissions: ['showroom.manage'] },
    ],
  },
  {
    name: 'Báo cáo & Hệ thống',
    items: [
      { name: 'Báo cáo KPI', href: '/reports/', icon: BarChartOutlined, permissions: ['report.view'] },
      { name: 'Nội dung & cấu hình', href: '/cms/', icon: FileTextOutlined, permissions: ['cms.manage', 'system.manage'] },
      { name: 'Nhân sự & phân quyền', href: '/roles/', icon: SafetyCertificateOutlined, permissions: ['user.manage', 'role.manage', 'audit.view'] },
    ],
  },
];

function normalizeRoute(path: string | null | undefined): string {
  const cleaned = (path || '/').replace(/^\/admin(?=\/|$)/, '') || '/';
  return cleaned.endsWith('/') ? cleaned : `${cleaned}/`;
}

function getRouteMeta(pathname: string): { group: string; label: string } {
  if (pathname === '/') return { group: 'Showroom', label: 'Tổng quan' };
  for (const grp of navigationGroups) {
    const found = grp.items.find((i) => i.href === pathname);
    if (found) return { group: grp.name, label: found.name };
  }
  return { group: 'Showroom', label: 'Quản trị' };
}

function AdminNavigation({
  id,
  user,
  collapsed = false,
  staggered = false,
  onNavigate,
}: {
  id: string;
  user: AdminUserProfile;
  collapsed?: boolean;
  staggered?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = normalizeRoute(usePathname());
  let staggerIndex = 0;

  const renderNavLink = (
    href: string,
    label: string,
    Icon: typeof DashboardOutlined,
    active: boolean,
  ) => {
    const idx = staggerIndex++;
    const link = (
      <Link
        key={href}
        href={href}
        className={`admin-nav-link ${active ? 'is-active' : ''} ${staggered ? 'is-staggered' : ''}`.trim()}
        style={staggered ? getMobileNavStaggerStyle(idx) : undefined}
        aria-current={active ? 'page' : undefined}
        onClick={onNavigate}
        title={collapsed ? undefined : label}
      >
        <Icon aria-hidden="true" />
        <span className="admin-nav-label">{label}</span>
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip key={href} title={label} placement="right" mouseEnterDelay={0.12}>
          {link}
        </Tooltip>
      );
    }
    return link;
  };

  return (
    <nav id={id} className="admin-nav" aria-label="Điều hướng quản trị">
      {renderNavLink('/', 'Tổng quan', DashboardOutlined, pathname === '/')}

      {navigationGroups.map(({ name, items }) => {
        const visible = items.filter((item) => hasAnyPermission(user, item.permissions));
        if (visible.length === 0) return null;
        return (
          <div className="admin-nav-group" key={name} role="group" aria-label={name}>
            <h2 className="admin-nav-group-title">{name}</h2>
            {visible.map(({ name: label, href, icon: Icon }) =>
              renderNavLink(href, label, Icon, pathname === href),
            )}
          </div>
        );
      })}
    </nav>
  );
}

function AdminShell({
  access,
  onSignOut,
  requiredPermission,
  children,
}: {
  access: AuthorizedAccess;
  onSignOut: () => void;
  requiredPermission?: string | string[];
  children?: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [drawerOpenSeq, setDrawerOpenSeq] = useState(0);
  const mobileToggleRef = useRef<HTMLButtonElement>(null);
  const gateway = useGatewayHealth();
  const pathname = normalizeRoute(usePathname());
  const routeMeta = getRouteMeta(pathname);
  const allowed = hasAnyPermission(access.user, requiredPermission);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 900px)');
    const closeOnDesktop = () => {
      if (desktop.matches) setMobileOpen(false);
    };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const openMobileDrawer = () => {
    setDrawerOpenSeq((s) => s + 1);
    setMobileOpen(true);
  };

  const closeMobileDrawer = () => {
    setMobileOpen(false);
    window.requestAnimationFrame(() => {
      mobileToggleRef.current?.focus();
    });
  };

  const primaryRole = access.user.roles[0] || 'Staff';

  return (
    <AdminWorkspaceContext.Provider
      value={{
        access,
        hasPermission: (p) => hasAnyPermission(access.user, p),
      }}
    >
      <div className="admin-shell" data-collapsed={collapsed} style={adminSurfaceStyles}>
        <a className="admin-skip-link" href="#admin-main">Chuyển đến nội dung</a>
        <aside className="admin-sidebar" aria-label="Thanh điều hướng">
          <header><AdminWordmark /></header>
          <AdminNavigation id="admin-desktop-nav" user={access.user} collapsed={collapsed} />
        </aside>

        <div className="admin-workspace">
          <header className="admin-header">
            <div className="admin-header-label">
              <Button
                type="text"
                className="admin-desktop-toggle"
                icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
                aria-label={collapsed ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}
                aria-controls="admin-desktop-nav"
                aria-expanded={!collapsed}
                onClick={() => setCollapsed(!collapsed)}
              />
              <Button
                ref={mobileToggleRef}
                type="text"
                className="admin-mobile-toggle"
                icon={<MenuOutlined />}
                aria-label="Mở menu quản trị"
                aria-controls={mobileOpen ? 'admin-mobile-nav' : undefined}
                aria-expanded={mobileOpen}
                onClick={openMobileDrawer}
              />
              <AdminWordmark light className="admin-header-wordmark" />
              <div className="admin-header-crumb" aria-label="Vị trí trang hiện tại">
                <span>{routeMeta.group}</span>
                <span className="admin-header-crumb-sep" aria-hidden="true">/</span>
                <span key={pathname} className="admin-header-crumb-current">{routeMeta.label}</span>
              </div>
            </div>

            <div className="admin-header-actions">
              <GatewayStatus gateway={gateway} />
              <Tag
                className="admin-header-role-tag"
                color={primaryRole === 'SuperAdmin' ? 'red' : 'geekblue'}
                style={{ margin: 0 }}
              >
                {primaryRole}
              </Tag>
              <span className="admin-header-user" title={access.user.email}>
                {access.user.fullName || access.user.email}
              </span>
              <Button
                icon={<LogoutOutlined aria-hidden="true" />}
                aria-label="Đăng xuất"
                onClick={onSignOut}
              >
                <span className="admin-header-logout-text">Đăng xuất</span>
              </Button>
            </div>
          </header>

          <main id="admin-main" className="admin-main" tabIndex={-1}>
            {!allowed ? (
              <div className="admin-dashboard admin-view-enter">
                <Result
                  status="403"
                  title="Không đủ quyền truy cập"
                  subTitle="Vai trò hiện tại của bạn không có quyền mở màn hình quản trị này."
                  extra={<Link href="/"><Button type="primary">Về Tổng quan</Button></Link>}
                />
              </div>
            ) : children ? (
              children
            ) : (
              <Dashboard gateway={gateway} accessToken={access.accessToken} user={access.user} />
            )}
          </main>
        </div>

        <Drawer
          title="Điều hướng quản trị"
          placement="left"
          size={300}
          open={mobileOpen}
          keyboard
          getContainer={false}
          onClose={closeMobileDrawer}
          className="admin-mobile-drawer"
        >
          <AdminNavigation
            key={drawerOpenSeq}
            id="admin-mobile-nav"
            user={access.user}
            staggered={mobileOpen}
            onNavigate={() => setMobileOpen(false)}
          />
        </Drawer>
      </div>
    </AdminWorkspaceContext.Provider>
  );
}

export function AdminPortalProvider({ children }: { children: ReactNode }) {
  const [access, setAccess] = useState<AdminAccess>({ status: 'checking' });
  const [returnTo, setReturnToState] = useState<string>('/');
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: { queries: { retry: 1, staleTime: 20_000 } },
      }),
  );

  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.pathname === '/admin') {
      window.history.replaceState(window.history.state, '', '/admin/' + window.location.search + window.location.hash);
    }
  }, []);

  useEffect(() => {
    if (access.status !== 'checking' && access.status !== 'authorized') return;

    let active = true;
    const verify = () => {
      void restoreAdminSession().then((next) => {
        if (!active) return;
        if (next.status !== 'authorized') queryClient.clear();
        setAccess((current) => (current === access ? next : current));
      });
    };
    if (access.status === 'checking') verify();
    const timer =
      access.status === 'authorized'
        ? window.setTimeout(verify, Math.max(0, access.renewAt - Date.now()))
        : undefined;
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [access, queryClient]);

  async function signIn(email: string, password: string) {
    const next = await signInAdmin(email, password);
    if (next.status !== 'authorized') queryClient.clear();
    setAccess(next);
  }

  async function signOut() {
    setAccess({ status: 'signing-out' });
    queryClient.clear();
    try {
      await signOutAdmin();
      setAccess({ status: 'signed-out' });
    } catch {
      setAccess({ status: 'signout-failed' });
    }
  }

  function setReturnTo(value: string) {
    setReturnToState(adminReturnTo(value));
  }

  function retry() {
    setAccess({ status: 'checking' });
  }

  return (
    <ConfigProvider locale={viVN} theme={auto360AdminTheme}>
      <AntApp>
        <AdminSessionContext.Provider value={{ access, queryClient, returnTo, setReturnTo, signIn, signOut, retry }}>
          {children}
        </AdminSessionContext.Provider>
      </AntApp>
    </ConfigProvider>
  );
}

export function AdminProtectedPage({
  requiredPermission,
  children,
}: {
  requiredPermission?: string | string[];
  children?: ReactNode;
} = {}) {
  const { access, queryClient, setReturnTo, signIn, signOut, retry } = useAdminSession();
  const pathname = usePathname();
  const router = useRouter();
  const redirectedRef = useRef(false);

  useEffect(() => {
    if (access.status === 'authorized' || access.status === 'checking' || access.status === 'signing-out') {
      redirectedRef.current = false;
      return;
    }
    if (!redirectedRef.current) {
      redirectedRef.current = true;
      const rawPath =
        typeof window !== 'undefined'
          ? window.location.pathname.replace(/^\/admin(?=\/|$)/, '') || '/'
          : pathname || '/';
      const search = typeof window !== 'undefined' ? window.location.search : '';
      const hash = typeof window !== 'undefined' ? window.location.hash : '';
      setReturnTo(rawPath + search + hash);
      router.replace('/login/');
    }
  }, [access.status, pathname, router, setReturnTo]);

  if (access.status === 'authorized') {
    return (
      <QueryClientProvider client={queryClient}>
        <AdminShell access={access} requiredPermission={requiredPermission} onSignOut={() => void signOut()}>
          {children}
        </AdminShell>
      </QueryClientProvider>
    );
  }

  return (
    <AdminLogin
      status={access.status}
      onSignIn={signIn}
      onSignOut={() => void signOut()}
      onRetry={retry}
    />
  );
}

export function AdminLoginPage() {
  const { access, returnTo, signIn, signOut, retry } = useAdminSession();
  const router = useRouter();

  useEffect(() => {
    if (access.status !== 'authorized') return;
    const queryReturnTo =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('returnTo') : null;
    const target = adminReturnTo(queryReturnTo ?? returnTo);
    router.replace(target);
  }, [access.status, returnTo, router]);

  if (access.status === 'authorized') {
    return (
      <AdminLogin
        status="checking"
        onSignIn={signIn}
        onSignOut={() => void signOut()}
        onRetry={retry}
      />
    );
  }

  return (
    <AdminLogin
      status={access.status}
      onSignIn={signIn}
      onSignOut={() => void signOut()}
      onRetry={retry}
    />
  );
}
