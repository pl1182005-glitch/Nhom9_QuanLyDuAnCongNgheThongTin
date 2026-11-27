export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatPowerSpec(horsepower: number, torqueNm?: number | null): string {
  if (!torqueNm) return `${horsepower} HP`;
  return `${horsepower} HP · ${torqueNm} Nm`;
}
