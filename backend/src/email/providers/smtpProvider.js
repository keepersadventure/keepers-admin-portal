const nodemailer = require('nodemailer');
const { result } = require('./base');

const CONNECTION_TIMEOUT_MS = 10_000;
const GREETING_TIMEOUT_MS = 10_000;
const SOCKET_TIMEOUT_MS = 20_000;

/**
 * Gmail / Google Workspace SMTP provider (nodemailer).
 * Never log SMTP passwords or raw auth material.
 *
 * Render often resolves smtp.gmail.com to IPv6 without a working route, and
 * free web services block outbound 465/587. Force IPv4 and fall back from
 * 587 to 465 when the first hop is a network timeout.
 *
 * @param {{
 *   host: string,
 *   port?: number,
 *   user: string,
 *   pass: string,
 *   from: string,
 *   replyTo?: string|null,
 *   createTransport?: typeof nodemailer.createTransport,
 * }} config
 */
function createSmtpProvider(config) {
  const host = String(config.host || '').trim();
  const port = Number(config.port) || 587;
  const user = String(config.user || '').trim();
  const pass = String(config.pass || '');
  const from = String(config.from || '').trim();
  const replyTo = config.replyTo ? String(config.replyTo).trim() : '';
  const createTransport =
    typeof config.createTransport === 'function'
      ? config.createTransport
      : nodemailer.createTransport.bind(nodemailer);

  const transporters = new Map();

  function getTransporter(targetPort) {
    if (transporters.has(targetPort)) return transporters.get(targetPort);
    const transporter = createTransport({
      host,
      port: targetPort,
      secure: targetPort === 465,
      family: 4,
      requireTLS: targetPort === 587,
      auth: { user, pass },
      connectionTimeout: CONNECTION_TIMEOUT_MS,
      greetingTimeout: GREETING_TIMEOUT_MS,
      socketTimeout: SOCKET_TIMEOUT_MS,
    });
    transporters.set(targetPort, transporter);
    return transporter;
  }

  function candidatePorts() {
    if (port === 465) return [465];
    return [port, 465];
  }

  async function runWithFallback(operation) {
    let lastError = null;
    for (const targetPort of candidatePorts()) {
      try {
        const value = await operation(getTransporter(targetPort), targetPort);
        return { ok: true, value, port: targetPort };
      } catch (err) {
        lastError = err;
        if (!isRetryableSmtpNetworkError(err) || targetPort === 465) {
          break;
        }
      }
    }
    return { ok: false, error: lastError };
  }

  return {
    name: 'smtp',

    /**
     * @param {import('./base').OutboundEmail} email
     * @returns {Promise<import('./base').ProviderSendResult>}
     */
    async send(email) {
      if (!host || !user || !pass) {
        return result({
          accepted: false,
          provider: 'smtp',
          error: 'SMTP_HOST / SMTP_USER / SMTP_PASS are not configured',
        });
      }
      if (!from) {
        return result({
          accepted: false,
          provider: 'smtp',
          error: 'EMAIL_FROM is not configured',
        });
      }
      if (!email?.to) {
        return result({
          accepted: false,
          provider: 'smtp',
          error: 'Missing recipient email',
        });
      }

      const mail = {
        from,
        to: email.to,
        subject: email.subject,
        html: email.html,
        text: email.text,
        ...(replyTo || email.replyTo
          ? { replyTo: replyTo || email.replyTo }
          : {}),
      };

      const outcome = await runWithFallback((transporter) => transporter.sendMail(mail));
      if (outcome.ok) {
        return result({
          accepted: true,
          messageId: outcome.value?.messageId ? String(outcome.value.messageId) : null,
          provider: 'smtp',
        });
      }
      return result({
        accepted: false,
        provider: 'smtp',
        error: sanitizeSmtpError(outcome.error),
      });
    },

    /** Connection/auth check without sending mail. */
    async verify() {
      if (!host || !user || !pass) {
        return {
          ok: false,
          error: 'SMTP_HOST / SMTP_USER / SMTP_PASS are not configured',
        };
      }
      const outcome = await runWithFallback((transporter) => transporter.verify());
      if (outcome.ok) return { ok: true, port: outcome.port };
      return { ok: false, error: sanitizeSmtpError(outcome.error) };
    },
  };
}

function isRetryableSmtpNetworkError(err) {
  const code = String(err?.code || '').toUpperCase();
  const message = String(err?.message || err || '').toLowerCase();
  return (
    code === 'ETIMEDOUT' ||
    code === 'ESOCKET' ||
    code === 'ECONNECTION' ||
    code === 'ECONNREFUSED' ||
    code === 'EHOSTUNREACH' ||
    code === 'ENETUNREACH' ||
    message.includes('connection timeout') ||
    message.includes('network is unreachable') ||
    message.includes('timed out')
  );
}

function sanitizeSmtpError(err) {
  const message = String(err?.response || err?.message || 'SMTP error')
    .replace(/pass(word)?[=:].*/gi, '[redacted]')
    .replace(/auth[^;\n]*/gi, 'auth[redacted]')
    .slice(0, 500);
  return message;
}

module.exports = {
  createSmtpProvider,
  sanitizeSmtpError,
  isRetryableSmtpNetworkError,
};
