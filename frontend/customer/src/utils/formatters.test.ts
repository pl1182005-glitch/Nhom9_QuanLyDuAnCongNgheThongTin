import { describe, expect, it } from 'vitest';
import { formatPowerSpec, formatVnd } from './formatters';

describe('formatters', () => {
  it('formats Vietnamese currency in VND cleanly', () => {
    const formatted = formatVnd(9_450_000_000);
    expect(formatted).toContain('9.450.000.000');
  });

  it('formats horsepower and torque specs', () => {
    expect(formatPowerSpec(541, 610)).toBe('541 HP · 610 Nm');
    expect(formatPowerSpec(402)).toBe('402 HP');
  });
});
