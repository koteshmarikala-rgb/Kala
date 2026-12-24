import { View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';
import type { WorkCard } from '@kala/types';
import { C } from '../theme';
import { Cover } from './cards';
import { Sound, Video } from './players';
import { T } from './text';
import { Picture } from './ui';

/** Light falling from above. */
export const Beam = ({ wide }: { wide: number }) => (
  <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: -60, width: wide, height: 520 }}><Svg width="100%" height="100%" viewBox="0 0 400 520" preserveAspectRatio="none"><Defs><LinearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#ffe9b8" stopOpacity="0.34" /><Stop offset="1" stopColor="#ffe9b8" stopOpacity="0" /></LinearGradient></Defs><Polygon points="150,0 250,0 430,520 -30,520" fill="url(#beam)" /></Svg></View>
);
/** A work at full size: the whole picture, the player, or all the words. `wide` and `tall` are the most room it has. */
export function Shown({ w, url, wide, tall: most, still, onPlay }: { /** Without its player, while it's out of sight. */ still?: boolean; w: WorkCard; url: string | null; wide: number; tall: number; onPlay?: () => void }) {
  const shape = w.width / w.height || 1, tall = Math.min(most, wide / shape);
  return (
    <View style={{ alignItems: 'center' }}>
      {w.mediaKind === 'video' ? still ? <View style={{ alignSelf: 'stretch', aspectRatio: shape, maxHeight: most }}><Cover work={w} /></View> : <Video key={w.id} uri={url!} poster={w.thumbUrl} width={w.width} height={w.height} title={w.title} onPlay={onPlay} />
        : w.mediaKind === 'image' ? <View style={{ boxShadow: '0 0 60px 6px rgba(255,226,160,0.28)' }}><Picture uri={url!} label={w.title} fit="contain" style={{ height: tall, width: tall * shape, borderRadius: 6 }} /></View>
          : w.mediaKind === 'text' ? <View style={{ alignSelf: 'stretch', borderRadius: 8, backgroundColor: '#fff6e2', paddingHorizontal: 24, paddingVertical: 28 }}><T head selectable size={22} color={C.night} style={{ lineHeight: 34 }}>{w.body}</T></View>
            : <View style={{ alignSelf: 'stretch', borderRadius: 14, overflow: 'hidden' }}><View style={{ height: Math.min(tall, 260) }}><Cover work={w} /></View>{!still && <Sound key={w.id} uri={url!} title={w.title} />}</View>}
    </View>
  );
}
