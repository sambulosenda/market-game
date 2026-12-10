import { StyleSheet, Text, type TextProps } from 'react-native';

import { colors, fonts, MAX_FONT_SCALE } from '../theme';

type Variant = 'title' | 'heading' | 'body' | 'label' | 'small';

/** All text in the game. Uses Market Street's storybook typography and scales up to 130%. */
export function Txt({ variant = 'body', soft, style, ...rest }: TextProps & { variant?: Variant; soft?: boolean }) {
  return (
    <Text
      maxFontSizeMultiplier={MAX_FONT_SCALE}
      {...rest}
      style={[styles.base, styles[variant], soft && styles.soft, style]}
    />
  );
}

const styles = StyleSheet.create({
  base: { color: colors.ink, fontFamily: fonts.body },
  soft: { color: colors.inkSoft },
  title: { fontSize: 25, fontFamily: fonts.displayHeavy, letterSpacing: -0.3 },
  heading: { fontSize: 19, fontFamily: fonts.display, letterSpacing: -0.2 },
  body: { fontSize: 15.5, fontFamily: fonts.body },
  label: { fontSize: 15, fontFamily: fonts.label },
  small: { fontSize: 13, fontFamily: fonts.body },
});
