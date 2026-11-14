import type { UserState } from '../types';

export const WARN_DAYS = 7;

export interface TokenInfo {
  /** whole days until expiry (negative = already expired); null = no expiry known */
  days: number | null;
  level: 'invalid' | 'expired' | 'soon' | 'ok' | 'none';
  text: string;
}

/** Canvas token health for the Settings line and the warning popup. */
export function tokenInfo(user: Pick<UserState, 'canvasConnected' | 'tokenExpiresAt' | 'tokenStatus'>, now: number): TokenInfo {
  if (!user.canvasConnected) return { days: null, level: 'none', text: 'No token saved' };
  if (user.tokenStatus === 'invalid') return { days: null, level: 'invalid', text: 'Canvas rejected this token. It has expired or was deleted.' };
  if (!user.tokenExpiresAt) return { days: null, level: 'ok', text: 'No expiry reported by Canvas (never expires, or set one below)' };
  const exp = new Date(user.tokenExpiresAt).getTime();
  const days = Math.ceil((exp - now) / 86400000);
  const when = new Date(exp).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
  if (exp <= now) return { days, level: 'expired', text: `Expired ${when}` };
  if (days <= WARN_DAYS) return { days, level: 'soon', text: `Expires in ${days} day${days === 1 ? '' : 's'} (${when})` };
  return { days, level: 'ok', text: `Expires ${when} · ${days} days left` };
}
