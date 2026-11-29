import documentsRaw from '../rules/documents.json';
import type { Lang } from '../i18n';
import { languageMeta, t } from '../i18n';
import type { Evaluation } from '../rules/engine';
import { joinReasons, noteFor, reasonFor } from '../rules/reasons';

interface DocumentEntry {
  name: Record<Lang, string>;
  where_to_get: Record<Lang, string>;
}

export const DOCUMENTS = documentsRaw as unknown as Record<string, DocumentEntry>;

export function docName(id: string, lang: Lang): string {
  return DOCUMENTS[id]?.name?.[lang] ?? DOCUMENTS[id]?.name?.en ?? id;
}

export function docWhere(id: string, lang: Lang): string {
  return DOCUMENTS[id]?.where_to_get?.[lang] ?? DOCUMENTS[id]?.where_to_get?.en ?? '';
}

export interface ChecklistScheme {
  name: string;
  line: string;
  where: string;
  unsure: boolean;
  notes: string[];
}

export interface ChecklistData {
  title: string;
  date: string;
  language: string;
  schemes: ChecklistScheme[];
  ready: { id: string; name: string }[];
  needed: { id: string; name: string; where: string }[];
  freeLine: string;
  idsLine: string;
}

export function schemeReason(evaluation: Evaluation, lang: Lang): string {
  const reasons = evaluation.passed.map((condition) => reasonFor(condition, lang));
  return joinReasons(reasons, lang);
}

export function buildChecklist(
  evaluations: Evaluation[],
  docStatus: Record<string, boolean | null>,
  lang: Lang,
  now = new Date(),
): ChecklistData {
  const seen = new Set<string>();
  const docIds: string[] = [];
  for (const evaluation of evaluations) {
    for (const doc of evaluation.rule.documents) {
      if (!seen.has(doc)) {
        seen.add(doc);
        docIds.push(doc);
      }
    }
  }

  const date = now.toLocaleDateString(
    lang === 'hi' ? 'hi-IN' : lang === 'or' ? 'or-IN' : lang === 'bn' ? 'bn-IN' : 'en-IN',
    { day: 'numeric', month: 'long', year: 'numeric' },
  );

  return {
    title: t(lang, 'ck_title'),
    date,
    language: languageMeta(lang).native,
    schemes: evaluations.map((evaluation) => ({
      name: evaluation.rule.names[lang] ?? evaluation.rule.names.en,
      line:
        evaluation.verdict === 'eligible'
          ? t(lang, 'scheme_eligible', {
              scheme: evaluation.rule.names[lang],
              reason: schemeReason(evaluation, lang),
            })
          : t(lang, 'scheme_unsure', { scheme: evaluation.rule.names[lang] }),
      where: evaluation.rule.where_to_apply[lang] ?? evaluation.rule.where_to_apply.en,
      unsure: evaluation.verdict === 'unsure',
      notes: evaluation.notes.map((note) => noteFor(note, lang)),
    })),
    ready: docIds
      .filter((id) => docStatus[id] === true)
      .map((id) => ({ id, name: docName(id, lang) })),
    needed: docIds
      .filter((id) => docStatus[id] !== true)
      .map((id) => ({ id, name: docName(id, lang), where: docWhere(id, lang) })),
    freeLine: t(lang, 'ck_free'),
    idsLine: t(lang, 'ck_no_ids'),
  };
}

/** Plain text for WhatsApp and for print, kept under 1500 characters. */
export function checklistToText(data: ChecklistData): string {
  const lines: string[] = [];
  lines.push(`${data.title} — ${data.date}`);
  lines.push('');
  lines.push(`${data.schemes.length ? data.schemes[0].name : ''}`.trim());
  lines.push('');
  for (const scheme of data.schemes) {
    lines.push(`• ${scheme.line}`);
    lines.push(`  ${scheme.where}`);
  }
  if (data.ready.length) {
    lines.push('');
    lines.push(`${data.ready.length} ready: ${data.ready.map((d) => d.name).join(', ')}`);
  }
  if (data.needed.length) {
    lines.push('');
    for (const doc of data.needed) {
      lines.push(`• ${doc.name} — ${doc.where}`);
    }
  }
  lines.push('');
  lines.push(data.freeLine);
  lines.push(data.idsLine);

  let text = lines.filter((line, index) => line !== '' || index > 0).join('\n');
  if (text.length > 1480) text = `${text.slice(0, 1470)}…`;
  return text;
}
