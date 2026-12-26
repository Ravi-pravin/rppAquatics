import { useCallback, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import FormField from '../components/FormField.jsx';
import PageIntro from '../components/PageIntro.jsx';
import ProfileAvatar from '../components/ProfileAvatar.jsx';
import Snackbar from '../components/Snackbar.jsx';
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

function ProfileValue({ value }) {
  if (!value) {
    return <span className="account-value-empty">Not set</span>;
  }

  return value;
}

function AccountProfileCard({ user, updateProfile, onLogout, isLoggingOut, onNotify }) {
  const [isEditing, setIsEditing] = useState(false);
  const [formValues, setFormValues] = useState(() => buildProfileForm(user));
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSaving, setIsSaving] = useState(false);

  const handleStartEdit = () => {
    setFormValues(buildProfileForm(user));
    setFieldErrors({});
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setFormValues(buildProfileForm(user));
    setFieldErrors({});
    setIsEditing(false);
  };

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setFormValues((current) => ({ ...current, [name]: value }));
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
      setFormValues(buildProfileForm(updatedUser || user));
      setIsEditing(false);
      onNotify('Profile updated successfully.', 'success');
    } catch (error) {
      setFieldErrors(getFieldErrors(error));
      onNotify(
        getApiErrorMessage(error, 'Unable to update your profile. Please try again.'),
        'error'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <section className="card account-card" aria-labelledby="account-heading">
      <div className="account-header-row">
        <div className="account-header-identity">
          <ProfileAvatar avatarUrl={user.avatarUrl} name={user.name} size="lg" />
          <div>
            <h2 id="account-heading">Profile</h2>
            <p className="account-meta">Member since {formatDate(user.createdAt)}</p>
          </div>
        </div>
        {user.role === 'admin' ? (
          <span className="account-role-pill">Admin</span>
        ) : null}
      </div>

      {isEditing ? (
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
            <button
              className="button button-secondary"
              type="button"
              onClick={handleCancelEdit}
              disabled={isSaving}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div className="account-view">
          <div className="account-view-section">
            <h3 className="account-section-title">Contact information</h3>
            <dl className="account-details">
              <div>
                <dt>Full name</dt>
                <dd><ProfileValue value={user.name} /></dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd><ProfileValue value={user.email} /></dd>
              </div>
              <div>
                <dt>Phone number</dt>
                <dd><ProfileValue value={user.phone} /></dd>
              </div>
              <div>
                <dt>Alternate contact / WhatsApp</dt>
                <dd><ProfileValue value={user.alternateContact} /></dd>
              </div>
            </dl>
          </div>

          <div className="account-view-section">
            <h3 className="account-section-title">Delivery address</h3>
            <dl className="account-details">
              <div className="account-field-wide">
                <dt>Address line 1</dt>
                <dd><ProfileValue value={user.address?.addressLine1} /></dd>
              </div>
              {user.address?.addressLine2 ? (
                <div className="account-field-wide">
                  <dt>Address line 2</dt>
                  <dd>{user.address.addressLine2}</dd>
                </div>
              ) : null}
              <div>
                <dt>City</dt>
                <dd><ProfileValue value={user.address?.city} /></dd>
              </div>
              <div>
                <dt>State</dt>
                <dd><ProfileValue value={user.address?.state} /></dd>
              </div>
              <div>
                <dt>Postal code</dt>
                <dd><ProfileValue value={user.address?.postalCode} /></dd>
              </div>
              <div>
                <dt>Country code</dt>
                <dd><ProfileValue value={user.address?.countryCode || 'IN'} /></dd>
              </div>
            </dl>
          </div>

          <div className="account-actions">
            <button
              className="button button-primary"
              type="button"
              onClick={handleStartEdit}
            >
              Edit profile
            </button>
          </div>
        </div>
      )}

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
  const [snackbar, setSnackbar] = useState(null);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  useDocumentTitle(`Account | ${APP_NAME}`);

  const showSnackbar = useCallback((message, tone = 'success') => {
    setSnackbar({ id: Date.now(), message, tone });
  }, []);

  const dismissSnackbar = useCallback(() => {
    setSnackbar(null);
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);

    try {
      await logout();
      navigate('/login', { replace: true, state: { notice: 'Logged out successfully.' } });
    } catch (error) {
      showSnackbar(getApiErrorMessage(error, 'Unable to log out. Please try again.'), 'error');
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
      <Snackbar
        key={snackbar?.id}
        message={snackbar?.message}
        tone={snackbar?.tone}
        onClose={dismissSnackbar}
      />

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
        onNotify={showSnackbar}
      />
    </div>
  );
}
