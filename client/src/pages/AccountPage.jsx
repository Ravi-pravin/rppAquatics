import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import FormMessage from '../components/FormMessage.jsx';
import PageIntro from '../components/PageIntro.jsx';
import { getApiErrorMessage, getFieldErrors } from '../api/errors.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { APP_NAME } from '../utils/constants.js';
import { formatDate } from '../utils/formatDate.js';

const buildProfileForm = (user) => ({
  name: user?.name || '',
  email: user?.email || '',
  phone: user?.phone || '',
  alternateContact: user?.alternateContact || '',
  addressLine1: user?.address?.addressLine1 || '',
  addressLine2: user?.address?.addressLine2 || '',
  city: user?.address?.city || '',
  state: user?.address?.state || '',
  postalCode: user?.address?.postalCode || '',
  countryCode: user?.address?.countryCode || 'IN',
});

function AccountProfileCard({ user, updateProfile, onLogout, isLoggingOut, logoutError }) {
  const [formValues, setFormValues] = useState(() => buildProfileForm(user));
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveMessage, setSaveMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setFormValues((current) => ({ ...current, [name]: value }));
    setSaveMessage('');
    setSaveError('');
    setFieldErrors((current) => {
      if (!current[name] && !current[`address.${name}`]) {
        return current;
      }

      const next = { ...current };
      delete next[name];
      delete next[`address.${name}`];
      return next;
    });
  };

  const handleSaveProfile = async (event) => {
    event.preventDefault();
    setSaveMessage('');
    setSaveError('');
    setFieldErrors({});
    setIsSaving(true);

    try {
      const payload = {
        name: formValues.name.trim(),
        email: formValues.email.trim(),
        phone: formValues.phone.trim(),
        alternateContact: formValues.alternateContact.trim(),
        address: {
          addressLine1: formValues.addressLine1.trim(),
          addressLine2: formValues.addressLine2.trim(),
          city: formValues.city.trim(),
          state: formValues.state.trim(),
          postalCode: formValues.postalCode.trim(),
          countryCode: (formValues.countryCode.trim() || 'IN').toUpperCase(),
        },
      };

      const updatedUser = await updateProfile(payload);
      if (updatedUser) {
        setFormValues(buildProfileForm(updatedUser));
      }
      setSaveMessage('Profile updated successfully.');
    } catch (error) {
      setFieldErrors(getFieldErrors(error));
      setSaveError(getApiErrorMessage(error, 'Unable to update your profile. Please try again.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="card account-card" aria-labelledby="account-heading">
      <div className="account-header-row">
        <div>
          <h2 id="account-heading">Profile</h2>
          <p className="account-meta">Member since {formatDate(user.createdAt)}</p>
        </div>
        {user.role === 'admin' ? (
          <span className="account-role-pill">Admin</span>
        ) : null}
      </div>

      <FormMessage message={saveMessage} tone="success" />
      <FormMessage message={saveError} tone="error" />
      <FormMessage message={logoutError} tone="error" />

      <form className="account-form" onSubmit={handleSaveProfile}>
        <fieldset className="account-form-section">
          <legend className="account-section-title">Contact information</legend>
          <div className="account-form-grid">
            <FormField
              id="profile-name"
              label="Full name"
              name="name"
              value={formValues.name}
              onChange={handleFieldChange}
              autoComplete="name"
              required
              minLength={2}
              maxLength={80}
              error={fieldErrors.name}
            />
            <FormField
              id="profile-email"
              label="Email"
              type="email"
              name="email"
              value={formValues.email}
              onChange={handleFieldChange}
              autoComplete="email"
              required
              maxLength={254}
              error={fieldErrors.email}
            />
            <FormField
              id="profile-phone"
              label="Phone number"
              type="tel"
              name="phone"
              value={formValues.phone}
              onChange={handleFieldChange}
              autoComplete="tel"
              maxLength={30}
              placeholder="e.g. +91 98765 43210"
              error={fieldErrors.phone}
            />
            <FormField
              id="profile-alternate-contact"
              label="Alternate contact / WhatsApp"
              name="alternateContact"
              value={formValues.alternateContact}
              onChange={handleFieldChange}
              maxLength={120}
              placeholder="WhatsApp number or secondary contact"
              error={fieldErrors.alternateContact}
            />
          </div>
        </fieldset>

        <fieldset className="account-form-section">
          <legend className="account-section-title">Delivery address</legend>
          <div className="account-form-grid">
            <div className="account-field-wide">
              <FormField
                id="profile-address-line1"
                label="Address line 1"
                name="addressLine1"
                value={formValues.addressLine1}
                onChange={handleFieldChange}
                autoComplete="address-line1"
                maxLength={200}
                placeholder="House/Flat no., street, locality"
                error={fieldErrors['address.addressLine1']}
              />
            </div>
            <div className="account-field-wide">
              <FormField
                id="profile-address-line2"
                label="Address line 2 (optional)"
                name="addressLine2"
                value={formValues.addressLine2}
                onChange={handleFieldChange}
                autoComplete="address-line2"
                maxLength={200}
                placeholder="Apartment, landmark, floor"
                error={fieldErrors['address.addressLine2']}
              />
            </div>
            <FormField
              id="profile-city"
              label="City"
              name="city"
              value={formValues.city}
              onChange={handleFieldChange}
              autoComplete="address-level2"
              maxLength={100}
              error={fieldErrors['address.city']}
            />
            <FormField
              id="profile-state"
              label="State"
              name="state"
              value={formValues.state}
              onChange={handleFieldChange}
              autoComplete="address-level1"
              maxLength={100}
              error={fieldErrors['address.state']}
            />
            <FormField
              id="profile-postal-code"
              label="Postal code"
              name="postalCode"
              value={formValues.postalCode}
              onChange={handleFieldChange}
              autoComplete="postal-code"
              maxLength={20}
              error={fieldErrors['address.postalCode']}
            />
            <FormField
              id="profile-country-code"
              label="Country code"
              name="countryCode"
              value={formValues.countryCode}
              onChange={handleFieldChange}
              autoComplete="country"
              maxLength={2}
              pattern="[A-Za-z]{2}"
              placeholder="IN"
              error={fieldErrors['address.countryCode']}
            />
          </div>
        </fieldset>

        <div className="account-actions">
          <button className="button button-primary" type="submit" disabled={isSaving}>
            {isSaving ? 'Saving...' : 'Save profile'}
          </button>
        </div>
      </form>

      <div className="account-footer-actions">
        <button
          className="button button-secondary"
          type="button"
          onClick={onLogout}
          disabled={isLoggingOut}
        >
          {isLoggingOut ? 'Logging out...' : 'Log out'}
        </button>
        <Link className="button button-secondary" to="/">
          Back to home
        </Link>
      </div>
    </section>
  );
}

export default function AccountPage() {
  const navigate = useNavigate();
  const { user, updateProfile, logout } = useAuth();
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
        description="Manage your contact details and delivery address for faster checkout."
      />

      <AccountProfileCard
        key={user.id}
        user={user}
        updateProfile={updateProfile}
        onLogout={handleLogout}
        isLoggingOut={isLoggingOut}
        logoutError={logoutError}
      />
    </div>
  );
}
