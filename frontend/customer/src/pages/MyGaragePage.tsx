import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Layers, Lock, RefreshCw, Trash2 } from 'lucide-react';
import { deleteMyConfiguration, fetchMyConfigurations } from '../services/apiClient';
import { useAuthStore } from '../stores/authStore';
import { formatVnd } from '../utils/formatters';

export function MyGaragePage() {
  const { user, isRestoringSession, openAuthModal } = useAuthStore();
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const garageQuery = useQuery({
    queryKey: ['configurator', 'my-garage'],
    queryFn: fetchMyConfigurations,
    enabled: Boolean(user),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteMyConfiguration,
    onMutate: (id) => {
      setDeletingId(id);
      setDeleteError(null);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['configurator', 'my-garage'] });
    },
    onError: () => {
      setDeleteError('Không thể xóa bản cấu hình. Vui lòng thử lại.');
    },
    onSettled: () => {
      setDeletingId(null);
    },
  });

  if (isRestoringSession) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[#08090B] text-xs tracking-[0.2em] text-[#BFC3C9] uppercase">
        Đang khôi phục phiên đăng nhập AUTO360 ID...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-[70vh] bg-[#08090B] px-6 py-24 text-center text-[#F5F5F5]">
        <Lock className="mx-auto h-10 w-10 text-[#D71920]" />
        <h1 className="font-display mt-5 text-3xl font-semibold">Garage Cá nhân AUTO360</h1>
        <p className="mx-auto mt-3 max-w-md text-sm text-[#BFC3C9]">
          Đăng nhập bằng tài khoản AUTO360 ID để xem, mở lại trong Studio 3D và quản lý toàn bộ các
          bản cấu hình xe đã lưu.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          className="mt-7 rounded bg-[#D71920] px-6 py-3 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#b8141a]"
        >
          Đăng nhập ngay
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#08090B] text-[#F5F5F5]">
      <div className="mx-auto max-w-[1440px] px-6 py-12 lg:px-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#BFC3C9]/14 pb-7">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.22em] text-[#D71920] uppercase">
              AUTO360 My Garage · {user.email}
            </p>
            <h1 className="font-display mt-2 text-3xl font-semibold text-[#F5F5F5]">
              Bộ sưu tập Cấu hình 3D của bạn
            </h1>
          </div>
          <Link
            to="/configurator"
            className="inline-flex items-center gap-2 rounded bg-[#D71920] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase"
          >
            <Layers className="h-4 w-4" /> Tạo cấu hình mới
          </Link>
        </div>

        {deleteError && (
          <div className="mt-5 rounded border border-[#D71920]/50 bg-[#D71920]/10 p-3.5 text-xs text-[#F5F5F5]">
            {deleteError}
          </div>
        )}

        {garageQuery.isLoading ? (
          <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-64 animate-pulse rounded border border-[#BFC3C9]/12 bg-[#141518]" />
            ))}
          </div>
        ) : garageQuery.isError ? (
          <div className="mt-10 rounded border border-[#D71920]/50 bg-[#141518] p-10 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-[#D71920]" />
            <p className="mt-3 text-sm text-[#F5F5F5]">
              Không thể tải danh sách cấu hình từ AUTO360 Configurator Service.
            </p>
            <button
              type="button"
              onClick={() => void garageQuery.refetch()}
              className="mt-4 inline-flex items-center gap-2 rounded border border-[#BFC3C9]/25 px-4 py-2 text-xs uppercase hover:border-[#F5F5F5]"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Thử tải lại
            </button>
          </div>
        ) : garageQuery.data && garageQuery.data.length > 0 ? (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {garageQuery.data.map((cfg) => (
              <article
                key={cfg.id}
                className="flex flex-col justify-between rounded border border-[#BFC3C9]/16 bg-[#141518] p-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular rounded bg-[#08090B] px-2.5 py-1 text-[11px] font-semibold text-[#D71920]">
                      {cfg.shareCode}
                    </span>
                    <button
                      type="button"
                      disabled={deletingId === cfg.id}
                      onClick={() => {
                        if (window.confirm(`Xóa bản cấu hình "${cfg.name}" khỏi Garage của bạn?`)) {
                          deleteMutation.mutate(cfg.id);
                        }
                      }}
                      className="text-[#727780] transition hover:text-[#D71920] disabled:opacity-40"
                      title="Xóa cấu hình"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <h2 className="font-display mt-3 text-xl font-semibold text-[#F5F5F5]">
                    {cfg.name}
                  </h2>
                  <p className="mt-1 text-xs text-[#BFC3C9]">
                    {cfg.brandName} {cfg.modelName} — {cfg.variantName}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {cfg.items.slice(0, 5).map((item) => (
                      <span
                        key={item.optionId}
                        className="rounded border border-[#BFC3C9]/15 bg-[#08090B] px-2 py-0.5 text-[10px] text-[#BFC3C9]"
                      >
                        {item.name}
                      </span>
                    ))}
                    {cfg.items.length > 5 && (
                      <span className="text-[10px] text-[#727780]">+{cfg.items.length - 5} mục khác</span>
                    )}
                  </div>
                </div>

                <div className="mt-6 border-t border-[#BFC3C9]/12 pt-4">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-[10px] text-[#727780] uppercase">Tổng giá cấu hình</p>
                      <p className="font-mono-tabular text-lg font-semibold text-[#F5F5F5]">
                        {formatVnd(cfg.grandTotal)}
                      </p>
                    </div>
                    <Link
                      to={`/configurator/share/${cfg.shareCode}`}
                      className="rounded bg-[#1E2025] px-3.5 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#F5F5F5] uppercase hover:bg-[#D71920]"
                    >
                      Mở lại 3D →
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-12 rounded border border-[#BFC3C9]/14 bg-[#141518] p-12 text-center">
            <p className="text-sm text-[#BFC3C9]">Bạn chưa lưu cấu hình 3D nào trong Garage.</p>
            <Link
              to="/configurator/porsche-911-carrera"
              className="mt-4 inline-block rounded bg-[#D71920] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] uppercase"
            >
              Bắt đầu cấu hình xe 3D
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
