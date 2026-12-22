'use strict';

/**
 * Optional OpenAI-compatible chat completions adapter.
 * The API key can come from the server environment (OPENAI_API_KEY or AI_API_KEY)
 * or, for personal use, from the x-ai-key request header entered in the app.
 */

const { TYPE_LABELS, normLanguage, normTone } = require('./generator');

const DEFAULT_BASE_URL = 'https://api.openai.com/v1';
const DEFAULT_MODEL = 'gpt-4o-mini';

const SECTION_GUIDE = {
  caption: ['Caption', 'Call to action', 'First comment'],
  reels: ['Hook (0-3s)', 'Scene breakdown', 'Voiceover script', 'On-screen text', 'Music & editing tips', 'CTA'],
  hashtags: ['Broad reach', 'Niche / category', 'Local', 'Offer / campaign', 'How to use'],
  product: ['Product title', 'Description', 'Key highlights', 'SEO keywords', 'WhatsApp short version'],
  festival: ['Campaign idea', 'Teaser post', 'Main offer post', 'Story sequence', 'WhatsApp broadcast', '3-day schedule'],
  whatsapp: ['Broadcast message', 'Short version', 'Follow-up message'],
  poster: ['Headline options', 'Sub-headline', 'Offer badge', 'Contact line', 'Design tip'],
  growth: ['Priority moves', "This week's plan", '30-day target'],
  followup: ['Follow-up message', 'Short nudge', 'Next-step tip']
};

function languageName(lang) {
  if (lang === 'hi') return 'Hindi written in Devanagari script';
  if (lang === 'hi-en') return 'Hinglish (Hindi words written in Latin script, natural conversational mix with English)';
  return 'English';
}

function resolveAIConfig(req) {
  const headers = (req && req.headers) || {};
  const envKey = process.env.OPENAI_API_KEY || process.env.AI_API_KEY || '';
  const headerKey = typeof headers['x-ai-key'] === 'string' ? headers['x-ai-key'].trim() : '';
  const apiKey = envKey || headerKey;
  const source = envKey ? 'env' : headerKey ? 'request' : null;

  let baseUrl = DEFAULT_BASE_URL;
  const rawBase =
    (typeof headers['x-ai-base-url'] === 'string' && headers['x-ai-base-url'].trim()) ||
    process.env.AI_BASE_URL ||
    DEFAULT_BASE_URL;
  try {
    const parsed = new URL(rawBase);
    const local = ['localhost', '127.0.0.1'].includes(parsed.hostname);
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && local)) {
      baseUrl = rawBase.replace(/\/+$/, '');
    }
  } catch (_) {
    baseUrl = DEFAULT_BASE_URL;
  }

  const headerModel = typeof headers['x-ai-model'] === 'string' ? headers['x-ai-model'].trim() : '';
  const model = (headerModel || process.env.AI_MODEL || DEFAULT_MODEL).slice(0, 80);
  return { apiKey, source, baseUrl, model, configured: Boolean(apiKey) };
}

function buildMessages(input, profile, ctx) {
  const type = input.type;
  const guide = SECTION_GUIDE[type] || SECTION_GUIDE.caption;
  const lang = normLanguage(input.language || profile.defaultLanguage);
  const tone = normTone(input.tone || profile.tone);
  const system = [
    'You are LocalBiz AI, an expert marketing copywriter for small local businesses in India.',
    'Write natural, culturally relevant copy that sounds like the business owner talking to real customers.',
    'Never invent prices, phone numbers or claims that were not provided.',
    `Write in ${languageName(lang)}.`,
    'Respond with STRICT JSON only, no markdown fences. JSON shape:',
    '{"headline": string, "sections": [{"title": string, "content": string}], "hashtags": [string]}',
    `Use exactly these section titles, in order: ${guide.join(' | ')}.`,
    'Use new lines inside "content" where helpful. Hashtags must start with # and be plain ASCII words.'
  ].join(' ');

  const lines = [
    `Content type: ${TYPE_LABELS[type] || type}`,
    `Tone: ${tone}`,
    `Language: ${lang === 'en' ? 'en' : lang === 'hi' ? 'hi (Devanagari)' : 'hi-en (Hinglish)'}`,
    `Platform: ${ctx.platform}`,
    `Business name: ${ctx.biz}`,
    `Business category: ${ctx.category}`,
    `City: ${ctx.city}`,
    `Phone/WhatsApp: ${ctx.phone || '(not provided)'}`,
    `Instagram: ${ctx.insta ? '@' + ctx.insta : '(not provided)'}`,
    `Topic / product / service: ${ctx.topic}`,
    `Offer or discount: ${ctx.offer || '(none — do not invent one)'}`,
    `Target audience: ${ctx.audience}`,
    `Festival / occasion: ${ctx.festival}`,
    ctx.customerName ? `Customer name: ${ctx.customerName}` : '',
    ctx.status ? `Enquiry status: ${ctx.status}` : '',
    ctx.note ? `Customer note: ${ctx.note}` : '',
    type === 'caption' || type === 'product' ? 'Keep the main caption around 80-130 words.' : '',
    type === 'hashtags' ? 'Provide 18-24 hashtags in the hashtags array.' : 'Provide 5-10 relevant hashtags in the hashtags array.'
  ].filter(Boolean);

  return [
    { role: 'system', content: system },
    { role: 'user', content: lines.join('\n') }
  ];
}

