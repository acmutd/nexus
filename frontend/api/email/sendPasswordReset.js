const { createHash } = require('node:crypto');
const { auth, db } = require('../config/firebaseAdmin.js');
const { sendEmail } = require('../config/sendEmail.cjs');

const SUCCESS = {
  success: true,
  message: 'If an account exists for this email, a password reset link has been sent. Check your inbox and spam folder.',
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(email)) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }

  try {
    // Persist the cooldown across serverless instances, including nonexistent accounts.
    const key = createHash('sha256').update(email).digest('hex');
    const ref = db.collection('passwordResetRequests').doc(key);
    const allowed = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref);
      const now = Date.now();
      const previous = snapshot.data();
      if (previous && now - previous.sentAt < 60 * 1000) return false;
      transaction.set(ref, { sentAt: now });
      return true;
    });
    if (!allowed) return res.status(200).json(SUCCESS);

    let link;
    try {
      // Firebase creates and validates the one-time token; SendGrid only delivers it.
      // Use the configured Firebase action handler, without a client-supplied redirect.
      link = await auth.generatePasswordResetLink(email);
    } catch (error) {
      if (error.code === 'auth/user-not-found') return res.status(200).json(SUCCESS);
      throw error;
    }

    const escapedLink = link.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const escapedEmail = email.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    await sendEmail({
      to: email,
      subject: 'Nexus: Password reset requested',
      text: `Hi there,\n\nWe received a request to reset the password for your Nexus account.\n\nAccount email: ${email}\nIf this isn’t you, you can safely ignore this email.\n\nClick the link below to reset your password:\n${link}\n\nBest regards,\nThe Nexus Team\n\nPowered by ACM Dev at UTD\nThis email was sent to ${email}`,
      html: `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      body {
        font-family: 'Arial', sans-serif;
        background-color: #f4f4f4;
        margin: 0;
        padding: 0;
      }
      .container {
        max-width: 600px;
        margin: 40px auto;
        background-color: #ffffff;
        border-radius: 8px;
        overflow: hidden;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
      }
      .header {
        background: linear-gradient(135deg, #003D99 0%, #0052CC 100%);
        padding: 40px 20px;
        text-align: center;
      }
      .header h1 {
        color: #ffffff;
        margin: 0;
        font-size: 28px;
      }
      .content {
        padding: 40px 30px;
        text-align: center;
      }
      .content p {
        color: #333333;
        line-height: 1.6;
        margin: 0 0 20px 0;
        font-size: 16px;
      }
      .info-container {
        background-color: #f8f9fa;
        border: 2px dashed #003D99;
        border-radius: 8px;
        padding: 18px;
        margin: 30px 0;
      }
      .info-label {
        color: #666666;
        font-size: 14px;
        margin-bottom: 8px;
      }
      .email-value {
        font-size: 16px;
        font-weight: bold;
        color: #003D99;
        word-break: break-word;
      }
      .button-container {
        margin: 30px 0;
      }
      .btn {
        display: inline-block;
        background: linear-gradient(135deg, #003D99 0%, #0052CC 100%);
        color: #ffffff !important;
        text-decoration: none;
        padding: 14px 28px;
        border-radius: 8px;
        font-weight: bold;
        font-size: 16px;
      }
      .helper {
        color: #666666;
        font-size: 14px;
        margin-top: 10px;
      }
      .footer {
        background-color: #f8f8f8;
        padding: 20px;
        text-align: center;
        color: #666666;
        font-size: 12px;
      }
      .footer p {
        margin: 0 0 8px 0;
      }
    </style>
  </head>

  <body>
    <div class="container">
      <div class="header">
        <h1>Reset Your Password</h1>
      </div>

      <div class="content">
        <p>Hi there,</p>

        <p>We received a request to reset the password for your Nexus account.</p>

        <div class="info-container">
          <div class="info-label">Account email</div>
          <div class="email-value">${escapedEmail}</div>
          <div class="helper">If this isn’t you, you can safely ignore this email.</div>
        </div>

        <p>Click the button below to reset your password:</p>

        <div class="button-container">
          <a class="btn" href="${escapedLink}">Reset Password</a>
        </div>

        <p class="helper">
          If the button doesn’t work, copy and paste this link into your browser:
          <br />
          <span style="word-break: break-all;">${escapedLink}</span>
        </p>

        <p>Best regards,<br />The Nexus Team</p>
      </div>

      <div class="footer">
        <p>Powered by ACM Dev at UTD</p>
        <p>This email was sent to ${escapedEmail}</p>
      </div>
    </div>
  </body>
</html>`,
    });
    return res.status(200).json(SUCCESS);
  } catch (error) {
    // Never log the reset link or return provider details to the browser.
    console.error('[sendPasswordReset] Failed:', error.code || 'email-delivery-error');
    return res.status(500).json({ error: 'Unable to send the reset email. Please try again later.' });
  }
};
