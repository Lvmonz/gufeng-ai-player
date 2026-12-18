import nodemailer from "nodemailer";
import { Resend } from "resend";

export function isMailerConfigured(): boolean {
  const hasSmtp = Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
  const hasResend = Boolean(process.env.RESEND_API_KEY);
  return hasSmtp || hasResend;
}

interface ResetEmailParams {
  to: string;
  username: string;
  resetUrl: string;
}

/** Send password reset email via configured SMTP (priority) or Resend API. */
export async function sendPasswordResetEmail({
  to,
  username,
  resetUrl,
}: ResetEmailParams): Promise<void> {
  const subject = "清徽雅韵 · 重置您的登录密码";
  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif; max-width: 520px; margin: 0 auto; padding: 28px 24px; background: #141416; color: #f4f4f5; border-radius: 12px; border: 1px solid #27272a;">
      <h2 style="margin: 0 0 12px; color: #fcd34d; font-size: 20px;">清徽雅韵 · 密码重置</h2>
      <p style="margin: 0 0 14px; font-size: 14px; line-height: 1.7; color: #d4d4d8;">
        您好，<strong>${escapeHtml(username)}</strong>：
      </p>
      <p style="margin: 0 0 20px; font-size: 14px; line-height: 1.7; color: #d4d4d8;">
        我们收到了您通过绑定邮箱发起的密码找回请求。请点击下方按钮在 1 小时内完成密码重置：
      </p>
      <div style="margin: 24px 0;">
        <a href="${escapeHtml(resetUrl)}" style="display: inline-block; padding: 11px 22px; background: #f59e0b; color: #09090b; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">
          立即重置密码
        </a>
      </div>
      <p style="margin: 0 0 10px; font-size: 12px; color: #a1a1aa; word-break: break-all;">
        若按钮无法点击，请复制以下链接到浏览器打开：<br/>${escapeHtml(resetUrl)}
      </p>
      <p style="margin: 18px 0 0; font-size: 12px; color: #71717a;">
        如果这不是您的本人操作，请忽略此邮件，您的账号密码不会被更改。
      </p>
    </div>
  `;
  const text = `清徽雅韵 · 密码重置\n\n您好 ${username}：\n请在 1 小时内打开以下链接重置密码：\n${resetUrl}\n\n如非本人操作请忽略。`;

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const port = Number(process.env.SMTP_PORT || 465);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    const from =
      process.env.EMAIL_FROM || `清徽雅韵 <${process.env.SMTP_USER}>`;
    await transporter.sendMail({
      from,
      to,
      subject,
      html,
      text,
    });
    return;
  }

  if (process.env.RESEND_API_KEY) {
    const resend = new Resend(process.env.RESEND_API_KEY);
    const from =
      process.env.EMAIL_FROM || "清徽雅韵 <onboarding@resend.dev>";
    const { error } = await resend.emails.send({
      from,
      to,
      subject,
      html,
      text,
    });
    if (error) {
      throw new Error(`Resend send failed: ${error.message}`);
    }
    return;
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(`[DEV MAIL] Password reset link for ${to}: ${resetUrl}`);
    return;
  }

  throw new Error(
    "找回密码邮件服务尚未配置，请联系管理员设置 SMTP_* 或 RESEND_API_KEY"
  );
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
