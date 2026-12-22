import React, { useState, useCallback, useMemo, useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format } from 'date-fns';
import Card from '../components/Card';
import CategoryIcon from '../components/CategoryIcon';
import TransactionItem from '../components/TransactionItem';
import {
  GlowBackground,
  LoadingView,
  SectionHeader,
  SegmentedControl,
  StatTile,
  EmptyState,
} from '../components/ui';
import { SimpleBarChart } from '../components/charts';
import { Radius, Spacing, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { getTransactions } from '../storage/storageService';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { categoryMonthlySeries, sortByDateDesc, monthFromKey } from '../utils/analytics';

const CategoryTrendScreen = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const { categoryId, categoryName, color = Colors.primary, icon, type = 'expense' } = route.params;
  const { selectedCurrency } = useCurrency();
  const [isLoading, setIsLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [range, setRange] = useState(6);
  const [showAll, setShowAll] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: categoryName || 'Category Trend' });
  }, [navigation, categoryName]);

  useFocusEffect(
    useCallback(() => {
      getTransactions()
        .then(setTransactions)
        .finally(() => setIsLoading(false));
    }, [])
  );

  // Optional month passed in from Month Insights: end the chart there
  const endDate = route.params.month ? monthFromKey(route.params.month) : new Date();

  const data = useMemo(() => {
    const series = categoryMonthlySeries(transactions, categoryId, range, endDate);
    const total = series.reduce((sum, m) => sum + m.amount, 0);
    const active = series.filter(m => m.amount > 0);
    const average = series.length ? total / series.length : 0;
    const peak = series.reduce((best, m) => (m.amount > (best?.amount || 0) ? m : best), null);
    const current = series[series.length - 1];
    const allTx = sortByDateDesc(
      transactions.filter(t => (t.category?.id || t.category?.name) === categoryId)
    );
    return {
      bars: series.map(m => ({ key: m.key, label: m.label, value: m.amount, date: m.date })),
      total,
      average,
      peak,
      current,
      activeMonths: active.length,
      allTx,
      lifetime: allTx.reduce((sum, t) => sum + (Math.abs(parseFloat(t.amount)) || 0), 0),
    };
  }, [transactions, categoryId, range, route.params.month]);

  const vsAverage =
    data.average > 0 && data.current ? ((data.current.amount - data.average) / data.average) * 100 : null;
  const visible = showAll ? data.allTx : data.allTx.slice(0, 10);

  if (isLoading) {
    return <LoadingView />;
  }

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <Card style={[styles.header, { borderColor: withAlpha(color, 0.4) }]} gradient={[withAlpha(color, 0.16), withAlpha(Colors.card, 0.7)]}>
          <CategoryIcon icon={icon} color={color} size="large" />
          <View style={{ flex: 1, marginLeft: Spacing.m }}>
            <Text style={styles.headerLabel}>{type === 'income' ? 'INCOME SOURCE' : 'SPENDING CATEGORY'}</Text>
            <Text style={styles.headerName} numberOfLines={1}>{categoryName}</Text>
            <Text style={styles.headerSub}>
              {formatAmount(data.lifetime, selectedCurrency)} lifetime · {data.allTx.length} transaction{data.allTx.length === 1 ? '' : 's'}
            </Text>
          </View>
        </Card>

        <SegmentedControl
          style={{ marginTop: Spacing.s }}
          value={range}
          onChange={setRange}
          options={[
            { value: 6, label: '6 months' },
            { value: 12, label: '12 months' },
          ]}
        />

        <SectionHeader title={`Per month · up to ${format(endDate, 'MMM yyyy')}`} />
        <Card>
          {data.total === 0 ? (
            <EmptyState icon="chart-bar" message="Nothing recorded in this range." />
          ) : (
            <SimpleBarChart
              data={data.bars}
              currency={selectedCurrency}
              color={color}
              height={160}
              averageLine={data.average}
              formatTitle={(d) => format(d.date, 'MMMM yyyy')}
            />
          )}
        </Card>

        <View style={styles.tilesRow}>
          <StatTile
            label="Monthly avg"
            icon="approximately-equal"
            value={formatAmount(Math.round(data.average), selectedCurrency)}
            sub={`${data.activeMonths}/${range} active months`}
            color={Colors.warning}
          />
          <StatTile
            label="Peak month"
            icon="trending-up"
            value={data.peak ? formatAmount(data.peak.amount, selectedCurrency) : '—'}
            sub={data.peak ? format(data.peak.date, 'MMMM yyyy') : 'no data'}
            color={color}
            style={{ marginLeft: 8 }}
          />
        </View>
        <View style={styles.tilesRow}>
          <StatTile
            label={`${range}-month total`}
            icon="sigma"
            value={formatAmount(data.total, selectedCurrency)}
            color={Colors.primary}
          />
          <StatTile
            label={data.current ? format(data.current.date, 'MMM') + ' vs avg' : 'vs avg'}
            icon={vsAverage !== null && vsAverage > 0 ? 'arrow-up-bold' : 'arrow-down-bold'}
            value={vsAverage === null ? '—' : `${vsAverage > 0 ? '+' : ''}${vsAverage.toFixed(0)}%`}
            sub={data.current ? formatAmount(data.current.amount, selectedCurrency) : ''}
            color={
              vsAverage === null
                ? Colors.textSecondary
                : (vsAverage > 0) === (type === 'expense')
                  ? Colors.expense
                  : Colors.income
            }
            style={{ marginLeft: 8 }}
          />
        </View>

        <SectionHeader title={`History · ${data.allTx.length}`} />
        {data.allTx.length === 0 ? (
          <Card>
            <EmptyState icon="history" message="No transactions in this category yet." />
          </Card>
        ) : (
          visible.map(t => (
            <TransactionItem
              key={t.id}
              transaction={t}
              onPress={() => navigation.navigate('TransactionDetail', { transaction: t })}
            />
          ))
        )}
        {data.allTx.length > visible.length ? (
          <TouchableOpacity style={styles.moreButton} onPress={() => setShowAll(true)}>
            <Text style={styles.moreText}>Show all {data.allTx.length}</Text>
            <MaterialCommunityIcons name="chevron-down" size={18} color={Colors.primary} />
          </TouchableOpacity>
        ) : null}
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 18,
    marginTop: 0,
  },
  headerLabel: {
    ...Typography.label,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  headerName: {
    ...Typography.h2,
    color: Colors.text,
    marginTop: 2,
  },
  headerSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  tilesRow: {
    flexDirection: 'row',
    marginTop: Spacing.s,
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

export default CategoryTrendScreen;
