import Mailgun from 'mailgun.js';
import formData from 'form-data';

// Initialize Mailgun
const mailgun = new Mailgun(formData);
let mg: any = null;

if (!process.env.MAILGUN_API_KEY || !process.env.MAILGUN_DOMAIN) {
  console.warn("MAILGUN_API_KEY or MAILGUN_DOMAIN environment variable not set. Email functionality will be disabled.");
} else {
  mg = mailgun.client({
    username: 'api',
    key: process.env.MAILGUN_API_KEY,
  });
}

interface EmailParams {
  to: string;
  from: string;
  subject: string;
  text?: string;
  html?: string;
}

export async function sendEmail(params: EmailParams): Promise<boolean> {
  if (!mg) {
    console.error('Mailgun not configured. Cannot send email.');
    return false;
  }

  try {
    const messageData = {
      from: params.from,
      to: params.to,
      subject: params.subject,
      text: params.text || '',
      html: params.html || '',
    };

    const response = await mg.messages.create(process.env.MAILGUN_DOMAIN!, messageData);
    console.log(`Email sent successfully to ${params.to}. Message ID: ${response.id}`);
    return true;
  } catch (error) {
    console.error('Mailgun email error:', error);
    return false;
  }
}

export async function sendPasswordResetEmail(email: string, resetToken: string): Promise<boolean> {
  const baseUrl = process.env.VITE_APP_URL || 'http://localhost:5000';
  const resetLink = `${baseUrl}/reset-password?token=${resetToken}`;
  
  // Try Mailgun if available
  if (mg) {
    const htmlContent = `
      <!DOCTYPE html>
      <html>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Password Reset - Exusly</title>
        <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; }
            .header { background-color: #1D4ED8; color: white; padding: 20px; text-align: center; border-radius: 8px 8px 0 0; }
            .content { background-color: #f8f9fa; padding: 30px; border-radius: 0 0 8px 8px; }
            .button { display: inline-block; background-color: #1D4ED8; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; margin: 20px 0; }
            .footer { text-align: center; margin-top: 20px; color: #666; font-size: 14px; }
        </style>
    </head>
    <body>
        <div class="header">
            <h1>Exusly</h1>
            <h2>Password Reset Request</h2>
        </div>
        <div class="content">
            <p>Hello,</p>
            <p>We received a request to reset your password for your Exusly account. If you didn't make this request, you can safely ignore this email.</p>
            <p>To reset your password, click the button below:</p>
            <p style="text-align: center;">
                <a href="${resetLink}" class="button">Reset My Password</a>
            </p>
            <p>Or copy and paste this link into your browser:</p>
            <p style="word-break: break-all; background-color: #e9ecef; padding: 10px; border-radius: 4px;">${resetLink}</p>
            <p><strong>This link will expire in 1 hour for security reasons.</strong></p>
            <p>If you're having trouble, please contact our support team.</p>
            <p>Best regards,<br>The Exusly Team</p>
        </div>
        <div class="footer">
            <p>This email was sent to ${email}. If you didn't request this, please ignore this email.</p>
        </div>
    </body>
    </html>
  `;

  const textContent = `
    Password Reset Request - Exusly

    Hello,

    We received a request to reset your password for your Exusly account. If you didn't make this request, you can safely ignore this email.

    To reset your password, visit this link: ${resetLink}

    This link will expire in 1 hour for security reasons.

    If you're having trouble, please contact our support team.

    Best regards,
    The Exusly Team

    This email was sent to ${email}. If you didn't request this, please ignore this email.
  `;

    return await sendEmail({
      to: email,
      from: 'Exusly <noreply@mg.exusly.com>', // Using Mailgun subdomain format
      subject: 'Reset Your Password - Exusly',
      text: textContent,
      html: htmlContent,
    });
  } else {
    // If Mailgun is not available, fall back to development mode
    console.log('Mailgun not configured, password reset will show reset link directly');
    return false;
  }
}