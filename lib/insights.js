'use strict';

const PROFILE_FIELDS = ['name', 'category', 'city', 'phone', 'instagram', 'tagline'];
const OPEN_STATUSES = ['new', 'contacted', 'followup'];

function computeStats(enquiries) {
  const counts = { new: 0, contacted: 0, followup: 0, converted: 0, lost: 0 };
  let pipelineValue = 0;
  let convertedValue = 0;
  for (const e of enquiries) {
    if (counts[e.status] == null) counts[e.status] = 0;
    counts[e.status] += 1;
    const val = Number(e.value) || 0;
    if (OPEN_STATUSES.includes(e.status)) pipelineValue += val;
    if (e.status === 'converted') convertedValue += val;
  }
  const total = enquiries.length;
  const conversionRate = total ? Math.round((counts.converted / total) * 100) : 0;
  return {
    total,
    ...counts,
    active: counts.contacted + counts.followup,
    conversionRate,
    pipelineValue,
    convertedValue
  };
}

function computeInsights({ profile, enquiries, library, posters }) {
  const stats = computeStats(enquiries);
  const filledFields = PROFILE_FIELDS.filter((f) => String(profile[f] || '').trim().length > 0);
  const profilePct = Math.round((filledFields.length / PROFILE_FIELDS.length) * 100);
  const missingFields = PROFILE_FIELDS.filter((f) => !String(profile[f] || '').trim());

  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const recentEnquiries = enquiries.filter((e) => new Date(e.createdAt).getTime() >= weekAgo).length;
  const handled = stats.contacted + stats.followup + stats.converted;

  const parts = {
    profile: Math.round((profilePct / 100) * 25),
    conversion: stats.total ? Math.round(Math.min(1, stats.converted / Math.max(1, stats.total * 0.3)) * 25) : 0,
    marketing: Math.round((Math.min(library.length, 4) / 4) * 15),
    creatives: Math.round((Math.min(posters.length, 2) / 2) * 10),
    leads: Math.round((Math.min(recentEnquiries, 5) / 5) * 15),
    followups: stats.total ? Math.round((handled / stats.total) * 10) : 0
  };
  const score = Math.max(0, Math.min(100, Object.values(parts).reduce((a, b) => a + b, 0)));

  const tips = [];
  const push = (priority, title, detail, action) => tips.push({ priority, title, detail, action: action || null });

  if (missingFields.length > 0) {
    push('high', 'Complete your business profile', `Add ${missingFields.join(', ')} to your profile so generated copy and posters include full contact details.`, 'profile');
  }
  if (stats.new > 0) {
    push('high', `Reply to ${stats.new} new enquir${stats.new === 1 ? 'y' : 'ies'} today`, 'Customers who get a reply within 30 minutes are far more likely to buy. Use the AI follow-up message in Enquiries.', 'enquiries');
  }
  if (library.length === 0) {
    push('high', 'Create your first marketing post', 'Generate a caption or Reels script in the Content Studio and save it to your library.', 'studio');
  } else if (library.length < 4) {
    push('medium', 'Build a 4-piece content bank', 'A week of posts is ready faster when you generate captions, reels and hashtags in one sitting.', 'studio');
  }
  if (posters.length === 0) {
    push('medium', 'Turn a product photo into a poster', 'Upload one product photo in Poster Maker and download a ready-to-share creative.', 'poster');
  }
  if (stats.followup > 0) {
    push('medium', `Nudge ${stats.followup} warm lead${stats.followup === 1 ? '' : 's'}`, 'Warm leads go cold fast. Send a short WhatsApp reminder with the current offer.', 'enquiries');
  }
  if (stats.total > 0 && stats.conversionRate < 25) {
    push('medium', 'Boost conversion with a small offer', 'Add a time-bound offer (e.g. 10% off for 48 hours) and mention it in every follow-up.', 'studio');
  }
  if (stats.converted > 0 && recentEnquiries < 3) {
    push('low', 'Turn buyers into promoters', 'Ask converted customers for a Google review or a video testimonial to attract new leads.', 'studio');
  }
  push('low', 'Show up consistently', 'Post or share one creative daily on WhatsApp Status and 3 reels a week on Instagram to stay top of mind.', 'studio');

  return {
    score,
    breakdown: parts,
    stats: { ...stats, libraryCount: library.length, posterCount: posters.length, profilePct, recentEnquiries },
    tips: tips.slice(0, 7)
  };
}

module.exports = { computeStats, computeInsights, OPEN_STATUSES };
