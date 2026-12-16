import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import FormMessage from '../components/FormMessage.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { getApiErrorMessage, getFieldErrors } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { hasValidationErrors, validateLogin } from '../utils/validation.js';

export default function LoginPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { login, isAuthenticated, isLoading } = useAuth();
  const [values, setValues] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const redirectTo = location.state?.from || '/account';
  const notice = location.state?.notice;

  useDocumentTitle(`Log in | ${APP_NAME}`);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate, redirectTo]);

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
      await login({ email: values.email.trim(), password: values.password });
      navigate(redirectTo, { replace: true });
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Unable to log in. Please try again.'));
      setFieldErrors(getFieldErrors(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container">
      <PageIntro
        eyebrow="Account"
        title="Log in"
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
            {isSubmitting ? 'Signing in...' : 'Log in'}
          </button>
        </form>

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
