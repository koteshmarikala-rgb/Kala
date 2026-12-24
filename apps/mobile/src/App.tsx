import { useEffect } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { DefaultTheme, NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { ArrowLeft } from 'lucide-react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { KalaError } from '@kala/types';
import { ActProvider, demo, useAct, useSession } from './lib/app';
import { finishSignIn } from './lib/backend';
import { navigator, type Screens } from './lib/nav';
import { C } from './theme';
import { Start } from './screens/Start';
import { SignIn, trouble } from './screens/Landing';
import { Work } from './screens/Work';
import { Collection } from './screens/Collections';
import { Challenge, Challenges } from './screens/Challenges';
import { Theatre, Theatres } from './screens/Theatres';
import { Profile } from './screens/Profile';
import { Watch } from './screens/Watch';
import { Conversation, Messages } from './screens/Messages';
import { Connections, Notifications } from './screens/Activity';
import { Legal, Moderation, Preview, Settings } from './screens/Settings';
import { Share } from './screens/Share';

SplashScreen.preventAutoHideAsync().catch(() => {});
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (n, e) => !(e instanceof KalaError) && n < 2 } } });
const Stack = createNativeStackNavigator<Screens>();

/** kala:// links use the same paths as the website. The sign-in link is handled apart. */
const linking: LinkingOptions<Screens> = {
  prefixes: ['kala://'],
  filter: (url) => !url.startsWith('kala://signin'),
  config: { initialRouteName: 'Start', screens: { Work: 'w/:id', Collection: 'c/:id', Challenges: 'challenges', Challenge: 'challenges/:id', AllTheatres: 'theatres', Theatre: { path: 'theatres/:id', alias: ['theatres/:id/join/:code'] }, Profile: 'u/:username', Watch: 'watch', Legal: 'legal/:page' } },
};
const theme = { ...DefaultTheme, colors: { ...DefaultTheme.colors, primary: C.green, background: C.canvas, card: C.canvas, text: C.ink, border: C.line } };

function Main() {
  const { isPending } = useSession(), { say } = useAct();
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
        title: '', headerShadowVisible: false, headerTintColor: C.ink, headerStyle: { backgroundColor: C.canvas }, contentStyle: { backgroundColor: C.canvas }, headerBackButtonDisplayMode: 'minimal',
        ...(Platform.OS === 'web' ? { headerLeft: () => <Pressable accessibilityRole="button" accessibilityLabel="Go back" onPress={() => navigation.goBack()} style={{ padding: 14 }}><ArrowLeft size={22} color={C.ink} /></Pressable> } : null),
      })}>
        <Stack.Screen name="Start" component={Start} options={{ headerShown: false }} />
        <Stack.Screen name="SignIn" component={SignIn} /><Stack.Screen name="Work" component={Work} /><Stack.Screen name="Collection" component={Collection} />
        <Stack.Screen name="Challenges" component={Challenges} /><Stack.Screen name="Challenge" component={Challenge} /><Stack.Screen name="AllTheatres" component={Theatres} /><Stack.Screen name="Theatre" component={Theatre} />
        <Stack.Screen name="Profile" component={Profile} /><Stack.Screen name="Watch" component={Watch} options={{ headerShown: false }} /><Stack.Screen name="Messages" component={Messages} /><Stack.Screen name="Conversation" component={Conversation} />
        <Stack.Screen name="Connections" component={Connections} /><Stack.Screen name="Notifications" component={Notifications} /><Stack.Screen name="Settings" component={Settings} /><Stack.Screen name="Share" component={Share} />
        <Stack.Screen name="Legal" component={Legal} /><Stack.Screen name="Moderation" component={Moderation} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export function App() {
  const [ready, failed] = useFonts({ DMSans_400Regular, DMSans_500Medium, DMSans_600SemiBold, DMSans_700Bold });
  if (!ready && !failed) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={client}><ActProvider><StatusBar style="auto" /><View style={{ flex: 1 }}>{demo && <Preview />}<Main /></View></ActProvider></QueryClientProvider>
    </SafeAreaProvider>
  );
}
