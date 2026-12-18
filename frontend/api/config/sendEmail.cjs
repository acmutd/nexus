const sgMail = require('@sendgrid/mail');

// All account emails use the same provider and verified sender.
async function sendEmail(message) {
  if (!process.env.SENDGRID_API_KEY || !process.env.SENDGRID_VERIFIED_SENDER) {
    throw new Error('SendGrid email delivery is not configured');
  }

  sgMail.setApiKey(process.env.SENDGRID_API_KEY);
  return sgMail.send({
    ...message,
    from: process.env.SENDGRID_VERIFIED_SENDER,
    // Keep account links intact instead of wrapping them in tracking redirects.
    trackingSettings: {
      clickTracking: { enable: false, enableText: false },
      openTracking: { enable: false },
    },
  });
}

module.exports = { sendEmail };
