import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Pause, Play } from 'lucide-react-native';
import { C } from '../theme';
import { T } from './text';
import { Picture } from './ui';

const Big = ({ children }: { children: React.ReactNode }) => <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(18,14,36,0.8)', alignItems: 'center', justifyContent: 'center' }}>{children}</View>;

/** Shows a still until it's tapped. Nothing downloads before that, to save people's data. */
export function Video({ uri, poster, width, height, title, autoPlay, onPlay }: { uri: string; poster: string | null; width: number; height: number; title: string; autoPlay?: boolean; onPlay?: () => void }) {
  const [on, setOn] = useState(!!autoPlay), screen = useWindowDimensions();
  const frame = { width: '100%', aspectRatio: Math.max(width / height || 16 / 9, (screen.width - 32) / (screen.height * 0.62)), borderRadius: 12, overflow: 'hidden', backgroundColor: '#0c0919' } as const;
  useEffect(() => { if (on) onPlay?.(); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  if (on) return <View style={frame}><Playing uri={uri} title={title} /></View>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Play ${title}`} onPress={() => setOn(true)} style={[frame, { alignItems: 'center', justifyContent: 'center' }]}>
      {poster && <Picture uri={poster} fit="contain" style={{ position: 'absolute', width: '100%', height: '100%' }} />}<Big><Play size={28} color="#fff" fill="#fff" /></Big>
    </Pressable>
  );
}
function Playing({ uri, title }: { uri: string; title: string }) {
  const inView = useIsFocused();
  const [source] = useState(uri); // The link is renewed every hour. Keep the first, or playing would start again.
  const player = useVideoPlayer({ uri: source }, (p) => { p.play(); });
  useEffect(() => { if (!inView) player.pause(); }, [inView, player]);
  return <VideoView player={player} accessibilityLabel={title} nativeControls contentFit="contain" allowsPictureInPicture={false} style={{ width: '100%', height: '100%' }} />;
}

/** Fills its place, plays by itself and repeats. A tap pauses it. */
export function FullVideo({ uri, title }: { uri: string; title: string }) {
  const inView = useIsFocused(), [source] = useState(uri), [paused, setPaused] = useState(false);
  const player = useVideoPlayer({ uri: source }, (p) => { p.loop = true; p.play(); });
  useEffect(() => { if (inView && !paused) player.play(); else player.pause(); }, [inView, paused, player]);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${paused ? 'Play' : 'Pause'} ${title}`} onPress={() => setPaused(!paused)} style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <VideoView player={player} nativeControls={false} contentFit="contain" allowsPictureInPicture={false} pointerEvents="none" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%' }]} />
      {paused && <Big><Play size={28} color="#fff" fill="#fff" /></Big>}
    </Pressable>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export function Sound({ uri, title }: { uri: string; title: string }) {
  const inView = useIsFocused(), [source] = useState(uri), [wide, setWide] = useState(1);
  const player = useAudioPlayer({ uri: source }), now = useAudioPlayerStatus(player);
  useEffect(() => { setAudioModeAsync({ playsInSilentMode: true }).catch(() => {}); }, []);
  useEffect(() => { if (!inView) player.pause(); }, [inView, player]);
  const press = async () => { if (now.playing) return player.pause(); if (now.didJustFinish || (now.duration && now.currentTime >= now.duration - 0.2)) await player.seekTo(0); player.play(); };
  const part = now.duration ? Math.min(1, now.currentTime / now.duration) : 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, backgroundColor: C.surface }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${now.playing ? 'Pause' : 'Play'} ${title}`} onPress={press} style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: C.main, alignItems: 'center', justifyContent: 'center' }}>{now.playing ? <Pause size={22} color={C.night} fill={C.night} /> : <Play size={22} color={C.night} fill={C.night} />}</Pressable>
      <Pressable accessibilityLabel="Move to another moment" onLayout={(e) => setWide(e.nativeEvent.layout.width)} onPress={(e) => { if (now.duration) player.seekTo((e.nativeEvent.locationX / wide) * now.duration); }} style={{ flex: 1, height: 44, justifyContent: 'center' }}>
        <View pointerEvents="none" style={{ height: 5, borderRadius: 3, backgroundColor: C.line }}><View style={{ height: 5, borderRadius: 3, width: `${part * 100}%`, backgroundColor: C.main }} /></View>
      </Pressable>
      <T size={14} color={C.muted}>{clock(now.currentTime)}{now.duration ? ` / ${clock(now.duration)}` : ''}</T>
    </View>
  );
}
