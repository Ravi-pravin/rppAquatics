const RAZORPAY_CHECKOUT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let checkoutScriptPromise = null;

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

const loadCheckoutScript = () => {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout is available only in a browser.'));
  }
  if (window.Razorpay) return Promise.resolve();
  if (checkoutScriptPromise) return checkoutScriptPromise;

  checkoutScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_URL;
    script.async = true;
    script.dataset.razorpayCheckout = 'true';
    script.onload = () => {
      if (window.Razorpay) resolve();
      else reject(new Error('Razorpay Checkout did not initialize.'));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('Unable to load Razorpay Checkout.'));
    };
    document.head.appendChild(script);
  }).catch((error) => {
    checkoutScriptPromise = null;
    throw error;
  });

  return checkoutScriptPromise;
};

export const openRazorpayCheckout = async ({ payment, prefill, onFailure }) => {
  await loadCheckoutScript();

  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      const checkout = new window.Razorpay({
        key: payment.keyId,
        order_id: payment.orderId,
        amount: payment.amount,
        currency: payment.currency,
        name: payment.name,
        description: payment.description,
        prefill,
        theme: { color: '#087f8c' },
        handler: (response) => settle({ type: 'success', response }),
        modal: { ondismiss: () => settle({ type: 'dismissed' }) },
      });
      checkout.on('payment.failed', (response) => {
        onFailure?.();
        settle({ type: 'failed', response });
      });
      checkout.open();
    } catch (error) {
      reject(error);
    }
  });
};
