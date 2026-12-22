import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format, addMonths, isSameMonth, startOfMonth, endOfMonth } from 'date-fns';
import Card from '../components/Card';
import TransactionItem from '../components/TransactionItem';
import CategoryIcon from '../components/CategoryIcon';
import {
  GlowBackground,
  LoadingView,
  SectionHeader,
  SegmentedControl,
  MonthSwitcher,
  StatTile,
  EmptyState,
  ProgressBar,
  DeltaBadge,
} from '../components/ui';
import { DonutChart, SimpleBarChart } from '../components/charts';
import { Radius, Spacing, Typography } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { getTransactions } from '../storage/storageService';
import { getCategoryBudgets } from '../storage/planService';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import {
  monthFromKey,
  monthKey,
  filterByMonth,
  groupByCategory,
  dailySeries,
  monthInsights,
  sortByDateDesc,
  txAmount,
} from '../utils/analytics';

const MonthDetailScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const { selectedCurrency, monthlyBudget } = useCurrency();
  const [isLoading, setIsLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [categoryBudgets, setCategoryBudgets] = useState({});
  const [month, setMonth] = useState(
    route.params?.month ? monthFromKey(route.params.month) : startOfMonth(new Date())
  );
  const [breakdownType, setBreakdownType] = useState('expense');
  const [listType, setListType] = useState('all');
  const [showAll, setShowAll] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getCategoryBudgets().then(setCategoryBudgets);
      getTransactions()
        .then(setTransactions)
        .finally(() => setIsLoading(false));
    }, [])
  );

  const canGoNext = !isSameMonth(month, new Date()) && month < new Date();

  const changeMonth = (delta) => {
    setMonth(prev => addMonths(prev, delta));
    setShowAll(false);
  };

  const data = useMemo(() => {
    const monthTx = filterByMonth(transactions, month);
    const prevTx = filterByMonth(transactions, addMonths(month, -1));
    const insights = monthInsights(transactions, month);
    const prevByCategory = {};
    groupByCategory(prevTx, breakdownType).forEach(c => {
      prevByCategory[c.id] = c.amount;
    });
    const categories = groupByCategory(monthTx, breakdownType).map(c => ({
      ...c,
      previous: prevByCategory[c.id] || 0,
      change: prevByCategory[c.id] ? ((c.amount - prevByCategory[c.id]) / prevByCategory[c.id]) * 100 : null,
    }));
    const days = dailySeries(monthTx, startOfMonth(month), endOfMonth(month)).map(d => ({
      key: d.key,
      date: d.date,
      label: format(d.date, 'd'),
      value: d.expense,
    }));
    return {
      monthTx: sortByDateDesc(monthTx),
      insights,
      categories,
      days,
    };
  }, [transactions, month, breakdownType]);

  const { insights } = data;
  const listed = data.monthTx.filter(t => listType === 'all' || t.type === listType);
  const visible = showAll ? listed : listed.slice(0, 8);
  const breakdownTotal = data.categories.reduce((sum, c) => sum + c.amount, 0);
  const budgetProgress = monthlyBudget > 0 ? insights.expense / monthlyBudget : 0;

  if (isLoading) {
    return <LoadingView />;
  }

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <MonthSwitcher month={month} onChange={changeMonth} canGoNext={canGoNext} />

        {/* Summary */}
        <Card gradient={Gradients.hero} style={styles.hero} shadowLevel="medium">
          <View style={styles.heroTop}>
            <Text style={styles.heroLabel}>NET FOR {format(month, 'MMMM').toUpperCase()}</Text>
            <DeltaBadge change={insights.expenseChange} />
          </View>
          <Text
            style={[styles.heroAmount, { color: insights.net >= 0 ? Colors.text : Colors.expense }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {insights.net < 0 ? '−' : '+'}{formatAmount(Math.abs(insights.net), selectedCurrency)}
          </Text>
          <View style={styles.heroRow}>
            <View style={styles.heroCell}>
              <Text style={styles.heroCellLabel}>Income</Text>
              <Text style={[styles.heroCellValue, { color: Colors.income }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(insights.income, selectedCurrency)}
              </Text>
            </View>
            <View style={styles.heroCell}>
              <Text style={styles.heroCellLabel}>Expenses</Text>
              <Text style={[styles.heroCellValue, { color: Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(insights.expense, selectedCurrency)}
              </Text>
            </View>
            <View style={styles.heroCell}>
              <Text style={styles.heroCellLabel}>Last month</Text>
              <Text style={styles.heroCellValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(insights.previous.expense, selectedCurrency)}
              </Text>
            </View>
          </View>
          {monthlyBudget > 0 ? (
            <View style={{ marginTop: Spacing.m }}>
              <View style={styles.budgetRow}>
                <Text style={styles.budgetText}>Budget used</Text>
                <Text style={[styles.budgetText, { color: budgetProgress > 1 ? Colors.expense : Colors.text }]}>
                  {formatAmount(insights.expense, selectedCurrency)} / {formatAmount(monthlyBudget, selectedCurrency)}
                </Text>
              </View>
              <ProgressBar
                progress={budgetProgress}
                gradient={budgetProgress > 1 ? Gradients.expense : Gradients.primary}
                height={6}
              />
            </View>
          ) : null}
        </Card>

        {insights.count === 0 ? (
          <Card>
            <EmptyState
              icon="calendar-remove-outline"
              title="Quiet month"
              message={`No transactions in ${format(month, 'MMMM yyyy')}.`}
            />
          </Card>
        ) : (
          <>
            {/* Insight tiles */}
            <View style={styles.tilesRow}>
              <StatTile
                label="Daily avg"
                icon="speedometer"
                value={formatAmount(Math.round(insights.dailyAverage), selectedCurrency)}
                sub={`over ${insights.daysElapsed} days`}
                color={Colors.warning}
              />
              <StatTile
                label={insights.isCurrent ? 'Projected' : 'Savings rate'}
                icon={insights.isCurrent ? 'crystal-ball' : 'piggy-bank-outline'}
                value={
                  insights.isCurrent
                    ? formatAmount(Math.round(insights.projected), selectedCurrency)
                    : insights.savingsRate === null
                      ? '—'
                      : `${insights.savingsRate.toFixed(0)}%`
                }
                sub={insights.isCurrent ? 'by month end' : 'of income kept'}
                color={Colors.secondary}
                style={{ marginLeft: 8 }}
              />
            </View>
            <View style={styles.tilesRow}>
              <StatTile
                label="Biggest day"
                icon="fire"
                value={insights.peakDay ? formatAmount(insights.peakDay.expense, selectedCurrency) : '—'}
                sub={insights.peakDay ? format(insights.peakDay.date, 'EEE, d MMM') : 'no spending'}
                color={Colors.expense}
              />
              <TouchableOpacity
                style={{ flex: 1, marginLeft: 8 }}
                disabled={!insights.largest}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: insights.largest })}
              >
                <StatTile
                  label="Largest expense"
                  icon="trophy-outline"
                  value={insights.largest ? formatAmount(txAmount(insights.largest), selectedCurrency) : '—'}
                  sub={insights.largest ? insights.largest.category?.name : 'none'}
                  color={Colors.primary}
                />
              </TouchableOpacity>
            </View>

            {/* Daily spending */}
            <SectionHeader title="Daily spending" />
            <Card>
              <SimpleBarChart
                data={data.days}
                currency={selectedCurrency}
                color={Colors.expense}
                barWidth={data.days.length > 0 ? 18 : undefined}
                averageLine={insights.dailyAverage}
                formatTitle={(d) => format(d.date, 'EEEE, d MMMM')}
              />
            </Card>

            {/* Category breakdown */}
            <SectionHeader title="By category" />
            <Card>
              <SegmentedControl
                value={breakdownType}
                onChange={setBreakdownType}
                options={[
                  { value: 'expense', label: 'Spending', color: Colors.expense },
                  { value: 'income', label: 'Income', color: Colors.income },
                ]}
              />
              {data.categories.length === 0 ? (
                <EmptyState icon="chart-donut" message={`No ${breakdownType} this month.`} />
              ) : (
                <>
                  <View style={styles.donutWrap}>
                    <DonutChart
                      data={data.categories}
                      centerLabel={breakdownType === 'expense' ? 'SPENT' : 'EARNED'}
                      centerValue={formatAmount(breakdownTotal, selectedCurrency)}
                      centerSub={format(month, 'MMM yyyy')}
                    />
                  </View>
                  {data.categories.map(c => (
                    <TouchableOpacity
                      key={c.id}
                      style={styles.catRow}
                      activeOpacity={0.7}
                      onPress={() =>
                        navigation.navigate('CategoryTrend', {
                          categoryId: c.id,
                          categoryName: c.name,
                          color: c.color,
                          icon: c.icon,
                          type: breakdownType,
                          month: monthKey(month),
                        })
                      }
                    >
                      <CategoryIcon icon={c.icon} color={c.color} size="small" />
                      <View style={styles.catInfo}>
                        <View style={styles.catTop}>
                          <Text style={styles.catName} numberOfLines={1}>{c.name}</Text>
                          <Text style={styles.catAmount}>{formatAmount(c.amount, selectedCurrency)}</Text>
                        </View>
                        {breakdownType === 'expense' && categoryBudgets[c.id] ? (
                          <ProgressBar
                            progress={c.amount / categoryBudgets[c.id]}
                            color={c.amount >= categoryBudgets[c.id] ? Colors.expense : c.amount >= categoryBudgets[c.id] * 0.8 ? Colors.warning : Colors.income}
                            height={4}
                            style={{ marginTop: 6 }}
                          />
                        ) : (
                          <ProgressBar progress={c.percent / 100} color={c.color} height={4} style={{ marginTop: 6 }} />
                        )}
                        <View style={styles.catBottom}>
                          <Text style={styles.catMeta}>
                            {breakdownType === 'expense' && categoryBudgets[c.id]
                              ? `${Math.round((c.amount / categoryBudgets[c.id]) * 100)}% of ${formatAmount(categoryBudgets[c.id], selectedCurrency)} budget`
                              : `${c.percent.toFixed(1)}% · ${c.count} txn${c.count === 1 ? '' : 's'}`}
                          </Text>
                          {c.change !== null ? (
                            <DeltaBadge change={c.change} inverse={breakdownType === 'expense'} />
                          ) : (
                            <Text style={styles.catMeta}>new this month</Text>
                          )}
                        </View>
                      </View>
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </Card>

            {/* Transactions in this month */}
            <SectionHeader title={`Transactions · ${listed.length}`} />
            <SegmentedControl
              style={{ marginBottom: Spacing.s }}
              value={listType}
              onChange={(v) => {
                setListType(v);
                setShowAll(false);
              }}
              options={[
                { value: 'all', label: 'All' },
                { value: 'expense', label: 'Expenses', color: Colors.expense },
                { value: 'income', label: 'Income', color: Colors.income },
              ]}
            />
            {visible.map(t => (
              <TransactionItem
                key={t.id}
                transaction={t}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: t })}
              />
            ))}
            {listed.length > visible.length ? (
              <TouchableOpacity style={styles.moreButton} onPress={() => setShowAll(true)}>
                <Text style={styles.moreText}>Show all {listed.length}</Text>
                <MaterialCommunityIcons name="chevron-down" size={18} color={Colors.primary} />
              </TouchableOpacity>
            ) : null}
          </>
        )}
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
  hero: {
    marginTop: Spacing.m,
    borderColor: Colors.borderStrong,
    padding: 20,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  heroAmount: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 6,
    marginBottom: Spacing.m,
  },
  heroRow: {
    flexDirection: 'row',
  },
  heroCell: {
    flex: 1,
    paddingRight: 6,
  },
  heroCellLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  heroCellValue: {
    ...Typography.body2,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 3,
  },
  budgetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  budgetText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  tilesRow: {
    flexDirection: 'row',
    marginTop: Spacing.s,
  },
  donutWrap: {
    alignItems: 'center',
    marginVertical: Spacing.m,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
  },
  catInfo: {
    flex: 1,
    marginLeft: 12,
  },
  catTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  catName: {
    flex: 1,
    ...Typography.body2,
    fontWeight: '700',
    color: Colors.text,
  },
  catAmount: {
    ...Typography.body2,
    fontWeight: '800',
    color: Colors.text,
  },
  catBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
  },
  catMeta: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  moreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 4,
  },
  moreText: {
    ...Typography.body2,
    color: Colors.primary,
    fontWeight: '700',
    marginRight: 4,
  },
});

export default MonthDetailScreen;
