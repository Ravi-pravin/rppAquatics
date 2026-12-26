import { useEffect, useRef } from 'react';

const GOOGLE_GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let googleScriptPromise = null;

const loadGoogleIdentityScript = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is not available'));
  }

  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google);
  }

  if (googleScriptPromise) {
    return googleScriptPromise;
  }

  googleScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GOOGLE_GSI_SCRIPT_SRC}"]`);

    const handleLoad = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google);
      } else {
        googleScriptPromise = null;
        reject(new Error('Google Sign-In failed to initialize.'));
      }
    };

    const handleError = () => {
      googleScriptPromise = null;
      reject(new Error('Unable to load Google Sign-In. Please try again.'));
    };

    if (existing) {
      existing.addEventListener('load', handleLoad, { once: true });
      existing.addEventListener('error', handleError, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = GOOGLE_GSI_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = handleLoad;
    script.onerror = handleError;
    document.head.appendChild(script);
  });

  return googleScriptPromise;
};

export default function GoogleSignInButton({
  mode = 'signin',
  onCredential,
  onError,
  disabled = false,
}) {
  const clientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const containerRef = useRef(null);
  const credentialHandlerRef = useRef(onCredential);
  const errorHandlerRef = useRef(onError);

  useEffect(() => {
    credentialHandlerRef.current = onCredential;
    errorHandlerRef.current = onError;
  }, [onCredential, onError]);

  useEffect(() => {
    if (!clientId || !containerRef.current) {
      return undefined;
    }

    let cancelled = false;

    loadGoogleIdentityScript()
      .then((google) => {
        if (cancelled || !containerRef.current) return;

        google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response?.credential) {
              credentialHandlerRef.current?.(response.credential);
            } else {
              errorHandlerRef.current?.('Google did not return a sign-in token. Please try again.');
            }
          },
        });

        containerRef.current.innerHTML = '';
        google.accounts.id.renderButton(containerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: mode === 'signup' ? 'signup_with' : 'signin_with',
          width: 320,
        });
      })
      .catch((error) => {
        if (!cancelled) {
          errorHandlerRef.current?.(error?.message || 'Unable to load Google Sign-In.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, mode]);

  if (!clientId) {
    return null;
  }

  return (
    <div className={disabled ? 'google-auth-section is-disabled' : 'google-auth-section'}>
      <div className="auth-divider" role="separator">
        <span>or</span>
      </div>
      <div className="google-signin-slot" ref={containerRef} />
    </div>
  );
}
