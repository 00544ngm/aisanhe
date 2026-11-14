import tls from 'node:tls';
import net from 'node:net';
import crypto from 'node:crypto';
import { log } from '../log.js';

/**
 * 极简 SMTP 发信器（无第三方依赖）。
 *
 * 支持：TLS（465，SMTP_SECURE=1 默认）或 STARTTLS（587），AUTH LOGIN，
 * UTF-8 主题（RFC 2047 base64）与 UTF-8 正文（base64 传输编码）。
 *
 * 只做「发一封纯文本/简单 HTML 邮件」这一件事，够注册验证码、找回密码、
 * 支付到账通知用。附件、批量、连接池一律不做——需要时再换 nodemailer。
 *
 * 环境变量：
 *   SMTP_HOST / SMTP_PORT / SMTP_SECURE / SMTP_USER / SMTP_PASS
 *   MAIL_FROM（默认 SMTP_USER）、MAIL_FROM_NAME（默认 SanHe AI）
 * 未配置 SMTP_HOST 时 sendMail 返回 { ok:false, reason:'not-configured' }。
 */

const HOST = () => String(process.env.SMTP_HOST || '').trim();
const PORT = () => Number(process.env.SMTP_PORT || (process.env.SMTP_SECURE === '0' ? 587 : 465));
const SECURE = () => process.env.SMTP_SECURE !== '0';
const USER = () => String(process.env.SMTP_USER || '').trim();
const PASS = () => String(process.env.SMTP_PASS || '');
const FROM = () => String(process.env.MAIL_FROM || USER()).trim();
const FROM_NAME = () => String(process.env.MAIL_FROM_NAME || 'SanHe AI').trim();

export function mailerConfigured() {
  return Boolean(HOST() && USER() && PASS() && FROM());
}

const b64 = (value) => Buffer.from(String(value), 'utf8').toString('base64');

function encodeHeader(value) {
  const text = String(value || '');
  // 纯 ASCII 直接放，含非 ASCII 用 RFC 2047
  return /^[\x20-\x7e]*$/.test(text) ? text : `=?UTF-8?B?${b64(text)}?=`;
}

/** 以 CRLF 切分 SMTP 多行响应：直到某行第 4 个字符不是 '-' */
function readResponse(socket, timeoutMs) {
  return new Promise((resolve, reject) => {
    let buffer = '';
    let settled = false;
    const timer = setTimeout(() => finish(new Error('SMTP 响应超时')), timeoutMs);
    const cleanup = () => {
      clearTimeout(timer);
      socket.off('data', onData);
      socket.off('error', onError);
      socket.off('close', onClose);
    };
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      cleanup();
      error ? reject(error) : resolve(value);
    };
    const onData = (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n');
      // 最后一段可能不完整，留在 buffer 里
      buffer = lines.pop() ?? '';
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        if (/^\d{3} /.test(line)) {
          const code = Number(line.slice(0, 3));
          const text = lines.slice(0, i + 1).join('\n');
          if (code >= 400) finish(Object.assign(new Error(`SMTP ${code}: ${text}`), { code }));
          else finish(null, { code, text });
          return;
        }
      }
    };
    const onError = (error) => finish(error);
    const onClose = () => finish(new Error('SMTP 连接被关闭'));
    socket.on('data', onData);
    socket.once('error', onError);
    socket.once('close', onClose);
  });
}

async function command(socket, line, timeoutMs, redact = false) {
  socket.write(line + '\r\n');
  const response = await readResponse(socket, timeoutMs);
  if (!redact) log.debug?.('mail.smtp.cmd', { line: line.slice(0, 20) });
  return response;
}

