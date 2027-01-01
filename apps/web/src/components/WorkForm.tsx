import { useState } from 'react';
import { AI_USES, DISCIPLINES, type AiUse, type Discipline } from '@kala/types';
import type { WorkFields } from '@kala/schemas';
import { Check, Chip, Field } from './ui';

export type WorkDraft = { title: string; description: string; discipline: Discipline | ''; tags: string; noAiTraining: boolean; ai: AiUse | ''; body: string; meaning: string; wantsFeedback: boolean };
export const toFields = ({ body, ai, ...d }: WorkDraft, written: boolean): WorkFields =>
  ({ ...d, ...(ai ? { ai } : {}), discipline: d.discipline as Discipline, tags: d.tags.split(',').map((t) => t.trim()).filter((t) => t.replace('#', '')), ...(written ? { body } : {}) });

export function useWorkDraft(initial: WorkDraft) {
  const [draft, setDraft] = useState(initial);
  return { draft, set: (p: Partial<WorkDraft>) => setDraft((d) => ({ ...d, ...p })) };
}
type Inputs = { draft: WorkDraft; set: (p: Partial<WorkDraft>) => void };

export const WordsInput = ({ draft, set }: Inputs) => (
  <Field label="Your words">{(id) => <textarea id={id} className="field !text-xl !leading-relaxed" rows={11} maxLength={10000} placeholder="A poem, a story, a scene, a few lines" value={draft.body} onChange={(e) => set({ body: e.target.value })} />}</Field>
);

/** `only` limits the art forms, for a challenge that asks for certain ones. `unnamed` lets a new work go up without a title. */
export function WorkInputs({ draft, set, only, unnamed }: Inputs & { only?: Discipline[]; unnamed?: boolean }) {
  const [open] = useState(!!draft.description || !!draft.tags); // Folded for a new work, so that sharing takes a minute.
  return (
    <>
      <Field label={unnamed ? 'Title (optional)' : 'Title'}>{(id) => <input id={id} className="field" maxLength={120} value={draft.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
      <Field label="Art form">{(id) => <select id={id} className="field" value={draft.discipline} onChange={(e) => set({ discipline: e.target.value as Discipline })}><option value="" disabled>Choose one</option>{(only ?? DISCIPLINES).map((d) => <option key={d}>{d}</option>)}</select>}</Field>
      <fieldset><legend className="mb-1.5 font-medium">How was it made?</legend>
        <div className="flex flex-wrap gap-2">{(Object.keys(AI_USES) as AiUse[]).map((k) => <Chip key={k} on={draft.ai === k} onClick={() => set({ ai: k })}>{AI_USES[k]}</Chip>)}</div>
        <p className="mt-1.5 text-[15px] text-muted">Shown with your work. Fixing light, colour or sound doesn’t count as AI help.</p></fieldset>
      <Field label="What it means to you (optional)" hint="People read this after they’ve said how it feels, so nobody’s view is spoiled.">{(id) => <textarea id={id} className="field" rows={3} maxLength={1000} value={draft.meaning} onChange={(e) => set({ meaning: e.target.value })} />}</Field>
      <Check checked={draft.wantsFeedback} onChange={(wantsFeedback) => set({ wantsFeedback })}>I’d like feedback: what works, and what to try</Check>
      <details open={open} className="group rounded-2xl border border-line px-4">
        <summary className="flex min-h-12 cursor-pointer items-center font-medium">Story, tags and AI training</summary>
        <div className="space-y-5 pt-1 pb-5">
          <Field label="The story behind it (optional)">{(id) => <textarea id={id} className="field" rows={3} maxLength={2000} value={draft.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
          <Field label="Tags (optional)" hint="Separate with commas, up to 10. Tags are how people with the same taste find you.">{(id) => <input id={id} className="field" value={draft.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="monsoon, street photography" />}</Field>
          <Check checked={draft.noAiTraining} onChange={(noAiTraining) => set({ noAiTraining })}>Mark this work “No AI training”</Check>
        </div>
      </details>
    </>
  );
}
