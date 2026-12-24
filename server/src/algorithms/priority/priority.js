// Urgency detection and priority ranking.

// Urgency words and their strength. Keys are stems; keys of 4 letters or fewer match a whole word.
// Words about harm to people or property count most; everyday words like "today" are left out.
export const DEFAULT_URGENCY_LEXICON = {
  fire: 1, smoke: 1, flood: 1, emergency: 1, unconscious: 1,
  electric: 0.9, shock: 0.9, injur: 0.9, spark: 0.9, collaps: 0.9, bleed: 0.9, poison: 0.9,
  danger: 0.8, gas: 0.8, unsafe: 0.8, slippery: 0.8, hazard: 0.8, faint: 0.8, hurt: 0.8,
  trapp: 0.8, trap: 0.8, vomit: 0.8, allerg: 0.8,
  leak: 0.7, tomorrow: 0.7,
  outage: 0.6, exam: 0.6,
  urgent: 0.5, immediately: 0.5, deadline: 0.5,
  broken: 0.4, down: 0.4, stuck: 0.4,
};

// Numeric value of each staff urgency level.
export const STAFF_URGENCY_VALUE = { normal: 0.2, high: 0.6, critical: 1 };

// Default weights and caps for the priority score.
export const DEFAULTS = {
  weights: { unique: 0.4, urgency: 0.4, velocity: 0.2 },
  alpha: 0.5,
  beta: 0.5,
  uniqueCap: 5,          // reporters needed for u = 1
  velocityCap: 3,        // reports per day needed for r = 1
  halfLifeHours: 72,     // activity half-life for d
  criticalFloor: 80,     // minimum score of a staff-confirmed critical ticket
};

const HOUR_MS = 60 * 60 * 1000;

// Urgency from the matched words: 1 - product of (1 - strength), so weak words add up.
// Short keys must equal the token.
export function keywordUrgency(tokens, lexicon = DEFAULT_URGENCY_LEXICON) {
  const matched = new Set();

  for (const token of tokens) {
    for (const key of Object.keys(lexicon)) {
      if (token === key || (key.length > 4 && token.startsWith(key))) matched.add(key);
    }
  }

  const terms = [...matched];
  const score = 1 - terms.reduce((rest, key) => rest * (1 - lexicon[key]), 1);

  return { score, terms, source: terms.length > 0 ? 'keywords' : 'default' };
}

// Staff urgency if set, otherwise the strongest report urgency.
export function effectiveUrgency({ staffUrgency, maxReportUrgency }) {
  if (staffUrgency) {
    return { value: STAFF_URGENCY_VALUE[staffUrgency], source: 'staff' };
  }

  const value = Number(maxReportUrgency ?? 0);
  return { value, source: value > 0 ? 'keywords' : 'default' };
}

// Limits a number to 0..1.
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Score 0-100 from reporters, urgency, velocity, and recency.
export function priorityScore(ticket, now, config = {}) {
  const c = { ...DEFAULTS, ...config, weights: { ...DEFAULTS.weights, ...config.weights } };
  const created = new Date(ticket.created_at).getTime();
  const last = new Date(ticket.last_report_at ?? ticket.created_at).getTime();
  const ageDays = Math.max(1, (now - created) / (24 * HOUR_MS));
  const quietHours = Math.max(0, (now - last) / HOUR_MS);

  const u = clamp01(Number(ticket.unique_reporters) / c.uniqueCap);
  const urgency = effectiveUrgency({
    staffUrgency: ticket.staff_urgency,
    maxReportUrgency: ticket.max_urgency,
  });
  const g = clamp01(urgency.value);
  const r = clamp01(Number(ticket.report_count) / ageDays / c.velocityCap);
  const d = Math.pow(0.5, quietHours / c.halfLifeHours);

  const { unique, urgency: wg, velocity } = c.weights;
  let score = 100 * (unique * u + wg * g + velocity * r) * (c.alpha + c.beta * d);

  if (ticket.staff_urgency === 'critical') score = Math.max(score, c.criticalFloor);

  return { score, signals: { u, g, r, d }, urgencySource: urgency.source };
}

// Active tickets sorted by score, ties by age then id.
export function rankTickets(tickets, now, config = {}) {
  return tickets
    .filter((t) => t.status === undefined || t.status === 'open' || t.status === 'in_progress')
    .map((ticket) => ({ ticket, ...priorityScore(ticket, now, config) }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        new Date(a.ticket.created_at) - new Date(b.ticket.created_at) ||
        (a.ticket.master_ticket_id < b.ticket.master_ticket_id ? -1 : 1),
    );
}
