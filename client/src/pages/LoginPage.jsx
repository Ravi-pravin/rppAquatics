import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import FormMessage from '../components/FormMessage.jsx';
import GoogleSignInButton from '../components/GoogleSignInButton.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { getApiErrorMessage, getFieldErrors } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { hasValidationErrors, validateLogin } from '../utils/validation.js';

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, loginWithGoogle, isAuthenticated, isLoading, user } = useAuth();
  const [values, setValues] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const requestedRedirect = location.state?.from;
  const notice = location.state?.notice;

  useDocumentTitle(`Sign in | ${APP_NAME}`);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      const destination = requestedRedirect || (user?.role === 'admin' ? '/admin' : '/account');
      navigate(destination, { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, requestedRedirect, user]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const nextErrors = validateLogin(values);
    setFieldErrors(nextErrors);
    setFormError('');

    if (hasValidationErrors(nextErrors)) {
      return;
    }

    setIsSubmitting(true);

    try {
      const authenticatedUser = await login({
        email: values.email.trim(),
        password: values.password,
      });
      const destination =
        requestedRedirect || (authenticatedUser?.role === 'admin' ? '/admin' : '/account');
      navigate(destination, { replace: true });
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Unable to log in. Please try again.'));
      setFieldErrors(getFieldErrors(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleSignIn = async (credential) => {
    setFormError('');
    setFieldErrors({});
    setIsSubmitting(true);

    try {
      const authenticatedUser = await loginWithGoogle(credential);
      const destination =
        requestedRedirect || (authenticatedUser?.role === 'admin' ? '/admin' : '/account');
      navigate(destination, { replace: true });
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Unable to sign in with Google. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container">
      <PageIntro
        eyebrow="Account"
        title="Sign in"
        description="Sign in to your RPP Aquatics account."
      />

      <section className="card auth-card" aria-labelledby="login-heading">
        <h2 id="login-heading">Welcome back</h2>
        <FormMessage message={notice} />
        <FormMessage message={formError} tone="error" />

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
          <FormField
            id="login-email"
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
            id="login-password"
            label="Password"
            name="password"
            type="password"
            value={values.password}
            onChange={handleChange}
            autoComplete="current-password"
            error={fieldErrors.password}
            required
          />
          <button
            className="button button-primary auth-submit"
            type="submit"
            disabled={isSubmitting || isLoading}
          >
            {isSubmitting ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <GoogleSignInButton
          mode="signin"
          onCredential={handleGoogleSignIn}
          onError={setFormError}
          disabled={isSubmitting || isLoading}
        />

        <p className="auth-switch">
          New here?{' '}
          <Link to="/register" state={{ from: location.state?.from }}>
            Create an account
          </Link>
        </p>
      </section>
    </div>
  );
}
