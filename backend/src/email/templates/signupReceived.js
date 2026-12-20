const { BRAND } = require('./welcomeApproval');

/**
 * Professional membership-received email after public signup.
 * Account stays pending until an Admin approves it.
 *
 * @param {Object} data
 * @param {string} [data.memberName]
 * @param {string} [data.logoUrl] - Absolute HTTPS URL to official logo (light on dark)
 */
function buildSignupReceivedEmail(data) {
  const memberName = safeText(data.memberName) || 'Adventurer';
  const logoUrl = data.logoUrl ? String(data.logoUrl).trim() : null;
  const subject = 'Your Keepers Adventures account is under approval';

  return {
    subject,
    html: renderHtml({ memberName, logoUrl, subject }),
    text: renderText({ memberName }),
  };
}

function renderHtml({ memberName, logoUrl, subject }) {
  const logoBlock = logoUrl
    ? `
      <tr>
        <td align="center" style="padding:40px 40px 12px;">
          <img src="${escapeAttr(logoUrl)}"
               alt="Keepers Adventures"
               width="220"
               style="display:block;width:220px;max-width:70%;height:auto;border:0;outline:none;text-decoration:none;" />
        </td>
      </tr>`
    : `
      <tr>
        <td align="center" style="padding:40px 40px 12px;font-family:Georgia,'Times New Roman',serif;font-size:22px;letter-spacing:0.28em;color:${BRAND.cream};text-transform:uppercase;">
          Keepers Adventures
        </td>
      </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:${BRAND.black};color:${BRAND.cream};">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">
    Your Keepers Adventures membership application is under approval. We will email you again once an Admin approves your account.
  </div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.black};padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${BRAND.charcoal};border:1px solid ${BRAND.line};">
          ${logoBlock}
          <tr>
            <td align="center" style="padding:8px 40px 0;">
              <div style="width:48px;height:2px;background:${BRAND.orange};margin:0 auto;"></div>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:28px 40px 8px;font-family:Georgia,'Times New Roman',serif;font-size:11px;letter-spacing:0.32em;text-transform:uppercase;color:${BRAND.orangeSoft};">
              Membership application received
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:4px 40px 24px;font-family:Georgia,'Times New Roman',serif;font-size:28px;line-height:1.25;color:${BRAND.cream};font-weight:400;">
              Your account is under approval.
            </td>
          </tr>
          <tr>
            <td style="padding:8px 40px 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:16px;line-height:1.7;color:${BRAND.cream};">
              <p style="margin:0 0 18px;">Hey ${escapeHtml(memberName)},</p>
              <p style="margin:0 0 18px;">
                Thank you for registering with Keepers Adventures. We have received your membership application, and your account is currently
                <strong style="color:${BRAND.orange};">under approval</strong>.
              </p>
              <p style="margin:0 0 18px;">
                Our team will review your details. Until that review is complete, you will not be able to sign in to the app.
              </p>
              <p style="margin:0;">
                Once an Admin approves your membership, we will send a second email welcoming you to Keepers Adventures. You can then sign in and begin exploring with the community.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px 40px 8px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${BRAND.line};">
                ${detailRow('Account status', 'Under approval')}
                ${detailRow('Next step', 'Admin review')}
              </table>
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:36px 40px 12px;font-family:Georgia,'Times New Roman',serif;font-size:14px;font-style:italic;color:${BRAND.muted};">
              Not just off-road. A way of life.
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:8px 40px 40px;font-family:Georgia,'Times New Roman',serif;font-size:12px;letter-spacing:0.28em;text-transform:uppercase;color:${BRAND.cream};">
              Keepers Adventures
            </td>
          </tr>
        </table>
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;">
          <tr>
            <td align="center" style="padding:20px 24px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;line-height:1.5;color:${BRAND.muted};">
              You received this email because you created a Keepers Adventures membership application.
              Sent by Keepers Adventures · notifications@keepersadventures.com
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function detailRow(label, value) {
  return `<tr>
    <td style="padding:14px 18px;border-bottom:1px solid ${BRAND.line};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:${BRAND.muted};width:42%;">
      ${escapeHtml(label)}
    </td>
    <td style="padding:14px 18px;border-bottom:1px solid ${BRAND.line};font-family:Georgia,'Times New Roman',serif;font-size:15px;color:${BRAND.cream};">
      ${escapeHtml(value)}
    </td>
  </tr>`;
}

function renderText({ memberName }) {
  return [
    'KEEPERS ADVENTURES',
    '',
    'Your account is under approval.',
    '',
    `Hey ${memberName},`,
    '',
    'Thank you for registering with Keepers Adventures. We have received your membership application, and your account is currently under approval.',
    '',
    'Our team will review your details. Until that review is complete, you will not be able to sign in to the app.',
    '',
    'Once an Admin approves your membership, we will send a second email welcoming you to Keepers Adventures. You can then sign in and begin exploring with the community.',
    '',
    'Account status: Under approval',
    'Next step: Admin review',
    '',
    'Not just off-road. A way of life.',
    '',
    'KEEPERS ADVENTURES',
    'notifications@keepersadventures.com',
  ].join('\n');
}

function safeText(value) {
  if (value == null) return '';
  return String(value).replace(/\s+/g, ' ').trim();
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(value) {
  return escapeHtml(value).replace(/`/g, '');
}

module.exports = { buildSignupReceivedEmail };
