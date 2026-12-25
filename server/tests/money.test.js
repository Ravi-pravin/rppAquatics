import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidMoney,
  minorUnitsToNumber,
  parseMoneyDecimalTokenToMinorUnits,
  parseMoneyToMinorUnits,
  toMinorUnits,
} from '../src/utils/money.js';

describe('INR money conversion', () => {
  it('converts valid INR values to exact paise', () => {
    const cases = [
      [0, 0],
      [1, 100],
      [1.01, 101],
      [1.99, 199],
      [10.5, 1050],
      [123456789.99, 12345678999],
    ];

    for (const [amount, expectedMinorUnits] of cases) {
      assert.equal(parseMoneyToMinorUnits(amount), expectedMinorUnits);
      assert.equal(toMinorUnits(amount), expectedMinorUnits);
      assert.equal(minorUnitsToNumber(expectedMinorUnits), amount);
    }
  });

  it('validates raw decimal tokens before JavaScript number conversion', () => {
    for (const [token, expectedMinorUnits] of [
      ['1', 100],
      ['1.00', 100],
      ['1.01', 101],
      ['1e0', 100],
    ]) {
      assert.equal(parseMoneyDecimalTokenToMinorUnits(token), expectedMinorUnits);
    }

    for (const token of ['1.00000000000000001', '1e-400', '1.005', '-0', '1e400']) {
      assert.equal(parseMoneyDecimalTokenToMinorUnits(token), null);
    }
  });

  it('rejects fractional paise, negative values, non-finite values, and unsafe amounts', () => {
    for (const amount of [1.005, -0.01, -0, Number.NaN, Number.POSITIVE_INFINITY, 1e15]) {
      assert.equal(isValidMoney(amount), false);
      assert.equal(parseMoneyToMinorUnits(amount), null);
      assert.throws(() => toMinorUnits(amount), RangeError);
    }

    assert.equal(isValidMoney(0), true);
  });

  it('rejects invalid minor-unit values and amounts that cannot safely round-trip', () => {
    assert.throws(() => minorUnitsToNumber(-1), RangeError);
    assert.throws(() => minorUnitsToNumber(Number.MAX_SAFE_INTEGER + 1), RangeError);
    assert.equal(parseMoneyToMinorUnits(99999999999.99), 9999999999999);
  });
});
