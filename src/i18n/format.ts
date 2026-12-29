/** Locale-aware formatting helpers. The game is set in the United States, so money stays in US dollars,
 *  but separators, percent spacing and large-number scales follow the active locale. */
import { getLocale, INTL_TAG, t, type Locale } from './index';
import { fallbackPrice, getFallbackStorefront } from '../engine/conversion';

const tag = (l?: Locale) => INTL_TAG[l ?? getLocale()];

export function formatNumber(v: number, opts?: Intl.NumberFormatOptions, locale?: Locale): string {
  try { return new Intl.NumberFormat(tag(locale), opts).format(v); } catch { return String(v); }
}

/** Formats a US-dollar amount with locale conventions (de-DE: "1,99 $", ja-JP: "$1.99"). */
export function formatCurrency(v: number, currency = 'USD', opts?: Intl.NumberFormatOptions, locale?: Locale): string {
  try { return new Intl.NumberFormat(tag(locale), { style: 'currency', currency, ...opts }).format(v); } catch { return '$' + v.toFixed(2); }
}

/** Percent from a 0-100 value. German writes "45 %", Japanese and Korean "45%". */
export function formatPercent(v: number, digits = 0, locale?: Locale): string {
  try { return new Intl.NumberFormat(tag(locale), { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v / 100); }
  catch { return v.toFixed(digits) + '%'; }
}

export function formatDate(d: Date | number, opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' }, locale?: Locale): string {
  try { return new Intl.DateTimeFormat(tag(locale), opts).format(d); } catch { return new Date(d).toDateString(); }
}

const trimZeros = (n: number, digits: number) => Number(n.toFixed(digits));

/**
 * Large US-dollar amounts given in billions. English keeps the compact "$1.2T" / "$450bn" style.
 * German uses Mrd./Bio. Japanese and Korean group by 10^4 (億/조 ...), e.g. $1.2T -> 1兆2000億ドル.
 */
export function formatMoneyBn(bn: number, locale: Locale = getLocale()): string {
  const sign = bn < 0 ? '\u2212' : '';
  const a = Math.abs(bn);
  if (locale === 'en') return sign + (a >= 1000 ? '$' + trimZeros(a / 1000, 1) + 'T' : '$' + trimZeros(a, a >= 100 ? 0 : 1) + 'bn');
  if (locale === 'de') {
    return sign + (a >= 1000 ? formatNumber(trimZeros(a / 1000, 2), { maximumFractionDigits: 2 }, locale) + ' Bio. $' : formatNumber(trimZeros(a, 1), { maximumFractionDigits: 1 }, locale) + ' Mrd. $');
  }
  // a is in billions = 10^9. 1兆 = 10^12 = 1000bn; 1億 = 10^8 = 0.1bn.
  const unit = locale === 'ja' ? { cho: '兆', oku: '億', suffix: 'ドル' } : { cho: '조', oku: '억', suffix: ' 달러' };
  const cho = Math.floor(a / 1000);
  const oku = Math.round((a - cho * 1000) * 10);
  let body = '';
  if (cho) body += formatNumber(cho, undefined, locale) + unit.cho;
  if (oku) body += formatNumber(oku, undefined, locale) + unit.oku;
  if (!body) body = formatNumber(trimZeros(a * 10, 1), { maximumFractionDigits: 1 }, locale) + unit.oku;
  return sign + body + unit.suffix;
}

/** Store price label: the App Store localised price when StoreKit returned one, otherwise the storefront fallback. */
export function storePriceLabel(storePrice: string | null | undefined, fallbackUsd: number | null, locale?: Locale): string | null {
  if (typeof storePrice === 'string' && storePrice.trim()) return storePrice;
  if (fallbackUsd === null) return null;
  const gb = getFallbackStorefront() === 'GBR';
  return (gb ? '£' : '$') + fallbackUsd.toFixed(2);
}

/** Plural-aware helper: picks key_one / key_other for the active locale. */
export function plural(key: Parameters<typeof t>[0], count: number, params?: Record<string, string | number>): string {
  return t(key, { ...(params ?? {}), count });
}

/**
 * Pack price label for the UI. Uses the App Store localised price when StoreKit returned one; otherwise uses
 * the fallback for the App Store storefront: pounds for GBR, US dollars everywhere else.
 */
export function localizedPackPrice(prices: Record<string, string | null | undefined>, productId: string, fallbackPrices: Record<string, string>, priceFor: (p: Record<string, string | null | undefined>, id: string) => string, storefront: string | null = getFallbackStorefront()): string {
  const live = prices[productId];
  if (typeof live === 'string' && live.trim()) return live;
  const fb = fallbackPrices[productId];
  const m = fb ? /^[$£](\d+(?:\.\d+)?)$/.exec(fb.trim()) : null;
  if (m) return ((storefront ?? '').trim().toUpperCase() === 'GBR' ? '£' : '$') + Number(m[1]).toFixed(2);
  return fallbackPrice(productId, storefront) || priceFor(prices, productId);
}
