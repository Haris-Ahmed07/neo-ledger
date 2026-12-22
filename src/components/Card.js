import React from 'react';
import { View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Radius, Shadows } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';

// Glass-style panel. Pass `gradient` (true or an array of colours) for a hero
// card, or `accent` to draw a thin neon line along the top edge.
const Card = ({ children, style, shadowLevel = 'small', gradient, accent }) => {
  const { Gradients, isDark } = useTheme();
  const styles = useStyles(createStyles);
  return (
    <View style={[
      styles.card,
      Shadows[shadowLevel],
      !isDark && styles.lightShadow,
      gradient && styles.gradientCard,
      style
    ]}>
      {gradient ? (
        <LinearGradient
          colors={gradient === true ? Gradients.surface : gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {accent ? (
        <LinearGradient
          colors={accent === true ? Gradients.primary : accent}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.accentLine}
        />
      ) : null}
      {children}
    </View>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radius.l,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    marginVertical: 8,
    marginHorizontal: 0,
    overflow: 'hidden',
  },
  lightShadow: {
    shadowColor: '#1E2D6E',
    shadowOpacity: 0.07,
    elevation: 1,
  },
  gradientCard: {
    backgroundColor: 'transparent',
  },
  accentLine: {
    position: 'absolute',
    top: 0,
    left: 24,
    right: 24,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
});

export default Card;
