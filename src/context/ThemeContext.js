import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DarkColors, LightColors, DarkGradients, LightGradients } from '../constants/theme';

const THEME_KEY = '@neoledger_theme';
export const THEME_MODES = ['dark', 'light', 'system'];

const ThemeContext = createContext(null);

export const ThemeProvider = ({ children }) => {
  const [mode, setModeState] = useState('dark');
  const [systemScheme, setSystemScheme] = useState(Appearance.getColorScheme() || 'dark');

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY)
      .then(saved => {
        if (THEME_MODES.includes(saved)) setModeState(saved);
      })
      .catch(() => {});
    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme(colorScheme || 'dark');
    });
    return () => sub.remove();
  }, []);

  const setMode = (next) => {
    setModeState(next);
    AsyncStorage.setItem(THEME_KEY, next).catch(() => {});
  };

  const value = useMemo(() => {
    const isDark = mode === 'system' ? systemScheme !== 'light' : mode === 'dark';
    return {
      mode,
      setMode,
      isDark,
      Colors: isDark ? DarkColors : LightColors,
      Gradients: isDark ? DarkGradients : LightGradients,
    };
  }, [mode, systemScheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

// Builds a component's StyleSheet from the active palette, rebuilding only when the theme changes
export const useStyles = (createStyles) => {
  const { Colors, Gradients, isDark } = useTheme();
  return useMemo(() => createStyles(Colors, Gradients, isDark), [createStyles, Colors, Gradients, isDark]);
};
