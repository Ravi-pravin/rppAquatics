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
import { hasValidationErrors, validateRegister } from '../utils/validation.js';

export default function RegisterPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { register, loginWithGoogle, isAuthenticated, isLoading } = useAuth();
  const [values, setValues] = useState({ name: '', email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useDocumentTitle(`Register | ${APP_NAME}`);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      navigate('/account', { replace: true });
    }
  }, [isAuthenticated, isLoading, navigate]);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    const nextErrors = validateRegister(values);
    setFieldErrors(nextErrors);
    setFormError('');

    if (hasValidationErrors(nextErrors)) {
      return;
    }

    setIsSubmitting(true);

    try {
      await register({
        name: values.name.trim(),
        email: values.email.trim(),
        password: values.password,
      });

      navigate('/login', {
        replace: true,
        state: {
          from: location.state?.from,
          notice: 'Account created successfully. Please log in.',
        },
      });
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Unable to create your account. Please try again.'));
      setFieldErrors(getFieldErrors(error));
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
      setFormError(getApiErrorMessage(error, 'Unable to continue with Google. Please try again.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container">
      <PageIntro
        eyebrow="Account"
        title="Create an account"
        description="Join RPP Aquatics to manage your account."
      />

      <section className="card auth-card" aria-labelledby="register-heading">
        <h2 id="register-heading">Your details</h2>
        <FormMessage message={formError} tone="error" />

        <form className="auth-form" onSubmit={handleSubmit} noValidate>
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
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </button>
        </form>

        <GoogleSignInButton
          mode="signup"
          onCredential={handleGoogleSignUp}
          onError={setFormError}
          disabled={isSubmitting || isLoading}
        />

        <p className="auth-switch">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </section>
    </div>
  );
}
