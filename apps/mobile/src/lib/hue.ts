import type { Hue } from '../theme';

const ROOMS: Record<string, Hue> = { works: 'red', showcases: 'plum', collections: 'plum', clubs: 'blue', notices: 'red', challenges: 'teal', people: 'blue', events: 'teal' };
/** The pages with a colour of their own. Only colours that the phone's white clock can be read on. */
const PAGES: Record<string, Hue> = { Messages: 'teal', Conversation: 'teal', Notifications: 'red', Connections: 'teal', Share: 'red', Challenges: 'teal', Challenge: 'teal', AllTheatres: 'plum', Discover: 'blue', Meet: 'teal', Collection: 'plum', Settings: 'blue', Decisions: 'blue', Moderation: 'blue', Legal: 'blue' };
export const hueOf = (r: { name: string; params?: object }): Hue | undefined => (r.name === 'Room' ? ROOMS[(r.params as { room?: string } | undefined)?.room ?? ''] : PAGES[r.name]);
