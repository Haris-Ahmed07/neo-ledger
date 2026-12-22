import 'react-native-gesture-handler';
import 'react-native-get-random-values';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, Text, ActivityIndicator, Image, AppState } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import {
  NavigationContainer,
  DarkTheme,
  DefaultTheme,
  createNavigationContainerRef,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import AppNavigator from './src/navigation/AppNavigator';
import { ThemeProvider, useTheme, useStyles } from './src/context/ThemeContext';
import { APP_NAME, APP_TAGLINE } from './src/constants/app';
import { CurrencyProvider } from './src/context/CurrencyContext';
import { processAutoRecurring } from './src/storage/planService';
import { runAutoBackup } from './src/storage/backupService';
import { getCurrency } from './src/storage/storageService';
import { formatAmount } from './src/constants/currencies';
import {
  configureNotifications,
  rescheduleAll,
  notifyNow,
  addResponseListener,
  getLastResponse,
} from './src/services/notifications';
import { checkBudgetAlerts } from './src/services/alerts';

export const navigationRef = createNavigationContainerRef();

const PLAN_SCREENS = ['Bills', 'Recurring', 'Goals', 'Budgets'];

const openFromNotification = (data) => {
  if (!data?.screen || !navigationRef.isReady()) return;
  if (PLAN_SCREENS.includes(data.screen)) {
    navigationRef.navigate('PlanTab', { screen: data.screen, initial: false });
  }
};

// Work that should happen on launch and whenever the app returns to the foreground
const runForegroundJobs = async () => {
  try {
    await configureNotifications();
    const added = await processAutoRecurring();
    if (added.length > 0) {
      const currency = await getCurrency();
      const total = added.reduce((sum, t) => sum + (t.type === 'expense' ? -t.amount : t.amount), 0);
      await notifyNow(
        `${added.length} recurring transaction${added.length === 1 ? '' : 's'} added`,
        `${added.map(t => t.category?.name).slice(0, 3).join(', ')} · net ${total >= 0 ? '+' : '−'}${formatAmount(Math.abs(total), currency)}`,
        { screen: 'Recurring' }
      );
      await checkBudgetAlerts(added);
    }
    await rescheduleAll();
    await runAutoBackup();
  } catch (error) {
    console.warn('Foreground jobs failed:', error);
  }
};

const AppShell = () => {
  const { Colors, Gradients, isDark } = useTheme();
  const styles = useStyles(createStyles);
  const [isLoading, setIsLoading] = useState(true);
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1000);
    runForegroundJobs();

    const sub = AppState.addEventListener('change', next => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        runForegroundJobs();
      } else if (next === 'background') {
        runAutoBackup().catch(() => {});
      }
      appState.current = next;
    });
    const responseSub = addResponseListener(openFromNotification);
    return () => {
      clearTimeout(timer);
      sub.remove();
      responseSub.remove();
    };
  }, []);

  const navigationTheme = useMemo(() => {
    const base = isDark ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: Colors.primary,
        background: Colors.background,
        card: Colors.background,
        text: Colors.text,
        border: Colors.border,
        notification: Colors.accent,
      },
    };
  }, [Colors, isDark]);

  if (isLoading) {
    return (
      <View style={styles.container}>
        <StatusBar style={isDark ? 'light' : 'dark'} />
        <LinearGradient colors={Gradients.hero} style={StyleSheet.absoluteFill} />
        <Image source={require('./assets/logo-mark.png')} style={styles.logo} />
        <Text style={styles.loadingText}>{APP_NAME.toUpperCase()}</Text>
        <Text style={styles.tagline}>{APP_TAGLINE}</Text>
        <ActivityIndicator size="small" color={Colors.primary} style={styles.spinner} />
      </View>
    );
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      theme={navigationTheme}
      onReady={() => {
        // App opened by tapping a notification
        getLastResponse()
          .then(r => r && openFromNotification(r.notification.request.content.data))
          .catch(() => {});
      }}
    >
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <AppNavigator />
    </NavigationContainer>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <CurrencyProvider>
          <AppShell />
        </CurrencyProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const createStyles = (Colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 150,
    height: 150,
  },
  spinner: {
    marginTop: 32,
  },
  loadingText: {
    marginTop: 8,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 8,
    color: Colors.text,
  },
  tagline: {
    marginTop: 8,
    fontSize: 13,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
});
