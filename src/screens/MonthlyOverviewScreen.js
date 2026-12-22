import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format } from 'date-fns';
import Card from '../components/Card';
import {
  GlowBackground,
  LoadingView,
  SectionHeader,
  SegmentedControl,
  EmptyState,
  ProgressBar,
  DeltaBadge,
} from '../components/ui';
import { MonthlyBarChart, compactNumber } from '../components/charts';
import { Spacing, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { getTransactions } from '../storage/storageService';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import {
  monthlySeries,
  availableMonths,
  monthFromKey,
  filterByMonth,
  groupByCategory,
  totals,
  txDate,
  monthKey,
} from '../utils/analytics';

const RANGES = [
  { value: 6, label: '6 months' },
  { value: 12, label: '12 months' },
];

const MonthlyOverviewScreen = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency } = useCurrency();
  const [isLoading, setIsLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [range, setRange] = useState(6);
  const [gridType, setGridType] = useState('expense');

  useFocusEffect(
    useCallback(() => {
      getTransactions()
        .then(setTransactions)
        .finally(() => setIsLoading(false));
    }, [])
  );

  const series = useMemo(() => monthlySeries(transactions, range), [transactions, range]);

  // Every month that has data, with its totals and top spending category
  const months = useMemo(
    () =>
      availableMonths(transactions).map(key => {
        const date = monthFromKey(key);
        const monthTx = filterByMonth(transactions, date);
        const sums = totals(monthTx);
        const top = groupByCategory(monthTx, 'expense')[0] || null;
        return { key, date, ...sums, top };
      }),
    [transactions]
  );

  // Category × month grid for the selected range
  const grid = useMemo(() => {
    const columnKeys = series.map(s => s.key);
    const rows = {};
    transactions
      .filter(t => t.type === gridType)
      .forEach(t => {
        const key = monthKey(txDate(t));
        const col = columnKeys.indexOf(key);
        if (col === -1) return;
        const cat = t.category || {};
        const id = cat.id || cat.name;
        if (!rows[id]) {
          rows[id] = {
            id,
            name: cat.name,
            icon: cat.icon,
            color: cat.color || Colors.primary,
            values: columnKeys.map(() => 0),
            total: 0,
          };
        }
        const amount = Math.abs(parseFloat(t.amount)) || 0;
        rows[id].values[col] += amount;
        rows[id].total += amount;
      });
    const list = Object.values(rows).sort((a, b) => b.total - a.total);
    const max = Math.max(1, ...list.flatMap(r => r.values));
    return { columns: series, rows: list, max };
  }, [transactions, series, gridType]);

  const openMonth = (key) => navigation.navigate('MonthDetail', { month: key });

  if (isLoading) {
    return <LoadingView />;
  }

  if (transactions.length === 0) {
    return (
      <View style={styles.screen}>
        <GlowBackground />
        <EmptyState
          icon="calendar-blank-outline"
          title="No months to explore yet"
          message="Once you add transactions, every month will appear here with its own breakdown."
        />
      </View>
    );
  }

  const heatColor = gridType === 'expense' ? Colors.expense : Colors.income;

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <SegmentedControl options={RANGES} value={range} onChange={setRange} />

        <Card style={{ marginTop: Spacing.m }} accent>
          <Text style={styles.cardTitle}>Income vs expenses</Text>
          <MonthlyBarChart
            data={series}
            currency={selectedCurrency}
            onOpen={(m) => openMonth(m.key)}
          />
        </Card>

        {/* Category × month grid */}
        <SectionHeader title="Category by month" />
        <Card>
          <View style={styles.gridHeader}>
            <Text style={[styles.cardTitle, { marginBottom: 0, flex: 1 }]}>Heat grid</Text>
            <SegmentedControl
              style={{ width: 190 }}
              value={gridType}
              onChange={setGridType}
              options={[
                { value: 'expense', label: 'Spend', color: Colors.expense },
                { value: 'income', label: 'Income', color: Colors.income },
              ]}
            />
          </View>
          <Text style={styles.cardHint}>Darker cells = more money. Tap a category for its full trend.</Text>

          {grid.rows.length === 0 ? (
            <EmptyState icon="grid-off" message="Nothing recorded in this range." />
          ) : (
            <View style={styles.gridWrap}>
              {/* Fixed category column */}
              <View>
                <View style={styles.gridCornerCell} />
                {grid.rows.map(row => (
                  <TouchableOpacity
                    key={row.id}
                    style={styles.gridNameCell}
                    onPress={() =>
                      navigation.navigate('CategoryTrend', {
                        categoryId: row.id,
                        categoryName: row.name,
                        color: row.color,
                        icon: row.icon,
                        type: gridType,
                      })
                    }
                  >
                    <View style={[styles.gridSwatch, { backgroundColor: row.color }]} />
                    <Text style={styles.gridName} numberOfLines={1}>{row.name}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              {/* Scrollable month columns */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View>
                  <View style={styles.gridRow}>
                    {grid.columns.map(col => (
                      <TouchableOpacity key={col.key} style={styles.gridHeadCell} onPress={() => openMonth(col.key)}>
                        <Text style={styles.gridHeadText}>{format(col.date, 'MMM')}</Text>
                        <Text style={styles.gridHeadYear}>{format(col.date, 'yy')}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  {grid.rows.map(row => (
                    <View key={row.id} style={styles.gridRow}>
                      {row.values.map((value, i) => {
                        const intensity = value / grid.max;
                        return (
                          <View
                            key={grid.columns[i].key}
                            style={[
                              styles.gridCell,
                              {
                                backgroundColor:
                                  value > 0
                                    ? withAlpha(heatColor, 0.12 + intensity * 0.75)
                                    : Colors.track,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.gridCellText,
                                { color: value > 0 ? Colors.text : Colors.textMuted },
                              ]}
                            >
                              {value > 0 ? compactNumber(value) : '·'}
                            </Text>
                          </View>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}
        </Card>

        {/* One card per month */}
        <SectionHeader title={`All months · ${months.length}`} />
        {months.map((m, i) => {
          const previous = months[i + 1];
          const change =
            previous && previous.expense > 0
              ? ((m.expense - previous.expense) / previous.expense) * 100
              : null;
          const spentShare = m.income > 0 ? m.expense / m.income : m.expense > 0 ? 1 : 0;
          return (
            <TouchableOpacity key={m.key} activeOpacity={0.85} onPress={() => openMonth(m.key)}>
              <Card style={styles.monthCard}>
                <View style={styles.monthTop}>
                  <View style={styles.monthBadge}>
                    <Text style={styles.monthBadgeText}>{format(m.date, 'MMM').toUpperCase()}</Text>
                    <Text style={styles.monthBadgeYear}>{format(m.date, 'yyyy')}</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={styles.monthTitleRow}>
                      <Text style={styles.monthTitle}>{format(m.date, 'MMMM')}</Text>
                      <DeltaBadge change={change} />
                    </View>
                    <Text style={styles.monthSub}>
                      {m.count} transaction{m.count === 1 ? '' : 's'}
                      {m.top ? ` · top: ${m.top.name}` : ''}
                    </Text>
                  </View>
                  <MaterialCommunityIcons name="chevron-right" size={22} color={Colors.textMuted} />
                </View>

                <View style={styles.monthValues}>
                  <View style={styles.monthValue}>
                    <Text style={styles.monthValueLabel}>In</Text>
                    <Text style={[styles.monthValueText, { color: Colors.income }]} numberOfLines={1} adjustsFontSizeToFit>
                      {formatAmount(m.income, selectedCurrency)}
                    </Text>
                  </View>
                  <View style={styles.monthValue}>
                    <Text style={styles.monthValueLabel}>Out</Text>
                    <Text style={[styles.monthValueText, { color: Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
                      {formatAmount(m.expense, selectedCurrency)}
                    </Text>
                  </View>
                  <View style={styles.monthValue}>
                    <Text style={styles.monthValueLabel}>Net</Text>
                    <Text
                      style={[styles.monthValueText, { color: m.net >= 0 ? Colors.text : Colors.expense }]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                    >
                      {m.net >= 0 ? '+' : '−'}{formatAmount(Math.abs(m.net), selectedCurrency)}
                    </Text>
                  </View>
                </View>
                <ProgressBar
                  progress={spentShare}
                  color={spentShare > 1 ? Colors.expense : Colors.primary}
                  height={5}
                  style={{ marginTop: 12 }}
                />
                <Text style={styles.shareText}>
                  {m.income > 0
                    ? `Spent ${Math.round((m.expense / m.income) * 100)}% of income`
                    : 'No income recorded'}
                </Text>
              </Card>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const CELL_W = 58;
const CELL_H = 38;

const createStyles = (Colors, Gradients) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    padding: Spacing.m,
  },
  cardTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: Spacing.m,
  },
  cardHint: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: Spacing.s,
    marginBottom: Spacing.m,
  },
  gridHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  gridWrap: {
    flexDirection: 'row',
  },
  gridCornerCell: {
    height: CELL_H,
  },
  gridNameCell: {
    height: CELL_H,
    width: 112,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  gridSwatch: {
    width: 8,
    height: 8,
    borderRadius: 2,
    marginRight: 6,
  },
  gridName: {
    flex: 1,
    ...Typography.caption,
    color: Colors.text,
    fontWeight: '600',
  },
  gridRow: {
    flexDirection: 'row',
  },
  gridHeadCell: {
    width: CELL_W,
    height: CELL_H,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridHeadText: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.primary,
  },
  gridHeadYear: {
    fontSize: 9,
    color: Colors.textMuted,
  },
  gridCell: {
    width: CELL_W - 4,
    height: CELL_H - 4,
    margin: 2,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellText: {
    fontSize: 11,
    fontWeight: '700',
  },
  monthCard: {
    marginVertical: 6,
  },
  monthTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  monthBadge: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(Colors.primary, 0.1),
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  monthBadgeText: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.primary,
    letterSpacing: 1,
  },
  monthBadgeYear: {
    fontSize: 9,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  monthTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  monthTitle: {
    ...Typography.h4,
    color: Colors.text,
  },
  monthSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 3,
  },
  monthValues: {
    flexDirection: 'row',
    marginTop: Spacing.m,
  },
  monthValue: {
    flex: 1,
  },
  monthValueLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  monthValueText: {
    ...Typography.body1,
    fontWeight: '800',
    marginTop: 2,
  },
  shareText: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 6,
  },
});

export default MonthlyOverviewScreen;
