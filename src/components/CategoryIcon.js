import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';

const CategoryIcon = ({
  icon,
  color: colorProp,
  size = 'medium',
  onPress
}) => {
  const { Colors } = useTheme();
  const color = colorProp || Colors.primary;
  const styles = useStyles(createStyles);
  // Size variants
  const sizes = {
    small: { container: 32, icon: 16, radius: 10 },
    medium: { container: 42, icon: 20, radius: 13 },
    large: { container: 54, icon: 26, radius: 17 },
  };
  const s = sizes[size] || sizes.medium;

  // Tinted glass tile with a neon border in the category colour
  const containerStyle = {
    width: s.container,
    height: s.container,
    borderRadius: s.radius,
    backgroundColor: withAlpha(color, 0.16),
    borderColor: withAlpha(color, 0.45),
  };

  const content = (
    <View style={[styles.container, containerStyle]}>
      <MaterialCommunityIcons
        name={icon || 'shape-outline'}
        size={s.icon}
        color={color}
      />
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity onPress={onPress}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
});

export default CategoryIcon;
