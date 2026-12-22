import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, RefreshControl } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { format } from 'date-fns';
import Card from '../components/Card';
import CategoryIcon from '../components/CategoryIcon';
import { GlowBackground, LoadingView, SectionHeader, ProgressBar } from '../components/ui';
import { Radius, Spacing, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { getTransactions, getCategories } from '../storage/storageService';
import {
  getRecurring,
  getBills,
  getGoals,
  getCategoryBudgets,
  isRecurringDue,
  postRecurring,
  skipRecurring,
  billStatus,
  markBillPaid,
  goalSaved,
  monthSpendByCategory,
  daysUntil,
  formatDayKey,
} from '../storage/planService';
import { rescheduleAll } from '../services/notifications';
import { checkBudgetAlerts } from '../services/alerts';

const PlanScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { selectedCurrency } = useCurrency();
  const money = (v) => formatAmount(v, selectedCurrency);
  const [data, setData] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [recurring, bills, goals, budgets, transactions, categories] = await Promise.all([
      getRecurring(),
      getBills(),
      getGoals(),
      getCategoryBudgets(),
      getTransactions(),
      getCategories(),
    ]);
    const spend = monthSpendByCategory(transactions);
    const budgetRows = categories
      .filter(c => budgets[c.id])
      .map(c => ({ ...c, limit: budgets[c.id], spent: spend[c.id] || 0 }));
    setData({ recurring, bills, goals, budgetRows });
    setRefreshing(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!data) return <LoadingView />;

  const dueRecurring = data.recurring.filter(r => isRecurringDue(r) && !r.autoAdd);
  const attentionBills = data.bills
    .filter(b => ['overdue', 'today', 'soon'].includes(billStatus(b)))
    .sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1));
  const hotBudgets = data.budgetRows.filter(b => b.spent >= b.limit * 0.8);
  const attentionCount = dueRecurring.length + attentionBills.length + hotBudgets.length;

  const activeRecurring = data.recurring.filter(r => r.active);
  const nextRecurring = [...activeRecurring].sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1))[0];
  const activeBills = data.bills.filter(b => b.active);
  const nextBill = [...activeBills].sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))[0];
  const goalsSaved = data.goals.reduce((sum, g) => sum + goalSaved(g), 0);
  const goalsTarget = data.goals.reduce((sum, g) => sum + (g.target || 0), 0);

  const addDue = async (item) => {
    const { transaction } = await postRecurring(item);
    await checkBudgetAlerts(transaction);
    await rescheduleAll();
    load();
  };

  const skipDue = (item) =>
    Alert.alert('Skip this one?', `${item.category?.name} on ${formatDayKey(item.nextDate)} won't be added.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Skip',
        onPress: async () => {
          await skipRecurring(item);
          await rescheduleAll();
          load();
        },
      },
    ]);

  const payBill = (bill) =>
    Alert.alert(`Mark ${bill.name} as paid?`, `${money(bill.amount)} will be recorded as an expense.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Paid, no expense',
        onPress: async () => {
          await markBillPaid(bill, { addTransaction: false });
          await rescheduleAll();
          load();
        },
      },
      {
        text: 'Paid',
        onPress: async () => {
          const { transaction } = await markBillPaid(bill);
          if (transaction) await checkBudgetAlerts(transaction);
          await rescheduleAll();
          load();
        },
      },
    ]);

  const statusLabel = (bill) => {
    const s = billStatus(bill);
    if (s === 'overdue') return { text: `Overdue ${-daysUntil(bill.dueDate)}d`, color: Colors.expense };
    if (s === 'today') return { text: 'Due today', color: Colors.warning };
    return { text: `In ${daysUntil(bill.dueDate)} days`, color: Colors.primary };
  };

  const tiles = [
    {
      key: 'Recurring',
      icon: 'autorenew',
      color: Colors.primary,
      title: 'Recurring',
      value: `${activeRecurring.length} active`,
      sub: nextRecurring ? `Next: ${nextRecurring.category?.name} · ${formatDayKey(nextRecurring.nextDate, 'd MMM')}` : 'Salary, rent, subscriptions',
    },
    {
      key: 'Bills',
      icon: 'bell-ring-outline',
      color: Colors.warning,
      title: 'Bills & reminders',
      value: `${activeBills.length} upcoming`,
      sub: nextBill ? `Next: ${nextBill.name} · ${formatDayKey(nextBill.dueDate, 'd MMM')}` : 'Never miss a due date',
    },
    {
      key: 'Goals',
      icon: 'flag-checkered',
      color: Colors.income,
      title: 'Savings goals',
      value: data.goals.length ? money(goalsSaved) : 'No goals yet',
      sub: data.goals.length ? `of ${money(goalsTarget)} across ${data.goals.length} goal${data.goals.length === 1 ? '' : 's'}` : 'Save for what matters',
      progress: goalsTarget > 0 ? goalsSaved / goalsTarget : null,
    },
    {
      key: 'Budgets',
      icon: 'target',
      color: Colors.secondary,
      title: 'Category budgets',
      value: `${data.budgetRows.length} set`,
      sub: hotBudgets.length ? `${hotBudgets.length} near or over limit` : 'Limits per category',
    },
  ];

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
              load();
            }}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
            progressBackgroundColor={Colors.card}
          />
        }
      >
        <View style={styles.header}>
          <View>
            <Text style={styles.brand}>PLAN</Text>
            <Text style={styles.title}>Stay ahead</Text>
          </View>
          <TouchableOpacity style={styles.headerButton} onPress={() => navigation.navigate('Settings')}>
            <MaterialCommunityIcons name="cog-outline" size={22} color={Colors.primary} />
          </TouchableOpacity>
        </View>

        {/* Needs attention */}
        <SectionHeader title={attentionCount ? `Needs attention · ${attentionCount}` : 'All clear'} />
        {attentionCount === 0 ? (
          <Card style={styles.clearCard}>
            <MaterialCommunityIcons name="check-decagram" size={28} color={Colors.income} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.clearTitle}>Nothing due right now</Text>
              <Text style={styles.clearText}>Due recurring items, upcoming bills and budget warnings show up here.</Text>
            </View>
          </Card>
        ) : (
          <Card style={{ paddingVertical: 0 }}>
            <View style={{ marginBottom: -1 }}>
            {dueRecurring.map(item => (
              <View key={`r-${item.id}`} style={styles.attnRow}>
                <CategoryIcon icon={item.category?.icon} color={item.category?.color} size="small" />
                <View style={styles.attnInfo}>
                  <Text style={styles.attnTitle} numberOfLines={1}>{item.category?.name}{item.notes ? ` · ${item.notes}` : ''}</Text>
                  <Text style={styles.attnSub}>Recurring · due {formatDayKey(item.nextDate, 'd MMM')} · {money(item.amount)}</Text>
                </View>
                <TouchableOpacity style={styles.ghostBtn} onPress={() => skipDue(item)}>
                  <Text style={styles.ghostBtnText}>Skip</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.solidBtn, { backgroundColor: item.type === 'income' ? Colors.income : Colors.primary }]} onPress={() => addDue(item)}>
                  <Text style={styles.solidBtnText}>Add</Text>
                </TouchableOpacity>
              </View>
            ))}
            {attentionBills.map(bill => {
              const st = statusLabel(bill);
              return (
                <View key={`b-${bill.id}`} style={styles.attnRow}>
                  <View style={[styles.attnIcon, { backgroundColor: withAlpha(st.color, 0.14) }]}>
                    <MaterialCommunityIcons name={bill.alarm ? 'alarm' : 'bell-outline'} size={16} color={st.color} />
                  </View>
                  <View style={styles.attnInfo}>
                    <Text style={styles.attnTitle} numberOfLines={1}>{bill.name}</Text>
                    <Text style={[styles.attnSub, { color: st.color }]}>{st.text} · {money(bill.amount)}</Text>
                  </View>
                  <TouchableOpacity style={[styles.solidBtn, { backgroundColor: st.color }]} onPress={() => payBill(bill)}>
                    <Text style={styles.solidBtnText}>Pay</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
            {hotBudgets.map(b => {
              const over = b.spent >= b.limit;
              return (
                <TouchableOpacity key={`g-${b.id}`} style={styles.attnRow} onPress={() => navigation.navigate('Budgets')}>
                  <CategoryIcon icon={b.icon} color={b.color} size="small" />
                  <View style={styles.attnInfo}>
                    <Text style={styles.attnTitle}>{b.name} budget {over ? 'exceeded' : 'at ' + Math.round((b.spent / b.limit) * 100) + '%'}</Text>
                    <ProgressBar progress={b.spent / b.limit} color={over ? Colors.expense : Colors.warning} height={4} style={{ marginTop: 6 }} />
                  </View>
                  <Text style={[styles.attnAmount, { color: over ? Colors.expense : Colors.warning }]}>{money(b.spent)}</Text>
                </TouchableOpacity>
              );
            })}
            </View>
          </Card>
        )}

        {/* Sections */}
        <SectionHeader title="Tools" />
        <View style={styles.tiles}>
          {tiles.map(t => (
            <TouchableOpacity key={t.key} activeOpacity={0.85} style={styles.tile} onPress={() => navigation.navigate(t.key)}>
              <View style={[styles.tileIcon, { backgroundColor: withAlpha(t.color, 0.14), borderColor: withAlpha(t.color, 0.35) }]}>
                <MaterialCommunityIcons name={t.icon} size={22} color={t.color} />
              </View>
              <Text style={styles.tileTitle}>{t.title}</Text>
              <Text style={[styles.tileValue, { color: t.color }]} numberOfLines={1} adjustsFontSizeToFit>{t.value}</Text>
              <Text style={styles.tileSub} numberOfLines={2}>{t.sub}</Text>
              {t.progress !== null && t.progress !== undefined ? (
                <ProgressBar progress={t.progress} color={t.color} height={4} style={{ marginTop: 8 }} />
              ) : null}
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity activeOpacity={0.85} onPress={() => navigation.navigate('YearReview')} style={{ marginTop: Spacing.m }}>
          <LinearGradient colors={Gradients.violet} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.review}>
            <View style={styles.reviewIcon}>
              <MaterialCommunityIcons name="star-shooting-outline" size={26} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.reviewTitle}>{format(new Date(), 'yyyy')} in review</Text>
              <Text style={styles.reviewText}>Your year in numbers, records and streaks</Text>
            </View>
            <MaterialCommunityIcons name="arrow-right" size={22} color="#FFFFFF" />
          </LinearGradient>
        </TouchableOpacity>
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
    paddingHorizontal: Spacing.m,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 5,
    color: Colors.primary,
  },
  title: {
    ...Typography.h2,
    color: Colors.text,
    marginTop: 4,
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
  clearCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 0,
  },
  clearTitle: {
    ...Typography.body1,
    fontWeight: '700',
    color: Colors.text,
  },
  clearText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  attnRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  attnIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attnInfo: {
    flex: 1,
    marginHorizontal: 10,
  },
  attnTitle: {
    ...Typography.body2,
    fontWeight: '700',
    color: Colors.text,
  },
  attnSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  attnAmount: {
    ...Typography.body2,
    fontWeight: '800',
  },
  ghostBtn: {
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: Radius.s,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 6,
  },
  ghostBtnText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  solidBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Radius.s,
  },
  solidBtnText: {
    ...Typography.caption,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  tile: {
    width: '48.5%',
    backgroundColor: Colors.card,
    borderRadius: Radius.l,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    marginBottom: 10,
  },
  tileIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  tileTitle: {
    ...Typography.body2,
    fontWeight: '700',
    color: Colors.text,
  },
  tileValue: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 4,
  },
  tileSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 4,
    lineHeight: 16,
  },
  review: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.l,
    padding: Spacing.m,
  },
  reviewIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginRight: Spacing.m,
  },
  reviewTitle: {
    ...Typography.h4,
    color: '#FFFFFF',
  },
  reviewText: {
    ...Typography.caption,
    color: 'rgba(255,255,255,0.88)',
    marginTop: 2,
  },
});

export default PlanScreen;
