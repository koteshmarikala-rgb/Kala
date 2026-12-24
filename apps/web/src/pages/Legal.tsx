import { useParams } from 'react-router';
import { LEGAL_TEXT } from '@kala/business-logic';
import { demo } from '../lib/api';
import { Page, Title } from '../components/ui';

export function Legal() {
  const { page = '' } = useParams(), { title, body } = LEGAL_TEXT[page as keyof typeof LEGAL_TEXT] ?? LEGAL_TEXT.guidelines;
  const lines = demo && page === 'privacy' ? [...body, 'In this demo, everything stays in your own browser.'] : body;
  return <Page narrow><Title>{title}</Title><p className="mb-6 rounded-xl bg-marigold px-5 py-3">Draft. A lawyer still needs to review this before KALA opens to the public.</p><ul className="list-disc space-y-3 pl-5 text-lg">{lines.map((b) => <li key={b}>{b}</li>)}</ul></Page>;
}
