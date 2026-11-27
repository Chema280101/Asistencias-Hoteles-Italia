export const PASSWORD_MIN_LENGTH = 8;

export interface PasswordValidationResult {
  hasMinLength: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
  isValid: boolean;
  errorMessage?: string;
}

/**
 * Evaluates password strength against the organization's standard policy:
 * minimum 8 characters, at least one digit, and at least one special symbol.
 */
export function validatePasswordStrength(password: string): PasswordValidationResult {
  const hasMinLength = password.length >= PASSWORD_MIN_LENGTH;
  const hasNumber = /\d/.test(password);
  const hasSpecial = /[!@#$%^&*(),.?":{}|<>_\-+=[\]\\/;']/.test(password);
  const isValid = hasMinLength && hasNumber && hasSpecial;

  let errorMessage: string | undefined;
  if (!hasMinLength) {
    errorMessage = `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  } else if (!hasNumber) {
    errorMessage = "La contraseña debe incluir al menos un número (0-9).";
  } else if (!hasSpecial) {
    errorMessage = "La contraseña debe incluir al menos un símbolo (@#$%!).";
  }

  return {
    hasMinLength,
    hasNumber,
    hasSpecial,
    isValid,
    errorMessage,
  };
}

/**
 * Generates a secure initial/temporary password compliant with validatePasswordStrength
 * using the standard Presenxa format `PrxAB-1234` (10 chars, upper+lower, 4 digits, `-`).
 * Works in both Node.js and browser environments via Web Crypto API.
 */
export function generateSecureInitialPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const randomUint32 = (max: number): number => {
    if (typeof globalThis !== "undefined" && globalThis.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      globalThis.crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  };

  const c1 = chars[randomUint32(chars.length)];
  const c2 = chars[randomUint32(chars.length)];
  const digits = 1000 + randomUint32(9000);
  return `Prx${c1}${c2}-${digits}`;
}
