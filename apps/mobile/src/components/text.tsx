import { Text, type TextProps } from 'react-native';
import { C, F } from '../theme';

interface Props extends TextProps { size?: number; w?: keyof typeof F; color?: string; center?: boolean }
/** All text in the app. Follows the phone's text size, up to a point where layouts still hold. */
export const T = ({ size = 16, w = 400, color = C.ink, center, style, ...p }: Props) => (
  <Text maxFontSizeMultiplier={1.6} {...p} style={[{ fontFamily: F[w], fontSize: size, lineHeight: Math.round(size * (size > 24 ? 1.12 : 1.42)), color }, size > 24 && { letterSpacing: -0.02 * size }, center && { textAlign: 'center' }, style]} />
);
export const Heading = ({ size = 26, ...p }: Props) => <T accessibilityRole="header" w={600} size={size} {...p} />;
/** Words inside a sentence that open something. */
export const Go = ({ style, ...p }: Props) => <T accessibilityRole="link" color={C.green} w={500} {...p} style={[{ textDecorationLine: 'underline' }, style]} />;
