'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeftOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Form, Input, Spin } from 'antd';
import { adminLoginError, type AdminAccess } from './services/adminSession';
import { ADMIN_MOTION_DURATION, usePrefersReducedMotion } from './theme/adminMotion';
import { adminSurfaceStyles } from './theme/auto360AdminTheme';

/**
 * AUTO360 Admin Brand Wordmark — always navigates back to Customer Showroom `/` per specification.
 */
export function AdminWordmark({
  className = '',
  light = false,
}: {
  className?: string;
  light?: boolean;
}) {
  return (
    <a
      href="/"
      className={`admin-wordmark ${light ? 'admin-wordmark--light' : ''} ${className}`}
      aria-label="AUTO360 – Về Customer Showroom"
    >
      <span className="admin-mark" aria-hidden="true"><i /><i /><i /></span>
      <span className="admin-wordmark-text">
        AUTO<span>360</span>
        <small>Quản trị showroom</small>
      </span>
    </a>
  );
}

interface Credentials {
  email: string;
  password: string;
}

interface AdminLoginProps {
  status: AdminAccess['status'];
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignOut: () => void;
  onRetry: () => void;
}

export function AdminLogin({ status, onSignIn, onSignOut, onRetry }: AdminLoginProps) {
  const [form] = Form.useForm<Credentials>();
  const heading = useRef<HTMLHeadingElement>(null);
  const shakeTimerRef = useRef<number | undefined>(undefined);
  const reducedMotion = usePrefersReducedMotion();
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);
  const pending = status === 'checking' || status === 'signing-out';

  const triggerErrorShake = () => {
    if (reducedMotion || typeof window === 'undefined') return;
    if (shakeTimerRef.current !== undefined) {
      window.clearTimeout(shakeTimerRef.current);
    }
    setShaking(false);
    window.requestAnimationFrame(() => {
      setShaking(true);
      shakeTimerRef.current = window.setTimeout(() => {
        setShaking(false);
        shakeTimerRef.current = undefined;
      }, ADMIN_MOTION_DURATION.shake + 40);
    });
  };

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current !== undefined) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!pending) heading.current?.focus();
  }, [pending]);

  useEffect(() => {
    if (status === 'denied' || status === 'unavailable' || status === 'signout-failed') {
      triggerErrorShake();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  async function submit({ email, password }: Credentials) {
    setSubmitting(true);
    setError(null);
    try {
      await onSignIn(email.trim(), password);
    } catch (err) {
      setError(adminLoginError(err));
      triggerErrorShake();
    } finally {
      form.setFieldValue('password', '');
      setSubmitting(false);
    }
  }

  return (
    <div className="admin-auth" style={adminSurfaceStyles}>
      <div className="admin-auth-split">
        {/* Left Architectural Obsidian Brand Panel (Desktop) */}
        <aside className="admin-auth-showcase" aria-label="Giới thiệu cổng quản trị AUTO360">
          <div>
            <AdminWordmark />
          </div>

          <div>
            <h2>Trung tâm điều phối vận hành AUTO360</h2>
            <p>
              Quản lý tập trung kho xe theo số khung VIN, đơn đặt cọc giữ chỗ, lịch lái thử theo chi nhánh và phân quyền RBAC trên kiến trúc Microservices.
            </p>

            <div className="admin-auth-showcase-media">
              <img
                src="/storage/images/porsche/911-carrera/front-three-quarter.webp"
                alt="Porsche 911 tại AUTO360 Showroom"
              />
            </div>

            <div className="admin-auth-pillars">
              <div>
                <strong>Vận hành thời gian thực</strong>
                <span>Kho VIN, đơn hàng & lịch lái thử đồng bộ theo chi nhánh.</span>
              </div>
              <div>
                <strong>Bảo mật SuperAdmin</strong>
                <span>Xác minh phiên qua Identity, JWT trong bộ nhớ & CSRF cookie.</span>
              </div>
              <div>
                <strong>Danh mục & 3D Studio</strong>
                <span>Kiểm soát mẫu xe, giá phiên bản, tùy chọn PBR và tài nguyên 3D.</span>
              </div>
            </div>
          </div>

          <div style={{ fontSize: 11, color: '#7A818E' }}>
            AUTO360 Operations Console · Cổng quản trị nội bộ
          </div>
        </aside>

        {/* Right Clean Light Workspace Login Form */}
        <main className="admin-auth-panel">
          <header className="admin-auth-topbar">
            <div className="admin-auth-topbar-brand">
              <AdminWordmark light />
            </div>
            <a href="/" className="admin-header-showroom-link" style={{ marginLeft: 'auto' }}>
              <ArrowLeftOutlined aria-hidden="true" style={{ fontSize: 11 }} />
              <span>Về Customer Showroom</span>
            </a>
          </header>

          <div className="admin-auth-form-wrap admin-view-enter">
            <Card className={`admin-auth-card ${shaking ? 'admin-auth-card--shake' : ''}`}>
              <h1 ref={heading} tabIndex={-1}>Đăng nhập cổng quản trị</h1>
              <p className="admin-auth-subtitle">
                Dành riêng cho phiên SuperAdmin hợp lệ để điều phối vận hành showroom, danh mục và phân quyền hệ thống.
              </p>

              {pending ? (
                <div className="admin-auth-progress" role="status" aria-live="polite">
                  <Spin size="small" />
                  <span>{status === 'checking' ? 'Đang xác minh phiên đăng nhập…' : 'Đang đăng xuất…'}</span>
                </div>
              ) : (
                <>
                  <div role="alert" aria-live="assertive">
                    {status === 'denied' && (
                      <Alert
                        showIcon
                        type="warning"
                        title="Từ chối truy cập"
                        description="Tài khoản này cần vai trò SuperAdmin để vào trang quản trị."
                        action={<Button size="small" onClick={onSignOut} disabled={submitting}>Đăng xuất</Button>}
                      />
                    )}
                    {status === 'unavailable' && (
                      <Alert
                        showIcon
                        type="error"
                        title="Không thể xác minh phiên quản trị."
                        description="Kiểm tra kết nối API Gateway và Identity Service rồi thử lại."
                        action={<Button size="small" onClick={onRetry} disabled={submitting}>Thử lại</Button>}
                      />
                    )}
                    {status === 'signout-failed' && (
                      <Alert
                        showIcon
                        type="error"
                        title="Không thể kết thúc phiên trên máy chủ."
                        action={<Button size="small" onClick={onSignOut} disabled={submitting}>Thử đăng xuất lại</Button>}
                      />
                    )}
                    {error && <Alert showIcon type="error" title={error} />}
                  </div>

                  <Form<Credentials>
                    form={form}
                    name="admin-login"
                    layout="vertical"
                    onFinish={submit}
                    onFinishFailed={triggerErrorShake}
                    disabled={submitting}
                    requiredMark="optional"
                  >
                    <Form.Item
                      name="email"
                      label="Email quản trị"
                      rules={[{ required: true, type: 'email', message: 'Nhập email quản trị hợp lệ.' }]}
                    >
                      <Input type="email" size="large" autoComplete="username" placeholder="superadmin@auto360.local" />
                    </Form.Item>
                    <Form.Item
                      name="password"
                      label="Mật khẩu"
                      rules={[{ required: true, message: 'Nhập mật khẩu.' }]}
                    >
                      <Input.Password size="large" autoComplete="current-password" placeholder="Nhập mật khẩu quản trị" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" loading={submitting} block size="large">
                      {submitting ? 'Đang xác minh phiên SuperAdmin…' : 'Đăng nhập vào Cổng quản trị'}
                    </Button>
                  </Form>
                </>
              )}
            </Card>
          </div>

          <footer className="admin-auth-foot">
            Bảo vệ bằng xác thực JWT + Refresh Cookie HttpOnly + CSRF Double-Submit
          </footer>
        </main>
      </div>
    </div>
  );
}