function connect(timeoutMs) {
  return new Promise((resolve, reject) => {
    const host = HOST();
    const port = PORT();
    const socket = SECURE()
      ? tls.connect({ host, port, servername: host, rejectUnauthorized: true })
      : net.connect({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error('SMTP 连接超时'));
    }, timeoutMs);
    const readyEvent = SECURE() ? 'secureConnect' : 'connect';
    socket.once(readyEvent, () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function buildMessage({ to, subject, text, html }) {
  const boundary = `sanhe_${crypto.randomBytes(8).toString('hex')}`;
  const headers = [
    `From: ${encodeHeader(FROM_NAME())} <${FROM()}>`,
    `To: <${to}>`,
    `Subject: ${encodeHeader(subject)}`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${FROM().split('@')[1] || 'sanhe.local'}>`,
    'MIME-Version: 1.0',
  ];
  let body;
  if (html) {
    headers.push(`Content-Type: multipart/alternative; boundary="${boundary}"`);
    body = [
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      b64(text || ''),
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: base64',
      '',
      b64(html),
      `--${boundary}--`,
      '',
    ].join('\r\n');
  } else {
    headers.push('Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64');
    body = b64(text || '');
  }
  return headers.join('\r\n') + '\r\n\r\n' + body + '\r\n';
}

export async function sendMail({ to, subject, text, html, timeoutMs = 20_000 }) {
  if (!mailerConfigured()) return { ok: false, reason: 'not-configured' };
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(to || ''))) return { ok: false, reason: 'bad-recipient' };

  let socket;
  try {
    socket = await connect(timeoutMs);
    await readResponse(socket, timeoutMs);                      // 220 greeting
    await command(socket, `EHLO ${process.env.SMTP_EHLO_NAME || 'sanhe.local'}`, timeoutMs);

    if (!SECURE()) {
      await command(socket, 'STARTTLS', timeoutMs);
      socket = await new Promise((resolve, reject) => {
        const secured = tls.connect({ socket, servername: HOST(), rejectUnauthorized: true }, () => resolve(secured));
        secured.once('error', reject);
      });
      await command(socket, `EHLO ${process.env.SMTP_EHLO_NAME || 'sanhe.local'}`, timeoutMs);
    }

    await command(socket, 'AUTH LOGIN', timeoutMs);
    await command(socket, b64(USER()), timeoutMs, true);
    await command(socket, b64(PASS()), timeoutMs, true);

    await command(socket, `MAIL FROM:<${FROM()}>`, timeoutMs);
    await command(socket, `RCPT TO:<${to}>`, timeoutMs);
    await command(socket, 'DATA', timeoutMs);
    socket.write(buildMessage({ to, subject, text, html }) + '\r\n.\r\n');
    const done = await readResponse(socket, timeoutMs);
    await command(socket, 'QUIT', 3000).catch(() => null);
    log.info('mail.smtp.sent', { to, subject, code: done.code });
    return { ok: true, code: done.code };
  } catch (error) {
    const message = error?.message || String(error);
    log.warn('mail.smtp.failed', { to, message });
    return { ok: false, reason: 'smtp-error', message };
  } finally {
    try { socket?.end(); } catch { /* noop */ }
    try { socket?.destroy(); } catch { /* noop */ }
  }
}

export async function verifyMailer() {
  if (!mailerConfigured()) return { ok: false, reason: 'not-configured', host: HOST() || null, user: USER() || null };
  let socket;
  try {
    socket = await connect(15_000);
    const greeting = await readResponse(socket, 15_000);
    await command(socket, `EHLO ${process.env.SMTP_EHLO_NAME || 'sanhe.local'}`, 15_000);
    if (!SECURE()) {
      await command(socket, 'STARTTLS', 15_000);
      socket = await new Promise((resolve, reject) => {
        const secured = tls.connect({ socket, servername: HOST(), rejectUnauthorized: true }, () => resolve(secured));
        secured.once('error', reject);
      });
      await command(socket, `EHLO ${process.env.SMTP_EHLO_NAME || 'sanhe.local'}`, 15_000);
    }
    await command(socket, 'AUTH LOGIN', 15_000);
    await command(socket, b64(USER()), 15_000, true);
    await command(socket, b64(PASS()), 15_000, true);
    await command(socket, 'QUIT', 3000).catch(() => null);
    return { ok: true, host: HOST(), port: PORT(), secure: SECURE(), user: USER(), greeting: greeting.text.split('\n')[0] };
  } catch (error) {
    return { ok: false, reason: 'smtp-error', message: error?.message || String(error), host: HOST(), port: PORT(), secure: SECURE(), user: USER() };
  } finally {
    try { socket?.end(); } catch { /* noop */ }
    try { socket?.destroy(); } catch { /* noop */ }
  }
}
