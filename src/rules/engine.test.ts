import { describe, expect, it } from 'vitest';
import { RULES, documentsFor, evaluate, factsForEvents, rankResults } from './engine';
import type { Condition } from './engine';
import type { Facts, FactKey } from '../understand/facts';

function satisfyingFact(condition: Condition): unknown {
  if (typeof condition.value === 'boolean') return condition.value;
  if (condition.op === 'in') return 'Khordha';
  const value = Number(condition.value);
  if (condition.op === '>=') return value;
  if (condition.op === '<=') return value;
  if (condition.op === '>') return value + 1;
  if (condition.op === '<') return value - 1;
  return value;
}

function factsSatisfying(conditions: Condition[]): Facts {
  const facts: Facts = {};
  for (const condition of conditions) {
    facts[condition.fact] = satisfyingFact(condition) as Facts[FactKey];
  }
  return facts;
}

function failingValue(condition: Condition): unknown {
  if (typeof condition.value === 'boolean') return !condition.value;
  if (condition.op === 'in') return '';
  const value = Number(condition.value);
  if (condition.op === '>=') return value - 1;
  if (condition.op === '<=') return value + 1;
  return value;
}

describe('rules.json content', () => {
  it('has ten placeholder schemes, all unverified, across three events', () => {
    expect(RULES).toHaveLength(10);
    expect(RULES.every((rule) => rule.verified === false)).toBe(true);
    expect(new Set(RULES.map((rule) => rule.event)).size).toBe(3);
  });

  it('carries all three languages for name, summary and where to apply', () => {
    for (const rule of RULES) {
      for (const lang of ['en', 'hi', 'or'] as const) {
        expect(rule.names[lang]?.length ?? 0).toBeGreaterThan(0);
        expect(rule.summary[lang]?.length ?? 0).toBeGreaterThan(0);
        expect(rule.where_to_apply[lang]?.length ?? 0).toBeGreaterThan(0);
      }
    }
  });
});

describe.each(RULES.map((rule) => [rule.id, rule] as const))('rule %s', (_id, rule) => {
  it('is eligible when every condition holds', () => {
    expect(evaluate(rule, factsSatisfying(rule.conditions)).verdict).toBe('eligible');
  });

  it('is not eligible when a hard condition fails', () => {
    const hard = rule.conditions.find((condition) => !condition.soft);
    expect(hard).toBeDefined();
    const facts = factsSatisfying(rule.conditions);
    facts[hard!.fact] = failingValue(hard!) as Facts[FactKey];
    expect(evaluate(rule, facts).verdict).toBe('not_eligible');
  });

  it('is unsure when a hard fact is unknown', () => {
    const hard = rule.conditions.find((condition) => !condition.soft)!;
    const facts = factsSatisfying(rule.conditions);
    delete facts[hard.fact];
    expect(evaluate(rule, facts).verdict).toBe('unsure');
  });
});

describe('soft conditions', () => {
  const widow = RULES.find((rule) => rule.id === 'widow_pension_state')!;

  it('do not block a verdict, they add a note', () => {
    const evaluation = evaluate(widow, { age: 45, district: 'Khordha', has_bank_account: false });
    expect(evaluation.verdict).toBe('eligible');
    expect(evaluation.notes).toHaveLength(1);
    expect(evaluation.notes[0].fact).toBe('has_bank_account');
  });
});

describe('ranking and documents', () => {
  const widowFacts: Facts = { age: 45, district: 'Khordha', has_bank_account: true };

  it('ranks eligible schemes first and shows at most three', () => {
    const results = rankResults(['DEATH_IN_FAMILY'], widowFacts, 3);
    expect(results.all.length).toBe(3);
    expect(results.all.every((evaluation) => evaluation.verdict === 'eligible')).toBe(true);
  });

  it('counts what is hidden for the "see more" tap', () => {
    const everything: Facts = {
      age: 45,
      district: 'Khordha',
      has_bank_account: true,
      daughter_in_school: true,
      daughter_class: 8,
      has_disability_cert: true,
    };
    const results = rankResults(
      ['DEATH_IN_FAMILY', 'GIRL_IN_SCHOOL', 'DISABILITY_ILLNESS'],
      everything,
      3,
    );
    expect(results.all).toHaveLength(3);
    expect(results.hiddenCount).toBeGreaterThan(0);
  });

  it('deduplicates documents and caps the spoken list at six', () => {
    const evaluations = rankResults(
      ['DEATH_IN_FAMILY', 'GIRL_IN_SCHOOL', 'DISABILITY_ILLNESS'],
      { age: 45, district: 'Khordha', has_bank_account: true, daughter_in_school: true, daughter_class: 8, has_disability_cert: true },
      10,
    ).all;
    const docs = documentsFor(evaluations, 6);
    expect(docs.length).toBeLessThanOrEqual(6);
    expect(new Set(docs).size).toBe(docs.length);
    expect(docs).toContain('death_certificate');
  });

  it('maps events to the facts their rules use, in registry order', () => {
    expect(factsForEvents(['DEATH_IN_FAMILY'])).toEqual(['age', 'district', 'has_bank_account']);
    // Registry order puts district and bank before the daughter questions.
    expect(factsForEvents(['GIRL_IN_SCHOOL'])).toEqual([
      'district',
      'daughter_in_school',
      'daughter_class',
      'has_bank_account',
    ]);
  });
});
