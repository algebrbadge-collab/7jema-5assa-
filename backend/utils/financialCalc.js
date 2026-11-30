import Decimal from 'decimal.js';

// ─── Configure decimal.js for financial precision ────────────────────────────
Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

/**
 * Calculate the barber's commission and the shop's share from a service price.
 *
 * @param {number|string} servicePrice   - Gross price of the service (TND)
 * @param {number|string} commissionRate - Barber's commission percentage (0-100)
 * @returns {{ commission_amount: number, shop_share: number }}
 */
export function calculateCommission(servicePrice, commissionRate) {
  const price = new Decimal(servicePrice);
  const rate = new Decimal(commissionRate);
  const commission = price.times(rate).dividedBy(100).toDecimalPlaces(3);
  const shopShare = price.minus(commission).toDecimalPlaces(3);
  return {
    commission_amount: commission.toNumber(),
    shop_share: shopShare.toNumber(),
  };
}

/**
 * Sum an array of numeric values using Decimal to avoid floating-point drift.
 *
 * @param {(number|string|null|undefined)[]} values
 * @returns {number}
 */
export function sumDecimal(values) {
  return values
    .reduce((acc, val) => acc.plus(new Decimal(val || 0)), new Decimal(0))
    .toNumber();
}

/**
 * Subtract b from a using Decimal arithmetic.
 *
 * @param {number|string} a
 * @param {number|string} b
 * @returns {number}
 */
export function subtractDecimal(a, b) {
  return new Decimal(a || 0).minus(new Decimal(b || 0)).toNumber();
}

/**
 * Add two values using Decimal arithmetic.
 *
 * @param {number|string} a
 * @param {number|string} b
 * @returns {number}
 */
export function addDecimal(a, b) {
  return new Decimal(a || 0).plus(new Decimal(b || 0)).toNumber();
}

/**
 * Round a number to 3 decimal places (TND millimes) using ROUND_HALF_UP.
 *
 * @param {number|string} value
 * @returns {number}
 */
export function roundMoney(value) {
  return new Decimal(value || 0).toDecimalPlaces(3).toNumber();
}

/**
 * Calculate the net operating profit.
 * net = shopGrossShare - totalExpenses
 *
 * @param {number} shopGrossShare
 * @param {number} totalExpenses
 * @returns {number}
 */
export function calculateNetProfit(shopGrossShare, totalExpenses) {
  return new Decimal(shopGrossShare || 0)
    .minus(new Decimal(totalExpenses || 0))
    .toDecimalPlaces(3)
    .toNumber();
}

/**
 * Calculate outstanding barber commission balance.
 * outstanding = totalCommissionEarned - totalSettlementsPaid
 *
 * @param {number} totalCommissionEarned
 * @param {number} totalSettlementsPaid
 * @returns {number}
 */
export function calculateOutstandingCommission(totalCommissionEarned, totalSettlementsPaid) {
  return new Decimal(totalCommissionEarned || 0)
    .minus(new Decimal(totalSettlementsPaid || 0))
    .toDecimalPlaces(3)
    .toNumber();
}
