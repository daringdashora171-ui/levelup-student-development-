'use strict';

const path = require('path');
const express = require('express');
const store = require('./lib/store');
const generator = require('./lib/generator');
const { resolveAIConfig, generateWithAI, friendlyAIError } = require('./lib/ai');
const { sendWhatsApp, buildWaLink, twilioConfigured } = require('./lib/whatsapp');
const { computeInsights, computeStats } = require('./lib/insights');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

/* ---------------------------- middleware ---------------------------- */

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com data:",
      "img-src 'self' data: blob: https:",
      "connect-src 'self'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'self'"
    ].join('; ')
  );
  next();
});

app.use(express.json({ limit: '8mb' }));

/* ----------------------------- helpers ------------------------------ */

const STATUSES = ['new', 'contacted', 'followup', 'converted', 'lost'];
const SOURCES = ['whatsapp', 'instagram', 'walk-in', 'phone', 'referral', 'facebook', 'other'];

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  return err;
}

function cleanStr(v, max = 160) {
  if (v == null) return '';
  return String(v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function sanitizeDigitsPhone(v, max = 20) {
  return String(v == null ? '' : v)
    .replace(/[^\d+ -]/g, '')
    .trim()
    .slice(0, max);
}

function validateEnquiryPayload(body, { partial = false } = {}) {
  const out = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(body || {}, k);

  if (!partial || has('name')) {
    const name = cleanStr(body.name, 80);
    if (!name) throw badRequest('Customer name is required.');
    out.name = name;
  }
  if (!partial || has('phone')) {
    const phone = sanitizeDigitsPhone(body.phone);
    const digits = phone.replace(/\D/g, '');
    if (!phone || digits.length < 7 || digits.length > 15) {
      throw badRequest('Please enter a valid phone number (7–15 digits).');
    }
    out.phone = phone;
  }
  if (!partial || has('product')) {
    const product = cleanStr(body.product, 140);
    if (!product) throw badRequest('Product or service interest is required.');
    out.product = product;
  }
  if (!partial || has('source')) {
    const source = cleanStr(body.source, 20).toLowerCase() || 'whatsapp';
    if (!SOURCES.includes(source)) throw badRequest('Invalid enquiry source.');
    out.source = source;
  }
  if (!partial || has('status')) {
    const status = cleanStr(body.status, 20).toLowerCase() || 'new';
    if (!STATUSES.includes(status)) throw badRequest('Invalid enquiry status.');
    out.status = status;
  }
  if (!partial || has('value')) {
    const raw = body.value === '' || body.value == null ? 0 : Number(body.value);
    if (!Number.isFinite(raw) || raw < 0 || raw > 100000000) {
      throw badRequest('Estimated value must be a valid positive number.');
    }
    out.value = Math.round(raw * 100) / 100;
  }
  if (!partial || has('note')) {
    out.note = cleanStr(body.note, 500);
  }
  return out;
}

function validateGenerationInput(body) {
  const type = cleanStr(body && body.type, 30) || 'caption';
  if (!generator.CONTENT_TYPES.includes(type)) {
    throw badRequest(`Unknown content type. Use one of: ${generator.CONTENT_TYPES.join(', ')}.`);
  }
  return {
    type,
    topic: cleanStr(body.topic, 140),
    offer: cleanStr(body.offer, 100),
    audience: cleanStr(body.audience, 120),
    festival: cleanStr(body.festival, 60),
    tone: generator.normTone(body.tone),
    language: generator.normLanguage(body.language),
    platform: cleanStr(body.platform, 40),
    variant: Number.isFinite(Number(body.variant)) ? Number(body.variant) : Math.random(),
    customerName: cleanStr(body.customerName, 80),
    status: cleanStr(body.status, 30),
    note: cleanStr(body.note, 200)
  };
}

async function runGeneration(input, req, profile) {
  const template = generator.generateContent(input, profile);
  const config = resolveAIConfig(req);
  if (!config.configured) {
    return { result: template, mode: 'template', model: null, aiConfigured: false };
  }
  try {
    const ctx = {
      language: template.language,
      tone: template.tone,
      platform: template.platform,
      topic: template.topic
    };
    const aiResult = await generateWithAI({ config, input, profile, ctx, templateResult: template });
    return { result: aiResult, mode: 'ai', model: config.model, aiConfigured: true };
  } catch (err) {
    if (process.env.NODE_ENV !== 'test') {
      console.warn('[LocalBiz AI] AI provider request failed:', String(err && err.message).slice(0, 200));
    }
    return {
      result: template,
      mode: 'template',
      model: config.model,
      aiConfigured: true,
      aiError: friendlyAIError(err),
      aiFailed: true
    };
  }
}

/* ------------------------------ routes ------------------------------ */

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'localbiz-ai', version: '1.0.0' });
});

function capabilities(req) {
  const config = resolveAIConfig(req);
  return {
    aiConfigured: config.configured,
    aiServerConfigured: Boolean(process.env.OPENAI_API_KEY || process.env.AI_API_KEY),
    aiModel: config.model,
    aiBaseUrl: config.baseUrl,
    whatsappDirect: twilioConfigured()
  };
}

