import { Platform, type ViewStyle } from 'react-native';

/** KALA's colours. Keep in step with packages/design-tokens/theme.css. */
export const C = {
  canvas: '#f7f5f0', surface: '#ffffff', ink: '#20201f', muted: '#66665f', line: '#e5e1d9', edge: '#cfc9bd',
  green: '#315b4c', greenDeep: '#24463a', greenSoft: '#e4ece6', terracotta: '#d87757', marigold: '#e8c46a', danger: '#a83a24',
};
/** Android picks a weight by the font's own name, so each weight is a family. */
export const F = { 400: 'DMSans_400Regular', 500: 'DMSans_500Medium', 600: 'DMSans_600SemiBold', 700: 'DMSans_700Bold' } as const;
export const hang: ViewStyle = Platform.OS === 'android' ? { elevation: 3 } : { boxShadow: '0 1px 1px rgba(40,34,24,0.1), 0 8px 18px -8px rgba(40,34,24,0.32)' };
