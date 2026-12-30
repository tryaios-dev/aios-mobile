import type { TextStyle } from 'react-native';
import { colors, font, radius, space } from './theme';

/** A text field: white, softly rounded, a control line with 3:1 contrast. */
export const inputStyle: TextStyle = {
  minHeight: 48,
  borderWidth: 1,
  borderColor: colors.lineControl,
  borderRadius: radius.lg,
  paddingHorizontal: space.m,
  paddingVertical: space.s,
  fontSize: font.body,
  color: colors.ink,
  backgroundColor: colors.white,
};