app.get('/api/bootstrap', (req, res) => {
  const db = store.readDB();
  const insights = computeInsights({
    profile: db.profile,
    enquiries: db.enquiries,
    library: db.library,
    posters: db.posters
  });
  res.json({
    profile: db.profile,
    enquiries: db.enquiries,
    library: db.library,
    posters: db.posters,
    insights,
    capabilities: capabilities(req),
    meta: { types: generator.STUDIO_TYPES, languages: generator.LANGUAGES, tones: generator.TONES }
  });
});

/* -- profile -- */

app.put('/api/profile', (req, res) => {
  const db = store.readDB();
  const body = req.body || {};
  const next = { ...db.profile };
  const limits = {
    name: 80,
    category: 80,
    city: 60,
    phone: 30,
    instagram: 60,
    tagline: 140,
    countryCode: 6
  };
  for (const key of Object.keys(limits)) {
    if (Object.prototype.hasOwnProperty.call(body, key)) {
      next[key] = cleanStr(body[key], limits[key]);
    }
  }
  if (Object.prototype.hasOwnProperty.call(body, 'defaultLanguage')) {
    next.defaultLanguage = generator.normLanguage(body.defaultLanguage);
  }
  if (Object.prototype.hasOwnProperty.call(body, 'tone')) {
    next.tone = generator.normTone(body.tone);
  }
  if (!next.name) throw badRequest('Business name is required.');
  if (!next.countryCode) next.countryCode = '+91';
  if (!/^\+\d{1,4}$/.test(next.countryCode)) throw badRequest('Country code must look like +91.');
  next.seeded = false;
  db.profile = next;
  store.saveDB();
  res.json({ profile: db.profile });
});

/* -- content generation -- */

app.post('/api/generate', async (req, res, next) => {
  try {
    const db = store.readDB();
    const input = validateGenerationInput(req.body || {});
    const out = await runGeneration(input, req, db.profile);
    res.json({
      ...out.result,
      mode: out.mode,
      model: out.model,
      aiConfigured: out.aiConfigured,
      ...(out.aiError ? { aiError: out.aiError, aiFailed: true } : {})
    });
  } catch (err) {
    next(err);
  }
});

/* -- content library -- */

app.post('/api/library', (req, res) => {
  const db = store.readDB();
  const body = req.body || {};
  const type = cleanStr(body.type, 30) || 'caption';
  if (!generator.CONTENT_TYPES.includes(type)) throw badRequest('Invalid content type.');
  const headline = cleanStr(body.headline, 200);
  if (!headline) throw badRequest('Headline is required.');
  const sections = Array.isArray(body.sections)
    ? body.sections
        .slice(0, 12)
        .map((s) => ({
          title: cleanStr(s && s.title, 80) || 'Content',
          content: String((s && s.content) || '').trim().slice(0, 6000)
        }))
        .filter((s) => s.content)
    : [];
  if (sections.length === 0) throw badRequest('At least one content section is required.');
  const hashtags = Array.isArray(body.hashtags)
    ? Array.from(
        new Set(
          body.hashtags
            .map((h) => cleanStr(h, 50))
            .filter(Boolean)
            .map((h) => (h.startsWith('#') ? h : '#' + h))
        )
      ).slice(0, 40)
    : [];
  const item = {
    id: store.newId(),
    type,
    language: generator.normLanguage(body.language),
    platform: cleanStr(body.platform, 40),
    topic: cleanStr(body.topic, 140),
    headline,
    sections,
    hashtags,
    mode: body.mode === 'ai' ? 'ai' : 'template',
    createdAt: store.nowISO()
  };
  db.library.unshift(item);
  if (db.library.length > 200) db.library = db.library.slice(0, 200);
  store.saveDB();
  res.status(201).json({ item });
});

app.delete('/api/library/:id', (req, res) => {
  const db = store.readDB();
  const before = db.library.length;
  db.library = db.library.filter((x) => x.id !== req.params.id);
  if (db.library.length === before) {
    return res.status(404).json({ error: 'Content item not found.' });
  }
  store.saveDB();
  res.json({ ok: true });
});

/* -- enquiries CRM -- */

app.get('/api/enquiries', (req, res) => {
  const db = store.readDB();
  const status = cleanStr(req.query.status, 20).toLowerCase();
  const list = status && STATUSES.includes(status) ? db.enquiries.filter((e) => e.status === status) : db.enquiries;
  res.json({ enquiries: list, stats: computeStats(db.enquiries) });
});

app.post('/api/enquiries', (req, res) => {
  const db = store.readDB();
  const payload = validateEnquiryPayload(req.body || {});
  const now = store.nowISO();
  const enquiry = {
    id: store.newId(),
    ...payload,
    createdAt: now,
    updatedAt: now
  };
  db.enquiries.unshift(enquiry);
  store.saveDB();
  res.status(201).json({ enquiry, stats: computeStats(db.enquiries) });
});

