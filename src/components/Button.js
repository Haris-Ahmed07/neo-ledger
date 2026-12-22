import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';

const Button = ({
  title,
  onPress,
  type = 'primary',
  size = 'medium',
  disabled = false,
  loading = false,
  icon,
  style,
  textStyle,
}) => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  // Button types
  const buttonTypes = {
    primary: { gradient: Gradients.primary, textColor: Colors.white },
    secondary: { gradient: Gradients.violet, textColor: Colors.white },
    success: { gradient: Gradients.income, textColor: '#03140D' },
    danger: { gradient: Gradients.expense, textColor: Colors.white },
    outline: {
      backgroundColor: withAlpha(Colors.primary, 0.06),
      borderColor: Colors.borderStrong,
      borderWidth: 1,
      textColor: Colors.primary,
    },
    ghost: {
      backgroundColor: Colors.cardAlt,
      borderColor: Colors.border,
      borderWidth: 1,
      textColor: Colors.text,
    },
  };

  // Button sizes
  const buttonSizes = {
    small: {
      paddingVertical: 8,
      paddingHorizontal: 14,
      fontSize: 13,
      iconSize: 16,
    },
    medium: {
      paddingVertical: 15,
      paddingHorizontal: 20,
      fontSize: Typography.button.fontSize,
      iconSize: 20,
    },
    large: {
      paddingVertical: 18,
      paddingHorizontal: 24,
      fontSize: 17,
      iconSize: 22,
    },
  };

  const buttonTypeStyle = buttonTypes[type] || buttonTypes.primary;
  const buttonSizeStyle = buttonSizes[size] || buttonSizes.medium;

  const content = loading ? (
    <ActivityIndicator color={buttonTypeStyle.textColor} size="small" />
  ) : (
    <View style={styles.row}>
      {icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={buttonSizeStyle.iconSize}
          color={buttonTypeStyle.textColor}
          style={styles.icon}
        />
      ) : null}
      <Text
        style={[
          styles.text,
          { color: buttonTypeStyle.textColor, fontSize: buttonSizeStyle.fontSize },
          textStyle,
        ]}
      >
        {title}
      </Text>
    </View>
  );

  const padding = {
    paddingVertical: buttonSizeStyle.paddingVertical,
    paddingHorizontal: buttonSizeStyle.paddingHorizontal,
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      style={[styles.touch, { opacity: disabled ? 0.5 : 1 }, style]}
      onPress={onPress}
      disabled={disabled || loading}
    >
      {buttonTypeStyle.gradient ? (
        <LinearGradient
          colors={buttonTypeStyle.gradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.button, padding]}
        >
          {content}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.button,
            padding,
            {
              backgroundColor: buttonTypeStyle.backgroundColor,
              borderColor: buttonTypeStyle.borderColor,
              borderWidth: buttonTypeStyle.borderWidth,
            },
          ]}
        >
          {content}
        </View>
      )}
    </TouchableOpacity>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  touch: {
    borderRadius: Radius.m,
  },
  button: {
    borderRadius: Radius.m,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  icon: {
    marginRight: 8,
  },
  text: {
    fontWeight: '700',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
});

export default Button;
