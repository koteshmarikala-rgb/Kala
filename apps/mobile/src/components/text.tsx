import { Text, type TextProps } from 'react-native';
import { C, F } from '../theme';

interface Props extends TextProps { size?: number; w?: 400 | 500 | 600 | 700; /** Set in the title typeface. */ head?: boolean; color?: string; center?: boolean }
/** All text in the app. Follows the phone's text size, up to a point where layouts still hold. */
export const T = ({ size = 16, w = 400, head, color = C.ink, center, style, ...p }: Props) => (
  <Text maxFontSizeMultiplier={1.6} {...p} style={[{ fontFamily: F[head ? 'head' : w], fontSize: size, lineHeight: Math.round(size * (head ? 1.22 : size > 24 ? 1.12 : 1.42)), color }, size > 24 && !head && { letterSpacing: -0.02 * size }, center && { textAlign: 'center' }, style]} />
);
export const Heading = ({ size = 26, ...p }: Props) => <T accessibilityRole="header" head size={size} {...p} />;
/** Words inside a sentence that open something. */
export const Go = ({ style, ...p }: Props) => <T accessibilityRole="link" color={C.main} w={500} {...p} style={[{ textDecorationLine: 'underline' }, style]} />;
