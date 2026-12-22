import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Share } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format, startOfYear, endOfYear, eachDayOfInterval, isAfter, getDay } from 'date-fns';
import Card from '../components/Card';
import { GlowBackground, LoadingView, SectionHeader, StatTile, EmptyState, DeltaBadge } from '../components/ui';
import { DonutChart, CategoryBreakdown, MonthlyBarChart } from '../components/charts';
import { Radius, Spacing, Typography } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { APP_NAME } from '../constants/app';
import { getTransactions } from '../storage/storageService';
import {
  filterByRange,
  totals,
  groupByCategory,
  monthlySeries,
  dayKey,
  txDate,
  txAmount,
} from '../utils/analytics';

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const YearReviewScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency } = useCurrency();
  const money = (v) => formatAmount(Math.round(v), selectedCurrency);
  const [transactions, setTransactions] = useState(null);
  const [year, setYear] = useState(new Date().getFullYear());

  useFocusEffect(
    useCallback(() => {
      getTransactions().then(setTransactions);
    }, [])
  );

  const years = useMemo(() => {
    if (!transactions) return [];
    const set = new Set(transactions.map(t => txDate(t).getFullYear()));
    set.add(new Date().getFullYear());
    return Array.from(set).sort((a, b) => b - a);
  }, [transactions]);

  const r = useMemo(() => {
    if (!transactions) return null;
    const now = new Date();
    const start = startOfYear(new Date(year, 0, 1));
    const end = endOfYear(start);
    const isCurrent = year === now.getFullYear();
    const yearTx = filterByRange(transactions, start, end);
    const sums = totals(yearTx);
    const prev = totals(filterByRange(transactions, new Date(year - 1, 0, 1), endOfYear(new Date(year - 1, 0, 1))));
    const monthsCount = isCurrent ? now.getMonth() + 1 : 12;
    const months = monthlySeries(transactions, monthsCount, new Date(year, monthsCount - 1, 1));
    const activeMonths = months.filter(m => m.income > 0 || m.expense > 0);

    const expensive = activeMonths.reduce((b, m) => (m.expense > (b?.expense ?? -1) ? m : b), null);
    const thrifty = activeMonths.filter(m => m.expense > 0).reduce((b, m) => (m.expense < (b?.expense ?? Infinity) ? m : b), null);
    const bestSave = activeMonths.reduce((b, m) => (m.net > (b?.net ?? -Infinity) ? m : b), null);

    const expenses = yearTx.filter(t => t.type === 'expense');
    const incomes = yearTx.filter(t => t.type === 'income');
    const biggestExpense = expenses.reduce((b, t) => (txAmount(t) > (b ? txAmount(b) : 0) ? t : b), null);
    const biggestIncome = incomes.reduce((b, t) => (txAmount(t) > (b ? txAmount(b) : 0) ? t : b), null);

    // Days with no spending, and the longest run of them
    const lastDay = isCurrent ? now : end;
    const spendDays = new Set(expenses.map(t => dayKey(txDate(t))));
    let noSpend = 0;
    let streak = 0;
    let bestStreak = 0;
    const days = isAfter(start, lastDay) ? [] : eachDayOfInterval({ start, end: lastDay });
    days.forEach(d => {
      if (spendDays.has(dayKey(d))) {
        streak = 0;
      } else {
        noSpend += 1;
        streak += 1;
        bestStreak = Math.max(bestStreak, streak);
      }
    });

    const byWeekday = Array(7).fill(0);
    expenses.forEach(t => {
      byWeekday[getDay(txDate(t))] += txAmount(t);
    });
    const busiestDay = byWeekday.some(v => v > 0) ? byWeekday.indexOf(Math.max(...byWeekday)) : null;

    const categories = groupByCategory(yearTx, 'expense');
    const mostFrequent = [...categories].sort((a, b) => b.count - a.count)[0] || null;

    return {
      ...sums,
      prev,
      months,
      expensive,
      thrifty,
      bestSave,
      biggestExpense,
      biggestIncome,
      noSpend,
      bestStreak,
      daysCount: days.length,
      busiestDay,
      categories,
      mostFrequent,
      savingsRate: sums.income > 0 ? (sums.net / sums.income) * 100 : null,
      avgMonthly: activeMonths.length ? sums.expense / activeMonths.length : 0,
      expenseChange: prev.expense > 0 ? ((sums.expense - prev.expense) / prev.expense) * 100 : null,
    };
  }, [transactions, year]);

  if (!r) return <LoadingView />;

  const share = () => {
    const lines = [
      `${APP_NAME} · ${year} in review`,
      '',
      `Income: ${money(r.income)}`,
      `Expenses: ${money(r.expense)}`,
      `Saved: ${money(r.net)}${r.savingsRate !== null ? ` (${r.savingsRate.toFixed(0)}% of income)` : ''}`,
      r.expensive ? `Most expensive month: ${format(r.expensive.date, 'MMMM')} (${money(r.expensive.expense)})` : null,
      r.thrifty ? `Thriftiest month: ${format(r.thrifty.date, 'MMMM')} (${money(r.thrifty.expense)})` : null,
      r.categories[0] ? `Top category: ${r.categories[0].name} (${money(r.categories[0].amount)})` : null,
      `No-spend days: ${r.noSpend} · longest streak ${r.bestStreak} days`,
    ].filter(l => l !== null);
    Share.share({ message: lines.join('\n') });
  };

  const yearIndex = years.indexOf(year);

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <View style={styles.switcher}>
          <TouchableOpacity
            style={[styles.arrow, yearIndex >= years.length - 1 && { opacity: 0.3 }]}
            disabled={yearIndex >= years.length - 1}
            onPress={() => setYear(years[yearIndex + 1])}
          >
            <MaterialCommunityIcons name="chevron-left" size={24} color={Colors.primary} />
          </TouchableOpacity>
          <Text style={styles.yearText}>{year}</Text>
          <TouchableOpacity
            style={[styles.arrow, yearIndex <= 0 && { opacity: 0.3 }]}
            disabled={yearIndex <= 0}
            onPress={() => setYear(years[yearIndex - 1])}
          >
            <MaterialCommunityIcons name="chevron-right" size={24} color={Colors.primary} />
          </TouchableOpacity>
        </View>

        {r.count === 0 ? (
          <Card>
            <EmptyState icon="calendar-blank-outline" title={`Nothing in ${year}`} message="Add transactions to see your year in review." />
          </Card>
        ) : (
          <>
            <Card gradient={Gradients.hero} style={styles.hero} shadowLevel="medium">
              <View style={styles.heroTop}>
                <Text style={styles.heroLabel}>YOU SAVED IN {year}</Text>
                <DeltaBadge change={r.expenseChange} />
              </View>
              <Text style={[styles.heroValue, { color: r.net >= 0 ? Colors.income : Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
                {r.net < 0 ? '−' : ''}{money(Math.abs(r.net))}
              </Text>
              <Text style={styles.heroSub}>
                {r.savingsRate !== null ? `${r.savingsRate.toFixed(0)}% of everything you earned` : 'No income recorded'}
                {r.expenseChange !== null ? ` · spending ${r.expenseChange >= 0 ? 'up' : 'down'} ${Math.abs(r.expenseChange).toFixed(0)}% vs ${year - 1}` : ''}
              </Text>
              <View style={styles.heroRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroCellLabel}>Earned</Text>
                  <Text style={[styles.heroCell, { color: Colors.income }]} numberOfLines={1} adjustsFontSizeToFit>{money(r.income)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroCellLabel}>Spent</Text>
                  <Text style={[styles.heroCell, { color: Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>{money(r.expense)}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.heroCellLabel}>Entries</Text>
                  <Text style={styles.heroCell}>{r.count}</Text>
                </View>
              </View>
            </Card>

            <SectionHeader title="Month by month" />
            <Card>
              <MonthlyBarChart
                data={r.months}
                currency={selectedCurrency}
                onOpen={(m) => navigation.navigate('MonthDetail', { month: m.key })}
              />
            </Card>

            <SectionHeader title="Records" />
            <View style={styles.tiles}>
              <StatTile label="Priciest month" icon="fire" color={Colors.expense}
                value={r.expensive ? format(r.expensive.date, 'MMMM') : '—'}
                sub={r.expensive ? money(r.expensive.expense) : ''} />
              <StatTile label="Thriftiest month" icon="leaf" color={Colors.income} style={{ marginLeft: 8 }}
                value={r.thrifty ? format(r.thrifty.date, 'MMMM') : '—'}
                sub={r.thrifty ? money(r.thrifty.expense) : ''} />
            </View>
            <View style={styles.tiles}>
              <StatTile label="Best saving month" icon="piggy-bank-outline" color={Colors.primary}
                value={r.bestSave ? format(r.bestSave.date, 'MMMM') : '—'}
                sub={r.bestSave ? `${money(r.bestSave.net)} saved` : ''} />
              <TouchableOpacity style={{ flex: 1, marginLeft: 8 }} disabled={!r.biggestExpense}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: r.biggestExpense })}>
                <StatTile label="Biggest expense" icon="trophy-outline" color={Colors.warning}
                  value={r.biggestExpense ? money(txAmount(r.biggestExpense)) : '—'}
                  sub={r.biggestExpense ? `${r.biggestExpense.category?.name} · ${format(txDate(r.biggestExpense), 'd MMM')}` : ''} />
              </TouchableOpacity>
            </View>

            <SectionHeader title="Habits" />
            <View style={styles.tiles}>
              <StatTile label="No-spend days" icon="calendar-check" color={Colors.income}
                value={`${r.noSpend}`} sub={`of ${r.daysCount} days`} />
              <StatTile label="Longest streak" icon="lightning-bolt" color={Colors.secondary} style={{ marginLeft: 8 }}
                value={`${r.bestStreak} days`} sub="without spending" />
            </View>
            <View style={styles.tiles}>
              <StatTile label="Avg per month" icon="approximately-equal" color={Colors.warning}
                value={money(r.avgMonthly)} sub="spent" />
              <StatTile label="Big spend day" icon="calendar-week" color={Colors.accent} style={{ marginLeft: 8 }}
                value={r.busiestDay !== null ? WEEKDAYS[r.busiestDay] : '—'}
                sub={r.mostFrequent ? `Most often: ${r.mostFrequent.name}` : ''} />
            </View>

            {r.categories.length ? (
              <>
                <SectionHeader title="Where the money went" />
                <Card>
                  <View style={styles.donutWrap}>
                    <DonutChart data={r.categories} centerLabel="SPENT" centerValue={money(r.expense)} centerSub={String(year)} />
                  </View>
                  <CategoryBreakdown
                    data={r.categories}
                    currency={selectedCurrency}
                    limit={6}
                    onPress={(c) =>
                      navigation.navigate('CategoryTrend', {
                        categoryId: c.id,
                        categoryName: c.name,
                        color: c.color,
                        icon: c.icon,
                        type: 'expense',
                        month: `${year}-12`,
                      })
                    }
                  />
                </Card>
              </>
            ) : null}

            <TouchableOpacity style={styles.share} onPress={share}>
              <MaterialCommunityIcons name="share-variant" size={18} color={Colors.primary} />
              <Text style={styles.shareText}>Share my {year} summary</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
};

const createStyles = (Colors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    padding: Spacing.m,
  },
  switcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    borderRadius: Radius.l,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 10,
  },
  arrow: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  yearText: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text,
    letterSpacing: 2,
  },
  hero: {
    marginTop: Spacing.m,
    borderColor: Colors.borderStrong,
    padding: 20,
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
  heroValue: {
    fontSize: 38,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 6,
  },
  heroSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 17,
  },
  heroRow: {
    flexDirection: 'row',
    marginTop: Spacing.m,
  },
  heroCellLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  heroCell: {
    ...Typography.body1,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 2,
    paddingRight: 6,
  },
  tiles: {
    flexDirection: 'row',
    marginTop: Spacing.s,
  },
  donutWrap: {
    alignItems: 'center',
    marginBottom: Spacing.m,
  },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.l,
    padding: 14,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  shareText: {
    ...Typography.body2,
    fontWeight: '700',
    color: Colors.primary,
    marginLeft: 8,
  },
});

export default YearReviewScreen;
