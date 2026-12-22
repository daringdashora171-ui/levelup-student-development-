'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

function nowISO() {
  return new Date().toISOString();
}

function daysAgoISO(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function newId() {
  return crypto.randomUUID();
}

function seedDB() {
  return {
    profile: {
      name: 'Sharma Fashion Studio',
      category: 'Clothing & Boutique',
      city: 'Jaipur',
      phone: '+91 98765 43210',
      instagram: 'sharmafashionstudio',
      tagline: 'Style that speaks for you',
      defaultLanguage: 'en',
      tone: 'friendly',
      seeded: true
    },
    enquiries: [
      {
        id: newId(),
        name: 'Priya Verma',
        phone: '9829012345',
        product: 'Festive kurta set',
        source: 'instagram',
        status: 'new',
        value: 2400,
        note: 'Asked about size M and delivery before Diwali.',
        createdAt: daysAgoISO(0.2),
        updatedAt: daysAgoISO(0.2)
      },
      {
        id: newId(),
        name: 'Rohit Sharma',
        phone: '9414056789',
        product: 'Cotton shirt — blue',
        source: 'whatsapp',
        status: 'contacted',
        value: 1299,
        note: 'Sent size chart, waiting for confirmation.',
        createdAt: daysAgoISO(1.3),
        updatedAt: daysAgoISO(0.6)
      },
      {
        id: newId(),
        name: 'Anjali Meena',
        phone: '9988776655',
        product: 'Bridal lehenga (rental)',
        source: 'walk-in',
        status: 'followup',
        value: 8500,
        note: 'Wants to try on Saturday evening.',
        createdAt: daysAgoISO(3.1),
        updatedAt: daysAgoISO(1.1)
      },
      {
        id: newId(),
        name: 'Kavita Singh',
        phone: '9871122334',
        product: 'Handblock dupatta',
        source: 'referral',
        status: 'converted',
        value: 899,
        note: 'Referred by Anjali. Picked up on Tuesday.',
        createdAt: daysAgoISO(5.4),
        updatedAt: daysAgoISO(2.0)
      }
    ],
    library: [
      {
        id: newId(),
        type: 'caption',
        language: 'en',
        platform: 'Instagram',
        topic: 'Festive kurta collection',
        headline: 'Caption ready for Instagram',
        sections: [
          {
            title: 'Caption',
            content:
              '✨ Festive kurta collection just landed at Sharma Fashion Studio!\n\nSoft cottons, handblock prints and colours made for celebration.\n\n🎉 Festive offer: Flat 20% off on your first order\n\n✅ Quality you can trust\n✅ Great value for money\n✅ Loved by customers in Jaipur\n\nSend us a message or call +91 98765 43210 to order. DM us "BUY" and we will take care of the rest!\n\n📞 +91 98765 43210  |  📍 Jaipur  |  📸 @sharmafashionstudio'
          }
        ],
        hashtags: ['#Jaipur', '#SmallBusiness', '#LocalBusiness', '#ShopLocal', '#FestiveCollection'],
        mode: 'template',
        createdAt: daysAgoISO(1.5)
      }
    ],
    posters: []
  };
}

let cache = null;

function ensureDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDB() {
  if (cache) return cache;
  ensureDir();
  if (!fs.existsSync(DB_FILE)) {
    cache = seedDB();
    writeDB(cache);
    return cache;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    cache = {
      profile: { ...seedDB().profile, ...(parsed.profile || {}), seeded: false },
      enquiries: Array.isArray(parsed.enquiries) ? parsed.enquiries : [],
      library: Array.isArray(parsed.library) ? parsed.library : [],
      posters: Array.isArray(parsed.posters) ? parsed.posters : []
    };
  } catch (err) {
    cache = seedDB();
    writeDB(cache);
  }
  return cache;
}

function writeDB(db) {
  ensureDir();
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf8');
  fs.renameSync(tmp, DB_FILE);
  cache = db;
}

function saveDB() {
  if (!cache) return;
  writeDB(cache);
}

module.exports = {
  readDB,
  saveDB,
  newId,
  nowISO,
  DATA_DIR
};
