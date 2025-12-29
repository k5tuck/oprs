import { Resend } from 'resend';
import { RESEND_API_KEY, EMAIL_FROM, APP_URL } from '../config';

const resend = RESEND_API_KEY ? new Resend(RESEND_API_KEY) : null;

interface EmailResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export async function sendPasswordResetEmail(
  email: string,
  name: string,
  resetToken: string
): Promise<EmailResult> {
  const resetUrl = `${APP_URL}/reset-password?token=${resetToken}`;

  if (!resend) {
    console.log('Email service not configured. Reset URL:', resetUrl);
    return {
      success: true,
      messageId: 'dev-mode',
    };
  }

  try {
    const { data, error } = await resend.emails.send({
      from: EMAIL_FROM,
      to: email,
      subject: 'Reset Your OPRS Password',
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Reset Your Password</title>
          </head>
          <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
              <h1 style="color: #fff; margin: 0; font-size: 24px;">OPRS</h1>
              <p style="color: #a0aec0; margin: 5px 0 0;">Ontological Physics Research System</p>
            </div>
            <div style="background: #fff; padding: 30px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
              <h2 style="margin-top: 0;">Hello ${name},</h2>
              <p>You requested to reset your password. Click the button below to create a new password:</p>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${resetUrl}" style="background: #6366f1; color: #fff; padding: 12px 30px; border-radius: 6px; text-decoration: none; display: inline-block; font-weight: 500;">Reset Password</a>
              </div>
              <p style="color: #718096; font-size: 14px;">This link will expire in 1 hour for security reasons.</p>
              <p style="color: #718096; font-size: 14px;">If you didn't request this password reset, you can safely ignore this email.</p>
              <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;">
              <p style="color: #a0aec0; font-size: 12px; margin-bottom: 0;">
                If the button doesn't work, copy and paste this link into your browser:<br>
                <a href="${resetUrl}" style="color: #6366f1; word-break: break-all;">${resetUrl}</a>
              </p>
            </div>
          </body>
        </html>
      `,
    });

    if (error) {
      console.error('Failed to send password reset email:', error);
      return { success: false, error: error.message };
    }

    return { success: true, messageId: data?.id };
  } catch (err) {
    console.error('Email service error:', err);
    return { success: false, error: 'Failed to send email' };
  }
}

export async function sendWelcomeEmail(
  email: string,
  name: string
): Promise<EmailResult> {
  if (!resend) {
    console.log('Email service not configured. Skipping welcome email for:', email);
    return { success: true, messageId: 'dev-mode' };
  }

  try {
    const { data, error } = await resend.emails.send({
      from: EMAIL_FROM,
      to: email,
      subject: 'Welcome to OPRS',
      html: `
        <!DOCTYPE html>
        <html>
          <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Welcome to OPRS</title>
          </head>
          <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px;">
            <div style="background: linear-gradient(135deg, #1a1a2e 0%, #16213e 100%); padding: 30px; border-radius: 10px 10px 0 0; text-align: center;">
              <h1 style="color: #fff; margin: 0; font-size: 24px;">Welcome to OPRS</h1>
              <p style="color: #a0aec0; margin: 5px 0 0;">Ontological Physics Research System</p>
            </div>
            <div style="background: #fff; padding: 30px; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 10px 10px;">
              <h2 style="margin-top: 0;">Hello ${name}!</h2>
              <p>Your account has been created successfully. You now have access to:</p>
              <ul style="color: #4a5568;">
                <li>Run physics simulations (Casimir effect, FDTD)</li>
                <li>Explore research papers and build your knowledge graph</li>
                <li>Collaborate with AI research agents</li>
                <li>Manage and visualize your research projects</li>
              </ul>
              <div style="text-align: center; margin: 30px 0;">
                <a href="${APP_URL}" style="background: #6366f1; color: #fff; padding: 12px 30px; border-radius: 6px; text-decoration: none; display: inline-block; font-weight: 500;">Get Started</a>
              </div>
              <p style="color: #718096; font-size: 14px;">If you have any questions, check out the documentation or reach out to our support team.</p>
            </div>
          </body>
        </html>
      `,
    });

    if (error) {
      console.error('Failed to send welcome email:', error);
      return { success: false, error: error.message };
    }

    return { success: true, messageId: data?.id };
  } catch (err) {
    console.error('Email service error:', err);
    return { success: false, error: 'Failed to send email' };
  }
}
