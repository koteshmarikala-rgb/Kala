import type { WorkCard } from '@kala/types';
import { Cover } from './cards';

/** A work at full size: the picture, the player, or all the words. */
export const Media = ({ w, url, body, lazy }: { w: WorkCard; url: string | null; body: string | null; lazy?: boolean }) =>
  w.mediaKind === 'video' ? <video src={url!} poster={w.thumbUrl ?? undefined} preload={lazy ? 'none' : undefined} controls playsInline aria-label={w.title} className="hang max-h-[80dvh] w-full rounded-[4px] bg-ink" />
    : w.mediaKind === 'image' ? <img src={url!} alt={w.title} width={w.width} height={w.height} loading={lazy ? 'lazy' : undefined} className="hang mx-auto block h-auto max-h-[82dvh] w-auto max-w-full rounded-[4px]" />
      : w.mediaKind === 'text' ? <div className="hang mx-auto max-w-2xl rounded-[4px] bg-surface px-6 py-10 text-lg leading-relaxed title break-words whitespace-pre-line sm:px-12 sm:py-16 sm:text-xl sm:leading-relaxed">{body}</div>
        : <div className="hang mx-auto max-w-xl overflow-hidden rounded-[4px] bg-surface"><Cover work={w} /><audio src={url!} preload={lazy ? 'none' : undefined} controls className="w-full p-3" /></div>;
