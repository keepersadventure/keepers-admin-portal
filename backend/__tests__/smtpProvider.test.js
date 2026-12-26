const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  createSmtpProvider,
  sanitizeSmtpError,
} = require('../src/email/providers/smtpProvider');
const { getEmailProvider, setEmailProviderForTests, resetEmailProviderForTests } = require('../src/email/providers');

describe('smtpProvider', () => {
  it('redacts password-like fragments from SMTP errors', () => {
    const message = sanitizeSmtpError({
      message: 'Invalid login pass=super-secret auth=user:pass',
    });
    assert.doesNotMatch(message, /super-secret/);
    assert.match(message, /\[redacted\]|auth\[redacted\]/);
  });

  it('fails closed when SMTP credentials are missing', async () => {
    const provider = createSmtpProvider({
      host: '',
      user: '',
      pass: '',
      from: 'Keepers Adventures <notifications@keepersadventures.com>',
    });
    const result = await provider.send({
      to: 'member@example.com',
      subject: 'Test',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
    assert.equal(result.accepted, false);
    assert.equal(result.provider, 'smtp');
    assert.match(result.error, /SMTP_HOST|not configured/i);
  });

  it('forces IPv4 and retries port 465 after a 587 timeout', async () => {
    const calls = [];
    const provider = createSmtpProvider({
      host: 'smtp.gmail.com',
      port: 587,
      user: 'notifications@keepersadventures.com',
      pass: 'x',
      from: 'Keepers Adventures <notifications@keepersadventures.com>',
      createTransport: (options) => {
        calls.push(options);
        return {
          async sendMail() {
            if (options.port === 587) {
              const err = new Error('Connection timeout');
              err.code = 'ETIMEDOUT';
              throw err;
            }
            return { messageId: 'smtp-465' };
          },
        };
      },
    });
    const sent = await provider.send({
      to: 'member@example.com',
      subject: 'Test',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
    assert.equal(sent.accepted, true);
    assert.equal(sent.messageId, 'smtp-465');
    assert.equal(calls[0].family, 4);
    assert.equal(calls[0].port, 587);
    assert.equal(calls[1].port, 465);
    assert.equal(calls[1].secure, true);
  });

  it('requires EMAIL_FROM', async () => {
    const provider = createSmtpProvider({
      host: 'smtp.gmail.com',
      user: 'notifications@keepersadventures.com',
      pass: 'x',
      from: '',
    });
    const result = await provider.send({
      to: 'member@example.com',
      subject: 'Test',
      html: '<p>Hi</p>',
      text: 'Hi',
    });
    assert.equal(result.accepted, false);
    assert.match(result.error, /EMAIL_FROM/i);
  });
});

describe('email provider registry', () => {
  it('allows injecting a mock smtp-like provider for tests', async () => {
    setEmailProviderForTests({
      name: 'smtp',
      async send() {
        return {
          accepted: true,
          messageId: 'mock-1',
          provider: 'smtp',
          error: null,
        };
      },
    });
    try {
      const provider = getEmailProvider();
      assert.equal(provider.name, 'smtp');
      const result = await provider.send({
        to: 'a@b.com',
        subject: 'x',
        html: 'y',
        text: 'y',
      });
      assert.equal(result.accepted, true);
      assert.equal(result.messageId, 'mock-1');
    } finally {
      resetEmailProviderForTests();
    }
  });
});
