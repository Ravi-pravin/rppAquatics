import { useState } from 'react';

export default function FormField({
  id,
  label,
  type = 'text',
  name,
  value,
  onChange,
  autoComplete,
  error,
  required = false,
  minLength,
  maxLength,
  placeholder,
  pattern,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const isPassword = type === 'password';
  const inputType = isPassword && showPassword ? 'text' : type;
  const errorId = error ? `${id}-error` : undefined;

  const inputElement = (
    <input
      id={id}
      name={name}
      type={inputType}
      className={isPassword ? 'form-password-input' : undefined}
      value={value}
      onChange={onChange}
      autoComplete={autoComplete}
      required={required}
      minLength={minLength}
      maxLength={maxLength}
      placeholder={placeholder}
      pattern={pattern}
      aria-invalid={Boolean(error)}
      aria-describedby={errorId}
    />
  );

  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      {isPassword ? (
        <div className="form-password-wrap">
          {inputElement}
          <button
            type="button"
            className="form-password-toggle"
            onClick={() => setShowPassword((visible) => !visible)}
            aria-label={showPassword ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={showPassword}
          >
            {showPassword ? (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
                <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
                <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
                <path d="m2 2 20 20" />
              </svg>
            ) : (
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
            <span>{showPassword ? 'Hide' : 'Show'}</span>
          </button>
        </div>
      ) : (
        inputElement
      )}
      {error ? (
        <p className="form-field-error" id={errorId}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
