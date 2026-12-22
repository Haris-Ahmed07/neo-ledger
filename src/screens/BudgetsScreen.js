import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format, getDaysInMonth } from 'date-fns';
import Card from '../components/Card';
import CategoryIcon from '../components/CategoryIcon';
import { GlowBackground, LoadingView, SectionHeader, ProgressBar } from '../components/ui';
import { AmountPrompt } from '../components/forms';
import { Radius, Spacing, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { getTransactions, getCategories } from '../storage/storageService';
import { getCategoryBudgets, setCategoryBudget, monthSpendByCategory } from '../storage/planService';
import { filterByMonth, totals } from '../utils/analytics';

const BudgetsScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency, monthlyBudget, updateBudget } = useCurrency();
  const money = (v) => formatAmount(Math.round(v), selectedCurrency);
  const [data, setData] = useState(null);
  const [editing, setEditing] = useState(null); // category | 'overall'

  const load = useCallback(() => {
    Promise.all([getTransactions(), getCategories(), getCategoryBudgets()]).then(([tx, cats, budgets]) => {
      const spend = monthSpendByCategory(tx);
      setData({
        rows: cats
          .filter(c => c.type === 'expense')
          .map(c => ({ ...c, limit: budgets[c.id] || 0, spent: spend[c.id] || 0 }))
          .sort((a, b) => (b.limit ? 1 : 0) - (a.limit ? 1 : 0) || b.spent - a.spent),
        monthSpent: totals(filterByMonth(tx, new Date())).expense,
      });
    });
  }, []);
  useFocusEffect(load);

  if (!data) return <LoadingView />;

  const now = new Date();
  const dayShare = now.getDate() / getDaysInMonth(now);
  const withLimit = data.rows.filter(r => r.limit > 0);
  const without = data.rows.filter(r => !r.limit);
  const plannedTotal = withLimit.reduce((s, r) => s + r.limit, 0);
  const overallProgress = monthlyBudget > 0 ? data.monthSpent / monthlyBudget : 0;

  const save = async (amount) => {
    const target = editing;
    setEditing(null);
    if (target === 'overall') await updateBudget(amount);
    else await setCategoryBudget(target.id, amount);
    load();
  };

  const barColor = (ratio) => (ratio >= 1 ? Colors.expense : ratio >= 0.8 ? Colors.warning : Colors.income);

  const renderRow = (row) => {
    const ratio = row.limit ? row.spent / row.limit : 0;
    return (
      <TouchableOpacity key={row.id} activeOpacity={0.8} onPress={() => setEditing(row)} style={styles.row}>
        <CategoryIcon icon={row.icon} color={row.color} size="small" />
        <View style={styles.rowInfo}>
          <View style={styles.rowTop}>
            <Text style={styles.rowName} numberOfLines={1}>{row.name}</Text>
            {row.limit ? (
              <Text style={[styles.rowAmount, { color: barColor(ratio) }]}>
                {money(row.spent)} <Text style={styles.rowLimit}>/ {money(row.limit)}</Text>
              </Text>
            ) : (
              <Text style={styles.rowSet}>{row.spent ? `${money(row.spent)} · ` : ''}Set limit</Text>
            )}
          </View>
          {row.limit ? (
            <>
              <View>
                <ProgressBar progress={ratio} color={barColor(ratio)} height={6} style={{ marginTop: 8 }} />
                <View style={[styles.todayMark, { left: `${dayShare * 100}%` }]} />
              </View>
              <Text style={styles.rowMeta}>
                {ratio >= 1
                  ? `Over by ${money(row.spent - row.limit)}`
                  : `${money(row.limit - row.spent)} left · ${Math.round(ratio * 100)}% used`}
              </Text>
            </>
          ) : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <TouchableOpacity activeOpacity={0.85} onPress={() => setEditing('overall')}>
          <Card gradient style={styles.overall} accent={Gradients.primary}>
            <View style={styles.overallTop}>
              <Text style={styles.overallLabel}>OVERALL · {format(now, 'MMMM').toUpperCase()}</Text>
              <MaterialCommunityIcons name="pencil-outline" size={16} color={Colors.primary} />
            </View>
            {monthlyBudget > 0 ? (
              <>
                <Text style={styles.overallValue}>
                  {money(data.monthSpent)} <Text style={styles.overallOf}>/ {money(monthlyBudget)}</Text>
                </Text>
                <ProgressBar
                  progress={overallProgress}
                  gradient={overallProgress >= 1 ? Gradients.expense : Gradients.primary}
                  height={8}
                  style={{ marginTop: 12 }}
                />
                <Text style={styles.overallSub}>
                  {overallProgress >= 1
                    ? `Over budget by ${money(data.monthSpent - monthlyBudget)}`
                    : `${money(monthlyBudget - data.monthSpent)} left · ${money((monthlyBudget - data.monthSpent) / Math.max(1, getDaysInMonth(now) - now.getDate() + 1))} per day for the rest of the month`}
                </Text>
              </>
            ) : (
              <Text style={styles.overallSub}>Tap to set a total monthly spending limit.</Text>
            )}
          </Card>
        </TouchableOpacity>

        <View style={styles.legend}>
          <View style={styles.todayLegend} />
          <Text style={styles.legendText}>Marker shows how far through the month you are</Text>
        </View>

        {withLimit.length ? <SectionHeader title={`With limits · ${money(plannedTotal)} planned`} /> : null}
        {withLimit.length ? <Card style={{ marginTop: 0, paddingVertical: 4 }}><View style={{ marginBottom: -1 }}>{withLimit.map(renderRow)}</View></Card> : null}

        <SectionHeader title={withLimit.length ? 'No limit yet' : 'Tap a category to set its limit'} />
        <Card style={{ marginTop: 0, paddingVertical: 4 }}><View style={{ marginBottom: -1 }}>{without.map(renderRow)}</View></Card>

        <TouchableOpacity style={styles.manage} onPress={() => navigation.navigate('CategoryManagement')}>
          <MaterialCommunityIcons name="shape-outline" size={18} color={Colors.primary} />
          <Text style={styles.manageText}>Manage categories</Text>
        </TouchableOpacity>
      </ScrollView>

      <AmountPrompt
        visible={!!editing}
        title={editing === 'overall' ? 'Monthly budget' : `${editing?.name} budget`}
        message="Monthly spending limit. Enter 0 to remove it. You'll get a notification at 80% and 100%."
        initial={
          editing === 'overall'
            ? monthlyBudget > 0 ? String(monthlyBudget) : ''
            : editing?.limit ? String(editing.limit) : ''
        }
        onCancel={() => setEditing(null)}
        onConfirm={save}
      />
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
  overall: {
    marginTop: 0,
    paddingVertical: 18,
  },
  overallTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  overallLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  overallValue: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 8,
  },
  overallOf: {
    fontSize: 16,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  overallSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 8,
    lineHeight: 17,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
  },
  todayLegend: {
    width: 2,
    height: 12,
    backgroundColor: Colors.text,
    marginRight: 8,
    borderRadius: 1,
  },
  legendText: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  rowInfo: {
    flex: 1,
    marginLeft: 12,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowName: {
    flex: 1,
    ...Typography.body2,
    fontWeight: '700',
    color: Colors.text,
  },
  rowAmount: {
    ...Typography.body2,
    fontWeight: '800',
  },
  rowLimit: {
    color: Colors.textMuted,
    fontWeight: '600',
  },
  rowSet: {
    ...Typography.caption,
    color: Colors.primary,
    fontWeight: '700',
  },
  rowMeta: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 6,
  },
  todayMark: {
    position: 'absolute',
    top: 5,
    width: 2,
    height: 12,
    marginLeft: -1,
    borderRadius: 1,
    backgroundColor: Colors.text,
  },
  manage: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.m,
    padding: 12,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: withAlpha(Colors.primary, 0.05),
  },
  manageText: {
    ...Typography.body2,
    fontWeight: '700',
    color: Colors.primary,
    marginLeft: 8,
  },
});

export default BudgetsScreen;
