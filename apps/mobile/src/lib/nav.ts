import { createNavigationContainerRef, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp, NativeStackScreenProps } from '@react-navigation/native-stack';

export type Screens = {
  /** `fresh` is a piece the member has just added, and `theatre` whose canvas it's on. */
  Start: { fresh?: string; theatre?: string } | undefined;
  Meet: undefined;
  Discover: { tab?: 'artists' | 'works' | 'videos' | 'collections'; q?: string } | undefined;
  Me: { tab?: 'works' | 'collections' } | undefined;
  /** One room of a theatre. */
  Room: { id: string; room: 'works' | 'showcases' | 'collections' | 'clubs' | 'notices' | 'challenges' | 'people' };
  SignIn: undefined;
  /** `among` is the list it was opened from, for sliding to the one before and after. */
  Work: { id: string; collect?: boolean; comment?: boolean; among?: string[] };
  Collection: { id: string };
  Showcase: { id: string };
  Challenges: undefined;
  Challenge: { id: string };
  AllTheatres: undefined;
  Theatre: { id: string; code?: string };
  Place: { id: string };
  Profile: { username: string };
  Watch: { v?: string } | undefined;
  Messages: undefined;
  Conversation: { username: string };
  Connections: undefined;
  Notifications: { tab?: 'you' | 'around' | 'news' } | undefined;
  Settings: undefined;
  /** What KALA decided about the member. */
  Decisions: undefined;
  Share: { challenge?: string; interpret?: string; theatre?: string; /** Where it was made. */ place?: string; /** The username of someone who made it too. */ with?: string; /** Straight after joining. */ first?: boolean } | undefined;
  Legal: { page: string };
  Moderation: undefined;
};
export type Props<K extends keyof Screens> = NativeStackScreenProps<Screens, K>;
export const useNav = () => useNavigation<NativeStackNavigationProp<Screens>>();
export const navigator = createNavigationContainerRef<Screens>();