function normalizeAIResult(parsed, fallbackCtx, input) {
  if (!parsed || typeof parsed !== 'object') throw new Error('AI returned an empty response');
  const headline = typeof parsed.headline === 'string' ? parsed.headline.trim().slice(0, 200) : '';
  const sections = Array.isArray(parsed.sections)
    ? parsed.sections
        .filter((s) => s && typeof s.title === 'string' && typeof s.content === 'string')
        .slice(0, 8)
        .map((s) => ({
          title: s.title.trim().slice(0, 80) || 'Content',
          content: s.content.trim().slice(0, 6000)
        }))
        .filter((s) => s.content)
    : [];
  if (!headline || sections.length === 0) {
    throw new Error('AI returned an unexpected format');
  }
  let hashtags = Array.isArray(parsed.hashtags)
    ? parsed.hashtags
        .map((h) => String(h || '').trim())
        .filter(Boolean)
        .map((h) => (h.startsWith('#') ? h : '#' + h))
        .map((h) => h.replace(/[^#A-Za-z0-9_]/g, ''))
        .filter((h) => h.length > 2)
        .slice(0, 30)
    : [];
  hashtags = Array.from(new Set(hashtags));
  return {
    type: input.type,
    label: TYPE_LABELS[input.type] || input.type,
    language: fallbackCtx.language,
    tone: fallbackCtx.tone,
    platform: fallbackCtx.platform,
    topic: fallbackCtx.topic,
    headline,
    sections,
    hashtags
  };
}

async function callAI(config, messages) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const resp = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.apiKey}`
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.8,
        max_tokens: 1600,
        response_format: { type: 'json_object' }
      }),
      signal: controller.signal
    });
    if (!resp.ok) {
      let detail = '';
      try {
        const errBody = await resp.json();
        detail = (errBody && errBody.error && errBody.error.message) || '';
      } catch (_) {
        /* ignore */
      }
      const err = new Error(detail ? `${resp.status}: ${detail}` : `Provider responded with ${resp.status}`);
      err.status = resp.status;
      throw err;
    }
    const data = await resp.json();
    const content =
      data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!content || typeof content !== 'string') throw new Error('Provider returned no content');
    const cleaned = content
      .trim()
      .replace(/^```(?:json)?/i, '')
      .replace(/```$/, '')
      .trim();
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (_) {
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start === -1 || end === -1) throw new Error('Provider did not return valid JSON');
      parsed = JSON.parse(cleaned.slice(start, end + 1));
    }
    return parsed;
  } finally {
    clearTimeout(timer);
  }
}

async function generateWithAI({ config, input, profile, ctx, templateResult }) {
  const messages = buildMessages(input, profile, ctx);
  const parsed = await callAI(config, messages);
  return normalizeAIResult(parsed, templateResult, input);
}

function friendlyAIError(err) {
  if (!err) return 'AI request failed';
  if (err.name === 'AbortError') return 'AI provider timed out';
  const msg = String(err.message || '').replace(/\s+/g, ' ').trim();
  return msg.slice(0, 220) || 'AI request failed';
}

module.exports = {
  resolveAIConfig,
  generateWithAI,
  friendlyAIError
};
