/**
 * The fact registry. Each rule condition names a fact from here, and the
 * conversation asks only for facts the selected events actually need.
 *
 * Adding a fact: one row here, one question phrase per language, use it in a rule.
 */
export type FactKey =
  | 'age'
  | 'district'
  | 'has_bank_account'
  | 'daughter_in_school'
  | 'daughter_class'
  | 'has_disability_cert';

export type FactValue = number | string | boolean | null;

export type Facts = Partial<Record<FactKey, FactValue>>;

export interface FactSpec {
  key: FactKey;
  questionKey: string;
  type: 'number' | 'district' | 'boolean';
  min?: number;
  max?: number;
  /** Asked only when this predicate holds; used for daughter_class. */
  askWhen?: (facts: Facts) => boolean;
}

/** Registry order is question order. */
export const FACT_REGISTRY: FactSpec[] = [
  { key: 'age', questionKey: 'ask_age', type: 'number', min: 18, max: 110 },
  { key: 'district', questionKey: 'ask_district', type: 'district' },
  { key: 'daughter_in_school', questionKey: 'ask_daughter', type: 'boolean' },
  {
    key: 'daughter_class',
    questionKey: 'ask_daughter_class',
    type: 'number',
    min: 1,
    max: 12,
    askWhen: (facts) => facts.daughter_in_school === true,
  },
  { key: 'has_disability_cert', questionKey: 'ask_disability_cert', type: 'boolean' },
  { key: 'has_bank_account', questionKey: 'ask_bank', type: 'boolean' },
];

export function factSpec(key: FactKey): FactSpec {
  const spec = FACT_REGISTRY.find((f) => f.key === key);
  if (!spec) throw new Error(`Unknown fact: ${key}`);
  return spec;
}

export function isKnown(facts: Facts, key: FactKey): boolean {
  const value = facts[key];
  return value !== undefined && value !== null;
}

/** Human-readable value for the confirmation line and the checklist. */
export function factDisplay(
  facts: Facts,
  key: FactKey,
  langName: { yes: string; no: string },
): string {
  const value = facts[key];
  if (value === undefined || value === null) return '—';
  if (typeof value === 'boolean') return value ? langName.yes : langName.no;
  return String(value);
}
