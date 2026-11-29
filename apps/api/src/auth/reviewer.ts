/**
 * The payment providers' reviewer (PayPay via Stripe asks for a username and a password to reach the payment screen).
 * One fixed account, signed in only by POST /auth/review-login while REVIEW_LOGIN_PASSWORD is set. It is kept apart
 * from the members:
 *  - its email is on a reserved domain (.invalid), so no code can be mailed to it, and POST /auth/request-code refuses it;
 *  - its sessions are read-only (REVIEWER_TOKEN_PREFIX, checked in AuthGuard): it may agree to the terms, pay, and log
 *    out, nothing else — no posts, invitations, ダチ messages, follows or card asks, so it never reaches anyone;
 *  - people lists (the name search, the skies, the ひろば) leave it out (common/child.ts notChild).
 */
export const REVIEWER_EMAIL = 'review@review.invalid';
export const REVIEWER_NAME = '審査用アカウント';
/** with a hyphen, which members' handles never have (HANDLE_RE), so no member can hold it first */
export const REVIEWER_HANDLE = 'obolo-review';
/** an adult (the birth year kept in onboarding_json.birthYear) */
export const REVIEWER_BIRTH_YEAR = '1990';

/**
 * A reviewer session's token: this prefix and 43 random characters (47 in all). Ordinary tokens are 43 characters with
 * no prefix, so the two never meet; a crafted token with the prefix still needs a session in the store.
 */
export const REVIEWER_TOKEN_PREFIX = 'rvw-';
export const isReviewerToken = (token: string) => token.length === 47 && token.startsWith(REVIEWER_TOKEN_PREFIX);

/** the writes a reviewer session may make: the start-of-app agreement, the Eclipse payment (and gems), logging out */
const REVIEWER_WRITES = [/^\/auth\//, /^\/me\/consent$/, /^\/me\/order\/(checkout|confirm)$/, /^\/billing\/(portal|gems\/[^/]+\/checkout|gems\/confirm)$/];

export function reviewerMay(method: string, path: string): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(method.toUpperCase())) return true;
  const p = path.split('?')[0].replace(/\/+$/, '');
  return REVIEWER_WRITES.some((r) => r.test(p));
}
