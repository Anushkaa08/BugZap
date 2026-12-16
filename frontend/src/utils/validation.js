/** react-hook-form rules shared by every password field (mirrors the backend policy). */
export const PASSWORD_RULES = {
  required: 'Password is required',
  minLength: { value: 8, message: 'Use at least 8 characters' },
  validate: {
    letter: (v) => /[A-Za-z]/.test(v) || 'Include at least one letter',
    number: (v) => /\d/.test(v) || 'Include at least one number',
  },
}

export const EMAIL_PATTERN = { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' }
