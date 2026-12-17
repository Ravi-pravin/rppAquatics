import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FormMessage from '../components/FormMessage.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { getApiErrorMessage } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { formatDate } from '../utils/formatDate.js';

export default function AccountPage() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [logoutError, setLogoutError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useDocumentTitle(`Account | ${APP_NAME}`);

  const handleLogout = async () => {
    setLogoutError('');
    setIsLoggingOut(true);

    try {
      await logout();
      navigate('/login', { replace: true, state: { notice: 'Logged out successfully.' } });
    } catch (error) {
      setLogoutError(getApiErrorMessage(error, 'Unable to log out. Please try again.'));
    } finally {
      setIsLoggingOut(false);
    }
  };

  if (!user) {
    return (
      <div className="container">
        <p role="status" aria-live="polite">
          Loading your account...
        </p>
      </div>
    );
  }

  return (
    <div className="container">
      <PageIntro
        eyebrow="Account"
        title="Your account"
        description="Your RPP Aquatics profile and session details."
      />

      <section className="card account-card" aria-labelledby="account-heading">
        <h2 id="account-heading">Profile</h2>
        <FormMessage message={logoutError} tone="error" />

        <dl className="account-details">
          <div>
            <dt>Name</dt>
            <dd>{user.name}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{user.email}</dd>
          </div>
          <div>
            <dt>Role</dt>
            <dd>{user.role}</dd>
          </div>
          <div>
            <dt>Member since</dt>
            <dd>{formatDate(user.createdAt)}</dd>
          </div>
        </dl>

        <div className="account-actions">
          <button
            className="button button-primary"
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
          >
            {isLoggingOut ? 'Logging out...' : 'Log out'}
          </button>
          <Link className="button button-secondary" to="/">
            Back to home
          </Link>
        </div>
      </section>
    </div>
  );
}
