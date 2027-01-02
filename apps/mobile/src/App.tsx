import { useEffect } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { TiroTelugu_400Regular } from '@expo-google-fonts/tiro-telugu/400Regular';
import { Manrope_400Regular } from '@expo-google-fonts/manrope/400Regular';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { DarkTheme, NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft } from 'lucide-react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KalaError } from '@kala/types';
import { ActProvider, useAct, useSession } from './lib/app';
import { finishSignIn, Guide } from './lib/backend';
import { allowCounting, startCounting } from './lib/usage';
import { Tip } from './components/ui';
import { navigator, type Screens } from './lib/nav';
import { C, F } from './theme';
import { Start } from './screens/Start';
import { SignIn, trouble } from './screens/Landing';
import { Work } from './screens/Work';
import { Collection } from './screens/Collections';
import { Place } from './screens/Place';
import { Showcase } from './screens/Showcase';
import { Challenge, Challenges } from './screens/Challenges';
import { Room, Theatre, Theatres } from './screens/Theatres';
import { Me, Profile } from './screens/Profile';
import { Meet } from './screens/Meet';
import { Discover } from './screens/Discover';
import { Watch } from './screens/Watch';
import { Conversation, Messages } from './screens/Messages';
import { Connections, Notifications } from './screens/Activity';
import { Legal, Moderation, Settings } from './screens/Settings';
import { Share } from './screens/Share';
import { FirstNext } from './components/first';
import { Sending } from './components/sending';
import { Decisions, Suspended } from './screens/Standing';

SplashScreen.preventAutoHideAsync().catch(() => {});
startCounting();
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (n, e) => !(e instanceof KalaError) && n < 2 } } });
const Stack = createNativeStackNavigator<Screens>();

/** kala:// links use the same paths as the website. The sign-in link is handled apart. */
const linking: LinkingOptions<Screens> = {
  prefixes: ['kala://'],
  filter: (url) => !url.startsWith('kala://signin'),
  config: { initialRouteName: 'Start', screens: { Work: 'w/:id', Collection: 'c/:id', Showcase: 'showcases/:id', Challenges: 'challenges', Challenge: 'challenges/:id', AllTheatres: 'theatres', Theatre: { path: 'theatres/:id', alias: ['theatres/:id/join/:code'] }, Profile: 'u/:username', Watch: 'watch', Share: 'share', Legal: 'legal/:page' } },
};
const theme = { ...DarkTheme, colors: { ...DarkTheme.colors, primary: C.main, background: C.canvas, card: C.canvas, text: C.ink, border: C.line } };

const ROOM: Record<Screens['Room']['room'], string> = { works: 'All works', showcases: 'Showcases', collections: 'Collections', clubs: 'Clubs', notices: 'Notice board', challenges: 'Challenges', people: 'People' };

function Main() {
  const { data: me, isPending } = useSession(), { say } = useAct();
  useEffect(() => { allowCounting(!!me?.countUse); }, [me?.countUse]);
  useEffect(() => { if (!isPending) SplashScreen.hideAsync().catch(() => {}); }, [isPending]);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const open = async (url?: string | null) => {
      if (!url?.startsWith('kala://signin')) return;
      const problem = await finishSignIn(url);
      if (!problem) return;
      trouble.text = problem;
      say(problem);
    };
    Linking.getInitialURL().then(open, () => {});
    const sub = Linking.addEventListener('url', (e) => { open(e.url); });
    return () => sub.remove();
  }, [say]);
  return (
    <NavigationContainer ref={navigator} theme={theme} linking={Platform.OS === 'web' ? undefined : linking} documentTitle={{ enabled: false }}>
      <Stack.Navigator initialRouteName="Start" screenOptions={({ navigation }) => ({
        title: '', headerShadowVisible: false, headerTintColor: C.ink, headerTitleAlign: 'left', headerTitleStyle: { fontFamily: F.head, fontSize: 21 }, headerStyle: { backgroundColor: C.canvas }, animation: 'fade_from_bottom', contentStyle: { backgroundColor: C.canvas }, headerBackButtonDisplayMode: 'minimal',
        ...(Platform.OS === 'web' ? { headerLeft: ({ tintColor }) => <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={{ padding: 14 }}><ArrowLeft size={22} color={tintColor} /></Pressable> } : null),
      })}>
        {/* A suspended person has this one page, and the legal ones. */}
        {me?.suspended ? <Stack.Screen name="Start" component={Suspended} options={{ title: 'KALA', headerLeft: () => null }} /> : <>
        <Stack.Screen name="Start" component={Start} options={{ headerShown: false }} />
        <Stack.Screen name="SignIn" component={SignIn} options={{ headerShown: false }} /><Stack.Screen name="Work" component={Work} options={{ headerShown: false }} /><Stack.Screen name="Meet" component={Meet} /><Stack.Screen name="Collection" component={Collection} /><Stack.Screen name="Showcase" component={Showcase} options={{ headerShown: false }} />
        <Stack.Screen name="Discover" component={Discover} options={{ title: 'Search' }} /><Stack.Screen name="Me" component={Me} /><Stack.Screen name="Challenges" component={Challenges} options={{ title: 'Challenges', headerRight: () => <Tip title="Challenges">One idea, and everyone’s own answer to it. Take part with a photo, a sketch, a tune or a few lines.</Tip> }} /><Stack.Screen name="Challenge" component={Challenge} />
        <Stack.Screen name="AllTheatres" component={Theatres} options={{ title: 'Theatres', headerRight: () => <Tip title="Theatres">A theatre is your university, city or group on KALA. Its people make a canvas together. Join as many as you like.</Tip> }} /><Stack.Screen name="Theatre" component={Theatre} /><Stack.Screen name="Place" component={Place} /><Stack.Screen name="Room" component={Room} options={({ route }) => ({ title: ROOM[route.params.room] })} />
        <Stack.Screen name="Profile" component={Profile} /><Stack.Screen name="Watch" component={Watch} options={{ headerShown: false }} /><Stack.Screen name="Messages" component={Messages} /><Stack.Screen name="Conversation" component={Conversation} />
        <Stack.Screen name="Connections" component={Connections} /><Stack.Screen name="Notifications" component={Notifications} /><Stack.Screen name="Settings" component={Settings} /><Stack.Screen name="Share" component={Share} />
        <Stack.Screen name="Decisions" component={Decisions} /><Stack.Screen name="Moderation" component={Moderation} /></>}
        <Stack.Screen name="Legal" component={Legal} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export function App() {
  const [ready, failed] = useFonts({ Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, TiroTelugu_400Regular });
  if (!ready && !failed) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}><ActProvider><StatusBar style="light" /><View style={{ flex: 1 }}>{Guide && <Guide />}<View style={{ flex: 1 }}><Main /><FirstNext /><Sending /></View></View></ActProvider></QueryClientProvider>
    </SafeAreaProvider>
  );
}
