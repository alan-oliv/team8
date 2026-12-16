import { readFileSync, statSync } from 'node:fs';
import type { PlanProgress } from '../shared/domain';
import { recordOf } from '../shared/providers/claude';
import type { SessionRecord } from '../shared/record';
import type { TranscriptPayload } from './project';
import type { StoredEvent } from './store';
import { parsePlan, sectionOf } from '../../plugin/hooks/team';

export { parsePlan, sectionOf };

const PLAN_PATH = /\/docs\/team8\/plans\/[^/]+\.md$/;

/** The plan file one record writes or edits, if it writes one. */
export function planWriteOf(rec: SessionRecord): string | undefined {
  let found: string | undefined;
  for (const part of rec.parts) {
    if (part.kind !== 'toolCall') continue;
    for (const edit of part.edits ?? []) if (PLAN_PATH.test(edit.path)) found = edit.path;
  }
  return found;
}

/**
 * The plan is whichever file the lead itself wrote, never a folder guess. The
 * store keeps that write past its record budget (an anchor, store.ts), so it is
 * in `events` for the life of the log.
 */
export function planPathOf(events: StoredEvent[], lead: string): string | undefined {
  let found: string | undefined;
  for (const ev of events) {
    if (ev.kind !== 'transcript') continue;
    const payload = ev.payload as TranscriptPayload;
    if (payload.agent !== lead) continue;
    for (const rec of payload.records) found = planWriteOf(recordOf(rec)) ?? found;
  }
  return found;
}

export interface PlanReader {
  read(events: StoredEvent[], lead: string): PlanProgress | undefined;
  task(n: number): string | undefined;
}

function textOf(file: string): string | undefined {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return undefined;
  }
}

export function createPlanReader(): PlanReader {
  let last: PlanProgress | undefined;

  return {
    read(events, lead) {
      const file = planPathOf(events, lead);
      if (!file) return (last = undefined);
      let mtime: number;
      try {
        mtime = statSync(file).mtimeMs;
      } catch {
        return (last = undefined);
      }
      if (last?.path === file && last.mtime === mtime) return last;
      const text = textOf(file);
      if (text === undefined) return (last = undefined);
      return (last = { path: file, mtime, tasks: parsePlan(text) });
    },
    task(n) {
      if (!last) return undefined;
      const text = textOf(last.path);
      return text === undefined ? undefined : sectionOf(text, n);
    },
  };
}
