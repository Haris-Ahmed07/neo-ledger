import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions,
  RefreshControl,
} from 'react-native';
import { format, subDays, startOfDay, endOfDay, startOfWeek } from 'date-fns';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Card from '../components/Card';
import TransactionItem from '../components/TransactionItem';
import {
  GlowBackground,
  LoadingView,
  SectionHeader,
  StatTile,
  EmptyState,
  ProgressBar,
} from '../components/ui';
import { DonutChart, CategoryBreakdown, TrendChart } from '../components/charts';
import { Radius, Typography, Spacing, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { APP_NAME } from '../constants/app';
import { getTransactions } from '../storage/storageService';
import {
  getRecurring,
  getBills,
  getCategoryBudgets,
  isRecurringDue,
  billStatus,
  monthSpendByCategory,
} from '../storage/planService';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import {
  filterByMonth,
  filterByRange,
  totals,
  groupByCategory,
  dailySeries,
  sortByDateDesc,
  monthKey,
} from '../utils/analytics';

const screenWidth = Dimensions.get('window').width;

const DashboardScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { selectedCurrency, monthlyBudget } = useCurrency();
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [transactions, setTransactions] = useState([]);
  const [attention, setAttention] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      const allTransactions = await getTransactions();
      setTransactions(allTransactions);
      const [recurring, bills, budgets] = await Promise.all([getRecurring(), getBills(), getCategoryBudgets()]);
      const spend = monthSpendByCategory(allTransactions);
      setAttention({
        recurring: recurring.filter(r => isRecurringDue(r) && !r.autoAdd).length,
        bills: bills.filter(b => ['overdue', 'today', 'soon'].includes(billStatus(b))).length,
        overdue: bills.filter(b => billStatus(b) === 'overdue').length,
        budgets: Object.keys(budgets).filter(id => (spend[id] || 0) >= budgets[id] * 0.8).length,
      });
    } catch (error) {
      console.error('Error loading transactions for dashboard:', error);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchData();
    }, [fetchData])
  );

  const data = useMemo(() => {
    const now = new Date();
    const monthTx = filterByMonth(transactions, now);
    const month = totals(monthTx);
    const allTime = totals(transactions);
    const today = totals(filterByRange(transactions, startOfDay(now), endOfDay(now)));
    const week = totals(
      filterByRange(transactions, startOfWeek(now, { weekStartsOn: 1 }), endOfDay(now))
    );
    const lastSeven = dailySeries(
      filterByRange(transactions, startOfDay(subDays(now, 6)), endOfDay(now)),
      subDays(now, 6),
      now
    );
    return {
      now,
      month,
      allTime,
      today,
      week,
      lastSeven,
      expensesByCategory: groupByCategory(monthTx, 'expense'),
      incomeByCategory: groupByCategory(monthTx, 'income'),
      recent: sortByDateDesc(transactions).slice(0, 5),
    };
  }, [transactions]);

  const openMonth = () =>
    navigation.navigate('MonthDetail', { month: monthKey(data.now) });

  const openCategory = (type) => (category) =>
    navigation.navigate('CategoryTrend', {
      categoryId: category.id,
      categoryName: category.name,
      color: category.color,
      icon: category.icon,
      type,
    });

  const renderHero = () => {
    const { month } = data;
    const budgetProgress = monthlyBudget > 0 ? month.expense / monthlyBudget : 0;
    const overBudget = monthlyBudget > 0 && month.expense > monthlyBudget;

    return (
      <TouchableOpacity activeOpacity={0.9} onPress={openMonth}>
        <LinearGradient
          colors={Gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroGlow} />
          <View style={styles.heroTop}>
            <Text style={styles.heroLabel}>NET · {format(data.now, 'MMMM yyyy').toUpperCase()}</Text>
            <MaterialCommunityIcons name="arrow-top-right" size={18} color={Colors.primary} />
          </View>
          <Text
            style={[styles.heroAmount, { color: month.net >= 0 ? Colors.text : Colors.expense }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {month.net < 0 ? '−' : ''}{formatAmount(Math.abs(month.net), selectedCurrency)}
          </Text>

          <View style={styles.heroRow}>
            <View style={styles.heroPill}>
              <View style={[styles.heroPillIcon, { backgroundColor: withAlpha(Colors.income, 0.15) }]}>
                <MaterialCommunityIcons name="arrow-bottom-left" size={16} color={Colors.income} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroPillLabel}>Income</Text>
                <Text style={[styles.heroPillValue, { color: Colors.income }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatAmount(month.income, selectedCurrency)}
                </Text>
              </View>
            </View>
            <View style={styles.heroPill}>
              <View style={[styles.heroPillIcon, { backgroundColor: withAlpha(Colors.expense, 0.15) }]}>
                <MaterialCommunityIcons name="arrow-top-right" size={16} color={Colors.expense} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroPillLabel}>Expenses</Text>
                <Text style={[styles.heroPillValue, { color: Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
                  {formatAmount(month.expense, selectedCurrency)}
                </Text>
              </View>
            </View>
          </View>

          {monthlyBudget > 0 ? (
            <View style={styles.budgetWrap}>
              <View style={styles.budgetRow}>
                <Text style={styles.budgetLabel}>Monthly budget</Text>
                <Text style={[styles.budgetValue, overBudget && { color: Colors.expense }]}>
                  {Math.round(budgetProgress * 100)}% of {formatAmount(monthlyBudget, selectedCurrency)}
                </Text>
              </View>
              <ProgressBar
                progress={budgetProgress}
                gradient={overBudget ? Gradients.expense : Gradients.primary}
                height={6}
              />
            </View>
          ) : null}
        </LinearGradient>
      </TouchableOpacity>
    );
  };

  const renderWeeklyTrend = () => {
    const hasData = data.lastSeven.some(d => d.expense > 0 || d.income > 0);
    return (
      <Card style={styles.chartCard}>
        <Text style={styles.cardTitle}>Last 7 days</Text>
        {!hasData ? (
          <EmptyState icon="chart-bell-curve" message="No activity in the last 7 days." />
        ) : (
          <TrendChart days={data.lastSeven} width={screenWidth - 64} />
        )}
      </Card>
    );
  };

  const renderCategoryCard = (list, title, type) => {
    const total = list.reduce((sum, c) => sum + c.amount, 0);
    return (
      <Card style={styles.chartCard}>
        <Text style={styles.cardTitle}>{title}</Text>
        {list.length === 0 ? (
          <EmptyState
            icon={type === 'expense' ? 'chart-donut' : 'cash-plus'}
            message={`No ${type === 'expense' ? 'expenses' : 'income'} recorded this month.`}
          />
        ) : (
          <>
            <View style={styles.donutWrap}>
              <DonutChart
                data={list}
                centerLabel="TOTAL"
                centerValue={formatAmount(total, selectedCurrency)}
                centerSub={`${list.length} ${list.length === 1 ? 'category' : 'categories'}`}
              />
            </View>
            <CategoryBreakdown
              data={list}
              currency={selectedCurrency}
              limit={5}
              onPress={openCategory(type)}
            />
          </>
        )}
      </Card>
    );
  };

  if (isLoading) {
    return <LoadingView />;
  }

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingTop: insets.top + Spacing.s, paddingBottom: Spacing.xl }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchData();
            }}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
            progressBackgroundColor={Colors.card}
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={styles.brand}>{APP_NAME.toUpperCase()}</Text>
            <Text style={styles.headerDate} numberOfLines={1} adjustsFontSizeToFit>{format(data.now, 'EEE, d MMMM')}</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerButton}
              onPress={() => navigation.navigate('MonthlyOverview')}
            >
              <MaterialCommunityIcons name="calendar-month-outline" size={22} color={Colors.primary} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.headerButton, { marginLeft: 8 }]}
              onPress={() => navigation.navigate('Settings')}
            >
              <MaterialCommunityIcons name="cog-outline" size={22} color={Colors.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {attention && attention.recurring + attention.bills + attention.budgets > 0 ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigation.navigate('PlanTab')}
            style={[styles.attention, { borderColor: withAlpha(attention.overdue ? Colors.expense : Colors.warning, 0.5) }]}
          >
            <MaterialCommunityIcons
              name={attention.overdue ? 'alert-circle-outline' : 'bell-ring-outline'}
              size={20}
              color={attention.overdue ? Colors.expense : Colors.warning}
            />
            <Text style={styles.attentionText} numberOfLines={2}>
              {[
                attention.overdue ? `${attention.overdue} overdue` : null,
                attention.bills - attention.overdue ? `${attention.bills - attention.overdue} due soon` : null,
                attention.recurring ? `${attention.recurring} to confirm` : null,
                attention.budgets ? `${attention.budgets} budget alert${attention.budgets === 1 ? '' : 's'}` : null,
              ].filter(Boolean).join(' · ')}
            </Text>
            <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        ) : null}

        {renderHero()}

        {/* Quick stats */}
        <View style={styles.statsRow}>
          <StatTile
            label="Today"
            icon="weather-sunny"
            value={formatAmount(data.today.expense, selectedCurrency)}
            sub="spent"
            color={Colors.warning}
          />
          <StatTile
            label="This week"
            icon="calendar-week"
            value={formatAmount(data.week.expense, selectedCurrency)}
            sub="spent"
            color={Colors.secondary}
            style={{ marginHorizontal: 8 }}
          />
          <StatTile
            label="All time"
            icon="infinity"
            value={formatAmount(Math.abs(data.allTime.net), selectedCurrency)}
            sub={data.allTime.net >= 0 ? 'saved' : 'overspent'}
            color={data.allTime.net >= 0 ? Colors.income : Colors.expense}
          />
        </View>

        {/* Daily Trend */}
        <SectionHeader title="Pulse" />
        {renderWeeklyTrend()}

        {/* Recent Transactions */}
        <SectionHeader
          title="Recent activity"
          actionLabel={data.recent.length ? 'See all' : null}
          onAction={() => navigation.navigate('TransactionsTab')}
        />
        {data.recent.length === 0 ? (
          <Card>
            <EmptyState
              icon="rocket-launch-outline"
              title="Ready for launch"
              message="Add your first transaction to start tracking."
              actionLabel="Add transaction"
              onAction={() => navigation.navigate('AddTab', { screen: 'AddTransaction' })}
            />
          </Card>
        ) : (
          data.recent.map(transaction => (
            <TransactionItem
              key={transaction.id}
              transaction={transaction}
              onPress={() => navigation.navigate('TransactionDetail', { transaction })}
            />
          ))
        )}

        {/* Category breakdowns */}
        <SectionHeader title="This month" actionLabel="Full report" onAction={openMonth} />
        {renderCategoryCard(data.expensesByCategory, 'Where it went', 'expense')}
        {renderCategoryCard(data.incomeByCategory, 'Where it came from', 'income')}
      </ScrollView>
    </View>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    paddingHorizontal: Spacing.m,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.m,
  },
  brand: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 5,
    color: Colors.primary,
  },
  headerDate: {
    ...Typography.h2,
    color: Colors.text,
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
  },
  attention: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    padding: 12,
    marginBottom: Spacing.m,
  },
  attentionText: {
    flex: 1,
    marginHorizontal: 10,
    ...Typography.body2,
    fontWeight: '600',
    color: Colors.text,
  },
  headerButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  hero: {
    borderRadius: Radius.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    overflow: 'hidden',
  },
  heroGlow: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    right: -70,
    top: -90,
    backgroundColor: withAlpha(Colors.primary, 0.12),
  },
  heroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  heroAmount: {
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 8,
    marginBottom: 18,
  },
  heroRow: {
    flexDirection: 'row',
    gap: 10,
  },
  heroPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.heroPill,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 10,
  },
  heroPillIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  heroPillLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  heroPillValue: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 2,
  },
  budgetWrap: {
    marginTop: 16,
  },
  budgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  budgetLabel: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  budgetValue: {
    ...Typography.caption,
    color: Colors.text,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: Spacing.m,
  },
  cardTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: Spacing.m,
  },
  chartCard: {
    marginTop: 0,
  },
  donutWrap: {
    alignItems: 'center',
    marginBottom: Spacing.m,
  },
});

export default DashboardScreen;
