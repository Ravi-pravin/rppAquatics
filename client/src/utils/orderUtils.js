export const ORDER_STATUSES = Object.freeze([
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);

export const formatMinorCurrency = (minorUnits) => {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) return '';
  const amount = BigInt(minorUnits);
  const rupees = amount / 100n;
  const paise = String(amount % 100n).padStart(2, '0');
  return `₹${new Intl.NumberFormat('en-IN').format(rupees)}.${paise}`;
};

export const formatOrderStatus = (status) => {
  if (!status) return '';
  const normalized = String(status).replaceAll('_', ' ');
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
};

export const getNextOrderStatus = (status) => {
  const nextStatus = {
    pending: 'confirmed',
    confirmed: 'processing',
    processing: 'shipped',
    shipped: 'delivered',
  };
  return nextStatus[status] || null;
};

export const canCancelOrder = (status) =>
  ['pending', 'confirmed', 'processing', 'shipped'].includes(status);

export const createIdempotencyKey = () => {
  const browserCrypto = globalThis.crypto;
  if (typeof browserCrypto?.randomUUID === 'function') {
    return browserCrypto.randomUUID();
  }
  if (typeof browserCrypto?.getRandomValues === 'function') {
    const bytes = browserCrypto.getRandomValues(new Uint8Array(16));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  throw new Error('Secure checkout requires a browser with cryptographic randomness.');
};
