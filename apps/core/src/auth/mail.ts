/** Mail goes through this one small interface, so the provider can change without touching the login logic. */
export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export interface MailSender {
  send(m: Mail): Promise<void>;
}

/** prints the mail (code included) to a line writer: for CORE_ENV=test and the local lab ONLY (config refuses it in the real environment) */
export class ConsoleMailSender implements MailSender {
  constructor(private readonly out: (line: string) => void = (l) => console.log(l)) {}
  async send(m: Mail): Promise<void> {
    this.out(`[mail:console] to=${m.to} subject=${m.subject}\n${m.text}`);
  }
}

/** keeps the mails in memory (tests read `outbox`) */
export class MemoryMailSender implements MailSender {
  readonly outbox: Mail[] = [];
  async send(m: Mail): Promise<void> {
    this.outbox.push(m);
  }
  /** the 6-digit code of the newest mail to `to` */
  lastCode(to: string): string | null {
    const m = [...this.outbox].reverse().find((x) => x.to === to);
    return m?.text.match(/\b(\d{6})\b/)?.[1] ?? null;
  }
}

/**
 * The real sender: Resend's HTTP API (POST https://api.resend.com/emails, Bearer key, JSON from/to/subject/text), through fetch, so no
 * dependency is added. It is only built when MAIL_REAL_ENABLED=true. NOT verified against the live service (no account exists; nothing was
 * sent): check it with one test mail before any real use. Other providers (SES, SendGrid, SMTP) would be another class of this interface.
 */
export class ResendMailSender implements MailSender {
  constructor(private readonly o: { apiKey: string; from: string; fetchImpl?: typeof fetch; baseUrl?: string }) {}
  async send(m: Mail): Promise<void> {
    const f = this.o.fetchImpl ?? fetch;
    const res = await f(`${this.o.baseUrl ?? 'https://api.resend.com'}/emails`, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.o.apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ from: this.o.from, to: [m.to], subject: m.subject, text: m.text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`mail provider answered ${res.status}`); // never include the body or the address
  }
}

export const loginMail = (to: string, code: string, minutes: number): Mail => ({
  to,
  subject: 'Obolo Order 確認コード',
  text: `Obolo Order の確認コードは ${code} です。\n${minutes}分のあいだ有効です。心当たりがない場合は、このメールを無視してください。\n`,
});

/** stage 5C: the member proves the address again before a dangerous step (delete the account, change the address) */
export const reauthMail = (to: string, code: string, minutes: number): Mail => ({
  to,
  subject: 'Obolo Order 本人確認コード',
  text: `Obolo Order の本人確認コードは ${code} です。\n${minutes}分のあいだ有効です。心当たりがない場合は、このメールを無視してください。\n`,
});
/** sent to the NEW address when a member (or the recovery path) changes the login address */
export const emailChangeMail = (to: string, code: string, minutes: number): Mail => ({
  to,
  subject: 'Obolo Order メールアドレス変更の確認コード',
  text: `Obolo Order のメールアドレス変更の確認コードは ${code} です。\n${minutes}分のあいだ有効です。心当たりがない場合は、このメールを無視してください。\n`,
});
