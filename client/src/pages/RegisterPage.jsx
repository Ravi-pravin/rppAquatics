import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import FormMessage from '../components/FormMessage.jsx';
import GoogleSignInButton from '../components/GoogleSignInButton.jsx';
import PageIntro from '../components/PageIntro.jsx';
import Snackbar from '../components/Snackbar.jsx';
import { getApiErrorMessage, getFieldErrors } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { hasValidationErrors, validateRegister } from '../utils/validation.js';

export default function RegisterPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    requestRegistrationOtp,
    verifyRegistrationOtp,
    loginWithGoogle,
    isAuthenticated,
    isLoading,
  } = useAuth();

  const [step, setStep] = useState('details');
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [pendingEmail, setPendingEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [snackbar, setSnackbar] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useDocumentTitle(`Register | ${APP_NAME}`);

  const showSnackbar = useCallback((message, tone = 'success') => {
    setSnackbar({ id: Date.now(), message, tone });
  }, []);

  const dismissSnackbar = useCallback(() => {
    setSnackbar(null);
  }, []);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate('/account', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate]);

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;

    const timer = window.setInterval(() => {
      setResendSeconds((current) => (current > 1 ? current - 1 : 0));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [resendSeconds]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleOtpChange = (event) => {
    const digitsOnly = event.target.value.replace(/\D/g, '').slice(0, 6);
    setOtp(digitsOnly);
    setFieldErrors((current) => ({ ...current, otp: undefined }));
  };

  const handleRequestOtp = async (event) => {
    event.preventDefault();

    const nextErrors = validateRegister(values);
    setFieldErrors(nextErrors);
    setFormError('');

    if (hasValidationErrors(nextErrors)) {
      return;
    }

    setIsSubmitting(true);

    try {
      const result = await requestRegistrationOtp({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });

      setPendingEmail(result?.email || values.email.trim().toLowerCase());
      setOtp('');
      setResendSeconds(result?.resendCooldownSeconds ?? 60);
      setStep('otp');
      showSnackbar('Verification code sent to your email.', 'success');
    } catch (error) {
      const message = getApiErrorMessage(
        error,
        'Unable to send verification code. Please try again.'
      );
      setFormError(message);
      setFieldErrors(getFieldErrors(error));
      showSnackbar(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (event) => {
    event.preventDefault();
    setFormError('');

    if (!/^\d{6}$/.test(otp)) {
      setFieldErrors({ otp: 'Enter the 6-digit verification code sent to your email.' });
      return;
    }

    setIsSubmitting(true);

    try {
      const authenticatedUser = await verifyRegistrationOtp({
        email: pendingEmail,
        otp,
      });
      const destination =
        location.state?.from || (authenticatedUser?.role === 'admin' ? '/admin' : '/account');
      navigate(destination, { replace: true });
    } catch (error) {
      const message = getApiErrorMessage(error, 'Invalid or expired verification code.');
      setFormError(message);
      setFieldErrors(getFieldErrors(error));
      showSnackbar(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendSeconds > 0 || isSubmitting) return;
    setFormError('');
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const result = await requestRegistrationOtp({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });
      setOtp('');
      setResendSeconds(result?.resendCooldownSeconds ?? 60);
      showSnackbar('A new verification code has been sent to your email.', 'success');
    } catch (error) {
      const message = getApiErrorMessage(
        error,
        'Unable to resend verification code. Please try again.'
      );
      setFormError(message);
      showSnackbar(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignUp = async (credential) => {
    setFormError('');
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const authenticatedUser = await loginWithGoogle(credential);
      const destination =
        location.state?.from || (authenticatedUser?.role === 'admin' ? '/admin' : '/account');
      navigate(destination, { replace: true });
    } catch (error) {
      const message = getApiErrorMessage(error, 'Unable to continue with Google. Please try again.');
      setFormError(message);
      showSnackbar(message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container">
      <Snackbar
        key={snackbar?.id}
        message={snackbar?.message}
        tone={snackbar?.tone}
        onClose={dismissSnackbar}
      />

      <PageIntro
        eyebrow="Account"
        title="Create an account"
        description={
          step === 'otp'
            ? 'Verify your email address with the 6-digit code we just sent.'
            : 'Join RPP Aquatics to manage your profile and orders.'
        }
      />

      <section className="card auth-card" aria-labelledby="register-heading">
        {step === 'otp' ? (
          <>
            <h2 id="register-heading">Verify your email</h2>
            <p className="otp-instructions">
              Enter the 6-digit code sent to <strong>{pendingEmail}</strong>. It expires in 10
              minutes.
            </p>
            <FormMessage message={formError} tone="error" />

            <form className="auth-form" onSubmit={handleVerifyOtp} noValidate>
              <div className="form-field">
                <label htmlFor="register-otp">Verification code</label>
                <input
                  id="register-otp"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  className="otp-code-input"
                  placeholder="000000"
                  value={otp}
                  onChange={handleOtpChange}
                  aria-invalid={Boolean(fieldErrors.otp)}
                  aria-describedby={fieldErrors.otp ? 'register-otp-error' : undefined}
                  required
                />
                {fieldErrors.otp ? (
                  <p className="form-field-error" id="register-otp-error">
                    {fieldErrors.otp}
                  </p>
                ) : null}
              </div>

              <button
                className="button button-primary auth-submit"
                type="submit"
                disabled={isSubmitting || isLoading}
              >
                {isSubmitting ? 'Verifying...' : 'Verify & create account'}
              </button>

              <div className="otp-secondary-actions">
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendSeconds > 0 || isSubmitting}
                >
                  {resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'}
                </button>
                <button
                  className="button button-secondary"
                  type="button"
                  onClick={() => {
                    setStep('details');
                    setFormError('');
                    setFieldErrors({});
                  }}
                  disabled={isSubmitting}
                >
                  Change details
                </button>
              </div>
            </form>
          </>
        ) : (
          <>
            <h2 id="register-heading">Your details</h2>
            <FormMessage message={formError} tone="error" />

            <form className="auth-form" onSubmit={handleRequestOtp} noValidate>
              <FormField
                id="register-name"
                label="Name"
                name="name"
                value={values.name}
                onChange={handleChange}
                autoComplete="name"
                error={fieldErrors.name}
                required
              />
              <FormField
                id="register-email"
                label="Email"
                name="email"
                type="email"
                value={values.email}
                onChange={handleChange}
                autoComplete="email"
                error={fieldErrors.email}
                required
              />
              <FormField
                id="register-password"
                label="Password"
                name="password"
                type="password"
                value={values.password}
                onChange={handleChange}
                autoComplete="new-password"
                error={fieldErrors.password}
                minLength={8}
                required
              />
              <button
                className="button button-primary auth-submit"
                type="submit"
                disabled={isSubmitting || isLoading}
              >
                {isSubmitting ? 'Sending code...' : 'Send verification code'}
              </button>
            </form>

            <GoogleSignInButton
              mode="signup"
              onCredential={handleGoogleSignUp}
              onError={setFormError}
              disabled={isSubmitting || isLoading}
            />
          </>
        )}

        <p className="auth-switch">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </section>
    </div>
  );
}
