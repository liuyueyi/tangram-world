import nodemailer, { type Transporter } from 'nodemailer'

/**
 * 验证码邮件发送，优先级：
 * 1. SMTP（默认适配网易 163 邮箱 smtp.163.com:465 SSL）：配置 SMTP_USER + SMTP_PASS 即启用；
 * 2. Resend HTTP API（备选）：配置 RESEND_API_KEY 时启用；
 * 3. 本地开发模式：以上都没配置且处于开发环境时，返回 devCode 给界面一键填入。
 *
 * 注意：163 邮箱的 SMTP_PASS 是「客户端授权码」，不是邮箱登录密码；
 * 网易 SMTP 要求 From 发件邮箱必须等于登录账号 SMTP_USER，否则会报 553 错误。
 */

export interface SmtpSettings {
  host: string
  port: number
  secure: boolean
  user: string
  pass: string
}

function getSmtpSettings(): SmtpSettings | null {
  const user = (process.env.SMTP_USER || process.env.SMTP_USERNAME || '').trim()
  const pass = (process.env.SMTP_PASS || process.env.SMTP_PASSWORD || process.env.EMAIL_PASSWORD || '').trim()
  if (!user || !pass) return null
  const host = (process.env.SMTP_HOST || 'smtp.163.com').trim()
  const port = Number(process.env.SMTP_PORT || 465)
  const secureEnv = process.env.SMTP_SECURE
  const secure = secureEnv !== undefined ? secureEnv !== 'false' && secureEnv !== '0' : port === 465
  return { host, port: Number.isFinite(port) ? port : 465, secure, user, pass }
}

export function isSmtpConfigured(): boolean {
  return getSmtpSettings() !== null
}

export function isEmailServiceConfigured(): boolean {
  return isSmtpConfigured() || Boolean(process.env.RESEND_API_KEY)
}

let cachedTransporter: { key: string; transport: Transporter } | null = null

function getTransporter(settings: SmtpSettings): Transporter {
  const key = `${settings.host}:${settings.port}:${settings.secure}:${settings.user}`
  if (cachedTransporter && cachedTransporter.key === key) return cachedTransporter.transport
  const transport = nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: {
      user: settings.user,
      pass: settings.pass,
    },
    pool: false,
    connectionTimeout: 8000,
    greetingTimeout: 6000,
    socketTimeout: 12000,
    tls: {
      servername: settings.host,
      rejectUnauthorized: settings.host !== '127.0.0.1' && settings.host !== 'localhost',
    },
  })
  cachedTransporter = { key, transport }
  return transport
}

function buildContent(code: string) {
  const text = `【七巧世界】你的登录验证码：${code}\n\n在登录页面输入这 6 位数字验证码即可登录，10 分钟内有效。\n如果这不是你本人的操作，请忽略此邮件。`
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<body style="margin:0;padding:32px 16px;background:#fbfaf7;font-family:-apple-system,BlinkMacSystemFont,'PingFang SC','Microsoft YaHei',sans-serif;color:#20242e;">
  <div style="max-width:460px;margin:0 auto;background:#ffffff;border-radius:24px;padding:36px 32px;border:1px solid #e9e6df;">
    <div style="font-size:13px;font-weight:700;letter-spacing:0.12em;color:#8a8f9c;">TANGRAM WORLD · 七巧世界</div>
    <h1 style="margin:12px 0 8px;font-size:24px;font-weight:800;">你的登录验证码</h1>
    <p style="margin:0 0 24px;color:#4b5160;font-size:14px;line-height:1.6;">在登录页面输入下方 6 位数字验证码即可登录，10 分钟内有效。</p>
    <div style="font-size:36px;font-weight:800;letter-spacing:8px;background:#f3f1ea;border-radius:16px;padding:18px 0;text-align:center;color:#20242e;">${code}</div>
    <p style="margin:24px 0 0;color:#8a8f9c;font-size:12px;line-height:1.6;">如果这不是你本人的操作，请忽略此邮件。七块板，拼出无限可能。</p>
  </div>
</body>
</html>`
  return { text, html }
}

export async function sendVerificationEmail(email: string, code: string): Promise<{ delivered: boolean; devCode?: string }> {
  const isDev = process.env.NODE_ENV !== 'production' || process.env.EMAIL_DEV_MODE === '1'
  const subject = `【七巧世界】登录验证码：${code}`
  const { text, html } = buildContent(code)

  // 1. 优先 SMTP（如 163 邮箱）
  const smtp = getSmtpSettings()
  if (smtp) {
    try {
      const transport = getTransporter(smtp)
      const info = await transport.sendMail({
        from: `"七巧世界" <${smtp.user}>`,
        to: email,
        subject,
        text,
        html,
      })
      if (info.rejected && info.rejected.length) {
        throw new Error('RECIPIENT_REJECTED')
      }
      return { delivered: true }
    } catch (err) {
      cachedTransporter = null
      const detail = err instanceof Error ? err.message : String(err)
      console.error('[email] SMTP send failed:', detail.slice(0, 300))
      throw new Error('EMAIL_SEND_FAILED')
    }
  }

  // 2. 备选 Resend
  const apiKey = process.env.RESEND_API_KEY
  if (apiKey) {
    const from = process.env.AUTH_EMAIL_FROM || '七巧世界 Tangram World <onboarding@resend.dev>'
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [email], subject, text, html }),
    })
    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      console.error('[email] Resend error:', response.status, detail.slice(0, 300))
      throw new Error('EMAIL_SEND_FAILED')
    }
    return { delivered: true }
  }

  // 3. 本地开发兜底
  if (isDev) return { delivered: false, devCode: code }
  throw new Error('EMAIL_NOT_CONFIGURED')
}
