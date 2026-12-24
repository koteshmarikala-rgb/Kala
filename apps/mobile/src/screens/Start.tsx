import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useQuery } from '@tanstack/react-query';
import { Bell, Compass, House, Layers, MessageCircle, Play, Plus, ShieldCheck, Theater } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api, plural, useSession, useVisits } from '../lib/app';
import { navigator, useNav, type Tabs } from '../lib/nav';
import { C, F } from '../theme';
import { Logo } from '../components/Logo';
import { Avatar, IconButton, type Icon } from '../components/ui';
import { Landing } from './Landing';
import { MeetPeople, Onboarding } from './Onboarding';
import { Home } from './Home';
import { Discover } from './Discover';
import { Share } from './Share';
import { Theatres } from './Theatres';
import { Collections } from './Collections';

const Tab = createBottomTabNavigator<Tabs>();
const ICONS: Record<keyof Tabs, Icon> = { Home: House, Discover: Compass, Create: Plus, Theatres: Theater, Collections: Layers };

/** What the app opens on: the welcome page, joining, or the five tabs. */
export function Start() {
  const { data: me } = useSession(), inset = useSafeAreaInsets(), [meeting, setMeeting] = useState(false), member = me?.onboarded ? me.id : undefined;
  useVisits(member);
  // After signing in or out, whatever was open belonged to someone else.
  const who = me === undefined ? undefined : me?.id ?? null, [was, setWas] = useState(who);
  useEffect(() => { if (who !== was) { setWas(who); if (was !== undefined && navigator.isReady() && navigator.canGoBack()) navigator.navigate('Start', undefined, { pop: true }); } }, [who, was]);
  if (me === undefined) return <View style={{ flex: 1, backgroundColor: C.canvas }} />;
  if (!me) return <Landing />;
  if (meeting) return <MeetPeople onDone={() => setMeeting(false)} />;
  if (!me.onboarded) return <Onboarding key={me.id} who={me.id} onDone={() => setMeeting(true)} />;
  return (
    <Tab.Navigator key={me.id} screenOptions={({ route }) => ({
      header: () => <TopBar />, tabBarActiveTintColor: C.green, tabBarInactiveTintColor: C.muted, tabBarLabelStyle: { fontFamily: F[500], fontSize: 11.5 }, tabBarAllowFontScaling: false,
      tabBarStyle: { backgroundColor: C.surface, borderTopColor: C.line, height: 60 + inset.bottom, paddingTop: 4 }, sceneStyle: { backgroundColor: C.canvas },
      tabBarIcon: ({ color }) => { const I = ICONS[route.name]; return route.name === 'Create' ? <View style={s.create}><I size={20} color="#fff" /></View> : <I size={23} color={color} />; },
    })}>
      <Tab.Screen name="Home" component={Home} /><Tab.Screen name="Discover" component={Discover} /><Tab.Screen name="Create" component={CreateTab} /><Tab.Screen name="Theatres" component={Theatres} /><Tab.Screen name="Collections" component={Collections} />
    </Tab.Navigator>
  );
}
const CreateTab = () => <Share />;

function TopBar() {
  const { data: me } = useSession(), nav = useNav(), inset = useSafeAreaInsets();
  const { data: b } = useQuery({ queryKey: ['badges'], queryFn: () => api.badges(), refetchInterval: 30_000 });
  if (!me) return null;
  const waiting = (b?.messages ?? 0) + (b?.requests ?? 0); // Connection requests are at the top of the inbox.
  return (
    <View style={[s.top, { paddingTop: inset.top }]}>
      <View style={{ height: 58, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}><Logo height={27} /></View>
        {me.isAdmin && <IconButton label={`Moderation, ${plural(b?.reports ?? 0, 'open report')}`} icon={ShieldCheck} badge={b?.reports} onPress={() => nav.navigate('Moderation')} />}
        <IconButton label="Watch" icon={Play} onPress={() => nav.navigate('Watch')} />
        <IconButton label={`Messages, ${waiting} new`} icon={MessageCircle} badge={waiting} onPress={() => nav.navigate('Messages')} />
        <IconButton label={`Notifications, ${b?.notifications ?? 0} new`} icon={Bell} badge={b?.notifications} onPress={() => nav.navigate('Notifications')} />
        <Pressable accessibilityRole="button" accessibilityLabel="Your profile" hitSlop={6} onPress={() => nav.push('Profile', { username: me.username })} style={{ marginLeft: 6 }}><Avatar person={me} size={34} /></Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { backgroundColor: C.canvas, borderBottomWidth: 1, borderBottomColor: C.line, paddingLeft: 16, paddingRight: 14 },
  create: { width: 42, height: 27, borderRadius: 14, backgroundColor: C.green, alignItems: 'center', justifyContent: 'center' },
});
