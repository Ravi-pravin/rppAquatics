import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../src/context/authContext.js';
import RegisterPage from '../src/pages/RegisterPage.jsx';

afterEach(() => cleanup());

const renderRegister = (authOverrides = {}) =>
  render(
    <MemoryRouter initialEntries={['/register']}>
      <AuthContext.Provider
        value={{
          user: null,
          isAuthenticated: false,
          isLoading: false,
          requestRegistrationOtp: vi.fn(),
          verifyRegistrationOtp: vi.fn(),
          loginWithGoogle: vi.fn(),
          ...authOverrides,
        }}
      >
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/account" element={<p>Account destination</p>} />
        </Routes>
      </AuthContext.Provider>
    </MemoryRouter>
  );

describe('RegisterPage Email OTP flow', () => {
  it('sends an OTP, transitions to the 6-digit verification step, verifies, and redirects to /account', async () => {
    const requestRegistrationOtp = vi.fn().mockResolvedValue({
      email: 'newcustomer@example.com',
      expiresInSeconds: 600,
      resendCooldownSeconds: 60,
    });
    const verifyRegistrationOtp = vi.fn().mockResolvedValue({
      id: 'user-99',
      name: 'New Customer',
      email: 'newcustomer@example.com',
      role: 'customer',
    });

    renderRegister({ requestRegistrationOtp, verifyRegistrationOtp });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'New Customer' } });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'newcustomer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass123!' } });

    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    await waitFor(() => {
      expect(requestRegistrationOtp).toHaveBeenCalledWith({
        name: 'New Customer',
        email: 'newcustomer@example.com',
        password: 'StrongPass123!',
      });
    });

    expect(await screen.findByText('Verify your email')).toBeTruthy();
    expect(screen.getByRole('status').textContent).toContain(
      'Verification code sent to your email.'
    );
    expect(screen.getByRole('button', { name: /Resend in 60s/ })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Verification code'), {
      target: { value: '12a34b56' },
    });
    expect(screen.getByLabelText('Verification code').value).toBe('123456');

    fireEvent.click(screen.getByRole('button', { name: 'Verify & create account' }));

    await waitFor(() => {
      expect(verifyRegistrationOtp).toHaveBeenCalledWith({
        email: 'newcustomer@example.com',
        otp: '123456',
      });
    });

    expect(await screen.findByText('Account destination')).toBeTruthy();
  });

  it('shows an error snackbar if OTP verification fails and lets user return to edit details', async () => {
    const requestRegistrationOtp = vi.fn().mockResolvedValue({
      email: 'typo@example.com',
      expiresInSeconds: 600,
      resendCooldownSeconds: 60,
    });
    const verifyRegistrationOtp = vi.fn().mockRejectedValue({
      response: { data: { message: 'Invalid verification code. Please try again.' } },
    });

    renderRegister({ requestRegistrationOtp, verifyRegistrationOtp });

    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Typo User' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'typo@example.com' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'StrongPass123!' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send verification code' }));

    await screen.findByText('Verify your email');
    fireEvent.change(screen.getByLabelText('Verification code'), { target: { value: '999999' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verify & create account' }));

    const alerts = await screen.findAllByRole('alert');
    expect(
      alerts.some((el) => el.textContent.includes('Invalid verification code. Please try again.'))
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Change details' }));
    expect(screen.getByRole('button', { name: 'Send verification code' })).toBeTruthy();
  });
});
