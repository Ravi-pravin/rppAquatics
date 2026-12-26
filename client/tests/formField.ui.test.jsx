import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import FormField from '../src/components/FormField.jsx';

afterEach(() => cleanup());

describe('FormField password visibility toggle', () => {
  it('toggles password visibility between masked and plain text', () => {
    render(
      <FormField
        id="login-password"
        label="Password"
        name="password"
        type="password"
        value="Secret123!"
        onChange={() => {}}
      />
    );

    const input = screen.getByLabelText('Password');
    expect(input.getAttribute('type')).toBe('password');

    const showButton = screen.getByRole('button', { name: 'Show password' });
    expect(showButton.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(showButton);
    expect(input.getAttribute('type')).toBe('text');

    const hideButton = screen.getByRole('button', { name: 'Hide password' });
    expect(hideButton.getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(hideButton);
    expect(input.getAttribute('type')).toBe('password');
  });

  it('does not render a toggle button for non-password fields', () => {
    render(
      <FormField
        id="login-email"
        label="Email"
        name="email"
        type="email"
        value="user@example.com"
        onChange={() => {}}
      />
    );

    expect(screen.queryByRole('button')).toBeNull();
  });
});
