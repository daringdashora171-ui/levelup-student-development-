'use strict';

/**
 * LocalBiz AI — multilingual content engine.
 * Deterministic, high-quality template generation used directly when no AI
 * provider key is configured, and as a graceful fallback when an AI call fails.
 * Supports English (en), Hindi in Devanagari (hi) and Hinglish (hi-en).
 */

const CONTENT_TYPES = [
  'caption',
  'reels',
  'hashtags',
  'product',
  'festival',
  'whatsapp',
  'poster',
  'growth',
  'followup'
];
const STUDIO_TYPES = CONTENT_TYPES.filter((t) => t !== 'followup');
const LANGUAGES = ['en', 'hi', 'hi-en'];
const TONES = ['friendly', 'premium', 'urgent', 'funny'];

const TYPE_LABELS = {
  caption: 'Social media caption',
  reels: 'Instagram Reels script',
  hashtags: 'Hashtag pack',
  product: 'Product description',
  festival: 'Festival campaign',
  whatsapp: 'WhatsApp broadcast',
  poster: 'Poster copy',
  growth: 'Business growth ideas',
  followup: 'Customer follow-up message'
};

function clean(v, max = 300) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function normLanguage(lang) {
  const v = String(lang || 'en').toLowerCase().trim();
  if (['hi', 'hindi', 'हिंदी', 'हिन्दी'].includes(v)) return 'hi';
  if (['hi-en', 'hinglish', 'hi_en', 'hindi-english'].includes(v)) return 'hi-en';
  return 'en';
}

function normTone(tone) {
  const v = String(tone || 'friendly').toLowerCase().trim();
  return TONES.includes(v) ? v : 'friendly';
}

function pick(arr, seed) {
  const s = Number.isFinite(seed) ? seed : Math.random();
  const idx = Math.floor(((s % 1) + 1) % 1 * arr.length) % arr.length;
  return arr[idx];
}

