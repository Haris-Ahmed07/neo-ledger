import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Import screens
import DashboardScreen from '../screens/DashboardScreen';
import TransactionsScreen from '../screens/TransactionsScreen';
import AddTransactionScreen from '../screens/AddTransactionScreen';
import ReportsScreen from '../screens/ReportsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import TransactionDetailScreen from '../screens/TransactionDetailScreen';
import CategoryManagementScreen from '../screens/CategoryManagementScreen';
import EditTransactionScreen from '../screens/EditTransactionScreen';
import MonthlyOverviewScreen from '../screens/MonthlyOverviewScreen';
import MonthDetailScreen from '../screens/MonthDetailScreen';
import CategoryTrendScreen from '../screens/CategoryTrendScreen';
import PlanScreen from '../screens/PlanScreen';
import RecurringScreen from '../screens/RecurringScreen';
import RecurringFormScreen from '../screens/RecurringFormScreen';
import BillsScreen from '../screens/BillsScreen';
import BillFormScreen from '../screens/BillFormScreen';
import GoalsScreen from '../screens/GoalsScreen';
import GoalFormScreen from '../screens/GoalFormScreen';
import BudgetsScreen from '../screens/BudgetsScreen';
import YearReviewScreen from '../screens/YearReviewScreen';
import QuickAddFormScreen from '../screens/QuickAddFormScreen';

