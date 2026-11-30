// Extra checks on a new password, on top of the length/letter/number rule in
// validation/password.ts. Ported from the reference CRM: a password is turned
// down when it contains the person's email name, is a very common word with
// digits or symbols around it, or is one character repeated.
//
// Pure functions with no server code, so the reset form can run the same
// checks while the person types and show which rule they are missing.

// The first 55 or so are the reference list. The last group replaces its
// college-specific words with ones that apply here.
const COMMON_STEMS = new Set([
  "password", "passw", "pass", "passcode", "welcome", "admin", "administrator", "root", "user", "login",
  "master", "secret", "changeme", "letmein", "qwerty", "qwertyuiop", "asdfgh", "asdfghjkl", "zxcvbn",
  "zxcvbnm", "abc", "abcd", "abcde", "abcdef", "iloveyou", "monkey", "dragon", "sunshine", "princess",
  "football", "cricket", "baseball", "superman", "batman", "shadow", "trustno", "hello", "test", "testing",
  "demo", "guest", "default", "india", "bharat", "delhi", "mumbai", "noida", "krishna", "shiva", "ganesh",
  "radha", "sachin", "virat", "rohit", "dhoni", "crm", "office", "company", "team",
  // Specific to this business (not in the reference list)
  "snapingo", "travel", "tours", "holiday",
]);

/**
 * The letters of a password in lower case, in two readings. "plain" drops every
 * digit and symbol ("India@1234" is "india"). "swapped" first undoes look-alike
 * swaps inside a word, so "P@ssw0rd2026" is "password" while the zeros of 2026
 * are left alone.
 */
function stemsOf(password: string): [plain: string, swapped: string] {
  const lower = password.toLowerCase();
  const swapped = lower
    .replace(/@/g, "a")
    .replace(/\$/g, "s")
    .replace(/(?<=[a-z])0(?=[a-z])/g, "o")
    .replace(/[^a-z]/g, "");
  return [lower.replace(/[^a-z]/g, ""), swapped];
}

/** Whether the password contains the person's email name (the part before the @, if it is 4+ letters). */
export function containsEmailName(password: string, email: string): boolean {
  const local = email.split("@")[0]?.toLowerCase() ?? "";
  return local.length >= 4 && password.toLowerCase().includes(local);
}

/** Whether the password is a common word with digits or symbols around it, or one character repeated. */
export function isEasyToGuess(password: string): boolean {
  const [plain, swapped] = stemsOf(password);
  if (plain.length <= 2 || COMMON_STEMS.has(plain) || COMMON_STEMS.has(swapped)) return true;
  return /^(.)\1+$/.test(password.replace(/[^A-Za-z0-9]/g, ""));
}

export const EMAIL_NAME_MESSAGE = "The password must not contain your email name.";
export const EASY_PASSWORD_MESSAGE =
  "This password is too easy to guess. Use a longer one, such as three or four unrelated words.";

/** A reason to turn down an otherwise valid password, or null. */
export function passwordProblem(password: string, email: string): string | null {
  if (containsEmailName(password, email)) return EMAIL_NAME_MESSAGE;
  if (isEasyToGuess(password)) return EASY_PASSWORD_MESSAGE;
  return null;
}
