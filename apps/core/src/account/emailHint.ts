/** "taro@example.com" -> "t***@e***.com": enough to recognise WHICH address an account uses, never enough to rebuild it. Input is a normalised address. */
export function emailHint(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return '***';
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  const first = (s: string) => Array.from(s)[0] ?? '';
  return `${first(local)}***@${first(host)}***${tld}`;
}
