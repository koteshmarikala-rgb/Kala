import { useParams } from 'react-router';
import { demo } from '../lib/api';
import { Page, Title } from '../components/ui';

/** Plain-language placeholders. A lawyer must review the final wording before anyone outside the team joins. */
const PAGES: Record<string, [title: string, body: string[]]> = {
  guidelines: ['Community Guidelines', ['Share work you made, or have the right to share. Credit collaborators.', 'When you interpret someone’s work, make something of your own. Don’t repost theirs.', 'Talk about the work with care. Harassment, threats and hate are removed.', 'No sexual or explicit content of real people, and nothing sexual involving minors, ever.', 'Label work made with AI.', 'No spam, scams or fake accounts. Don’t open a theatre in the name of an institution you don’t belong to.', 'When you report something, a person reads it and decides by these rules.']],
  terms: ['Terms', ['KALA is for people aged 18 and over.', 'You keep all rights to your work. You give KALA permission to store and show it, only to run KALA.', 'You can delete your work or your account at any time.', 'KALA may hide content or suspend accounts that break the Community Guidelines. You can appeal.']],
  privacy: ['Privacy notice', ['KALA keeps what you enter: your profile, works, collections, comments, connections, messages and theatres.', 'People signed in to KALA can see who belongs to a public theatre. Only members can see who belongs to a members-only one.', 'Work shared as members-only is visible to the members of that theatre, and to KALA moderators when they need to check a report.', 'When you say what a work made you feel, or what you saw in it, the artist sees that it was you. What an artist wrote about its meaning opens to people who have said what they saw.', 'Your votes in challenges are secret. Other people see how many voted, and how many votes the winner got.', 'Messages are between you and the person you’re writing with. KALA moderators see a message only when the person who received it reports it. Messages aren’t end-to-end encrypted, so don’t send passwords or bank details.', 'Your city is optional, and you choose whether it’s shown. KALA never stores your exact location.', 'KALA notes the days you visit and whether you joined from a shared link, to learn if people come back. Moderators see only totals. Days are deleted after a year.', 'Your data is never sold.', 'You can get a copy of your data or delete your account in Settings.', ...(demo ? ['In this demo, everything stays in your own browser.'] : [])]],
  ai: ['AI and your work', ['KALA never trains AI on your work and never lets others do so through KALA.', 'Every upload is marked “No AI training” unless you turn that off.', 'If you used AI to make a work, say so in its description.']],
  grievance: ['Raise a concern', ['Use Report on any work, comment, message or profile, and a moderator will review it.', 'Contact details for KALA’s grievance officer will be published here before the pilot opens.']],
};

export function Legal() {
  const [title, body] = PAGES[useParams().page ?? ''] ?? PAGES.guidelines!;
  return <Page narrow><Title>{title}</Title><p className="mb-6 rounded-xl bg-marigold px-5 py-3">Draft. A lawyer still needs to review this before KALA opens to the public.</p><ul className="list-disc space-y-3 pl-5 text-lg">{body.map((b) => <li key={b}>{b}</li>)}</ul></Page>;
}
