import React, { useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Dimensions
} from 'react-native';
import { startOfMonth, startOfYear, subDays, startOfDay, endOfDay, differenceInCalendarMonths } from 'date-fns';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Card from '../components/Card';
import {
  GlowBackground,
  LoadingView,
  SegmentedControl,
  SectionHeader,
  EmptyState,
  StatTile,
} from '../components/ui';
import {
  DonutChart,
  CategoryBreakdown,
  MonthlyBarChart,
  TrendChart,
} from '../components/charts';
import { Radius, Typography, Spacing } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { getTransactions } from '../storage/storageService';
import { formatAmount } from '../constants/currencies';
import { useCurrency } from '../context/CurrencyContext';
import {
  filterByRange,
  totals,
  groupByCategory,
  dailySeries,
  monthlySeries,
  txDate,
} from '../utils/analytics';

const PERIODS = {
  WEEK: 'week',
  MONTH: 'month',
  YEAR: 'year',
  ALL: 'all'
};

const PERIOD_TITLES = {
  week: 'Last 7 days',
  month: 'This month',
  year: 'This year',
  all: 'All time',
};

const screenWidth = Dimensions.get('window').width;

const ReportsScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency } = useCurrency();
  const [isLoading, setIsLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [period, setPeriod] = useState(PERIODS.MONTH);

  useFocusEffect(
    useCallback(() => {
      loadTransactions();
    }, [])
  );

  const loadTransactions = async () => {
    try {
      const allTransactions = await getTransactions();
      setTransactions(allTransactions);
    } catch (error) {
      console.error('Error loading transactions for reports:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const report = useMemo(() => {
    const now = new Date();
    let startDate;
    switch (period) {
      case PERIODS.WEEK:
        startDate = startOfDay(subDays(now, 6));
        break;
      case PERIODS.MONTH:
        startDate = startOfMonth(now);
        break;
      case PERIODS.YEAR:
        startDate = startOfYear(now);
        break;
      case PERIODS.ALL:
      default:
        startDate = new Date(0); // Beginning of time
        break;
    }

    const filtered = filterByRange(transactions, startDate, endOfDay(now));
    const sums = totals(filtered);

    // Daily series for short periods, monthly bars for long ones
    let daily = [];
    let monthly = [];
    if (period === PERIODS.WEEK || period === PERIODS.MONTH) {
      daily = dailySeries(filtered, startDate, now);
    } else {
      let months = 12;
      if (period === PERIODS.YEAR) {
        months = now.getMonth() + 1;
      } else if (transactions.length) {
        const oldest = transactions.reduce((min, t) => (txDate(t) < min ? txDate(t) : min), now);
        months = Math.min(24, Math.max(6, differenceInCalendarMonths(now, oldest) + 1));
      }
      monthly = monthlySeries(transactions, months, now);
    }

    const dayCount = Math.max(1, daily.length || Math.round((now - startDate) / 86400000));
    return {
      ...sums,
      expensesByCategory: groupByCategory(filtered, 'expense'),
      incomeByCategory: groupByCategory(filtered, 'income'),
      daily,
      monthly,
      savingsRate: sums.income > 0 ? (sums.net / sums.income) * 100 : null,
      avgPerDay: period === PERIODS.ALL ? null : sums.expense / dayCount,
    };
  }, [transactions, period]);

  const openCategory = (type) => (category) =>
    navigation.navigate('CategoryTrend', {
      categoryId: category.id,
      categoryName: category.name,
      color: category.color,
      icon: category.icon,
      type,
    });

  const renderPieChart = (data, title, type) => {
    const total = data.reduce((sum, c) => sum + c.amount, 0);
    return (
      <Card style={styles.chartCard}>
        <Text style={styles.cardTitle}>{title}</Text>
        {data.length === 0 ? (
          <EmptyState icon="chart-donut" message={`No data for ${title.toLowerCase()}.`} />
        ) : (
          <>
            <View style={styles.donutWrap}>
              <DonutChart
                data={data}
                size={200}
                centerLabel={type === 'expense' ? 'SPENT' : 'EARNED'}
                centerValue={formatAmount(total, selectedCurrency)}
                centerSub={PERIOD_TITLES[period]}
              />
            </View>
            <CategoryBreakdown data={data} currency={selectedCurrency} onPress={openCategory(type)} />
          </>
        )}
      </Card>
    );
  };

  const renderDailyTrend = () => {
    const dailyData = report.daily;
    const hasData = dailyData.some(d => d.expense > 0 || d.income > 0);
    return (
      <Card style={styles.chartCard}>
        <Text style={styles.cardTitle}>{period === PERIODS.WEEK ? 'Daily flow · 7 days' : 'Daily flow · this month'}</Text>
        {!hasData ? (
          <EmptyState icon="chart-bell-curve" message="No trend data available for this period." />
        ) : (
          <TrendChart
            days={dailyData}
            width={screenWidth - 64}
            labelFormat={period === PERIODS.WEEK ? 'EEE' : 'd'}
            labelEvery={dailyData.length > 10 ? 5 : 1}
          />
        )}
      </Card>
    );
  };

  const renderMonthlyBars = () => (
    <Card style={styles.chartCard}>
      <Text style={styles.cardTitle}>Month by month</Text>
      <Text style={styles.cardHint}>Tap a month, then tap the summary to open it</Text>
      <MonthlyBarChart
        data={report.monthly}
        currency={selectedCurrency}
        onOpen={(m) => navigation.navigate('MonthDetail', { month: m.key })}
      />
    </Card>
  );

  if (isLoading) {
    return <LoadingView />;
  }

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        {/* Period Selector */}
        <SegmentedControl
          value={period}
          onChange={setPeriod}
          options={Object.values(PERIODS).map(p => ({
            value: p,
            label: p.charAt(0).toUpperCase() + p.slice(1),
          }))}
        />

        {/* Monthly explorer entry */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('MonthlyOverview')}
          style={{ marginTop: Spacing.m }}
        >
          <LinearGradient
            colors={Gradients.violet}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.explorer}
          >
            <View style={styles.explorerIcon}>
              <MaterialCommunityIcons name="calendar-month" size={24} color={Colors.white} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.explorerTitle}>Monthly Explorer</Text>
              <Text style={styles.explorerText}>Every month, every category, side by side</Text>
            </View>
            <MaterialCommunityIcons name="arrow-right" size={22} color={Colors.white} />
          </LinearGradient>
        </TouchableOpacity>

        {/* Summary Card */}
        <SectionHeader title={`${PERIOD_TITLES[period]} summary`} />
        <Card gradient style={styles.summaryCard} accent>
          <View style={styles.summaryRow}>
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Income</Text>
              <Text style={[styles.summaryAmount, { color: Colors.income }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(report.income, selectedCurrency)}
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Expenses</Text>
              <Text style={[styles.summaryAmount, { color: Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(report.expense, selectedCurrency)}
              </Text>
            </View>
            <View style={styles.summaryDivider} />
            <View style={styles.summaryItem}>
              <Text style={styles.summaryLabel}>Balance</Text>
              <Text
                style={[
                  styles.summaryAmount,
                  { color: report.net >= 0 ? Colors.income : Colors.expense }
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {report.net >= 0 ? '+' : '−'}{formatAmount(Math.abs(report.net), selectedCurrency)}
              </Text>
            </View>
          </View>
        </Card>

        <View style={styles.statsRow}>
          <StatTile
            label="Entries"
            icon="swap-vertical"
            value={String(report.count)}
            color={Colors.primary}
          />
          <StatTile
            label="Savings rate"
            icon="piggy-bank-outline"
            value={report.savingsRate === null ? '—' : `${report.savingsRate.toFixed(0)}%`}
            color={report.savingsRate !== null && report.savingsRate < 0 ? Colors.expense : Colors.income}
            style={{ marginHorizontal: 8 }}
          />
          <StatTile
            label="Avg / day"
            icon="speedometer"
            value={report.avgPerDay === null ? '—' : formatAmount(Math.round(report.avgPerDay), selectedCurrency)}
            color={Colors.warning}
          />
        </View>

        {/* Trend */}
        <SectionHeader title="Trend" />
        {period === PERIODS.WEEK || period === PERIODS.MONTH ? renderDailyTrend() : renderMonthlyBars()}

        {/* Expense Categories */}
        <SectionHeader title="Breakdown" />
        {renderPieChart(report.expensesByCategory, 'Expense Breakdown', 'expense')}

        {/* Income Categories */}
        {renderPieChart(report.incomeByCategory, 'Income Sources', 'income')}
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
    padding: Spacing.m,
  },
  explorer: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.l,
    padding: Spacing.m,
  },
  explorerIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.18)',
    marginRight: Spacing.m,
  },
  explorerTitle: {
    ...Typography.h4,
    color: Colors.white,
  },
  explorerText: {
    ...Typography.caption,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },
  summaryCard: {
    marginTop: 0,
    paddingVertical: 20,
  },
  cardTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: Spacing.m,
  },
  cardHint: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: -10,
    marginBottom: Spacing.m,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  summaryDivider: {
    width: 1,
    height: 32,
    backgroundColor: Colors.border,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.textMuted,
    marginBottom: 4,
  },
  summaryAmount: {
    ...Typography.h4,
    fontWeight: '800',
  },
  statsRow: {
    flexDirection: 'row',
    marginTop: Spacing.s,
  },
  chartCard: {
    marginTop: 0,
    marginBottom: Spacing.m,
  },
  donutWrap: {
    alignItems: 'center',
    marginBottom: Spacing.m,
  },
});

export default ReportsScreen;
