import raw from './rules.json';
import { districtById } from '../understand/districts';
import type { FactKey, Facts } from '../understand/facts';
import type { EventCode } from '../understand/lexicons';
import type { Lang } from '../i18n';

export type Op = '>=' | '<=' | '==' | '>' | '<' | 'in';

export interface Condition {
  fact: FactKey;
  op: Op;
  value: number | string | boolean;
  /** A soft condition never blocks. It becomes a note. */
  soft?: boolean;
}

export interface Rule {
  id: string;
  event: EventCode;
  priority: number;
  names: Record<Lang, string>;
  summary: Record<Lang, string>;
  conditions: Condition[];
  documents: string[];
  where_to_apply: Record<Lang, string>;
  source_url: string;
  last_verified: string | null;
  verified: boolean;
}

export const RULES: Rule[] = (raw as unknown as { schemes: Rule[] }).schemes;

export type Verdict = 'eligible' | 'not_eligible' | 'unsure';

export interface Evaluation {
  rule: Rule;
  verdict: Verdict;
  passed: Condition[];
  failed: Condition[];
  missing: Condition[];
  /** Soft conditions that are not satisfied: shown as "you will need ...". */
  notes: Condition[];
}

function compare(actual: unknown, condition: Condition): boolean {
  const { op, value } = condition;
  if (op === 'in') {
    const d = districtById(typeof actual === 'string' ? actual : null);
    if (value === 'ALL_INDIA') {
      return typeof actual === 'string' && actual.length > 0;
    }
    if (value === 'ALL_ODISHA') {
      return d?.state === 'OD';
    }
    if (value === 'ALL_WB') {
      return d?.state === 'WB';
    }
    return actual === value;
  }
  if (typeof actual === 'boolean' || typeof value === 'boolean') {
    return op === '==' ? actual === value : false;
  }
  const a = Number(actual);
  const b = Number(value);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  switch (op) {
    case '>=':
      return a >= b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '<':
      return a < b;
    case '==':
      return a === b;
    default:
      return false;
  }
}

export function evaluate(rule: Rule, facts: Facts): Evaluation {
  const passed: Condition[] = [];
  const failed: Condition[] = [];
  const missing: Condition[] = [];
  const notes: Condition[] = [];

  for (const condition of rule.conditions) {
    const value = facts[condition.fact];
    const known = value !== undefined && value !== null;
    if (!known) {
      if (condition.soft) notes.push(condition);
      else missing.push(condition);
      continue;
    }
    if (compare(value, condition)) passed.push(condition);
    else if (condition.soft) notes.push(condition);
    else failed.push(condition);
  }

  // Soft conditions that are known and false should still be passed to the
  // "you will need" note, never counted as failures.
  if (failed.some((c) => !c.soft)) {
    return { rule, verdict: 'not_eligible', passed, failed: failed.filter((c) => !c.soft), missing, notes };
  }
  if (missing.length > 0) {
    return { rule, verdict: 'unsure', passed, failed: [], missing, notes };
  }
  return { rule, verdict: 'eligible', passed, failed: [], missing: [], notes };
}

export interface Results {
  eligible: Evaluation[];
  unsure: Evaluation[];
  all: Evaluation[];
  hiddenCount: number;
}

export function rankResults(events: EventCode[], facts: Facts, limit = 3): Results {
  const relevant = RULES.filter((rule) => events.includes(rule.event));
  const evaluations = relevant
    .map((rule) => evaluate(rule, facts))
    .filter((e) => e.verdict !== 'not_eligible');

  evaluations.sort((a, b) => {
    if (a.verdict !== b.verdict) return a.verdict === 'eligible' ? -1 : 1;
    return a.rule.priority - b.rule.priority;
  });

  const all = evaluations;
  const shown = all.slice(0, limit);
  return {
    eligible: shown.filter((e) => e.verdict === 'eligible'),
    unsure: shown.filter((e) => e.verdict === 'unsure'),
    all: shown,
    hiddenCount: Math.max(0, all.length - shown.length),
  };
}

/** Facts the rules need for these events, in registry order. */
export function factsForEvents(events: EventCode[]): FactKey[] {
  const keys = new Set<FactKey>();
  for (const rule of RULES) {
    if (!events.includes(rule.event)) continue;
    for (const condition of rule.conditions) keys.add(condition.fact);
  }
  const order: FactKey[] = [
    'age',
    'district',
    'daughter_in_school',
    'daughter_class',
    'has_disability_cert',
    'has_bank_account',
  ];
  return [...keys].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

/** Deduplicated document ids for the shown schemes, in first-seen order. */
export function documentsFor(evaluations: Evaluation[], limit = 6): string[] {
  const seen: string[] = [];
  for (const evaluation of evaluations) {
    for (const doc of evaluation.rule.documents) {
      if (!seen.includes(doc)) seen.push(doc);
    }
  }
  return seen.slice(0, limit);
}
