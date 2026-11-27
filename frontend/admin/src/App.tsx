import { useState } from 'react';
import {
  AppstoreOutlined,
  BarChartOutlined,
  CalendarOutlined,
  CarOutlined,
  CrownOutlined,
  DashboardOutlined,
  DatabaseOutlined,
  FileTextOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  ShopOutlined,
  ShoppingCartOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { Alert, Card, Col, ConfigProvider, Layout, Menu, Row, Space, Spin, Statistic, Tag, Typography } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { getBrandsSummary, getCatalogSummary, getGatewayInfo } from './services/adminApi';
import { auto360AdminTheme } from './theme/auto360AdminTheme';

const { Header, Sider, Content } = Layout;
const { Title, Text } = Typography;

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

const sidebarItems = [
  { key: 'dashboard', icon: <DashboardOutlined />, label: 'Tổng quan (Dashboard)' },
  { key: 'brands', icon: <CrownOutlined />, label: 'Thương hiệu' },
  { key: 'vehicles', icon: <CarOutlined />, label: 'Mẫu xe & Phiên bản' },
  { key: 'assets3d', icon: <AppstoreOutlined />, label: 'Quản lý 3D Asset' },
  { key: 'configurator', icon: <SettingOutlined />, label: 'Configurator & Option' },
  { key: 'inventory', icon: <DatabaseOutlined />, label: 'Kho xe VIN' },
  { key: 'orders', icon: <ShoppingCartOutlined />, label: 'Báo giá & Đơn hàng' },
  { key: 'appointments', icon: <CalendarOutlined />, label: 'Lịch lái thử' },
  { key: 'crm', icon: <TeamOutlined />, label: 'Khách hàng (CRM)' },
  { key: 'showrooms', icon: <ShopOutlined />, label: 'Chi nhánh Showroom' },
  { key: 'cms', icon: <FileTextOutlined />, label: 'Nội dung CMS' },
  { key: 'reports', icon: <BarChartOutlined />, label: 'Báo cáo & Xuất file' },
  { key: 'rbac', icon: <SafetyCertificateOutlined />, label: 'Phân quyền RBAC' },
];

function AdminFoundationShell() {
  const [collapsed, setCollapsed] = useState(false);

  const summaryQuery = useQuery({
    queryKey: ['admin', 'catalog-summary'],
    queryFn: getCatalogSummary,
  });

  const brandsQuery = useQuery({
    queryKey: ['admin', 'brands'],
    queryFn: getBrandsSummary,
  });

  const gatewayQuery = useQuery({
    queryKey: ['admin', 'gateway-info'],
    queryFn: getGatewayInfo,
  });

  const summary = summaryQuery.data;

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider collapsible collapsed={collapsed} onCollapse={setCollapsed} width={250}>
        <div
          style={{
            height: 64,
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            padding: collapsed ? 0 : '0 20px',
            borderBottom: '1px solid rgba(191,195,201,0.14)',
          }}
        >
          <span
            style={{
              color: '#F5F5F5',
              fontWeight: 700,
              letterSpacing: '0.24em',
              fontSize: collapsed ? 12 : 14,
            }}
          >
            {collapsed ? 'A360' : 'AUTO360 ADMIN'}
          </span>
        </div>
        <Menu
          theme="dark"
          mode="inline"
          defaultSelectedKeys={['dashboard']}
          items={sidebarItems}
        />
      </Sider>

      <Layout>
        <Header
          style={{
            padding: '0 24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #E5E7EB',
          }}
        >
          <Space>
            <Title level={5} style={{ margin: 0 }}>
              Trung tâm Quản trị AUTO360
            </Title>
            <Tag color="red">Phase B · Microservices</Tag>
          </Space>
          <Tag color={summaryQuery.isSuccess ? 'green' : summaryQuery.isLoading ? 'processing' : 'volcano'}>
            {summaryQuery.isSuccess
              ? 'Gateway :5000 · SQL Server Microservices'
              : summaryQuery.isLoading
                ? 'Đang kết nối API Gateway...'
                : 'API Gateway Offline'}
          </Tag>
        </Header>

        <Content style={{ padding: 24 }}>
          {summaryQuery.isError && (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="Chưa kết nối tới AUTO360 API Gateway (http://localhost:5000)"
              description="Khởi chạy AUTO360.Gateway, AUTO360.Identity.API và AUTO360.Catalog.API để tải KPI thực tế từ SQL Server (auto360_catalog_db & auto360_identity_db)."
            />
          )}

          <Row gutter={[16, 16]}>
            <Col xs={12} md={6}>
              <Card>
                <Statistic title="Thương hiệu" value={summary?.brands ?? 0} />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card>
                <Statistic title="Mẫu xe (Published)" value={summary?.carModels ?? 0} />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card>
                <Statistic title="Phiên bản (Variants)" value={summary?.carVariants ?? 0} />
              </Card>
            </Col>
            <Col xs={12} md={6}>
              <Card>
                <Statistic title="Model 3D Active" value={summary?.assets3D ?? 0} />
              </Card>
            </Col>
          </Row>

          {gatewayQuery.data && (
            <Card
              size="small"
              title={`Trạng thái định tuyến: ${gatewayQuery.data.service} (${gatewayQuery.data.proxy})`}
              style={{ marginTop: 16 }}
            >
              <Space wrap>
                {gatewayQuery.data.routes.map((route) => (
                  <Tag key={route} color="blue">
                    {route}
                  </Tag>
                ))}
              </Space>
            </Card>
          )}

          <Card
            title="Phân bổ Mẫu xe theo Thương hiệu (Catalog Service)"
            style={{ marginTop: 20 }}
          >
            {brandsQuery.isLoading ? (
              <Spin tip="Đang tải dữ liệu thương hiệu qua API Gateway..." />
            ) : brandsQuery.isError ? (
              <Text type="danger">Không thể tải phân bổ thương hiệu từ API Gateway.</Text>
            ) : brandsQuery.data && brandsQuery.data.length > 0 ? (
              <div style={{ width: '100%', height: 300 }}>
                <ResponsiveContainer>
                  <BarChart data={brandsQuery.data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis dataKey="name" />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="modelCount" name="Số mẫu xe" fill="#141518" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <Text type="secondary">Chưa có dữ liệu thương hiệu trong auto360_catalog_db.</Text>
            )}
          </Card>
        </Content>
      </Layout>
    </Layout>
  );
}

export function App() {
  return (
    <ConfigProvider locale={viVN} theme={auto360AdminTheme}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename="/admin">
          <Routes>
            <Route path="*" element={<AdminFoundationShell />} />
          </Routes>
        </BrowserRouter>
      </QueryClientProvider>
    </ConfigProvider>
  );
}

export default App;
