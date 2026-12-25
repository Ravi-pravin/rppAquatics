const MAX_MINOR_UNITS = BigInt(Number.MAX_SAFE_INTEGER);
const DECIMAL_NUMBER_PATTERN = /^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i;

export const isMinorUnits = (value) =>
  Number.isSafeInteger(value) && value >= 0;

export const parseMoneyDecimalTokenToMinorUnits = (token) => {
  if (typeof token !== 'string') {
    return null;
  }

  const match = DECIMAL_NUMBER_PATTERN.exec(token);
  if (!match || match[1] === '-') {
    return null;
  }

  const fractionalDigits = match[3] || '';
  const exponent = Number.parseInt(match[4] || '0', 10);
  if (!Number.isSafeInteger(exponent)) {
    return null;
  }

  let digits = `${match[2]}${fractionalDigits}`.replace(/^0+(?=\d)/, '');
  let decimalPlaces = fractionalDigits.length - exponent;

  while (decimalPlaces > 0 && digits.endsWith('0')) {
    digits = digits.slice(0, -1);
    decimalPlaces -= 1;
  }

  if (decimalPlaces > 2) {
    return null;
  }

  const power = 2 - decimalPlaces;
  if (digits.length + power > 16) {
    return null;
  }

  const minorUnits = BigInt(digits) * 10n ** BigInt(power);
  if (minorUnits > MAX_MINOR_UNITS) {
    return null;
  }

  return Number(minorUnits);
};

export const parseMoneyToMinorUnits = (amount) => {
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    Object.is(amount, -0)
  ) {
    return null;
  }
  return parseMoneyDecimalTokenToMinorUnits(amount.toString());
};

export const isValidMoney = (amount) => parseMoneyToMinorUnits(amount) !== null;

export const toMinorUnits = (amount) => {
  const minorUnits = parseMoneyToMinorUnits(amount);
  if (minorUnits === null) {
    throw new RangeError('Amount must be nonnegative INR with at most two decimal places');
  }
  return minorUnits;
};

export const minorUnitsToNumber = (minorUnits) => {
  if (!isMinorUnits(minorUnits)) {
    throw new RangeError('Minor-unit amount must be a nonnegative safe integer');
  }

  const amountString = `${Math.floor(minorUnits / 100)}.${String(minorUnits % 100).padStart(2, '0')}`;
  const amount = Number(amountString);
  if (parseMoneyToMinorUnits(amount) !== minorUnits) {
    throw new RangeError('Amount cannot be represented safely as an INR number');
  }
  return amount;
};
