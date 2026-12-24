import { createNavigationContainerRef, useNavigation, type NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';

export type Tabs = {
  Home: undefined;
  Discover: { tab?: 'artists' | 'works' | 'videos' | 'collections'; q?: string } | undefined;
  Create: undefined;
  Theatres: undefined;
  Me: { tab?: 'works' | 'collections' } | undefined;
};
export type Screens = {
  Start: NavigatorScreenParams<Tabs> | undefined;
  SignIn: undefined;
  Work: { id: string; collect?: boolean; comment?: boolean };
  Collection: { id: string };
  Challenges: undefined;
  Challenge: { id: string };
  AllTheatres: undefined;
  Theatre: { id: string; code?: string };
  Profile: { username: string };
  Watch: { v?: string } | undefined;
  Messages: undefined;
  Conversation: { username: string };
  Connections: undefined;
  Notifications: { tab?: 'you' | 'around' | 'news' } | undefined;
  Settings: undefined;
  Share: { challenge?: string; interpret?: string; theatre?: string } | undefined;
  Legal: { page: string };
  Moderation: undefined;
};
export type Props<K extends keyof Screens> = NativeStackScreenProps<Screens, K>;
/** Screens inside the tabs use this too: what they don't know themselves goes up to the stack. */
export const useNav = () => useNavigation<NativeStackNavigationProp<Screens>>();
export const navigator = createNavigationContainerRef<Screens>();
