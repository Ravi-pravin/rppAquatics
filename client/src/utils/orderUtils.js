export const formatMinorCurrency = (minorUnits) => {
  if (!Number.isSafeInteger(minorUnits) || minorUnits < 0) return '';
  const amount = BigInt(minorUnits);
  const rupees = amount / 100n;
  const paise = String(amount % 100n).padStart(2, '0');
  return `₹${new Intl.NumberFormat('en-IN').format(rupees)}.${paise}`;
};

export const getNextFulfillmentStatus = (status) => {
  const nextStatus = {
    awaiting_payment: 'processing',
    processing: 'shipped',
    shipped: 'delivered',
  };
  return nextStatus[status] || null;
};
