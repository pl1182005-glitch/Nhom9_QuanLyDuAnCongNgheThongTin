import { describe, expect, it } from 'vitest';
import {
  hashAspNetPasswordV3,
  InternalServiceTokenProvider,
  verifyAspNetPasswordHash,
} from './security';
import {
  evaluateOptionCompatibility,
  type OptionDefinition,
  type OptionRuleDefinition,
} from '../services/configurator/option-compatibility.engine';
import { canTransitionOrder } from '../services/sales/sales.service';
import { canTransitionAppointment } from '../services/appointment/appointment.service';
import { sanitizeCmsHtml, sanitizeSafeUrl } from '../services/cms/html-sanitizer';

describe('ASP.NET Identity V3 PBKDF2-HMAC-SHA512 Password Hasher', () => {
  it('hashes and verifies passwords in ASP.NET V3 format', () => {
    const hash = hashAspNetPasswordV3('Auto360@Test2026!');
    expect(Buffer.from(hash, 'base64')[0]).toBe(0x01);
    expect(verifyAspNetPasswordHash(hash, 'Auto360@Test2026!')).toBe(true);
    expect(verifyAspNetPasswordHash(hash, 'WrongPassword!')).toBe(false);
  });
});

describe('InternalServiceTokenProvider S2S HMAC', () => {
  const provider = new InternalServiceTokenProvider('super-secret-32-byte-signing-key-auto360-test');

  it('creates and validates signed headers', () => {
    const header = provider.createHeaderValue('AUTO360.Sales.API');
    const res = provider.validate(header);
    expect(res.valid).toBe(true);
    expect(res.callerService).toBe('AUTO360_Sales_API');
  });

  it('rejects tampered or malformed headers', () => {
    const header = provider.createHeaderValue('AUTO360.Sales.API');
    expect(provider.validate(header + 'ff').valid).toBe(false);
    expect(provider.validate('invalid').valid).toBe(false);
    expect(provider.validate(undefined).valid).toBe(false);
  });
});

describe('OptionCompatibilityEngine', () => {
  const catalog: OptionDefinition[] = [
    { id: '1', code: 'PAINT_RED', groupCode: 'EXTERIOR', groupSelectionMode: 'Multiple', subCategory: 'Paint', name: 'Đỏ Đua', effectivePriceDelta: 0, isDefault: true },
    { id: '2', code: 'PAINT_BLUE', groupCode: 'EXTERIOR', groupSelectionMode: 'Multiple', subCategory: 'Paint', name: 'Xanh Cobalt', effectivePriceDelta: 120_000_000, isDefault: false },
    { id: '3', code: 'RIM_20', groupCode: 'WHEELS', groupSelectionMode: 'Single', subCategory: 'RimDesign', name: 'Mâm 20 inch', effectivePriceDelta: 0, isDefault: true },
    { id: '4', code: 'RIM_21', groupCode: 'WHEELS', groupSelectionMode: 'Single', subCategory: 'RimDesign', name: 'Mâm 21 inch', effectivePriceDelta: 180_000_000, isDefault: false },
    { id: '5', code: 'CERAMIC_BRAKE', groupCode: 'PERF', groupSelectionMode: 'Multiple', subCategory: 'Brake', name: 'Phanh gốm PCCB', effectivePriceDelta: 350_000_000, isDefault: false },
    { id: '6', code: 'PKG_TRACK', groupCode: 'PACKAGES', groupSelectionMode: 'Multiple', subCategory: 'Package', name: 'Gói Đường Đua', effectivePriceDelta: 400_000_000, isDefault: false },
  ];

  const rules: OptionRuleDefinition[] = [
    { sourceOptionId: '5', sourceCode: 'CERAMIC_BRAKE', targetOptionId: '4', targetCode: 'RIM_21', ruleType: 'Requires', message: 'Phanh gốm yêu cầu Mâm 21 inch.' },
    { sourceOptionId: '6', sourceCode: 'PKG_TRACK', targetOptionId: '5', targetCode: 'CERAMIC_BRAKE', ruleType: 'Includes', message: 'Gói Đường Đua đã bao gồm Phanh gốm.' },
    { sourceOptionId: '6', sourceCode: 'PKG_TRACK', targetOptionId: '4', targetCode: 'RIM_21', ruleType: 'Includes', message: 'Gói Đường Đua đã bao gồm Mâm 21 inch.' },
  ];

  it('computes free included items and net package savings accurately', () => {
    const res = evaluateOptionCompatibility(9_000_000_000, 450_000_000, ['PKG_TRACK'], catalog, rules, true);
    expect(res.isValid).toBe(true);
    expect(res.optionsTotal).toBe(400_000_000);
    // Included retail = 350M + 180M = 530M; package price = 400M => net savings = 130M
    expect(res.packageSavings).toBe(130_000_000);
    expect(res.grandTotal).toBe(9_400_000_000);
  });

  it('detects missing Requires conflict when autoResolve is false', () => {
    const res = evaluateOptionCompatibility(9_000_000_000, 450_000_000, ['CERAMIC_BRAKE', 'RIM_20'], catalog, rules, false);
    expect(res.isValid).toBe(false);
    expect(res.conflicts.some((c) => c.ruleType === 'Requires' && c.targetCode === 'RIM_21')).toBe(true);
  });
});

describe('OrderStateMachine', () => {
  it('enforces legal and illegal transitions', () => {
    expect(canTransitionOrder('PendingDeposit', 'DepositPaid')).toBe(true);
    expect(canTransitionOrder('PendingDeposit', 'Cancelled')).toBe(true);
    expect(canTransitionOrder('PendingDeposit', 'Delivered')).toBe(false);
    expect(canTransitionOrder('Delivered', 'Cancelled')).toBe(false);
    expect(canTransitionOrder('Cancelled', 'Refunded')).toBe(true);
  });
});

describe('AppointmentStateMachine', () => {
  it('allows valid appointment lifecycle transitions and blocks terminal reversals', () => {
    expect(canTransitionAppointment('Pending', 'Confirmed')).toBe(true);
    expect(canTransitionAppointment('Pending', 'Cancelled')).toBe(true);
    expect(canTransitionAppointment('Confirmed', 'Completed')).toBe(true);
    expect(canTransitionAppointment('Pending', 'Completed')).toBe(false);
    expect(canTransitionAppointment('Completed', 'Cancelled')).toBe(false);
    expect(canTransitionAppointment('Cancelled', 'Confirmed')).toBe(false);
  });
});

describe('CMS HTML XSS Sanitizer', () => {
  it('strips scripts, iframes, event handlers, and javascript URIs while keeping safe markup', () => {
    const dirty = `<p onclick="alert(1)">Xin chào <strong>AUTO360</strong></p><script>alert('xss')</script><iframe src="https://evil.test"></iframe><a href="javascript:alert(1)">Bad</a><a href="https://auto360.local/cars">Good</a>`;
    const clean = sanitizeCmsHtml(dirty);
    expect(clean).toContain('<p>Xin chào <strong>AUTO360</strong></p>');
    expect(clean).not.toMatch(/script/i);
    expect(clean).not.toMatch(/iframe/i);
    expect(clean).not.toMatch(/onclick/i);
    expect(clean).not.toMatch(/javascript:/i);
    expect(clean).toContain('href="https://auto360.local/cars"');
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it('validates safe URLs', () => {
    expect(sanitizeSafeUrl('/storage/images/car.png')).toBe('/storage/images/car.png');
    expect(sanitizeSafeUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(sanitizeSafeUrl('javascript:alert(1)')).toBeNull();
    expect(sanitizeSafeUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
  });
});
