import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Share2 } from 'lucide-react-native';
import { encode } from 'uqr';
import type { TheatreCard } from '@kala/types';
import { demo, SITE, useShare } from '../lib/app';
import { C } from '../theme';
import { Logo } from './Logo';
import { Heading, T } from './text';
import { Button, Sheet } from './ui';

/** A link to send, and the same link as a code to scan from this screen. The website also makes a poster of it. */
export function Invite({ theatre: t, onClose }: { theatre: TheatreCard; onClose: () => void }) {
  const share = useShare(), path = t.needsInvite ? `/theatres/${t.id}/join/${t.inviteCode}` : `/theatres/${t.id}`;
  // The quiet border around the code is part of it: scanners need it.
  const code = useMemo(() => encode(demo ? SITE : `${SITE}${path}?from=theatre`, { border: 4, ecc: 'M' }), [path]);
  const dots = code.data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('');
  return (
    <Sheet title="Invite people" tip={demo ? 'Let people scan the code from your screen. In this preview it opens the live KALA site.' : 'Let people scan the code from your screen, or send them the link. The KALA website also has a poster to print.'} onClose={onClose}>
      <View style={{ borderRadius: 16, overflow: 'hidden', backgroundColor: '#231b52', alignItems: 'center', paddingBottom: 22 }}>
        <Logo height={44} />
        <Heading center size={21} color="#fff3df" style={{ marginTop: 18, paddingHorizontal: 18 }}>{t.name}</Heading>
        <View accessible accessibilityRole="image" accessibilityLabel={`Code to scan to join ${t.name}`} style={{ backgroundColor: '#fff', borderRadius: 14, marginVertical: 16, padding: 4 }}><Svg width={220} height={220} viewBox={`0 0 ${code.size} ${code.size}`}><Path d={dots} fill="#231b52" /></Svg></View>
        <T w={500} color="#fff3df">Scan to join</T>
      </View>
      {t.needsInvite && <T center color={C.muted}>Anyone with this code or link can join.</T>}
      <Button wide icon={Share2} label="Send the link" onPress={() => share('theatre', path, t.name)} />
    </Sheet>
  );
}
