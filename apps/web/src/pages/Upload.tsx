import { useState } from 'react';
import { useNavigate } from 'react-router';
import { ImagePlus } from 'lucide-react';
import { track } from '@kala/analytics';
import { api, messageOf, useAct } from '../lib/api';
import { prepare, type Prepared } from '../lib/media';
import { toFields, useWorkDraft, WorkInputs } from '../components/WorkForm';
import { Button, Check, Page, Title } from '../components/ui';

export function Upload() {
  const { draft, set } = useWorkDraft({ title: '', description: '', discipline: '', tags: '', noAiTraining: true });
  const [media, setMedia] = useState<Prepared | null>(null);
  const [own, setOwn] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [over, setOver] = useState(false);
  const { act } = useAct(), navigate = useNavigate();
  const choose = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError('');
    try { const p = await prepare(file); if (media) URL.revokeObjectURL(media.previewUrl); setMedia(p); } catch (e) { setError(messageOf(e)); }
    setBusy(false);
  };
  return (
    <Page>
      <Title>Share a work</Title>
      <form className="grid gap-8 lg:grid-cols-[1.15fr_1fr]" onSubmit={async (e) => {
        e.preventDefault();
        if (!media) return setError('Choose a file first.');
        const { previewUrl: _p, kind, ...m } = media, fields = toFields(draft);
        setBusy(true);
        const id = await act(() => api.createWork({ ...fields, ownershipConfirmed: own as true, ...m }), 'Your work is up.');
        setBusy(false);
        if (!id) return; // The form stays filled, so trying again is one tap.
        track('work_upload', { media_kind: kind, discipline: fields.discipline, tags_count: fields.tags.length });
        navigate(`/w/${id}`, { state: { collect: true } });
      }}>
        <div>
          <label onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); choose(e.dataTransfer.files[0]); }}
            className={`flex min-h-80 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed p-6 text-center focus-within:border-green ${over ? 'border-green bg-green-soft' : 'border-[#bdb6a8] bg-surface hover:border-green'}`}>
            <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp,image/gif,audio/*,video/mp4,video/webm,video/quicktime" onChange={(e) => { choose(e.target.files?.[0]); e.target.value = ''; }} />
            {media?.kind === 'image' && <img src={media.previewUrl} alt="Preview of your work" className="hang max-h-[520px] max-w-full rounded-[4px]" />}
            {media?.kind === 'video' && <video src={media.previewUrl} controls className="max-h-[520px] max-w-full rounded-[4px]" />}
            {media?.kind === 'audio' && <audio src={media.previewUrl} controls className="w-full" />}
            {!media && <><ImagePlus size={44} className="text-green" /><span className="text-xl font-semibold">Choose a file, or drop it here</span><span className="max-w-sm text-muted">Images up to 15 MB, audio up to 20 MB, or video up to 60 seconds and 50 MB</span></>}
            {media && <span className="font-medium text-green underline">Choose a different file</span>}
          </label>
          <p role="alert" className="mt-3 text-danger">{error}</p>
        </div>
        <div className="space-y-5">
          <WorkInputs draft={draft} set={set} />
          <Check checked={own} onChange={setOwn}>I made this work, or I have the right to share it.</Check>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? 'Preparing…' : 'Publish'}</Button>
        </div>
      </form>
    </Page>
  );
}
