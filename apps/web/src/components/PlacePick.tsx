import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { track } from '@kala/analytics';
import { api, useSession } from '../lib/api';
import { Field } from './ui';

/** Lets an artist say where in the theatre a work belongs. `resolve` gives the place's id, and adds the place first when it's new. */
export function usePlace(theatreId: string | null | undefined, initial: string | null = null) {
  const { data: me } = useSession();
  const { data: places } = useQuery({ queryKey: ['places', theatreId, me?.id], queryFn: () => api.places(theatreId!), enabled: !!theatreId });
  const [choice, setChoice] = useState(initial ?? ''), [name, setName] = useState('');
  const chosen = choice === 'new' || places?.some((p) => p.id === choice) ? choice : '';
  return {
    async resolve(): Promise<string | null | undefined> {
      if (!theatreId) return null;
      if (!places) return undefined; // They never loaded, so leave things as they are.
      if (chosen !== 'new') return chosen || null;
      if (!name.trim()) return null;
      const id = await api.savePlace(theatreId, { name });
      track('place_add', {});
      return id;
    },
    field: theatreId && places ? (
      <div className="space-y-3">
        <Field label="A place there (optional)" hint="A spot people know, such as the main gate. KALA never reads where you are.">{(id) => (
          <select id={id} className="field" value={chosen} onChange={(e) => setChoice(e.target.value)}>
            <option value="">No place</option>{places.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}<option value="new">Name a new place…</option>
          </select>
        )}</Field>
        {chosen === 'new' && <Field label="Name of the place">{(id) => <input id={id} className="field" maxLength={40} placeholder="Open-air theatre" value={name} onChange={(e) => setName(e.target.value)} />}</Field>}
      </div>
    ) : null,
  };
}
