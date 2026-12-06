import { buildRawMessage } from './mail.service';

describe('buildRawMessage', () => {
  it('encodes a UTF-8 subject and both parts', () => {
    const raw = buildRawMessage('me@gmail.com', 'Үл хөдлөх', {
      to: 'you@example.com',
      subject: 'Код: 123456',
      text: 'Сайн уу',
      html: '<b>Сайн уу</b>',
    });
    const mime = Buffer.from(raw, 'base64url').toString('utf8');
    expect(mime).toContain('To: <you@example.com>');
    expect(mime).toContain(
      `Subject: =?UTF-8?B?${Buffer.from('Код: 123456').toString('base64')}?=`,
    );
    expect(mime).toContain(Buffer.from('<b>Сайн уу</b>').toString('base64'));
  });
});
