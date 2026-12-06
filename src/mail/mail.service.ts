import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SEND_URL = 'https://gmail.googleapis.com/gmail/v1/users/me/messages/send';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64');
/** RFC 2047 encoded-word, so Mongolian subjects and names survive. */
const encodeWord = (s: string) => `=?UTF-8?B?${b64(s)}?=`;

/** A multipart/alternative MIME message, base64url-encoded for the Gmail API. */
export function buildRawMessage(
  from: string,
  fromName: string,
  m: MailMessage,
) {
  const boundary = `b_${Date.now().toString(36)}`;
  const mime = [
    `From: ${encodeWord(fromName)} <${from}>`,
    `To: <${m.to}>`,
    `Subject: ${encodeWord(m.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(m.text),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(m.html),
    `--${boundary}--`,
  ].join('\r\n');
  return Buffer.from(mime, 'utf8').toString('base64url');
}

/**
 * Sends email through the Gmail API over HTTPS (Render's free plan blocks SMTP ports).
 * Needs GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN (scope gmail.send)
 * and GMAIL_SENDER (the Gmail address that authorised it).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly clientId?: string;
  private readonly clientSecret?: string;
  private readonly refreshToken?: string;
  private readonly sender?: string;
  private readonly senderName: string;
  private accessToken?: { value: string; until: number };

  constructor(config: ConfigService) {
    this.clientId = config.get<string>('GMAIL_CLIENT_ID');
    this.clientSecret = config.get<string>('GMAIL_CLIENT_SECRET');
    this.refreshToken = config.get<string>('GMAIL_REFRESH_TOKEN');
    this.sender = config.get<string>('GMAIL_SENDER');
    this.senderName = config.get<string>('MAIL_FROM_NAME') || 'Үл хөдлөх';
    if (!this.configured) {
      this.logger.warn('Gmail is not configured — emails will not be sent.');
    }
  }

  get configured(): boolean {
    return Boolean(
      this.clientId && this.clientSecret && this.refreshToken && this.sender,
    );
  }

  /**
   * Local development without Gmail credentials: the message is written to the
   * server log instead. Never on Render (it sets RENDER) or in production.
   */
  private get logInstead(): boolean {
    return !process.env.RENDER && process.env.NODE_ENV !== 'production';
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.configured) {
      if (this.logInstead) {
        this.logger.warn(
          `[dev] email to ${message.to}: ${message.subject}\n${message.text}`,
        );
        return;
      }
      throw new ServiceUnavailableException('Email sending is not configured');
    }
    const raw = buildRawMessage(this.sender!, this.senderName, message);
    const res = await fetch(SEND_URL, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${await this.getAccessToken()}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ raw }),
    }).catch(() => null);
    if (!res?.ok) {
      this.logger.error(
        `Gmail send failed: ${res?.status ?? 'network'} ${res ? await res.text() : ''}`,
      );
      if (res?.status === 401) this.accessToken = undefined;
      throw new ServiceUnavailableException('Email sending failed');
    }
  }

  /** Exchanges the refresh token for a short-lived access token (cached ~55 min). */
  private async getAccessToken(): Promise<string> {
    if (this.accessToken && this.accessToken.until > Date.now()) {
      return this.accessToken.value;
    }
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.clientId!,
        client_secret: this.clientSecret!,
        refresh_token: this.refreshToken!,
        grant_type: 'refresh_token',
      }),
    }).catch(() => null);
    const body = res?.ok
      ? ((await res.json()) as { access_token: string; expires_in: number })
      : null;
    if (!body) {
      // Body holds only an error code (e.g. invalid_grant), never secrets.
      this.logger.error(
        `Gmail token refresh failed: ${res?.status ?? 'network'} ${res ? await res.text() : ''}`,
      );
      throw new ServiceUnavailableException('Email sending failed');
    }
    this.accessToken = {
      value: body.access_token,
      until: Date.now() + (body.expires_in - 300) * 1000,
    };
    return body.access_token;
  }
}
