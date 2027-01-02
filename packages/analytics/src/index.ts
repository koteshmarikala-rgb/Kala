/** Every analytics event name lives here, so all clients report the same list.
 *  Never pass names, emails or free text as properties. */
export interface Events {
  sign_up: { method: 'email' | 'google' };
  onboarding_complete: { role: string; disciplines: string; interests_count: number };
  work_upload: { media_kind: string; discipline: string; tags_count: number };
  challenge_view: { state: string };
  challenge_enter: { media_kind: string };
  interpretation_create: { media_kind: string };
  challenge_vote: Record<string, never>;
  theatre_create: { kind: string };
  theatre_join: { kind: string; invited: boolean };
  share_link: { what: 'work' | 'collection' | 'challenge' | 'theatre'; method: 'copy' | 'share' | 'poster' | 'card' };
  collection_create: { source: 'sheet' | 'page' | 'theatre' };
  collection_add: Record<string, never>;
  maker_ask: { from: 'work' | 'upload' };
  place_add: Record<string, never>;
  event_create: Record<string, never>;
  event_going: Record<string, never>;
  showcase_create: { works: number };
  guide_step: { step: string };
  guide_skip: { step: string };
  follow: { source: 'discover' | 'profile' | 'work' | 'onboarding' };
  like: Record<string, never>;
  feeling: { feeling: string };
  view_share: { from: 'work' | 'home' };
  comment: { is_reply: boolean };
  message_send: Record<string, never>;
  video_play: { discipline: string };
  recommendation_click: { kind: 'artist' | 'collection'; position: number };
  report_submit: { reason: string; target_type: string };
  connection_request_sent: { source: string; has_intro: boolean };
  connection_request_accepted: Record<string, never>;
  block_user: Record<string, never>;
  notification_open: { type: string };
}

type Gtag = (cmd: 'event', name: string, params: object) => void;

let count: ((name: string) => void) | null = null;
/** Lets an app add up what happens. It's given the event's name and nothing else. */
export const onTrack = (f: (name: string) => void) => { count = f; };

export function track<K extends keyof Events>(name: K, props: Events[K], platform = 'web') {
  count?.(name);
  (globalThis as { gtag?: Gtag }).gtag?.('event', name, { ...props, platform });
}
