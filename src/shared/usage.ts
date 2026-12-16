import { pricingFor, type PricingTier } from './catalog';
import { tokensOfUsage } from './providers/claude';
import type { Tokens } from './record';
import type { TranscriptRecord } from './transcript';

export interface UsageRecord { messageId: string; model: string; tokens: Tokens }

export function usageRecordsOf(records: TranscriptRecord[]): UsageRecord[] {
  const out: UsageRecord[] = [];
  for (const r of records) {
    if (r.type !== 'assistant') continue;
    const usage = r.message?.usage;
    if (!usage) continue;
    out.push({
      messageId: r.message?.id ?? r.uuid ?? '',
      model: r.message?.model ?? '',
      tokens: tokensOfUsage(usage),
    });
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

export function contextOccupancy(records: TranscriptRecord[]): number {
  let lastBoundary = -1;
  for (let i = 0; i < records.length; i++) {
    if (records[i].type === 'system' && records[i].subtype === 'compact_boundary') lastBoundary = i;
  }
  const after = lastBoundary === -1 ? records : records.slice(lastBoundary + 1);
  const assistants = after.filter(
    (r) => r.type === 'assistant' && r.isApiErrorMessage !== true && r.message?.usage,
  );
  // "non-sidechain" is right for the lead transcript, but a teammate file is
  // entirely sidechain — prefer non-sidechain, fall back rather than report zero.
  const own = assistants.filter((r) => r.isSidechain !== true);
  const pool = own.length > 0 ? own : assistants;
  const last = pool[pool.length - 1];
  if (!last) {
    return lastBoundary === -1 ? 0 : records[lastBoundary].compactMetadata?.postTokens ?? 0;
  }
  const usage = last.message!.usage!;
  return (
    usage.input_tokens +
    (usage.cache_read_input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0)
  );
}
