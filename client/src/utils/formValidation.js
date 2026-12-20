/**
 * Shared validation and input-sanitization helpers for storefront and account forms.
 * Keeps name (text-only), telephone (digits-only), and email rules consistent everywhere.
 */

const NAME_CHAR_DISALLOWED_RE = /[^a-zA-Z\u00C0-\u024F\u0D80-\u0DFF\u0B80-\u0BFF\s.'-]/g;
const NAME_FULL_RE = /^[a-zA-Z\u00C0-\u024F\u0D80-\u0DFF\u0B80-\u0BFF\s.'-]+$/;
const NAME_LETTER_RE = /[a-zA-Z\u00C0-\u024F\u0D80-\u0DFF\u0B80-\u0BFF]/g;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Strip numbers and disallowed punctuation from name inputs in real time.
 */
export const sanitizeNameInput = (value = '') =>
  String(value).replace(NAME_CHAR_DISALLOWED_RE, '');

/**
 * Strip all non-digit characters so telephone fields accept numbers only.
 */
export const sanitizePhoneInput = (value = '') =>
  String(value).replace(/\D/g, '').slice(0, 15);

/**
 * Validate a personal name field (text-only, minimum 2 letters).
 */
export const validateName = (value, label = 'Full Name') => {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return `${label} is required.`;
  }
  if (/\d/.test(trimmed)) {
    return `${label} can only contain letters (numbers are not allowed).`;
  }
  if (!NAME_FULL_RE.test(trimmed)) {
    return `${label} can only contain text letters and spaces.`;
  }
  const letters = trimmed.match(NAME_LETTER_RE) || [];
  if (letters.length < 2) {
    return `Please enter a valid ${label.toLowerCase()} (at least 2 letters).`;
  }
  return '';
};

/**
 * Validate an email address field.
 */
export const validateEmail = (value, { required = true, label = 'Email address' } = {}) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return required ? `${label} is required.` : '';
  }
  if (!EMAIL_RE.test(trimmed)) {
    return 'Please enter a valid email address (e.g. name@example.com).';
  }
  return '';
};

/**
 * Validate a telephone number field (numbers only, 9 to 15 digits).
 */
export const validatePhone = (value, { required = true, label = 'Telephone number' } = {}) => {
  const trimmed = String(value || '').trim();
  if (!trimmed) {
    return required ? `${label} is required.` : '';
  }
  if (!/^\d+$/.test(trimmed)) {
    return `${label} must contain only numbers (0-9).`;
  }
  if (trimmed.length < 9 || trimmed.length > 15) {
    return `${label} must be 9 to 15 digits (e.g. 0771234567).`;
  }
  return '';
};