function titleCase(words) {
  return words
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

function slugWords(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

function buildHashtags(ctx) {
  const city = titleCase(slugWords(ctx.city).slice(0, 2).join(' ')) || 'India';
  const catWords = slugWords(ctx.category);
  const cat = titleCase(catWords.slice(0, 2).join(' ')) || 'LocalBusiness';
  const topicWords = slugWords(ctx.topic).slice(0, 3);
  const topicTag = titleCase(topicWords.join(' '));
  const offerTag = ctx.offer ? titleCase(slugWords(ctx.offer).slice(0, 2).join(' ')) : '';
  const list = [
    `#${city}`,
    `#${city}Business`,
    `#${city}${cat}`,
    `#${cat}`,
    `#${city}Local`,
    `#${city}Shop`,
    `#${cat}${city}`,
    '#SmallBusinessIndia',
    '#SupportLocal',
    '#ShopLocal',
    '#LocalBusiness',
    '#MadeInIndia',
    '#IndianSmallBusiness',
    '#VocalForLocal',
    '#SmallBizLove',
    '#BusinessGrowth'
  ];
  if (topicTag) {
    list.unshift(`#${topicTag}`, `#${topicTag}${city}`, `#${cat}${topicTag}`);
  }
  if (offerTag) {
    list.push(`#${offerTag}`, `#${city}${offerTag}`, `#${offerTag}${cat}`);
  }
  return Array.from(new Set(list.filter((h) => /^#[A-Za-z0-9\u0900-\u097F]{2,40}$/.test(h)))).slice(0, 24);
}

function buildContext(input, profile) {
  const lang = normLanguage(input.language || profile.defaultLanguage);
  const tone = normTone(input.tone || profile.tone);
  const seedBase = Number.isFinite(Number(input.variant)) ? Number(input.variant) : Math.random();
  const biz = clean(profile.name, 80) || (lang === 'hi' ? 'आपका बिज़नेस' : 'Your Business');
  const category = clean(profile.category, 80) || 'local business';
  const city =
    clean(profile.city, 60) || (lang === 'hi' ? 'आपके शहर' : lang === 'hi-en' ? 'aapke city' : 'your city');
  const phone = clean(profile.phone, 30);
  const insta = clean(profile.instagram, 60).replace(/^@/, '');
  const defaultTopic =
    lang === 'hi'
      ? 'हमारे नए कलेक्शन'
      : lang === 'hi-en'
        ? 'hamara naya collection'
        : 'our new arrivals';
  const topic = clean(input.topic, 140) || defaultTopic;
  const offer = clean(input.offer, 100);
  const audience =
    clean(input.audience, 120) ||
    (lang === 'hi' ? `${city} के ग्राहक` : lang === 'hi-en' ? `${city} ke customers` : `customers in ${city}`);
  const festival =
    clean(input.festival, 60) ||
    (lang === 'hi' ? 'त्योहारों का सीज़न' : lang === 'hi-en' ? 'festive season' : 'the festive season');
  const platform = clean(input.platform, 40) || 'Instagram';
  const customerName = clean(input.customerName, 80);
  const status = clean(input.status, 30);
  const note = clean(input.note, 200);
  return {
    lang,
    tone,
    seedBase,
    biz,
    category,
    city,
    phone,
    insta,
    topic,
    offer,
    audience,
    festival,
    platform,
    customerName,
    status,
    note,
    contact: contactLine({ phone, city, insta })
  };
}

function contactLine({ phone, city, insta }) {
  const bits = [];
  if (phone) bits.push(`📞 ${phone}`);
  bits.push(`📍 ${city}`);
  if (insta) bits.push(`📸 @${insta}`);
  return bits.join('  |  ');
}

/* ------------------------------------------------------------------ */
/* Caption                                                             */
/* ------------------------------------------------------------------ */

function captionContent(ctx) {
  const { lang, tone, topic, biz, city, offer, phone, contact, seedBase } = ctx;
  if (lang === 'hi') {
    const hooks = {
      friendly: [`✨ ${topic} अब ${biz} पर उपलब्ध है!`, `मिलिए ${topic} से — आपकी नई पसंद!`],
      premium: [`पेश है ${topic} — बेहतरीन क्वालिटी, खास आपके लिए।`, `${topic} — जो हर नज़र को रोक दे।`],
      urgent: [`⏳ ${topic} जल्दी बिक रहा है — स्टॉक सीमित!`, `आखिरी मौका! ${topic} का स्टॉक खत्म होने वाला है।`],
      funny: [`सावधान! ${topic} देखकर लोग पूछेंगे — "ये कहां से लिया?" 😄`, `बटुआ बोला — "${topic} ले लो, मज़ा आ जाएगा!" 😅`]
    };
    const hook = pick(hooks[tone], seedBase + 0.11);
    const benefit =
      tone === 'premium'
        ? 'हर डिटेल पर ध्यान, हर बार भरोसेमंद क्वालिटी।'
        : 'बेहतरीन क्वालिटी, ईमानदार दाम और आपके अपने शहर में।';
    const cta =
      tone === 'urgent'
        ? `जल्दी करें — ${phone || 'हमें'} पर कॉल करें या अभी DM में "NOW" लिखें!`
        : `ऑर्डर करने के लिए WhatsApp करें या ${phone || 'कॉल करें'}. DM में "BUY" लिखें, बाकी हम संभाल लेंगे!`;
    const bullets = [
      offer ? `स्पेशल ऑफर: ${offer}` : 'भरोसेमंद क्वालिटी',
      'बेहतरीन कीमत में शानदार प्रोडक्ट',
      `${city} के ग्राहकों की पहली पसंद`
    ];
    const caption = `${hook}\n\n${topic} — ${benefit}${offer ? `\n\n🎉 ${offer}` : ''}\n\n✅ ${bullets.join('\n✅ ')}\n\n${cta}\n\n${contact}`;
    return {
      headline: 'सोशल मीडिया कैप्शन तैयार है',
      sections: [
        { title: 'कैप्शन', content: caption },
        { title: 'कॉल टू एक्शन', content: cta },
        {
          title: 'पहला कमेंट',
          content: `ऑर्डर के लिए आज ही DM करें या ${phone || 'हमें'} पर कॉल करें। ${offer ? `${offer} — सीमित समय के लिए!` : 'स्टॉक सीमित है!'}`
        }
      ],
      hashtags: buildHashtags(ctx)
    };
  }

  if (lang === 'hi-en') {
    const hooks = {
      friendly: [`✨ ${topic} ab ${biz} par available hai!`, `Say hello to ${topic} — aapki nayi favourite cheez!`],
      premium: [`Introducing ${topic} — quality jo aapko pasand aayegi.`, `${topic} — style aur quality ka perfect combo.`],
      urgent: [`⏳ ${topic} stock limited hai — jaldi karo!`, `Last chance! ${topic} almost out of stock hai.`],
      funny: [`Warning: ${topic} dekh ke compliments milenge, taiyaar raho 😄`, `Wallet bola — "${topic} le lo, mood ban jayega!" 😅`]
    };
    const hook = pick(hooks[tone], seedBase + 0.11);
    const benefit =
      tone === 'premium'
        ? 'Har detail par dhyan, har baar consistent quality.'
        : 'Best quality, honest price aur aapke hi city mein.';
    const cta =
      tone === 'urgent'
        ? `Jaldi karo — ${phone || 'call'} par call karein ya abhi DM mein "NOW" likho!`
        : `Order karne ke liye WhatsApp karo ya ${phone || 'call karein'}. DM mein "BUY" likho, hum sab set kar denge!`;
    const bullets = [
      offer ? `Special offer: ${offer}` : 'Trusted quality',
      'Best value for money',
      `${city} ke customers ki first choice`
    ];
    const caption = `${hook}\n\n${topic} — ${benefit}${offer ? `\n\n🎉 ${offer}` : ''}\n\n✅ ${bullets.join('\n✅ ')}\n\n${cta}\n\n${contact}`;
    return {
      headline: 'Social media caption ready hai',
      sections: [
        { title: 'Caption', content: caption },
        { title: 'Call to action', content: cta },
        {
          title: 'First comment',
          content: `Order ke liye DM karo ya ${phone || 'call karein'}. ${offer ? `${offer} — limited time ke liye!` : 'Stock limited hai!'}`
        }
      ],
      hashtags: buildHashtags(ctx)
    };
  }

  const hooks = {
    friendly: [`✨ ${topic} just landed at ${biz}!`, `Say hello to ${topic} — your new favourite.`],
    premium: [`Introducing ${topic} — crafted for those who notice the details.`, `Elevate the everyday with ${topic}.`],
    urgent: [`⏳ ${topic} won't stay in stock long!`, `Last chance alert 🚨 ${topic} is moving fast.`],
    funny: [`Warning: ${topic} may cause serious compliments. 😄`, `Your wallet called. It wants ${topic}. 😅`]
  };
  const hook = pick(hooks[tone], seedBase + 0.11);
  const benefit =
    tone === 'premium'
      ? 'Thoughtful details, reliable quality, timeless appeal.'
      : 'Great quality, honest pricing and service you can count on.';
  const cta =
    tone === 'urgent'
      ? `Hurry — call ${phone || 'us'} or DM "NOW" before it's gone!`
      : `Send us a message or call ${phone || 'us'} to order. DM us "BUY" and we'll take care of the rest!`;
  const bullets = [
    offer ? `Limited-time offer: ${offer}` : 'Quality you can trust',
    'Great value for money',
    `Loved by customers in ${city}`
  ];
  const caption = `${hook}\n\n${topic} — ${benefit}${offer ? `\n\n🎉 ${offer}` : ''}\n\n✅ ${bullets.join('\n✅ ')}\n\n${cta}\n\n${contact}`;
  return {
    headline: `Caption ready for ${ctx.platform}`,
    sections: [
      { title: 'Caption', content: caption },
      { title: 'Call to action', content: cta },
      {
        title: 'First comment',
        content: `DM us or call ${phone || 'us'} to order today. ${offer ? `${offer} — limited time only!` : 'Limited stock available!'}`
      }
    ],
    hashtags: buildHashtags(ctx)
  };
}

/* ------------------------------------------------------------------ */
/* Reels script                                                        */
/* ------------------------------------------------------------------ */

function reelsContent(ctx) {
  const { lang, topic, biz, city, offer, phone, seedBase } = ctx;
  if (lang === 'hi') {
    const hook = pick(
      [`POV: आपको मिल गया वो ${topic} जो आप ढूंढ रहे थे!`, `${topic} — एक नज़र में दिल चुरा ले!`],
      seedBase + 0.23
    );
    return {
      headline: 'Instagram Reels स्क्रिप्ट तैयार है',
      sections: [
        { title: 'हुक (0–3 सेकंड)', content: `"${hook}" — ${topic} का क्लोज़-अप दिखाएं और बोल्ड टेक्स्ट ओवरले लगाएं।` },
        {
          title: 'सीन ब्रेकडाउन',
          content: [
            '0–3s — हुक: प्रोडक्ट का क्लोज़-अप + बोल्ड टेक्स्ट। तेज़ ज़ूम या स्पिन से शुरुआत करें।',
            `3–8s — समस्या: "क्या आप भी ढूंढ रहे हैं परफेक्ट ${ctx.category}?" — रिलेटेबल टेक्स्ट दिखाएं।`,
            `8–16s — रिवील: स्मूथ ट्रांज़िशन में ${topic} दिखाएं — 2–3 एंगल, डिटेल और टेक्सचर।`,
            `16–24s — भरोसा: ${city} के किसी खुश ग्राहक की झलक या शॉप की शूटिंग।`,
            `24–30s — ऑफर + CTA: ${offer ? offer : 'स्पेशल ऑफर'} दिखाएं और स्क्रीन पर "DM करें" + ${phone || 'नंबर'} लिखें।`
          ].join('\n')
        },
        {
          title: 'वॉइसओवर स्क्रिप्ट',
          content: `"${hook}"\n"लेकिन असली बात ये है — ${topic} बनाया गया है ${ctx.audience} को ध्यान में रखकर। बेहतरीन क्वालिटी, बेहतरीन कीमत।"\n"${offer ? `और इस समय ${offer} चल रहा है!` : 'स्टॉक सीमित है, इसलिए देर न करें।'}"\n"ऑर्डर करने के लिए अभी DM करें या ${phone || 'कॉल करें'}. ${biz}, ${city}."`
        },
        {
          title: 'ऑन-स्क्रीन टेक्स्ट',
          content: `• "${hook}"\n• "${topic}"\n• "${offer || 'स्टॉक सीमित है'}"\n• "DM करें या ${phone || 'कॉल करें'}"`
        },
        {
          title: 'म्यूज़िक और एडिटिंग टिप्स',
          content:
            '• ट्रेंडिंग अपबीट ऑडियो चुनें, वॉइसओवर साफ सुनाई दे (म्यूज़िक 20% वॉल्यूम)।\n• 9:16 वर्टिकल (1080×1920), हर 2–3 सेकंड में कट।\n• स्क्रीन पर कैप्शन ज़रूर लगाएं, पहले 3 सेकंड में हुक।\n• पहले 3 सेकंड में किसी भी स्थिर शॉट से बचें।'
        },
        { title: 'CTA', content: `अभी DM करें या ${phone || 'कॉल करें'} — "${topic}" आपका इंतज़ार कर रहा है!` }
      ],
      hashtags: buildHashtags(ctx)
    };
  }

  if (lang === 'hi-en') {
    const hook = pick(
      [`POV: Aapko mil gaya wo ${topic} jo aap dhoondh rahe the!`, `${topic} — ek look mein dil le jaye!`],
      seedBase + 0.23
    );
    return {
      headline: 'Instagram Reels script ready hai',
      sections: [
        { title: 'Hook (0–3 sec)', content: `"${hook}" — ${topic} ka close-up dikhao aur bold text overlay lagao.` },
        {
          title: 'Scene breakdown',
          content: [
            '0–3s — Hook: Product close-up + bold text. Fast zoom ya spin se start karo.',
            `3–8s — Problem: "Kya aap bhi dhoondh rahe ho perfect ${ctx.category}?" — relatable text dikhao.`,
            `8–16s — Reveal: Smooth transition mein ${topic} dikhao — 2–3 angles, details aur texture.`,
            `16–24s — Proof: ${city} ke khush customer ki reaction ya shop ki quick shot.`,
            `24–30s — Offer + CTA: ${offer ? offer : 'Special offer'} dikhao aur screen par "DM karo" + ${phone || 'number'} likho.`
          ].join('\n')
        },
        {
          title: 'Voiceover script',
          content: `"${hook}"\n"Par asli baat ye hai — ${topic} ko banaya gaya hai ${ctx.audience} ko dhyan mein rakhte hue. Best quality, best price."\n"${offer ? `Aur abhi ${offer} chal raha hai!` : 'Stock limited hai, so der mat karo.'}"\n"Order karne ke liye abhi DM karo ya ${phone || 'call karein'}. ${biz}, ${city}."`
        },
        {
          title: 'On-screen text',
          content: `• "${hook}"\n• "${topic}"\n• "${offer || 'Stock limited hai'}"\n• "DM karo ya ${phone || 'call karein'}"`
        },
        {
          title: 'Music & editing tips',
          content:
            '• Trending upbeat audio chuno, voiceover clear ho (music 20% volume).\n• 9:16 vertical (1080×1920), har 2–3 sec mein cut.\n• On-screen captions lagao, pehle 3 sec mein hook.\n• Pehle 3 sec mein static shot se bacho.'
        },
        {
          title: 'CTA',
          content: `Abhi DM karo ya ${phone || 'call karein'} — "${topic}" aapka intezaar kar raha hai!`
        }
      ],
      hashtags: buildHashtags(ctx)
    };
  }

  const hook = pick(
    [`POV: You just found the ${topic} you've been searching for.`, `${topic} — one look is all it takes.`],
    seedBase + 0.23
  );
  return {
    headline: 'Instagram Reels script ready',
    sections: [
      { title: 'Hook (0–3s)', content: `"${hook}" — open with a close-up of ${topic} and bold text overlay.` },
      {
        title: 'Scene breakdown',
        content: [
          '0–3s — Hook: Close-up of the product + bold text overlay. Start with a fast zoom or spin.',
          `3–8s — Problem: "Still searching for the perfect ${ctx.category}?" — show a relatable before-moment.`,
          `8–16s — Reveal: Smooth transition to ${topic}. Show 2–3 angles, details and texture.`,
          `16–24s — Proof: Quick cut of a happy customer in ${city} or a behind-the-counter shot.`,
          `24–30s — Offer + CTA: ${offer ? offer : 'Highlight your special offer'} and overlay "DM to order" + ${phone || 'your number'}.`
        ].join('\n')
      },
      {
        title: 'Voiceover script',
        content: `"${hook}"\n"But here's the thing — ${topic} is made with ${ctx.audience} in mind. Great quality, honest price."\n"${offer ? `And right now, ${offer}!` : 'Stock is limited, so don\\'t wait too long.'}"\n"DM us or call ${phone || 'us'} to order. ${biz}, ${city}."`
      },
      {
        title: 'On-screen text',
        content: `• "${hook}"\n• "${topic}"\n• "${offer || 'Limited stock available'}"\n• "DM to order — ${phone || 'call us'}"`
      },
      {
        title: 'Music & editing tips',
        content:
          '• Use a trending upbeat audio and keep voiceover clear (music at 20% volume).\n• Film vertical 9:16 (1080×1920) and cut every 2–3 seconds.\n• Burn on-screen captions and hook within the first 3 seconds.\n• Avoid a static first frame.'
      },
      { title: 'CTA', content: `DM now or call ${phone || 'us'} — "${topic}" is waiting for you!` }
    ],
    hashtags: buildHashtags(ctx)
  };
}

/* ------------------------------------------------------------------ */
/* Hashtags                                                            */
/* ------------------------------------------------------------------ */

function hashtagsContent(ctx) {
  const all = buildHashtags(ctx);
  const city = titleCase(slugWords(ctx.city).slice(0, 2).join(' ')) || 'India';
  const cat = titleCase(slugWords(ctx.category).slice(0, 2).join(' ')) || 'LocalBusiness';
  const broad = ['#SmallBusinessIndia', '#SupportLocal', '#ShopLocal', '#LocalBusiness', '#MadeInIndia', '#VocalForLocal', '#IndianSmallBusiness'];
  const niche = [`#${cat}`, `#${cat}${city}`, `#${cat}Lovers`, `#${cat}Style`, `#${cat}Online`];
  const local = [`#${city}`, `#${city}Business`, `#${city}Local`, `#${city}Shop`, `#${city}${cat}`, `#${city}Diaries`];
  const campaign = [`#${city}Sale`, `#ShopLocal${city}`];
  if (ctx.offer) campaign.push(`#${titleCase(slugWords(ctx.offer).slice(0, 2).join(' '))}`, `#Offer${city}`);
  if (ctx.festival) campaign.push(`#${titleCase(slugWords(ctx.festival).slice(0, 2).join(' '))}Sale`);
  return {
    headline:
      ctx.lang === 'hi'
        ? 'हैशटैग पैक तैयार है'
        : ctx.lang === 'hi-en'
          ? 'Hashtag pack ready hai'
          : 'Hashtag pack ready',
    sections: [
      { title: ctx.lang === 'hi' ? 'ब्रॉड रीच' : 'Broad reach', content: broad.join(' ') },
      { title: ctx.lang === 'hi' ? 'निच / कैटेगरी' : 'Niche / category', content: niche.join(' ') },
      { title: ctx.lang === 'hi' ? 'लोकल' : 'Local', content: local.join(' ') },
      { title: ctx.lang === 'hi' ? 'ऑफर / कैंपेन' : 'Offer / campaign', content: campaign.join(' ') },
      {
        title: ctx.lang === 'hi' ? 'कैसे इस्तेमाल करें' : 'How to use',
        content: `Copy 8–12 tags per post: 3 broad + 4 niche + 3 local + 2 campaign. Rotate sets every post so reach stays fresh.`
      }
    ],
    hashtags: all
  };
}

/* ------------------------------------------------------------------ */
/* Product description                                                 */
/* ------------------------------------------------------------------ */

function productContent(ctx) {
  const { lang, topic, biz, city, offer, phone, category } = ctx;
  if (lang === 'hi') {
    return {
      headline: 'प्रोडक्ट डिस्क्रिप्शन तैयार है',
      sections: [
        { title: 'प्रोडक्ट टाइटल', content: `${topic} — भरोसेमंद क्वालिटी | ${biz}, ${city}` },
        {
          title: 'डिस्क्रिप्शन',
          content: `${topic} चुनिए और हर मौके पर दिखिए सबसे अलग। ${biz} का यह प्रोडक्ट ${ctx.audience} की पसंद और ज़रूरत को ध्यान में रखकर बनाया गया है। मजबूत क्वालिटी, बारीक फिनिशिंग और आरामदायक अनुभव — हर बार भरोसा दिलाता है। ${offer ? `अभी ${offer} का लाभ उठाइए। ` : ''}स्टॉक सीमित है, इसलिए आज ही ऑर्डर करें।`
        },
        {
          title: 'मुख्य विशेषताएं',
          content: `• बेहतरीन क्वालिटी के मटेरियल से बना\n• टिकाऊ और आरामदायक\n• रोज़मर्रा और खास मौकों, दोनों के लिए परफेक्ट\n• ${city} में भरोसेमंद सर्विस और तेज़ डिलीवरी\n• ${offer || 'सीमित समय के लिए खास कीमत'}`
        },
        {
          title: 'SEO कीवर्ड्स',
          content: `best ${category} in ${city}, ${topic} online, ${topic} price, buy ${category} near me, ${biz}`
        },
        {
          title: 'WhatsApp शॉर्ट वर्जन',
          content: `नमस्ते! ${biz} से ${topic} अब उपलब्ध है। ${offer ? `${offer} चल रहा है। ` : ''}ऑर्डर करने के लिए रिप्लाई करें या ${phone || 'कॉल करें'}. 📍 ${city}`
        }
      ],
      hashtags: buildHashtags(ctx)
    };
  }
  if (lang === 'hi-en') {
    return {
      headline: 'Product description ready hai',
      sections: [
        { title: 'Product title', content: `${topic} — Trusted quality | ${biz}, ${city}` },
        {
          title: 'Description',
          content: `${topic} lo aur har occasion par alag dikho. ${biz} ka ye product ${ctx.audience} ki pasand aur zaroorat ko dhyan mein rakh ke banaya gaya hai. Strong quality, fine finishing aur comfortable experience — hamesha bharosa dilata hai. ${offer ? `Abhi ${offer} ka fayda uthao. ` : ''}Stock limited hai, so aaj hi order karo.`
        },
        {
          title: 'Key highlights',
          content: `• Best quality material se bana\n• Durable aur comfortable\n• Daily use aur special occasions, dono ke liye perfect\n• ${city} mein trusted service aur fast delivery\n• ${offer || 'Limited time special price'}`
        },
        {
          title: 'SEO keywords',
          content: `best ${category} in ${city}, ${topic} online, ${topic} price, buy ${category} near me, ${biz}`
        },
        {
          title: 'WhatsApp short version',
          content: `Hi! ${biz} se ${topic} ab available hai. ${offer ? `${offer} chal raha hai. ` : ''}Order karne ke liye reply karo ya ${phone || 'call karein'}. 📍 ${city}`
        }
      ],
      hashtags: buildHashtags(ctx)
    };
  }
  return {
    headline: 'Product description ready',
    sections: [
      { title: 'Product title', content: `${topic} — Quality You Can Trust | ${biz}, ${city}` },
      {
        title: 'Description',
        content: `${topic} is made for people who want quality without the premium price tag. Crafted with ${ctx.audience} in mind, every piece is checked for finish, comfort and durability before it reaches you. ${offer ? `Right now you can grab it with ${offer}. ` : ''}Thoughtfully designed, easy to use and backed by friendly local service in ${city}. Limited stock available — order today and see the difference for yourself.`
      },
      {
        title: 'Key highlights',
        content: `• Made from quality materials for everyday use\n• Durable finish with careful attention to detail\n• Perfect for daily use and special occasions\n• Trusted local service with fast delivery in ${city}\n• ${offer || 'Special pricing for a limited time'}`
      },
      {
        title: 'SEO keywords',
        content: `best ${category} in ${city}, ${topic} online, ${topic} price, buy ${category} near me, ${biz}`
      },
      {
        title: 'WhatsApp short version',
        content: `Hi! ${topic} is now available at ${biz}. ${offer ? `${offer} is running now. ` : ''}Reply to this message or call ${phone || 'us'} to order. 📍 ${city}`
      }
    ],
    hashtags: buildHashtags(ctx)
  };
}

/* ------------------------------------------------------------------ */
/* Festival campaign                                                   */
/* ------------------------------------------------------------------ */

function festivalContent(ctx) {
  const { lang, topic, biz, city, festival, offer, phone, contact } = ctx;
  const deal = offer || (lang === 'hi' ? 'त्योहार स्पेशल ऑफर' : lang === 'hi-en' ? 'festival special offer' : 'a festive special offer');
  if (lang === 'hi') {
    return {
      headline: `${festival} कैंपेन तैयार है`,
      sections: [
        { title: 'कैंपेन आइडिया', content: `${festival} को ${biz} का सबसे बड़ा मौका बनाइए — "त्योहार की तैयारी, ${city} की पसंद" थीम के साथ ${topic} और ${deal} को सोशल मीडिया + WhatsApp पर पांच दिन तक प्रचारित करें।` },
        { title: 'टीज़र पोस्ट', content: `🎉 ${festival} की तैयारियां शुरू! ${biz} में जल्द आ रहा है कुछ खास — ${topic} के साथ बेहतरीन ऑफर। बने रहिए, कल खुलासा! 👀\n\n${contact}` },
        { title: 'मेन ऑफर पोस्ट', content: `✨ ${festival} स्पेशल — ${topic} पर ${deal}! ✨\n\nइस त्योहार पर अपनों को दीजिए खास तोहफा। सीमित स्टॉक, सीमित समय — पहले आओ, पहले पाओ।\n\n📲 ऑर्डर के लिए WhatsApp करें या ${phone || 'कॉल करें'}. DM में "FESTIVE" लिखें!\n\n${contact}` },
        { title: 'स्टोरी सीक्वेंस', content: `स्टोरी 1: "क्या आपने ${festival} की शॉपिंग शुरू की?" (पोल स्टिकर)\nस्टोरी 2: ${topic} का रिवील + "${deal}"\nस्टोरी 3: "सीमित स्टॉक! स्वाइप अप करके ऑर्डर करें" (लिंक/WhatsApp स्टिकर)` },
        { title: 'WhatsApp ब्रॉडकास्ट', content: `नमस्ते! 🙏 ${biz}, ${city} से ${festival} की खास पेशकश — ${topic} पर ${deal}. ऑर्डर करने के लिए इस संदेश का जवाब दें या ${phone || 'कॉल करें'}. स्टॉक सीमित है!` },
        { title: '3-दिन का शेड्यूल', content: `दिन 1: टीज़र पोस्ट + स्टोरी पोल\nदिन 2: मेन ऑफर पोस्ट + WhatsApp ब्रॉडकास्ट\nदिन 3: लास्ट-चांस रिमाइंडर + कस्टमर रिव्यू शेयर करें` }
      ],
      hashtags: buildHashtags({ ...ctx, festival })
    };
  }
  if (lang === 'hi-en') {
    return {
      headline: `${festival} campaign ready hai`,
      sections: [
        { title: 'Campaign idea', content: `${festival} ko ${biz} ka sabse bada moment banaiye — "Festival ki taiyari, ${city} ki pasand" theme ke saath ${topic} aur ${deal} ko social media + WhatsApp par 5 din tak promote karein.` },
        { title: 'Teaser post', content: `🎉 ${festival} ki taiyari shuru! ${biz} mein jald aa raha hai kuch khaas — ${topic} ke saath best offer. Bane rahiye, kal reveal hoga! 👀\n\n${contact}` },
        { title: 'Main offer post', content: `✨ ${festival} Special — ${topic} par ${deal}! ✨\n\nIs festival par apno ko dijiye khaas gift. Stock limited, time limited — pehle aao, pehle pao.\n\n📲 Order karne ke liye WhatsApp karo ya ${phone || 'call karein'}. DM mein "FESTIVE" likho!\n\n${contact}` },
        { title: 'Story sequence', content: `Story 1: "Kya aapne ${festival} ki shopping shuru ki?" (poll sticker)\nStory 2: ${topic} ka reveal + "${deal}"\nStory 3: "Stock limited! Swipe up karke order karo" (link/WhatsApp sticker)` },
        { title: 'WhatsApp broadcast', content: `Namaste! 🙏 ${biz}, ${city} se ${festival} ki khaas offer — ${topic} par ${deal}. Order karne ke liye is message ka reply karo ya ${phone || 'call karein'}. Stock limited hai!` },
        { title: '3-day schedule', content: `Day 1: Teaser post + story poll\nDay 2: Main offer post + WhatsApp broadcast\nDay 3: Last-chance reminder + customer review share karein` }
      ],
      hashtags: buildHashtags({ ...ctx, festival })
    };
  }
  return {
    headline: `${festival} campaign ready`,
    sections: [
      { title: 'Campaign idea', content: `Turn ${festival} into ${biz}'s biggest moment — use the theme "Festival ready, ${city} approved" and promote ${topic} with ${deal} across social media and WhatsApp for 5 days.` },
      { title: 'Teaser post', content: `🎉 ${festival} prep is officially on! Something special is coming to ${biz} — ${topic} with our best offer yet. Stay tuned, big reveal tomorrow! 👀\n\n${contact}` },
      { title: 'Main offer post', content: `✨ ${festival} Special — ${topic} with ${deal}! ✨\n\nGive your loved ones something they'll actually use this festive season. Limited stock, limited time — first come, first served.\n\n📲 Order on WhatsApp or call ${phone || 'us'}. DM "FESTIVE" to reserve yours!\n\n${contact}` },
      { title: 'Story sequence', content: `Story 1: "Have you started your ${festival} shopping?" (poll sticker)\nStory 2: Reveal ${topic} + "${deal}"\nStory 3: "Limited stock! Swipe up / tap to order" (link or WhatsApp sticker)` },
      { title: 'WhatsApp broadcast', content: `Hello! 🙏 Here is ${biz}, ${city} with our ${festival} offer — ${deal} on ${topic}. Reply to this message or call ${phone || 'us'} to order. Stock is limited!` },
      { title: '3-day schedule', content: `Day 1: Teaser post + story poll\nDay 2: Main offer post + WhatsApp broadcast\nDay 3: Last-chance reminder + share a customer review` }
    ],
    hashtags: buildHashtags({ ...ctx, festival })
  };
}

/* ------------------------------------------------------------------ */
/* WhatsApp broadcast                                                  */
/* ------------------------------------------------------------------ */

function whatsappContent(ctx) {
  const { lang, topic, biz, city, offer, phone, festival } = ctx;
  if (lang === 'hi') {
    return {
      headline: 'WhatsApp ब्रॉडकास्ट संदेश तैयार है',
      sections: [
        {
          title: 'ब्रॉडकास्ट संदेश',
          content: `नमस्ते! 🙏\n${biz}, ${city} से एक खास अपडेट — ${topic} अब उपलब्ध है!${offer ? `\n\n🎉 ${offer}` : ''}\n\n✨ क्वालिटी जो भरोसा दिलाए\n🚚 तेज़ डिलीवरी, ${city} में\n💬 ऑर्डर के लिए इस संदेश का जवाब दें या ${phone || 'कॉल करें'}\n\nधन्यवाद, ${biz}\n(रिसीव करने के लिए "STOP" लिखें)`
        },
        {
          title: 'शॉर्ट वर्जन',
          content: `${biz}: ${topic} अब उपलब्ध है${offer ? ` — ${offer}` : ''}. ऑर्डर के लिए रिप्लाई करें या ${phone || 'कॉल करें'}.`
        },
        {
          title: 'फॉलो-अप संदेश',
          content: `नमस्ते! आपने ${topic} के बारे में पूछा था। अभी भी उपलब्ध है${offer ? ` और ${offer} चल रहा है` : ''}. क्या मैं आपकी ऑर्डर में मदद करूं? — ${biz}`
        }
      ],
      hashtags: []
    };
  }
  if (lang === 'hi-en') {
    return {
      headline: 'WhatsApp broadcast message ready hai',
      sections: [
        {
          title: 'Broadcast message',
          content: `Namaste! 🙏\n${biz}, ${city} se ek khaas update — ${topic} ab available hai!${offer ? `\n\n🎉 ${offer}` : ''}\n\n✨ Quality jo bharosa dilaye\n🚚 Fast delivery in ${city}\n💬 Order karne ke liye is message ka reply karo ya ${phone || 'call karein'}\n\nThanks, ${biz}\n(Opt out ke liye "STOP" likhein)`
        },
        {
          title: 'Short version',
          content: `${biz}: ${topic} ab available hai${offer ? ` — ${offer}` : ''}. Order ke liye reply karo ya ${phone || 'call karein'}.`
        },
        {
          title: 'Follow-up message',
          content: `Hi! Aapne ${topic} ke baare mein poocha tha. Abhi bhi available hai${offer ? ` aur ${offer} chal raha hai` : ''}. Kya main aapki order mein help karun? — ${biz}`
        }
      ],
      hashtags: []
    };
  }
  return {
    headline: 'WhatsApp broadcast message ready',
    sections: [
      {
        title: 'Broadcast message',
        content: `Hello! 👋\nQuick update from ${biz}, ${city} — ${topic} is now available!${offer ? `\n\n🎉 ${offer}` : ''}\n\n✨ Quality you can trust\n🚚 Fast delivery in ${city}\n💬 Reply to this message or call ${phone || 'us'} to order\n\nThanks,\n${biz}\n(Reply "STOP" to opt out)`
      },
      {
        title: 'Short version',
        content: `${biz}: ${topic} is available now${offer ? ` — ${offer}` : ''}. Reply here or call ${phone || 'us'} to order.`
      },
      {
        title: 'Follow-up message',
        content: `Hi! You asked about ${topic} — it's still available${offer ? ` and ${offer} is on` : ''}. Shall I help you place the order? — ${biz}`
      }
    ],
    hashtags: []
  };
}

/* ------------------------------------------------------------------ */
/* Poster copy                                                         */
/* ------------------------------------------------------------------ */

function posterContent(ctx) {
  const { lang, topic, biz, city, offer, phone, contact, seedBase } = ctx;
  if (lang === 'hi') {
    return {
      headline: 'पोस्टर कॉपी तैयार है',
      sections: [
        {
          title: 'हेडलाइन विकल्प',
          content: [
            `${topic} — अब ${biz} पर!`,
            `${city} की नई पसंद: ${topic}`,
            `धमाका! ${topic} सिर्फ ${biz} पर`
          ].join('\n')
        },
        { title: 'सब-हेडलाइन', content: `बेहतरीन क्वालिटी, भरोसेमंद दाम | ${biz}, ${city}` },
        { title: 'ऑफर बैज', content: offer || pick(['नया लॉन्च', 'स्पेशल ऑफर', 'स्टॉक सीमित'], seedBase) },
        { title: 'संपर्क लाइन', content: contact },
        { title: 'डिज़ाइन टिप', content: 'गहरे रंग के बैकग्राउंड पर बोल्ड सफेद टेक्स्ट और ऑफर बैज के लिए कॉन्ट्रास्ट कलर चुनें। फोटो पर हल्का डार्क ग्रेडिएंट लगाएं।' }
      ],
      hashtags: buildHashtags(ctx)
    };
  }
  if (lang === 'hi-en') {
    return {
      headline: 'Poster copy ready hai',
      sections: [
        {
          title: 'Headline options',
          content: [
            `${topic} — ab ${biz} par!`,
            `${city} ki nayi pasand: ${topic}`,
            `Dhamaka! ${topic} sirf ${biz} par`
          ].join('\n')
        },
        { title: 'Sub-headline', content: `Best quality, honest price | ${biz}, ${city}` },
        { title: 'Offer badge', content: offer || pick(['New Launch', 'Special Offer', 'Limited Stock'], seedBase) },
        { title: 'Contact line', content: contact },
        { title: 'Design tip', content: 'Dark background par bold white text aur offer badge ke liye contrast colour chuno. Photo par halka dark gradient lagao.' }
      ],
      hashtags: buildHashtags(ctx)
    };
  }
  return {
    headline: 'Poster copy ready',
    sections: [
      {
        title: 'Headline options',
        content: [`${topic} — now at ${biz}!`, `${city}'s new favourite: ${topic}`, `Big news! ${topic} only at ${biz}`].join('\n')
      },
      { title: 'Sub-headline', content: `Quality you trust, prices you love | ${biz}, ${city}` },
      { title: 'Offer badge', content: offer || pick(['New Launch', 'Special Offer', 'Limited Stock'], seedBase) },
      { title: 'Contact line', content: contact },
      { title: 'Design tip', content: 'Use bold white text on a dark background and a high-contrast colour for the offer badge. Add a soft dark gradient over the photo so text stays readable.' }
    ],
    hashtags: buildHashtags(ctx)
  };
}

/* ------------------------------------------------------------------ */
/* Growth ideas                                                        */
/* ------------------------------------------------------------------ */

function categoryTips(ctx) {
  const cat = ctx.category.toLowerCase();
  const match = (...keys) => keys.some((k) => cat.includes(k));
  const tips = {
    fashion: {
      en: 'Share 3 reels a week: styling tip, new arrival reveal, and a customer try-on clip.',
      hi: 'हफ्ते में 3 रील्स डालें: स्टाइलिंग टिप, नया प्रोडक्ट रिवील और ग्राहक की ट्राय-ऑन क्लिप।',
      'hi-en': 'Hafte mein 3 reels daalo: styling tip, new arrival reveal aur customer try-on clip.'
    },
    food: {
      en: 'Post a 15-second kitchen or plating video daily at 12 PM and 7 PM — food reels drive most walk-ins.',
      hi: 'रोज़ 12 बजे और 7 बजे 15 सेकंड का किचन या प्लेटिंग वीडियो डालें — फूड रील्स से सबसे ज़्यादा ग्राहक आते हैं।',
      'hi-en': 'Roz 12 PM aur 7 PM par 15-second kitchen ya plating video daalo — food reels se sabse zyada walk-ins aate hain.'
    },
    beauty: {
      en: 'Offer a free 5-minute consultation and post before/after transformations with client permission.',
      hi: 'मुफ्त 5 मिनट का कंसल्टेशन दें और ग्राहक की अनुमति से बिफोर/आफ्टर तस्वीरें पोस्ट करें।',
      'hi-en': 'Free 5-minute consultation offer karo aur client permission ke saath before/after photos post karo.'
    },
    grocery: {
      en: 'Create a weekly WhatsApp broadcast of fresh arrivals and start free home delivery above a minimum order.',
      hi: 'हर हफ्ते ताज़ा सामान की WhatsApp ब्रॉडकास्ट भेजें और एक न्यूनतम ऑर्डर पर मुफ्त होम डिलीवरी शुरू करें।',
      'hi-en': 'Weekly WhatsApp broadcast se fresh arrivals bhejo aur minimum order par free home delivery start karo.'
    },
    electronics: {
      en: 'Post short demo videos comparing features and bundle accessories with every purchase.',
      hi: 'फीचर्स की तुलना करते छोटे डेमो वीडियो पोस्ट करें और हर खरीदारी के साथ एक्सेसरीज़ का कॉम्बो ऑफर दें।',
      'hi-en': 'Features compare karte chhote demo videos post karo aur har purchase ke saath accessory bundle do.'
    },
    jewellery: {
      en: 'Showcase bridal and gifting sets with close-up sparkle shots and offer free cleaning twice a year.',
      hi: 'ब्राइडल और गिफ्टिंग सेट्स की क्लोज़-अप स्पार्कल शॉट्स दिखाएं और साल में दो बार मुफ्त क्लीनिंग दें।',
      'hi-en': 'Bridal aur gifting sets ke close-up sparkle shots dikhao aur saal mein do baar free cleaning do.'
    },
    education: {
      en: 'Post a free daily tip or mini-lesson and share student results with parent testimonials.',
      hi: 'रोज़ एक मुफ्त टिप या मिनी-लेसन पोस्ट करें और छात्रों के रिजल्ट अभिभावकों की प्रतिक्रिया के साथ शेयर करें।',
      'hi-en': 'Daily ek free tip ya mini-lesson post karo aur student results parents ke testimonial ke saath share karo.'
    },
    fitness: {
      en: 'Run a 7-day free trial challenge and post member transformation stories weekly.',
      hi: '7 दिन का मुफ्त ट्रायल चैलेंज चलाएं और हर हफ्ते सदस्यों की ट्रांसफॉर्मेशन स्टोरी पोस्ट करें।',
      'hi-en': '7-day free trial challenge chalao aur har hafte member transformation stories post karo.'
    },
    handmade: {
      en: 'Film the making process from raw material to finished piece — behind-the-scenes clips build trust fast.',
      hi: 'कच्चे माल से तैयार प्रोडक्ट तक बनने की प्रक्रिया फिल्माएं — बिहाइंड-द-सीन क्लिप्स भरोसा बढ़ाते हैं।',
      'hi-en': 'Raw material se finished product tak making process film karo — behind-the-scenes clips trust jaldi banate hain.'
    },
    default: {
      en: 'Post behind-the-scenes clips of how your product is made or packed — real videos outperform graphics.',
      hi: 'अपना प्रोडक्ट कैसे बनता या पैक होता है, उसकी बिहाइंड-द-सीन क्लिप पोस्ट करें — असली वीडियो ग्राफिक्स से ज़्यादा काम करते हैं।',
      'hi-en': 'Apna product kaise banta ya pack hota hai, uski behind-the-scenes clip post karo — real videos graphics se zyada chalte hain.'
    }
  };
  if (match('fashion', 'cloth', 'boutique', 'apparel', 'garment')) return tips.fashion;
  if (match('food', 'restaurant', 'cafe', 'bakery', 'catering', 'sweet')) return tips.food;
  if (match('salon', 'beauty', 'spa', 'parlour', 'makeup', 'hair')) return tips.beauty;
  if (match('grocery', 'kirana', 'supermarket', 'provision', 'general store')) return tips.grocery;
  if (match('electronic', 'mobile', 'computer', 'appliance', 'gadget')) return tips.electronics;
  if (match('jewel', 'gold', 'silver')) return tips.jewellery;
  if (match('coaching', 'class', 'tuition', 'education', 'school', 'academy')) return tips.education;
  if (match('gym', 'fitness', 'yoga', 'sport')) return tips.fitness;
  if (match('handmade', 'craft', 'artisan', 'home decor', 'candle')) return tips.handmade;
  return tips.default;
}

function growthContent(ctx) {
  const { lang, topic, biz, city, offer, phone, category } = ctx;
  const catTip = categoryTips(ctx)[lang] || categoryTips(ctx).en;
  if (lang === 'hi') {
    return {
      headline: `${biz} के लिए ग्रोथ प्लान तैयार है`,
      sections: [
        {
          title: 'प्राथमिक कदम',
          content: [
            `1. ${catTip}`,
            `2. इस हफ्ते ${topic} की 3 शॉर्ट वीडियो बनाएं — रील्स से ${city} में सबसे ज़्यादा लोग जुड़ते हैं।`,
            '3. अपने बेस्ट-सेलर का Poster Maker से पोस्टर बनाएं और रोज़ WhatsApp स्टेटस पर शेयर करें।',
            offer
              ? `4. चालू ऑफर "${offer}" को हर कैप्शन और स्टोरी में साफ-साफ दिखाएं।`
              : '4. 48 घंटे का छोटा ऑफर (जैसे पहले ऑर्डर पर 10% छूट) चलाएं ताकि ग्राहक जल्दी फैसला लें।',
            '5. हर नए इन्क्वायरी का जवाब 30 मिनट के अंदर दें — तुरंत जवाब से कन्वर्ज़न दोगुना होता है।',
            '6. 3 खुश ग्राहकों से Google रिव्यू या वीडियो टेस्टिमोनियल मांगें और उन्हें पोस्ट करें।'
          ].join('\n\n')
        },
        {
          title: 'इस हफ्ते का प्लान',
          content: [
            'सोमवार: 1 रील + WhatsApp ब्रॉडकास्ट',
            'बुधवार: 1 पोस्टर + स्टोरी पोल',
            'शुक्रवार: कस्टमर रिव्यू पोस्ट + ऑफर रिमाइंडर',
            'शनिवार: लाइव या बिहाइंड-द-सीन स्टोरी + सभी नए लीड्स को फॉलो-अप'
          ].join('\n')
        },
        {
          title: '30-दिन का लक्ष्य',
          content: `हर हफ्ते 8+ नए इन्क्वायरी पाएं और 1 में से 4 लीड को ग्राहक बनाएं। हर हफ्ते दोहराए गए ग्राहकों के लिए एक छोटा लॉयल्टी ऑफर शुरू करें। कॉल/ऑर्डर के लिए: ${phone || 'अपना नंबर जोड़ें'}.`
        }
      ],
      hashtags: buildHashtags(ctx)
    };
  }
  if (lang === 'hi-en') {
    return {
      headline: `${biz} ke liye growth plan ready hai`,
      sections: [
        {
          title: 'Priority moves',
          content: [
            `1. ${catTip}`,
            `2. Is hafte ${topic} ki 3 short videos banao — reels se ${city} mein sabse zyada log judte hain.`,
            '3. Apne best-seller ka Poster Maker se poster banao aur roz WhatsApp Status par share karo.',
            offer
              ? `4. Chalu offer "${offer}" ko har caption aur story mein clearly dikhao.`
              : '4. 48-hour ka chhota offer chalao (jaise first order par 10% off) taaki customer jaldi decide kare.',
            '5. Har nayi enquiry ka jawab 30 minute ke andar do — quick reply se conversion double hota hai.',
            '6. 3 khush customers se Google review ya video testimonial maango aur unhe post karo.'
          ].join('\n\n')
        },
        {
          title: "This week's plan",
          content: [
            'Monday: 1 reel + WhatsApp broadcast',
            'Wednesday: 1 poster + story poll',
            'Friday: Customer review post + offer reminder',
            'Saturday: Live ya behind-the-scenes story + sabhi nayi leads ko follow-up'
          ].join('\n')
        },
        {
          title: '30-day target',
          content: `Har hafte 8+ nayi enquiries pao aur 4 mein se 1 lead ko customer banao. Har hafte repeat customers ke liye ek chhota loyalty offer shuru karo. Calls/orders ke liye: ${phone || 'apna number add karein'}.`
        }
      ],
      hashtags: buildHashtags(ctx)
    };
  }
  return {
    headline: `Growth plan ready for ${biz}`,
    sections: [
      {
        title: 'Priority moves',
        content: [
          `1. ${catTip}`,
          `2. Post 3 short videos this week featuring ${topic} — reels get the most reach in ${city}.`,
          '3. Turn your best-seller into a Poster Maker creative and share it on WhatsApp Status daily.',
          offer
            ? `4. Feature your running offer "${offer}" in every caption and story this week.`
            : '4. Run a small 48-hour offer (e.g. 10% off the first order) to create urgency.',
          '5. Reply to every new enquiry within 30 minutes — quick replies double the chance of conversion.',
          '6. Ask 3 happy customers for a Google review or video testimonial and repost it.'
        ].join('\n\n')
      },
      {
        title: "This week's plan",
        content: [
          'Monday: 1 reel + WhatsApp broadcast',
          'Wednesday: 1 poster + story poll',
          'Friday: Customer review post + offer reminder',
          'Saturday: Live or behind-the-scenes story + follow up with all new leads'
        ].join('\n')
      },
      {
        title: '30-day target',
        content: `Aim for 8+ new enquiries a week and convert 1 in 4 leads into customers. Start a small loyalty offer for repeat buyers each week. For calls/orders: ${phone || 'add your number in Profile'}.`
      }
    ],
    hashtags: buildHashtags(ctx)
  };
}

/* ------------------------------------------------------------------ */
/* Customer follow-up (CRM)                                            */
/* ------------------------------------------------------------------ */

function followupContent(ctx) {
  const { lang, topic, biz, city, offer, phone, customerName, status, note } = ctx;
  const name = customerName || (lang === 'hi' ? 'जी' : lang === 'hi-en' ? 'ji' : 'there');
  const noteLine = note
    ? lang === 'hi'
      ? ` आपने बताया था: "${note}" — उसी के हिसाब से हमने सब तैयार रखा है।`
      : lang === 'hi-en'
        ? ` Aapne bataya tha: "${note}" — usi ke hisaab se humne sab ready rakha hai.`
        : ` You mentioned: "${note}" — we've kept everything ready based on that.`
    : '';
  if (lang === 'hi') {
    const msg = `नमस्ते ${name}! 🙏\n${biz} की ओर से याद दिला रहे हैं — आपने ${topic} में रुचि दिखाई थी।${noteLine}\n\n${offer ? `🎉 ${offer} अभी चल रहा है।\n` : ''}क्या मैं आपकी ऑर्डर में मदद कर सकता/सकती हूं? बस इस संदेश का जवाब दें या ${phone || 'कॉल करें'}.\n\nधन्यवाद,\n${biz}, ${city}`;
    return {
      headline: `${name} के लिए फॉलो-अप संदेश तैयार है`,
      sections: [
        { title: 'फॉलो-अप संदेश', content: msg },
        { title: 'छोटा नज', content: `नमस्ते ${name}! ${topic} अभी भी आपके लिए उपलब्ध है${offer ? ` — ${offer}` : ''}. ऑर्डर के लिए रिप्लाई करें या ${phone || 'कॉल करें'}. — ${biz}` },
        { title: 'अगली स्टेप टिप', content: `इस संदेश के बाद 24 घंटे में जवाब न मिले तो एक बार कॉल करें और पूछें कि कीमत, साइज़ या डिलीवरी में कोई सवाल है या नहीं।` }
      ],
      hashtags: []
    };
  }
  if (lang === 'hi-en') {
    const msg = `Namaste ${name}! 🙏\n${biz} se yaad dila rahe hain — aapne ${topic} mein interest dikhaya tha.${noteLine}\n\n${offer ? `🎉 ${offer} abhi chal raha hai.\n` : ''}Kya main aapki order mein help kar sakta/sakti hoon? Bas is message ka reply karo ya ${phone || 'call karein'}.\n\nThanks,\n${biz}, ${city}`;
    return {
      headline: `${name} ke liye follow-up message ready hai`,
      sections: [
        { title: 'Follow-up message', content: msg },
        { title: 'Short nudge', content: `Hi ${name}! ${topic} abhi bhi available hai${offer ? ` — ${offer}` : ''}. Order ke liye reply karo ya ${phone || 'call karein'}. — ${biz}` },
        { title: 'Next-step tip', content: 'Agar 24 ghante mein reply na aaye to ek baar call karke poocho ki price, size ya delivery mein koi doubt hai kya.' }
      ],
      hashtags: []
    };
  }
  const msg = `Hi ${name}! 👋\nJust a quick reminder from ${biz} — you showed interest in ${topic}, and it's still available for you.${noteLine}\n\n${offer ? `🎉 ${offer} is running right now.\n` : ''}Would you like me to help you place the order? Simply reply here or call ${phone || 'us'}.\n\nThanks,\n${biz}, ${city}`;
  return {
    headline: `Follow-up message ready for ${name}`,
    sections: [
      { title: 'Follow-up message', content: msg },
      { title: 'Short nudge', content: `Hi ${name}! Just checking in — ${topic} is still available${offer ? ` with ${offer}` : ''}. Reply here or call ${phone || 'us'} to order. — ${biz}` },
      { title: 'Next-step tip', content: 'If there is no reply within 24 hours, call once and ask whether they have a question about price, size or delivery.' }
    ],
    hashtags: []
  };
}

function generateContent(input = {}, profile = {}) {
  const type = CONTENT_TYPES.includes(input.type) ? input.type : 'caption';
  const ctx = buildContext(input, profile);
  const builders = {
    caption: captionContent,
    reels: reelsContent,
    hashtags: hashtagsContent,
    product: productContent,
    festival: festivalContent,
    whatsapp: whatsappContent,
    poster: posterContent,
    growth: growthContent,
    followup: followupContent
  };
  const result = builders[type](ctx);
  return {
    type,
    label: TYPE_LABELS[type],
    language: ctx.lang,
    tone: ctx.tone,
    platform: ctx.platform,
    topic: ctx.topic,
    headline: result.headline,
    sections: result.sections,
    hashtags: result.hashtags || []
  };
}

module.exports = {
  generateContent,
  normLanguage,
  normTone,
  CONTENT_TYPES,
  STUDIO_TYPES,
  LANGUAGES,
  TONES,
  TYPE_LABELS
};
