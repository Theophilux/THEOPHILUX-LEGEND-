export interface PasswordStrength {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  hint: string;
}

export interface AgeCheckResult {
  valid: boolean;
  age: number;
  isUnder13: boolean;
  isAdult: boolean;
}

export interface CountryPrefix {
  code: string;
  name: string;
  flag: string;
  example: string;
}

export const COUNTRY_PREFIXES: CountryPrefix[] = [
  { code: '+254', name: 'Kenya', flag: '🇰🇪', example: '0712 345 678' },
  { code: '+255', name: 'Tanzania', flag: '🇹🇿', example: '0712 345 678' },
  { code: '+256', name: 'Uganda', flag: '🇺🇬', example: '0712 345 678' },
  { code: '+250', name: 'Rwanda', flag: '🇷🇼', example: '0782 345 678' },
  { code: '+44', name: 'United Kingdom', flag: '🇬🇧', example: '7700 900123' },
  { code: '+1', name: 'USA / Canada', flag: '🇺🇸', example: '555 234 5678' },
];

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function evaluatePasswordStrength(password: string): PasswordStrength {
  if (!password) {
    return { score: 0, label: 'Too short', hint: 'Use at least 8 characters' };
  }

  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password)) points += 1;
  if (/[^A-Za-z0-9]/.test(password)) points += 1;

  if (password.length < 8) {
    return { score: 1, label: 'Weak', hint: 'Needs at least 8 characters' };
  }
  if (points <= 2) {
    return { score: 2, label: 'Fair', hint: 'Add numbers or symbols to level up' };
  }
  if (points <= 3) {
    return { score: 3, label: 'Strong', hint: 'Solid password!' };
  }
  return { score: 4, label: 'Unbreakable', hint: 'Top-tier security 🔥' };
}

export function validateUsername(username: string): string | null {
  const value = username.trim();
  if (!value) return 'Pick a username so friends can find you';
  if (value.length < 3) return 'Username needs at least 3 characters';
  if (value.length > 20) return 'Keep it 20 characters or under';
  if (!/^[a-z0-9_.]+$/.test(value)) {
    return 'Use only lowercase letters, numbers, underscores (_) or dots (.)';
  }
  return null;
}

export function calculateAgeFromDob(dobString: string): AgeCheckResult {
  if (!dobString) {
    return { valid: false, age: 0, isUnder13: false, isAdult: false };
  }

  const parts = dobString.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { valid: false, age: 0, isUnder13: false, isAdult: false };
  }

  const [year, month, day] = parts;
  const birthDate = new Date(year, month - 1, day);
  const today = new Date();

  if (birthDate > today || year < 1900) {
    return { valid: false, age: 0, isUnder13: false, isAdult: false };
  }

  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age -= 1;
  }

  return {
    valid: true,
    age,
    isUnder13: age < 13,
    isAdult: age >= 18,
  };
}

export function normalizePhoneNumber(
  rawInput: string,
  countryCode: string = '+254'
): { normalized: string; valid: boolean; error?: string } {
  const cleaned = rawInput.replace(/[\s\-()]/g, '').trim();
  if (!cleaned) {
    return { normalized: '', valid: false, error: 'Please enter a phone number' };
  }

  const digitsOnly = cleaned.replace(/^\+/, '');
  if (!/^\d+$/.test(digitsOnly)) {
    return { normalized: '', valid: false, error: 'Phone number should only contain digits' };
  }

  const prefixDigits = countryCode.replace(/^\+/, '');

  if (countryCode === '+254') {
    let local = digitsOnly;
    if (local.startsWith('254')) {
      local = local.slice(3);
    } else if (local.startsWith('0')) {
      local = local.slice(1);
    }

    if (!/^[17]\d{8}$/.test(local)) {
      return {
        normalized: '',
        valid: false,
        error: 'Enter a valid Kenyan number (e.g. 0712 345 678 or 0112 345 678)',
      };
    }

    return {
      normalized: `+254${local}`,
      valid: true,
    };
  }

  // Generic normalization for other supported country codes
  let local = digitsOnly;
  if (local.startsWith(prefixDigits)) {
    local = local.slice(prefixDigits.length);
  } else if (local.startsWith('0')) {
    local = local.slice(1);
  }

  if (local.length < 7 || local.length > 12) {
    return {
      normalized: '',
      valid: false,
      error: `Enter a valid phone number for ${countryCode}`,
    };
  }

  return {
    normalized: `${countryCode}${local}`,
    valid: true,
  };
}

export function getFriendlyAuthError(err: unknown): string {
  const message =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'message' in err
        ? String((err as { message: unknown }).message)
        : '';

  const lower = message.toLowerCase();

  if (lower.includes('already registered') || lower.includes('user already exists')) {
    return 'Looks like an account with that email already exists. Try logging in instead!';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Wrong email or password. Double-check and try again!';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please check your inbox and confirm your email first before logging in.';
  }
  if (lower.includes('password') && (lower.includes('weak') || lower.includes('least'))) {
    return 'Your password is a little too weak. Try at least 8 characters with numbers or symbols.';
  }
  if (lower.includes('username') || lower.includes('duplicate key') || lower.includes('unique')) {
    return 'That username was just grabbed by someone else! Try another one.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Slow down a sec! Too many tries — wait a moment and try again.';
  }
  if (
    lower.includes('fetch') ||
    lower.includes('network') ||
    lower.includes('failed to fetch') ||
    lower.includes('connection')
  ) {
    return 'Cannot reach the server right now. Check your internet connection and try again.';
  }
  if (lower.includes('invalid api key') || lower.includes('apikey')) {
    return 'Supabase is not connected yet. Check your Project URL and anon key in src/lib/supabase.ts.';
  }
  if (lower.includes('row-level security')) {
    return 'Account setup could not finish saving your profile. Please try again or contact support.';
  }

  return 'Something went wrong on our side. Please try again in a moment!';
}
