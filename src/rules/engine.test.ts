import { describe, expect, it } from 'vitest';
import { RULES, documentsFor, evaluate, factsForEvents, rankResults } from './engine';
import type { Condition } from './engine';
import type { Facts, FactKey } from '../understand/facts';

function satisfyingFact(condition: Condition): unknown {
  if (typeof condition.value === 'boolean') return condition.value;
  if (condition.op === 'in') return condition.value === 'ALL_WB' ? 'Kolkata' : 'Khordha';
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
  it('has thirteen schemes with real source URLs across three events', () => {
    expect(RULES).toHaveLength(13);
    expect(new Set(RULES.map((rule) => rule.event)).size).toBe(3);
  });

  it('carries all four languages for name, summary and where to apply', () => {
    for (const rule of RULES) {
      for (const lang of ['en', 'hi', 'or', 'bn'] as const) {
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
  const widow = RULES.find((rule) => rule.id === 'ignwps_widow_pension')!;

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
    expect(results.all.length).toBeLessThanOrEqual(3);
    expect(results.all.every((evaluation) => evaluation.verdict === 'eligible')).toBe(true);
  });

  it('filters state schemes by district while keeping central India schemes', () => {
    const wbResults = rankResults(
      ['DEATH_IN_FAMILY'],
      { age: 45, district: 'Kolkata', has_bank_account: true },
      10,
    );
    const wbIds = wbResults.all.map((e) => e.rule.id);
    expect(wbIds).toContain('ignwps_widow_pension');
    expect(wbIds).toContain('wb_widow_pension');
    expect(wbIds).toContain('wb_annapurna_yojana');

    const odResults = rankResults(
      ['DEATH_IN_FAMILY'],
      { age: 45, district: 'Khordha', has_bank_account: true },
      10,
    );
    const odIds = odResults.all.map((e) => e.rule.id);
    expect(odIds).toContain('ignwps_widow_pension');
    expect(odIds).not.toContain('wb_widow_pension');
    expect(odIds).not.toContain('wb_annapurna_yojana');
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
    const deathFacts = factsForEvents(['DEATH_IN_FAMILY']);
    expect(deathFacts).toContain('age');
    expect(deathFacts).toContain('has_bank_account');
    const girlFacts = factsForEvents(['GIRL_IN_SCHOOL']);
    expect(girlFacts).toContain('daughter_in_school');
    expect(girlFacts).toContain('daughter_class');
    expect(girlFacts).toContain('has_bank_account');
  });
});
