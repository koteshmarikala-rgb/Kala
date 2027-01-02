import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '../lib/app';
import { clearJobs, tidy, useJobs } from '../lib/sending';
import { C } from '../theme';
import { T } from './text';
import { Button, Picture } from './ui';

/** A piece that is still going up, or that didn't make it, over whatever page is open. */
export function Sending() {
  const jobs = useJobs(), { data: me } = useSession(), inset = useSafeAreaInsets(), id = me?.id;
  useEffect(() => { if (id) { tidy().catch(() => {}); return clearJobs; } }, [id]);
  const j = jobs.find((x) => x.problem) ?? jobs[0];
  if (!j) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 12, right: 12, bottom: Math.max(16, inset.bottom + 6) + 80, borderRadius: 22, backgroundColor: '#fff', padding: 12, gap: 10, boxShadow: '0 6px 24px rgba(0,0,0,0.45)' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {j.uri && <Picture uri={j.uri} style={{ width: 40, height: 40, borderRadius: 10 }} />}
        <T color={C.night} style={{ flex: 1 }}>{j.problem ? <><T w={700} color={C.night}>Not shared yet. </T>{j.problem}</> : 'Sharing your piece. You can carry on, but keep KALA open.'}</T>
        {!j.problem && <ActivityIndicator color={C.night} />}
      </View>
      {j.problem && <View style={{ flexDirection: 'row', gap: 10 }}><Button label="Try again" onPress={j.again} /><Button look="bare" color={C.night} label="Don’t share it" onPress={j.drop} /></View>}
    </View>
  );
}
