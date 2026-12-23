import { useState } from 'react';
import { DISCIPLINES, type Discipline } from '@kala/types';
import type { WorkFields } from '@kala/schemas';
import { Check, Field } from './ui';

export type WorkDraft = { title: string; description: string; discipline: Discipline | ''; tags: string; noAiTraining: boolean };
export const toFields = (d: WorkDraft): WorkFields => ({ ...d, discipline: d.discipline as Discipline, tags: d.tags.split(',').map((t) => t.trim()).filter((t) => t.replace('#', '')) });

export function useWorkDraft(initial: WorkDraft) {
  const [draft, setDraft] = useState(initial);
  return { draft, set: (p: Partial<WorkDraft>) => setDraft((d) => ({ ...d, ...p })) };
}

export function WorkInputs({ draft, set }: { draft: WorkDraft; set: (p: Partial<WorkDraft>) => void }) {
  return (
    <>
      <Field label="Title">{(id) => <input id={id} className="field" maxLength={120} value={draft.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
      <Field label="The story behind it (optional)">{(id) => <textarea id={id} className="field" rows={3} maxLength={2000} value={draft.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
      <Field label="Art form">{(id) => <select id={id} className="field" value={draft.discipline} onChange={(e) => set({ discipline: e.target.value as Discipline })}><option value="" disabled>Choose one</option>{DISCIPLINES.map((d) => <option key={d}>{d}</option>)}</select>}</Field>
      <Field label="Tags" hint="Separate with commas, up to 10. Tags are how people with the same taste find you.">{(id) => <input id={id} className="field" value={draft.tags} onChange={(e) => set({ tags: e.target.value })} placeholder="monsoon, street photography" />}</Field>
      <Check checked={draft.noAiTraining} onChange={(noAiTraining) => set({ noAiTraining })}>Mark this work “No AI training”</Check>
    </>
  );
}
