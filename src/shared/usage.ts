import { pricingFor, type PricingTier } from './catalog';
import type { SessionRecord, Tokens } from './record';

export interface UsageRecord { messageId: string; model: string; tokens: Tokens }

export function usageRecordsOf(records: readonly SessionRecord[]): UsageRecord[] {
  const out: UsageRecord[] = [];
  for (const r of records) {
    if (r.role !== 'assistant' || !r.call) continue;
    out.push({ messageId: r.call.id, model: r.model ?? '', tokens: r.call.tokens });
  }
  return out;
}

/**
 * Tokens the team actually put through the model. `cacheRead` is
 * the whole prefix re-read on every turn, so summing it counts the same tokens
 * once per message — on a real session that reached 1.8 billion, which is not a
 * number anyone can act on. Context occupancy is a separate measure and lives
 * on each Agent as `contextTokens`.
 */
export function tokensOf(records: UsageRecord[]): number {
  let sum = 0;
  for (const r of records) sum += r.tokens.input + r.tokens.output + r.tokens.cacheWrite;
  return sum;
}

export function dedupeUsage(records: UsageRecord[]): UsageRecord[] {
  const best = new Map<string, UsageRecord>();
  for (const record of records) {
    const previous = best.get(record.messageId);
    if (!previous || record.tokens.output > previous.tokens.output) {
      best.set(record.messageId, record);
    }
  }
  return [...best.values()];
}

export function costOf(tokens: Tokens, tier: PricingTier): number {
  const long = tokens.cacheWriteLong ?? 0;
  // The short-retention share is the remainder after the long bucket,
  // `cacheWrite - cacheWriteLong` — never a separately reported figure.
  const cacheCreation = (long * tier.cacheWrite1h + (tokens.cacheWrite - long) * tier.cacheWrite5m) / 1e6;
  return (
    (tokens.input * tier.input) / 1e6 +
    (tokens.output * tier.output) / 1e6 +
    (tokens.cacheRead * tier.cacheRead) / 1e6 +
    cacheCreation +
    (tokens.webSearches ?? 0) * tier.webSearch
  );
}

export function totalCost(records: UsageRecord[]): number {
  let sum = 0;
  for (const record of dedupeUsage(records)) {
    sum += costOf(record.tokens, pricingFor(record.model, promptTokensOf(record.tokens)));
  }
  return sum;
}

function promptTokensOf(tokens: Tokens): number {
  return tokens.input + tokens.cacheRead + tokens.cacheWrite;
}

export function contextOccupancy(records: readonly SessionRecord[]): number {
  let lastBoundary = -1;
  for (let i = 0; i < records.length; i++) {
    if (records[i].compaction !== undefined) lastBoundary = i;
  }
  const after = lastBoundary === -1 ? records : records.slice(lastBoundary + 1);
  const assistants = after.filter((r) => r.role === 'assistant' && !r.flags?.apiError && r.call);
  // "non-sidechain" is right for the lead transcript, but a teammate file is
  // entirely sidechain — prefer non-sidechain, fall back rather than report zero.
  const own = assistants.filter((r) => !r.flags?.sidechain);
  const pool = own.length > 0 ? own : assistants;
  const last = pool[pool.length - 1];
  if (!last) {
    return lastBoundary === -1 ? 0 : records[lastBoundary].compaction?.postTokens ?? 0;
  }
  const tokens = last.call!.tokens;
  return tokens.input + tokens.cacheRead + tokens.cacheWrite;
}
