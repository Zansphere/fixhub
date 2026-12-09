import type { Booking, TaxConfig } from './types';

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function taxFor(base: number, taxes: TaxConfig) {
  return taxes.enabled ? round2((base * taxes.ratePct) / 100) : 0;
}

export interface Bill {
  base: number;
  tax: number;
  approvedExtra: number;
  proposedExtra: number;
  /** Final Amount = Base Price + Approved Additional Charges (+ tax on base, if configured). BR-7 */
  total: number;
  paid: number;
  due: number;
}

export function billFor(b: Booking): Bill {
  const approvedExtra = b.charge?.status === 'approved' ? b.charge.amount : 0;
  const proposedExtra = b.charge?.status === 'pending' ? b.charge.amount : 0;
  const paid = b.payments.filter((p) => p.status === 'success').reduce((s, p) => s + p.amount, 0);
  const total = round2(b.basePrice + b.taxAmount + approvedExtra);
  return {
    base: b.basePrice,
    tax: b.taxAmount,
    approvedExtra,
    proposedExtra,
    total,
    paid: round2(paid),
    due: Math.max(0, round2(total - paid)),
  };
}

/** Amount charged at checkout. */
export const upfrontAmount = (b: Pick<Booking, 'basePrice' | 'taxAmount'>) => round2(b.basePrice + b.taxAmount);
