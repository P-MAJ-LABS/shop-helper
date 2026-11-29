/** The largest monthly cloud budget an owner may set (done-list 12). */
export const MAX_MONTHLY_BUDGET = 100_000;

/** The budget field's label, which its message names. */
export const BUDGET_LABEL = 'Monthly cloud answer budget';

export const BUDGET_MESSAGE = `${BUDGET_LABEL} must be a whole number from 0 to ${MAX_MONTHLY_BUDGET}.`;

/**
 * Reads what the owner typed in the budget field: a whole number from 0 to
 * 100000, digits only (no sign, decimal point or exponent), spaces around it
 * ignored. Anything else gives the message naming the field.
 */
export function parseBudget(text: string): { value: number } | { error: string } {
  const trimmed = text.trim();
  if (!/^\d{1,6}$/.test(trimmed)) return { error: BUDGET_MESSAGE };
  const value = Number(trimmed);
  return value <= MAX_MONTHLY_BUDGET ? { value } : { error: BUDGET_MESSAGE };
}
