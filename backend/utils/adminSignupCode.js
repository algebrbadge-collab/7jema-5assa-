import { timingSafeEqual } from 'crypto';

// The secret code lives ONLY in the SUPER_ADMIN_SIGNUP_CODE env var (never in
// the public repo). Without it (or if it is shorter than 8 chars) admin signup
// via an email suffix is disabled entirely.
const MIN_CODE_LENGTH = 8;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

function safeCodeEquals(a, b) {
  const left = Buffer.from(String(a || ''), 'utf8');
  const right = Buffer.from(String(b || ''), 'utf8');
  if (left.length === 0 || left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

/**
 * Parses a registration/login email that may include the secret Super Admin
 * signup code appended after the email (e.g. `me@domain.com<CODE>`,
 * `me@domain.com+<CODE>`, `me@domain.com#<CODE>`, `me@domain.com <CODE>`,
 * or `me+<CODE>@domain.com`).
 */
export function parseRegistrationEmail(rawEmail) {
  const input = String(rawEmail || '').trim().toLowerCase();
  const configured = String(process.env.SUPER_ADMIN_SIGNUP_CODE || '').trim();
  const secretCode = configured.length >= MIN_CODE_LENGTH ? configured : '';

  if (!input) {
    return { cleanEmail: '', isValidEmail: false, isAdminCode: false };
  }

  // Standard email without code
  if (EMAIL_RE.test(input)) {
    // Check plus-addressing form: local+<code>@domain.tld
    const atIdx = input.indexOf('@');
    const local = input.slice(0, atIdx);
    const domain = input.slice(atIdx + 1);
    const plusSuffix = `+${secretCode.toLowerCase()}`;
    if (secretCode && local.endsWith(plusSuffix) && local.length > plusSuffix.length) {
      const stripped = `${local.slice(0, -plusSuffix.length)}@${domain}`;
      if (EMAIL_RE.test(stripped)) {
        return { cleanEmail: stripped, isValidEmail: true, isAdminCode: true };
      }
    }
    return { cleanEmail: input, isValidEmail: true, isAdminCode: false };
  }

  // Suffix form: email@domain.tld[optional separator]<code>
  if (secretCode && input.endsWith(secretCode.toLowerCase())) {
    const beforeCode = input.slice(0, -secretCode.length);
    const candidate = beforeCode.replace(/[\s+:#/\-]+$/, '');
    if (EMAIL_RE.test(candidate) && safeCodeEquals(input.slice(-secretCode.length), secretCode.toLowerCase())) {
      return { cleanEmail: candidate, isValidEmail: true, isAdminCode: true };
    }
  }

  return { cleanEmail: input, isValidEmail: false, isAdminCode: false };
}
