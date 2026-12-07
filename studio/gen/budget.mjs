// Budgets and spend. Spend is computed from job records (estimate until fal confirms the real charge) and
// from the Claude usage ledger. Two separate pots: video/image generation and Claude (Creative Director).
import { getSettings, listProjects, readLedger } from "./core/store.mjs";

const monthKey = (t) => new Date(t).toISOString().slice(0, 7);
export const thisMonth = () => monthKey(Date.now());

// States in which money may have been spent (or is approved and about to be).
const SPENDING = new Set(["pending", "submitting", "queued", "processing", "downloading", "completed", "needs_check", "cancel_requested"]);

/** What a job counts against the budget: the confirmed charge if known, else the estimate while it may cost money. */
export function jobCharge(job) {
  if (job.mock || job.cost?.currency === "credits") return 0;
  return chargeOf(job);
}
/** Flow credits a job counts against the credit budget (same rules as money). */
export function creditCharge(job) {
  if (job.mock || job.cost?.currency !== "credits") return 0;
  return chargeOf(job);
}
function chargeOf(job) {
  if (job.cost?.confirmed !== undefined && job.cost?.confirmed !== null) return job.cost.confirmed;
  if (SPENDING.has(job.status)) return job.cost?.estimated ?? 0;
  if (job.status === "cancelled" && job.cancelOutcome === "cancellation_requested") return job.cost?.estimated ?? 0;
  return 0; // failed before/at the provider (fal: server errors are free), removed from the queue
}

export function creditSummary(jobs, { month = thisMonth() } = {}) {
  let used = 0;
  let confirmed = 0;
  let count = 0;
  for (const j of jobs) {
    if (monthKey(j.createdAt) !== month) continue;
    const c = creditCharge(j);
    if (!c && !(j.cost?.currency === "credits" && !j.mock && j.status === "completed")) continue;
    count++;
    used += c;
    if (j.cost?.confirmed !== undefined && j.cost?.confirmed !== null) confirmed += c;
  }
  return { month, used, confirmed, estimatedOnly: used - confirmed, generations: count };
}

export function spendSummary(jobs, { projectId = null, month = thisMonth() } = {}) {
  let estimated = 0;
  let confirmed = 0;
  let count = 0;
  for (const j of jobs) {
    if (monthKey(j.createdAt) !== month) continue;
    if (projectId && j.projectId !== projectId) continue;
    const c = jobCharge(j);
    if (!c) continue;
    count++;
    if (j.cost?.confirmed !== undefined && j.cost?.confirmed !== null) confirmed += c;
    else estimated += c;
  }
  return { month, total: round(estimated + confirmed), confirmed: round(confirmed), estimatedOnly: round(estimated), generations: count };
}

const round = (n) => Math.round(n * 10000) / 10000;

/**
 * Can we spend `amount` more (one quote, possibly several generations)? Never auto-approves: only reports.
 * Hard limits block; soft limits warn.
 */
export function checkBudget(jobs, { perGeneration, total, projectId = null, mock = false, currency = "USD" }) {
  if (currency === "credits") return checkCredits(jobs, { perGeneration, total, mock });
  const s = getSettings().budgets;
  const blocks = [];
  const warnings = [];
  const month = spendSummary(jobs);
  if (mock) return { ok: true, blocks, warnings, month, autoApprovable: true, limits: s };
  if (perGeneration > s.perGeneration) blocks.push(`One generation is estimated at $${perGeneration.toFixed(2)}, above your per-generation budget of $${s.perGeneration.toFixed(2)} (Settings → Budgets).`);
  const after = month.total + total;
  if (after > s.monthly) blocks.push(`This would bring this month to $${after.toFixed(2)}, above your monthly limit of $${s.monthly.toFixed(2)}.`);
  else if (s.monthly > 0 && (after / s.monthly) * 100 >= s.warnAtPercent) warnings.push(`After this you will have used ${Math.round((after / s.monthly) * 100)}% of this month's $${s.monthly.toFixed(2)} budget.`);
  let project = null;
  if (projectId) {
    const p = listProjects().find((x) => x.id === projectId);
    if (p?.budget !== null && p?.budget !== undefined) {
      const ps = spendSummary(jobs, { projectId });
      project = { name: p.name, budget: p.budget, spent: ps.total };
      if (ps.total + total > p.budget) blocks.push(`Project "${p.name}" would reach $${(ps.total + total).toFixed(2)}, above its budget of $${Number(p.budget).toFixed(2)}.`);
    }
  }
  return { ok: !blocks.length, blocks, warnings, month, project, limits: s, autoApprovable: !blocks.length && !warnings.length && s.autoApproveUnder > 0 && total < s.autoApproveUnder };
}

/** Flow subscription credits: same idea as money, own limits (Settings → Budgets → Flow credits). */
function checkCredits(jobs, { perGeneration, total, mock }) {
  const s = getSettings().credits;
  const blocks = [];
  const warnings = [];
  const c = creditSummary(jobs);
  const month = { month: c.month, total: c.used, confirmed: c.confirmed, estimatedOnly: c.estimatedOnly, generations: c.generations };
  if (mock) return { ok: true, blocks, warnings, month, autoApprovable: true, limits: { perGeneration: s.perGeneration, monthly: s.monthly }, currency: "credits" };
  if (perGeneration > s.perGeneration) blocks.push(`One generation needs ${perGeneration} credits, above your limit of ${s.perGeneration} credits per generation (Settings → Budgets).`);
  const after = c.used + total;
  if (s.monthly > 0 && after > s.monthly) blocks.push(`This would bring this month to ${after} Flow credits, above your monthly limit of ${s.monthly}.`);
  else if (s.monthly > 0 && (after / s.monthly) * 100 >= getSettings().budgets.warnAtPercent) warnings.push(`After this you will have used ${Math.round((after / s.monthly) * 100)}% of this month's ${s.monthly} Flow credits.`);
  return { ok: !blocks.length, blocks, warnings, month, project: null, limits: { perGeneration: s.perGeneration, monthly: s.monthly }, currency: "credits", autoApprovable: !blocks.length && !warnings.length && s.autoApproveUnder > 0 && total < s.autoApproveUnder };
}

// ------------------------------------------------------------------ Claude (Creative Director) spend
export function claudeSpend(month = thisMonth()) {
  const rows = readLedger("claude").filter((r) => r.at?.slice(0, 7) === month);
  const sum = (k) => rows.reduce((a, r) => a + (r[k] ?? 0), 0);
  return { month, calls: rows.length, cost: round(sum("cost")), inputTokens: sum("inputTokens"), outputTokens: sum("outputTokens"), cacheReadTokens: sum("cacheReadTokens") };
}

export function checkClaudeBudget() {
  const s = getSettings().claude;
  const spent = claudeSpend();
  if (s.monthlyBudget > 0 && spent.cost >= s.monthlyBudget) throw new Error(`The Creative Director reached this month's Claude budget ($${s.monthlyBudget}). Raise it in Settings → Budgets.`);
  return spent;
}