app.patch('/api/enquiries/:id', (req, res) => {
  const db = store.readDB();
  const idx = db.enquiries.findIndex((e) => e.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Enquiry not found.' });
  const payload = validateEnquiryPayload(req.body || {}, { partial: true });
  db.enquiries[idx] = {
    ...db.enquiries[idx],
    ...payload,
    updatedAt: store.nowISO()
  };
  store.saveDB();
  res.json({ enquiry: db.enquiries[idx], stats: computeStats(db.enquiries) });
});

app.delete('/api/enquiries/:id', (req, res) => {
  const db = store.readDB();
  const before = db.enquiries.length;
  db.enquiries = db.enquiries.filter((e) => e.id !== req.params.id);
  if (db.enquiries.length === before) return res.status(404).json({ error: 'Enquiry not found.' });
  store.saveDB();
  res.json({ ok: true, stats: computeStats(db.enquiries) });
});

app.post('/api/enquiries/:id/followup', async (req, res, next) => {
  try {
    const db = store.readDB();
    const idx = db.enquiries.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Enquiry not found.' });
    const enquiry = db.enquiries[idx];
    const body = req.body || {};
    const input = validateGenerationInput({
      type: 'followup',
      topic: enquiry.product,
      language: body.language || db.profile.defaultLanguage,
      tone: db.profile.tone,
      offer: body.offer || '',
      customerName: enquiry.name,
      status: enquiry.status,
      note: enquiry.note,
      platform: 'WhatsApp',
      variant: Math.random()
    });
    const out = await runGeneration(input, req, db.profile);
    const message = (out.result.sections[0] && out.result.sections[0].content) || '';
    const waLink = buildWaLink(enquiry.phone, message, db.profile);
    enquiry.lastFollowUpAt = store.nowISO();
    store.saveDB();
    res.json({
      enquiry,
      content: out.result,
      message,
      waLink,
      mode: out.mode,
      aiError: out.aiError || null
    });
  } catch (err) {
    next(err);
  }
});

/* -- WhatsApp -- */

app.post('/api/whatsapp/send', async (req, res, next) => {
  try {
    const db = store.readDB();
    const to = sanitizeDigitsPhone(req.body && req.body.to);
    const message = String((req.body && req.body.message) || '').trim().slice(0, 3500);
    if (!to) throw badRequest('Recipient phone number is required.');
    if (!message) throw badRequest('Message is required.');
    const result = await sendWhatsApp({ to, message, profile: db.profile });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/whatsapp/link', (req, res) => {
  const db = store.readDB();
  const to = sanitizeDigitsPhone(req.body && req.body.to);
  const message = String((req.body && req.body.message) || '').slice(0, 3500);
  if (!to) throw badRequest('Recipient phone number is required.');
  res.json({ waLink: buildWaLink(to, message, db.profile) });
});

/* -- posters -- */

app.post('/api/posters', (req, res) => {
  const db = store.readDB();
  const body = req.body || {};
  const title = cleanStr(body.title, 100) || 'Promo poster';
  const thumbnail = String(body.thumbnail || '');
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(thumbnail) || thumbnail.length > 1200000) {
    throw badRequest('Poster thumbnail must be a base64 PNG/JPEG/WebP image under 900 KB.');
  }
  const poster = {
    id: store.newId(),
    title,
    template: cleanStr(body.template, 40) || 'festival',
    language: generator.normLanguage(body.language),
    palette: cleanStr(body.palette, 30) || 'saffron',
    thumbnail,
    createdAt: store.nowISO()
  };
  db.posters.unshift(poster);
  if (db.posters.length > 60) db.posters = db.posters.slice(0, 60);
  store.saveDB();
  res.status(201).json({ poster });
});

app.delete('/api/posters/:id', (req, res) => {
  const db = store.readDB();
  const before = db.posters.length;
  db.posters = db.posters.filter((p) => p.id !== req.params.id);
  if (db.posters.length === before) return res.status(404).json({ error: 'Poster not found.' });
  store.saveDB();
  res.json({ ok: true });
});

/* -- insights -- */

app.get('/api/insights', (req, res) => {
  const db = store.readDB();
  res.json(
    computeInsights({
      profile: db.profile,
      enquiries: db.enquiries,
      library: db.library,
      posters: db.posters
    })
  );
});

/* --------------------------- static assets -------------------------- */

app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', maxAge: 0 }));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

/* --------------------------- error handler -------------------------- */

app.use((err, req, res, _next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request is too large.' });
  }
  const status = Number(err && err.status) || 500;
  const message =
    status >= 500 && !(err && err.status)
      ? 'Something went wrong on the server. Please try again.'
      : String((err && err.message) || 'Request failed.');
  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error('[LocalBiz AI] error:', String((err && err.stack) || err).slice(0, 400));
  }
  res.status(status).json({ error: message });
});

if (require.main === module) {
  app.listen(PORT, HOST, () => {
    console.log(`LocalBiz AI listening on http://${HOST}:${PORT}`);
  });
}

module.exports = app;
