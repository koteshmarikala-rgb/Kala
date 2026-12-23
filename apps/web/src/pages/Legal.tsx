import { useParams } from 'react-router';
import { demo } from '../lib/api';
import { Page, Title } from '../components/ui';

/** Plain-language placeholders. A lawyer must review the final wording before anyone outside the team joins. */
const PAGES: Record<string, [title: string, body: string[]]> = {
  guidelines: ['Community Guidelines', ['Share work you made, or have the right to share. Credit collaborators.', 'When you interpret someone’s work, make something of your own. Don’t repost theirs.', 'Talk about the work with care. Harassment, threats and hate are removed.', 'No sexual or explicit content of real people, and nothing sexual involving minors, ever.', 'Label work made with AI.', 'No spam, scams or fake accounts. Don’t open a theatre in the name of an institution you don’t belong to.', 'When you report something, a person reads it and decides by these rules.']],
  terms: ['Terms', ['ARTANG is for people aged 18 and over.', 'You keep all rights to your work. You give ARTANG permission to store and show it, only to run ARTANG.', 'You can delete your work or your account at any time.', 'ARTANG may hide content or suspend accounts that break the Community Guidelines. You can appeal.']],
  privacy: ['Privacy notice', ['ARTANG keeps what you enter: your profile, works, collections, comments, connections and theatres.', 'People signed in to ARTANG can see who belongs to a public theatre. Only members can see who belongs to a members-only one.', 'Work shared as members-only is visible to the members of that theatre, and to ARTANG moderators when they need to check a report.', 'Your city is optional, and you choose whether it’s shown. ARTANG never stores your exact location.', 'Your data is never sold.', 'You can get a copy of your data or delete your account in Settings.', ...(demo ? ['In this demo, everything stays in your own browser.'] : [])]],
  ai: ['AI and your work', ['ARTANG never trains AI on your work and never lets others do so through ARTANG.', 'Every upload is marked “No AI training” unless you turn that off.', 'If you used AI to make a work, say so in its description.']],
  grievance: ['Raise a concern', ['Use Report on any work, comment or profile, and a moderator will review it.', 'Contact details for ARTANG’s grievance officer will be published here before the pilot opens.']],
};

export function Legal() {
  const [title, body] = PAGES[useParams().page ?? ''] ?? PAGES.guidelines!;
  return <Page narrow><Title>{title}</Title><p className="mb-6 rounded-xl bg-marigold px-5 py-3">Draft. A lawyer still needs to review this before ARTANG opens to the public.</p><ul className="list-disc space-y-3 pl-5 text-lg">{body.map((b) => <li key={b}>{b}</li>)}</ul></Page>;
}