// Import theme
import { Shadows, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

const stackScreenOptions = (Colors) => ({
  headerStyle: {
    backgroundColor: Colors.background,
    elevation: 0,
    shadowOpacity: 0,
    borderBottomWidth: 0,
  },
  headerShadowVisible: false,
  headerTintColor: Colors.primary,
  headerTitleStyle: {
    color: Colors.text,
    fontWeight: '800',
    fontSize: 18,
    letterSpacing: 0.3,
  },
  headerBackTitleVisible: false,
  cardStyle: { backgroundColor: Colors.background },
});

const SettingsButton = ({ navigation }) => {
  const { Colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={() => navigation.navigate('Settings')}
      style={{ marginRight: 16, padding: 4 }}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
    >
      <MaterialCommunityIcons name="cog-outline" size={22} color={Colors.primary} />
    </TouchableOpacity>
  );
};

// Screens reachable from every tab
const sharedScreens = (
  <>
    <Stack.Screen name="TransactionDetail" component={TransactionDetailScreen} options={{ title: 'Transaction' }} />
    <Stack.Screen name="EditTransaction" component={EditTransactionScreen} options={{ title: 'Edit Transaction' }} />
    <Stack.Screen name="MonthlyOverview" component={MonthlyOverviewScreen} options={{ title: 'Monthly Explorer' }} />
    <Stack.Screen name="MonthDetail" component={MonthDetailScreen} options={{ title: 'Month Insights' }} />
    <Stack.Screen name="CategoryTrend" component={CategoryTrendScreen} options={{ title: 'Category Trend' }} />
    <Stack.Screen name="YearReview" component={YearReviewScreen} options={{ title: 'Year in Review' }} />
    <Stack.Screen name="Recurring" component={RecurringScreen} options={{ title: 'Recurring' }} />
    <Stack.Screen name="RecurringForm" component={RecurringFormScreen} options={{ title: 'Recurring' }} />
    <Stack.Screen name="QuickAddForm" component={QuickAddFormScreen} options={{ title: 'Quick Re-add' }} />
    <Stack.Screen name="Bills" component={BillsScreen} options={{ title: 'Bills & Reminders' }} />
    <Stack.Screen name="BillForm" component={BillFormScreen} options={{ title: 'Bill' }} />
    <Stack.Screen name="Goals" component={GoalsScreen} options={{ title: 'Savings Goals' }} />
    <Stack.Screen name="GoalForm" component={GoalFormScreen} options={{ title: 'Goal' }} />
    <Stack.Screen name="Budgets" component={BudgetsScreen} options={{ title: 'Budgets' }} />
    <Stack.Screen name="Settings" component={SettingsScreen} options={{ title: 'Settings' }} />
    <Stack.Screen name="CategoryManagement" component={CategoryManagementScreen} options={{ title: 'Categories' }} />
  </>
);

const makeStack = (rootName, RootComponent, rootOptions) => {
  const StackComponent = () => {
    const { Colors } = useTheme();
    return (
      <Stack.Navigator screenOptions={stackScreenOptions(Colors)}>
        <Stack.Screen name={rootName} component={RootComponent} options={rootOptions} />
        {sharedScreens}
      </Stack.Navigator>
    );
  };
  return StackComponent;
};

// Stack navigators for each main section
const DashboardStack = makeStack('Dashboard', DashboardScreen, { headerShown: false });
const TransactionsStack = makeStack('Transactions', TransactionsScreen, { title: 'Transactions' });
const AddStack = makeStack('AddTransaction', AddTransactionScreen, { title: 'New Transaction' });
const PlanStack = makeStack('Plan', PlanScreen, { headerShown: false });
const ReportsStack = makeStack('Reports', ReportsScreen, ({ navigation }) => ({
  title: 'Insights',
  headerRight: () => <SettingsButton navigation={navigation} />,
}));

const TAB_ICONS = {
  DashboardTab: ['view-dashboard', 'view-dashboard-outline'],
  TransactionsTab: ['swap-vertical-bold', 'swap-vertical'],
  PlanTab: ['calendar-check', 'calendar-check-outline'],
  ReportsTab: ['chart-donut', 'chart-donut'],
};

// Custom bar: glass strip with a glowing gradient "+" button in the centre
const NeonTabBar = ({ state, descriptors, navigation }) => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name, route.params);
          }
        };

        if (route.name === 'AddTab') {
          return (
            <View key={route.key} style={styles.tabItem}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('AddTab', { screen: 'AddTransaction' })}
                style={styles.addButtonContainer}
              >
                <LinearGradient
                  colors={Gradients.primary}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.addButton}
                >
                  <MaterialCommunityIcons name="plus" size={30} color="white" />
                </LinearGradient>
              </TouchableOpacity>
            </View>
          );
        }

        const [activeIcon, inactiveIcon] = TAB_ICONS[route.name] || ['circle', 'circle-outline'];
        const color = focused ? Colors.primary : Colors.textMuted;

        return (
          <TouchableOpacity
            key={route.key}
            activeOpacity={0.8}
            onPress={onPress}
            style={styles.tabItem}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
          >
            <View style={[styles.iconPill, focused && styles.iconPillActive]}>
              <MaterialCommunityIcons
                name={focused ? activeIcon : inactiveIcon}
                size={22}
                color={color}
              />
            </View>
            <Text style={[styles.tabLabel, { color }]}>{options.tabBarLabel}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

// Main tab navigator
const AppNavigator = () => {
  return (
    <Tab.Navigator
      tabBar={props => <NeonTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="DashboardTab" component={DashboardStack} options={{ tabBarLabel: 'Home' }} />
      <Tab.Screen name="TransactionsTab" component={TransactionsStack} options={{ tabBarLabel: 'Activity' }} />
      <Tab.Screen name="AddTab" component={AddStack} options={{ tabBarLabel: '' }} />
      <Tab.Screen name="PlanTab" component={PlanStack} options={{ tabBarLabel: 'Plan' }} />
      <Tab.Screen name="ReportsTab" component={ReportsStack} options={{ tabBarLabel: 'Insights' }} />
    </Tab.Navigator>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  tabBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    backgroundColor: Colors.backgroundAlt,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingTop: 8,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  iconPill: {
    width: 46,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: withAlpha(Colors.primary, 0.12),
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginTop: 3,
  },
  addButtonContainer: {
    marginTop: -30,
    borderRadius: 22,
    ...Shadows.glow,
  },
  addButton: {
    width: 60,
    height: 60,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
});

export default AppNavigator;
