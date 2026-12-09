export const CONTACT_PRICE_LABEL = 'Liên hệ';

export function formatVnd(amount: number): string {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function hasConfirmedPricing(
  basePrice: number | null | undefined,
  depositAmount: number | null | undefined,
): boolean {
  return (
    typeof basePrice === 'number' &&
    Number.isFinite(basePrice) &&
    basePrice > 0 &&
    typeof depositAmount === 'number' &&
    Number.isFinite(depositAmount) &&
    depositAmount > 0
  );
}

export function formatPriceOrContact(amount: number | null | undefined): string {
  if (typeof amount === 'number' && Number.isFinite(amount) && amount > 0) {
    return formatVnd(amount);
  }
  return CONTACT_PRICE_LABEL;
}

export function formatPowerSpec(horsepower: number, torqueNm?: number | null): string {
  if (!torqueNm) return `${horsepower} HP`;
  return `${horsepower} HP · ${torqueNm} Nm`;
}
