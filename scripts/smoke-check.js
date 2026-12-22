'use strict';

/**
 * Smoke regression check for LocalBiz AI.
 * Starts the real server on an ephemeral port with a throwaway DATA_DIR and
 * verifies profile, multilingual generation, library, enquiries, follow-up,
 * WhatsApp link/unconfigured send, posters and insights end to end.
 */

const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function assert(cond, msg) {
  if (!cond) throw new Error('Assertion failed: ' + msg);
}

async function waitForServer(baseUrl, child) {
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) throw new Error(`Server exited early with code ${child.exitCode}`);
    try {
      const r = await fetch(baseUrl + '/api/health');
      if (r.ok) return;
    } catch (_) {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Server did not become ready in time');
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'localbiz-data-'));
  const port = 3900 + Math.floor(Math.random() * 500);
  const baseUrl = `http://127.0.0.1:${port}`;

  const env = {
    ...process.env,
    PORT: String(port),
    HOST: '127.0.0.1',
    DATA_DIR: tmpDir,
    NODE_ENV: 'test'
  };
  // Force template mode so the check never depends on external credentials.
  delete env.OPENAI_API_KEY;
  delete env.AI_API_KEY;
  delete env.TWILIO_ACCOUNT_SID;
  delete env.TWILIO_AUTH_TOKEN;
  delete env.TWILIO_WHATSAPP_FROM;

  const child = spawn(process.execPath, [path.join(ROOT, 'server.js')], {
    cwd: ROOT,
    env,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let serverLog = '';
  child.stdout.on('data', (d) => (serverLog += d));
  child.stderr.on('data', (d) => (serverLog += d));

  const results = [];
  const check = async (name, fn) => {
    try {
      await fn();
      results.push({ name, ok: true });
      console.log(`ok - ${name}`);
    } catch (err) {
      results.push({ name, ok: false, err });
      console.log(`not ok - ${name}: ${err.message}`);
    }
  };

  const json = async (method, route, body) => {
    const r = await fetch(baseUrl + route, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined
    });
    const data = await r.json().catch(() => ({}));
    return { status: r.status, data };
  };

  try {
    await waitForServer(baseUrl, child);

    let bootstrap;
    await check('health + bootstrap returns seeded workspace and capabilities', async () => {
      const r = await json('GET', '/api/bootstrap');
      assert(r.status === 200, 'bootstrap status 200');
      bootstrap = r.data;
      assert(bootstrap.profile && bootstrap.profile.name, 'profile present');
      assert(Array.isArray(bootstrap.enquiries) && bootstrap.enquiries.length >= 4, 'seeded enquiries');
      assert(Array.isArray(bootstrap.library), 'library array');
      assert(bootstrap.capabilities && bootstrap.capabilities.aiConfigured === false, 'ai not configured');
      assert(bootstrap.capabilities.whatsappDirect === false, 'whatsapp direct not configured');
      assert(bootstrap.insights && typeof bootstrap.insights.score === 'number', 'insight score');
    });

    await check('profile update persists and validates', async () => {
      const r = await json('PUT', '/api/profile', {
        name: 'Meena Handicrafts',
        category: 'Handmade & Crafts',
        city: 'Udaipur',
        phone: '+91 90000 11122',
        instagram: '@meenahandicrafts',
        tagline: 'Handmade with love',
        defaultLanguage: 'hi-en',
        tone: 'friendly'
      });
      assert(r.status === 200 && r.data.profile.name === 'Meena Handicrafts', 'profile saved');
      const bad = await json('PUT', '/api/profile', { name: '' });
      assert(bad.status === 400, 'empty name rejected');
    });

    await check('all studio content types generate in en, hi and hi-en', async () => {
      const types = bootstrap.meta.types;
      assert(types.length >= 8, 'at least 8 studio types');
      for (const language of ['en', 'hi', 'hi-en']) {
        for (const type of types) {
          const r = await json('POST', '/api/generate', {
            type,
            language,
            topic: 'Hand-painted diaries',
            offer: 'Flat 20% off',
            festival: 'Diwali',
            platform: 'Instagram',
            customerName: 'Priya'
          });
          assert(r.status === 200, `${type}/${language} status 200`);
          assert(r.data.mode === 'template', `${type}/${language} template mode`);
          assert(r.data.headline && r.data.headline.length > 3, `${type}/${language} headline`);
          assert(Array.isArray(r.data.sections) && r.data.sections.length >= 3, `${type}/${language} sections`);
          assert(r.data.sections.every((s) => s.title && s.content.trim().length > 10), `${type}/${language} section content`);
          if (type !== 'whatsapp' && type !== 'followup') {
            assert(r.data.hashtags.length >= 5, `${type}/${language} hashtags`);
          }
          if (language === 'hi') {
            const joined = r.data.sections.map((s) => s.content).join(' ');
            assert(/[\u0900-\u097F]/.test(joined), `${type}/hi contains Devanagari`);
          }
          if (language === 'hi-en') {
            const joined = r.data.sections.map((s) => s.content).join(' ');
            assert(!/[\u0900-\u097F]/.test(joined), `${type}/hi-en has no Devanagari`);
          }
        }
      }
    });

    await check('invalid content type rejected with 400', async () => {
      const r = await json('POST', '/api/generate', { type: 'hack', language: 'en' });
      assert(r.status === 400, 'invalid type 400');
    });

    let savedItem;
    await check('library save, list and delete', async () => {
      const gen = await json('POST', '/api/generate', {
        type: 'caption',
        language: 'en',
        topic: 'Hand-painted diaries',
        offer: 'Flat 20% off',
        platform: 'Instagram'
      });
      const r = await json('POST', '/api/library', {
        type: gen.data.type,
        language: gen.data.language,
        platform: gen.data.platform,
        topic: gen.data.topic,
        headline: gen.data.headline,
        sections: gen.data.sections,
        hashtags: gen.data.hashtags,
        mode: gen.data.mode
      });
      assert(r.status === 201 && r.data.item.id, 'library item created');
      savedItem = r.data.item;
      const del = await json('DELETE', `/api/library/${savedItem.id}`);
      assert(del.status === 200, 'library item deleted');
    });

    let enquiryId;
    await check('enquiry create, validate, patch status and delete', async () => {
      const bad = await json('POST', '/api/enquiries', { name: 'A', phone: '12', product: 'Diary' });
      assert(bad.status === 400, 'short phone rejected');
      const created = await json('POST', '/api/enquiries', {
        name: 'Sunita Rao',
        phone: '9876501234',
        product: 'Hand-painted diary',
        source: 'instagram',
        value: 1499,
        note: 'Wants gift wrap'
      });
      assert(created.status === 201, 'enquiry created');
      enquiryId = created.data.enquiry.id;
      const patched = await json('PATCH', `/api/enquiries/${enquiryId}`, { status: 'contacted' });
      assert(patched.status === 200 && patched.data.enquiry.status === 'contacted', 'status updated');
      const invalid = await json('PATCH', `/api/enquiries/${enquiryId}`, { status: 'bogus' });
      assert(invalid.status === 400, 'invalid status rejected');
      const list = await json('GET', '/api/enquiries');
      assert(list.data.enquiries.some((e) => e.id === enquiryId), 'enquiry listed');
    });

    await check('AI follow-up message generated for enquiry with wa.me link', async () => {
      const r = await json('POST', `/api/enquiries/${enquiryId}/followup`, { language: 'hi', offer: 'Flat 20% off' });
      assert(r.status === 200, 'followup status 200');
      assert(r.data.message && r.data.message.includes('Sunita'), 'message personalised');
      assert(/[\u0900-\u097F]/.test(r.data.message), 'followup in Hindi');
      assert(r.data.waLink.startsWith('https://wa.me/919876501234?text='), 'wa.me link built');
    });

    await check('WhatsApp send reports not configured with usable link', async () => {
      const r = await json('POST', '/api/whatsapp/send', {
        to: '9876501234',
        message: 'Hello from LocalBiz AI'
      });
      assert(r.status === 200, 'status 200');
      assert(r.data.sent === false && r.data.configured === false, 'not configured reported');
      assert(r.data.waLink.includes('wa.me/919876501234'), 'link present');
    });

    await check('poster thumbnail saved, listed and deleted', async () => {
      const png1x1 =
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const created = await json('POST', '/api/posters', {
        title: 'Diwali sale poster',
        template: 'festival',
        language: 'hi',
        palette: 'saffron',
        thumbnail: png1x1
      });
      assert(created.status === 201 && created.data.poster.id, 'poster created');
      const bad = await json('POST', '/api/posters', { title: 'x', thumbnail: 'not-an-image' });
      assert(bad.status === 400, 'invalid thumbnail rejected');
      const del = await json('DELETE', `/api/posters/${created.data.poster.id}`);
      assert(del.status === 200, 'poster deleted');
    });

    await check('insights recomputed after activity', async () => {
      const r = await json('GET', '/api/insights');
      assert(r.status === 200, 'insights 200');
      assert(r.data.score >= 0 && r.data.score <= 100, 'score in range');
      assert(Array.isArray(r.data.tips) && r.data.tips.length > 0, 'tips present');
      assert(r.data.stats.total >= 5, 'total enquiries includes created one');
    });

    await check('enquiry delete works', async () => {
      const del = await json('DELETE', `/api/enquiries/${enquiryId}`);
      assert(del.status === 200, 'deleted');
    });
  } catch (err) {
    results.push({ name: 'setup', ok: false, err });
    console.error('not ok - setup:', err.message);
    if (serverLog) console.error(serverLog);
  } finally {
    child.kill();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length > 0) {
    if (serverLog) console.error('\nServer log:\n' + serverLog);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
