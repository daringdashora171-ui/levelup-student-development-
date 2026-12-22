'use strict';

/**
 * WhatsApp messaging helpers.
 * Default: build a wa.me deep link so any owner can send from their own WhatsApp.
 * Optional: send directly through Twilio's WhatsApp API when credentials are set
 * (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_WHATSAPP_FROM).
 */

function normalizePhone(raw, countryCode = '+91') {
  let digits = String(raw || '').replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) digits = digits.slice(1);
  digits = digits.replace(/\D/g, '');
  if (digits.length === 10) digits = String(countryCode || '+91').replace(/\D/g, '') + digits;
  if (digits.startsWith('0') && digits.length === 11) digits = String(countryCode || '+91').replace(/\D/g, '') + digits.slice(1);
  return digits;
}

function buildWaLink(rawPhone, message, profile = {}) {
  const digits = normalizePhone(rawPhone, profile.countryCode);
  const text = encodeURIComponent(String(message || '').slice(0, 3500));
  if (!digits) return '';
  return `https://wa.me/${digits}${text ? `?text=${text}` : ''}`;
}

function twilioConfig() {
  const sid = process.env.TWILIO_ACCOUNT_SID || '';
  const token = process.env.TWILIO_AUTH_TOKEN || '';
  const from = process.env.TWILIO_WHATSAPP_FROM || '';
  return { sid, token, from, configured: Boolean(sid && token && from) };
}

function twilioConfigured() {
  return twilioConfig().configured;
}

async function sendWhatsApp({ to, message, profile }) {
  const cfg = twilioConfig();
  const waLink = buildWaLink(to, message, profile);
  if (!cfg.configured) {
    return {
      sent: false,
      configured: false,
      waLink,
      detail:
        'Direct WhatsApp sending is not configured on the server. Add TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_WHATSAPP_FROM in Settings → Environment variables, or use the WhatsApp link to send from your phone.'
    };
  }
  const digits = normalizePhone(to, profile && profile.countryCode);
  if (!digits || digits.length < 10) {
    const err = new Error('Please enter a valid customer phone number.');
    err.status = 400;
    throw err;
  }
  const toField = `whatsapp:+${digits}`;
  const fromField = cfg.from.startsWith('whatsapp:') ? cfg.from : `whatsapp:${cfg.from}`;
  const params = new URLSearchParams({ To: toField, From: fromField, Body: String(message || '').slice(0, 3500) });
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(cfg.sid)}/Messages.json`;
  const auth = Buffer.from(`${cfg.sid}:${cfg.token}`).toString('base64');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: params.toString(),
      signal: controller.signal
    });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const err = new Error((data && data.message) || `Twilio responded with ${resp.status}`);
      err.status = resp.status === 400 ? 400 : 502;
      throw err;
    }
    return { sent: true, configured: true, sid: data.sid || null, status: data.status || 'queued', waLink };
  } catch (err) {
    if (err.name === 'AbortError') {
      const e = new Error('WhatsApp provider timed out. Please try again.');
      e.status = 504;
      throw e;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { normalizePhone, buildWaLink, sendWhatsApp, twilioConfigured };
