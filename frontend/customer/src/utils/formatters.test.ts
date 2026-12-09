import { describe, expect, it } from 'vitest';
import {
  CONTACT_PRICE_LABEL,
  formatPowerSpec,
  formatPriceOrContact,
  formatVnd,
  hasConfirmedPricing,
} from './formatters';

describe('formatters', () => {
  it('formats Vietnamese currency in VND cleanly', () => {
    const formatted = formatVnd(9_450_000_000);
    expect(formatted).toContain('9.450.000.000');
  });

  it('returns contact label when price is zero, negative, or missing', () => {
    expect(formatPriceOrContact(0)).toBe(CONTACT_PRICE_LABEL);
    expect(formatPriceOrContact(-100)).toBe(CONTACT_PRICE_LABEL);
    expect(formatPriceOrContact(null)).toBe(CONTACT_PRICE_LABEL);
    expect(formatPriceOrContact(undefined)).toBe(CONTACT_PRICE_LABEL);
    expect(formatPriceOrContact(6_500_000_000)).toContain('6.500.000.000');
  });

  it('checks confirmed pricing strictly requires positive basePrice and depositAmount', () => {
    expect(hasConfirmedPricing(6_500_000_000, 325_000_000)).toBe(true);
    expect(hasConfirmedPricing(0, 0)).toBe(false);
    expect(hasConfirmedPricing(6_500_000_000, 0)).toBe(false);
    expect(hasConfirmedPricing(0, 100_000_000)).toBe(false);
    expect(hasConfirmedPricing(null, undefined)).toBe(false);
  });

  it('formats horsepower and torque specs', () => {
    expect(formatPowerSpec(541, 610)).toBe('541 HP · 610 Nm');
    expect(formatPowerSpec(402)).toBe('402 HP');
  });
});
