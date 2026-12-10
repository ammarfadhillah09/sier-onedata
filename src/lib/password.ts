export const PASSWORD_MIN_LENGTH = 10;

export interface PasswordStrengthResult {
  minLen: boolean;
  hasUpper: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  complex: boolean;
  valid: boolean;
  score: number;
}

/**
 * Evaluates password strength against the SIER-OneData password policy.
 * Never trims the password so spaces remain consistent with login verification.
 */
export function evaluatePasswordStrength(
  password: string
): PasswordStrengthResult {
  const minLen = password.length >= PASSWORD_MIN_LENGTH;
  const hasUpper = /[A-Z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);
  const complex = hasUpper && hasNumber && hasSymbol;

  return {
    minLen,
    hasUpper,
    hasNumber,
    hasSymbol,
    complex,
    valid: minLen && complex,
    score:
      (minLen ? 1 : 0) +
      (hasUpper ? 1 : 0) +
      (hasNumber ? 1 : 0) +
      (hasSymbol ? 1 : 0),
  };
}

/**
 * Returns an Indonesian error message if the password violates policy, or null if valid.
 */
export function validatePasswordPolicy(password: string): string | null {
  if (!password) {
    return "Kata sandi wajib diisi.";
  }

  const strength = evaluatePasswordStrength(password);
  if (!strength.minLen) {
    return `Kata sandi minimal ${PASSWORD_MIN_LENGTH} karakter.`;
  }
  if (!strength.complex) {
    return "Kata sandi harus mengandung kombinasi huruf besar, angka, dan simbol.";
  }

  return null;
}
