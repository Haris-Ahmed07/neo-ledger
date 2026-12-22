import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Card from '../components/Card';
import CategoryIcon from '../components/CategoryIcon';
import { GlowBackground, LoadingView, SectionHeader, EmptyState } from '../components/ui';
import { Radius, Spacing, Shadows, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import {
  getRecurring,
  saveRecurring,
  postRecurring,
  skipRecurring,
  isRecurringDue,
  describeFrequency,
  formatDayKey,
  daysUntil,
} from '../storage/planService';
import { rescheduleAll } from '../services/notifications';
import { checkBudgetAlerts } from '../services/alerts';

const RecurringScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency } = useCurrency();
  const [items, setItems] = useState(null);

  const load = useCallback(() => {
    getRecurring().then(list =>
      setItems([...list].sort((a, b) => (a.nextDate < b.nextDate ? -1 : 1)))
    );
  }, []);

  useFocusEffect(load);

  if (!items) return <LoadingView />;

  const due = items.filter(i => isRecurringDue(i));
  const active = items.filter(i => i.active && !isRecurringDue(i));
  const paused = items.filter(i => !i.active);

  const monthlyEquivalent = (i) => {
    const per = { daily: 30.44, weekly: 4.35, monthly: 1, yearly: 1 / 12 }[i.frequency] || 1;
    return (i.amount * per) / (i.interval || 1);
  };
  const monthlyIn = items.filter(i => i.active && i.type === 'income').reduce((s, i) => s + monthlyEquivalent(i), 0);
  const monthlyOut = items.filter(i => i.active && i.type === 'expense').reduce((s, i) => s + monthlyEquivalent(i), 0);

  const refreshAfter = async (fn) => {
    await fn();
    await rescheduleAll();
    load();
  };

  const addNow = (item) =>
    refreshAfter(async () => {
      const { transaction } = await postRecurring(item);
      await checkBudgetAlerts(transaction);
    });

  const togglePause = (item) => refreshAfter(() => saveRecurring({ ...item, active: !item.active }));

  const renderItem = (item) => {
    const isIncome = item.type === 'income';
    const isDue = isRecurringDue(item);
    const days = daysUntil(item.nextDate);
    return (
      <TouchableOpacity
        key={item.id}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('RecurringForm', { item })}
      >
        <Card style={[styles.item, !item.active && { opacity: 0.55 }]}>
          <View style={styles.itemTop}>
            <CategoryIcon icon={item.category?.icon} color={item.category?.color} />
            <View style={styles.itemInfo}>
              <Text style={styles.itemName} numberOfLines={1}>
                {item.notes || item.category?.name}
              </Text>
              <Text style={styles.itemMeta}>
                {item.category?.name} · {describeFrequency(item.frequency, item.interval)}
              </Text>
            </View>
            <Text style={[styles.itemAmount, { color: isIncome ? Colors.income : Colors.expense }]}>
              {isIncome ? '+' : '−'}{formatAmount(item.amount, selectedCurrency)}
            </Text>
          </View>
          <View style={styles.itemBottom}>
            <View style={styles.badges}>
              <View style={[styles.badge, { backgroundColor: withAlpha(item.autoAdd ? Colors.primary : Colors.secondary, 0.14) }]}>
                <MaterialCommunityIcons name={item.autoAdd ? 'lightning-bolt' : 'hand-back-right-outline'} size={11} color={item.autoAdd ? Colors.primary : Colors.secondary} />
                <Text style={[styles.badgeText, { color: item.autoAdd ? Colors.primary : Colors.secondary }]}>{item.autoAdd ? 'AUTO' : 'MANUAL'}</Text>
              </View>
              {item.remind ? (
                <View style={[styles.badge, { backgroundColor: withAlpha(Colors.warning, 0.14) }]}>
                  <MaterialCommunityIcons name="bell-outline" size={11} color={Colors.warning} />
                  <Text style={[styles.badgeText, { color: Colors.warning }]}>{item.remindTime}</Text>
                </View>
              ) : null}
              <Text style={[styles.nextText, isDue && { color: Colors.warning }]}>
                {!item.active ? 'Paused' : isDue ? `Due ${days === 0 ? 'today' : formatDayKey(item.nextDate, 'd MMM')}` : `Next ${formatDayKey(item.nextDate, 'd MMM')}${days <= 7 ? ` · ${days}d` : ''}`}
              </Text>
            </View>
            <View style={styles.actions}>
              {isDue ? (
                <>
                  <TouchableOpacity style={styles.smallBtn} onPress={() => refreshAfter(() => skipRecurring(item))}>
                    <Text style={styles.smallBtnText}>Skip</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.smallBtn, styles.smallBtnSolid]} onPress={() => addNow(item)}>
                    <Text style={[styles.smallBtnText, { color: '#FFFFFF' }]}>Add now</Text>
                  </TouchableOpacity>
                </>
              ) : (
                <TouchableOpacity style={styles.iconBtn} onPress={() => togglePause(item)}>
                  <MaterialCommunityIcons name={item.active ? 'pause' : 'play'} size={16} color={Colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>
          </View>
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 110 }}>
        <Card gradient style={styles.summary} accent>
          <Text style={styles.summaryLabel}>MONTHLY FROM RECURRING</Text>
          <View style={styles.summaryRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryCellLabel}>In</Text>
              <Text style={[styles.summaryValue, { color: Colors.income }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(Math.round(monthlyIn), selectedCurrency)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryCellLabel}>Out</Text>
              <Text style={[styles.summaryValue, { color: Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(Math.round(monthlyOut), selectedCurrency)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryCellLabel}>Net</Text>
              <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>
                {formatAmount(Math.round(monthlyIn - monthlyOut), selectedCurrency)}
              </Text>
            </View>
          </View>
        </Card>

        {items.length === 0 ? (
          <EmptyState
            icon="autorenew"
            title="No recurring transactions"
            message="Add salary, rent, internet, subscriptions or anything that repeats. Choose whether each one is added automatically or waits for you to confirm."
            actionLabel="Add recurring"
            onAction={() => navigation.navigate('RecurringForm')}
          />
        ) : null}

        {due.length ? <SectionHeader title={`Due now · ${due.length}`} /> : null}
        {due.map(renderItem)}
        {active.length ? <SectionHeader title={`Scheduled · ${active.length}`} /> : null}
        {active.map(renderItem)}
        {paused.length ? <SectionHeader title={`Paused · ${paused.length}`} /> : null}
        {paused.map(renderItem)}
      </ScrollView>

      <TouchableOpacity style={styles.fab} activeOpacity={0.85} onPress={() => navigation.navigate('RecurringForm')}>
        <LinearGradient colors={Gradients.primary} style={styles.fabInner}>
          <MaterialCommunityIcons name="plus" size={26} color="#FFFFFF" />
        </LinearGradient>
      </TouchableOpacity>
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
  summary: {
    marginTop: 0,
    paddingVertical: 18,
  },
  summaryLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginBottom: 10,
  },
  summaryRow: {
    flexDirection: 'row',
  },
  summaryCellLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  summaryValue: {
    ...Typography.h4,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 2,
    paddingRight: 6,
  },
  item: {
    marginVertical: 5,
    padding: 14,
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  itemInfo: {
    flex: 1,
    marginHorizontal: 12,
  },
  itemName: {
    ...Typography.body1,
    fontWeight: '700',
    color: Colors.text,
  },
  itemMeta: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  itemAmount: {
    ...Typography.body1,
    fontWeight: '800',
  },
  itemBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  badges: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    flexWrap: 'wrap',
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
    marginLeft: 3,
  },
  nextText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  smallBtn: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: Radius.s,
    borderWidth: 1,
    borderColor: Colors.border,
    marginLeft: 6,
  },
  smallBtnSolid: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  smallBtnText: {
    ...Typography.caption,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  fab: {
    position: 'absolute',
    right: Spacing.l,
    bottom: Spacing.l,
    borderRadius: 20,
    ...Shadows.glow,
  },
  fabInner: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default RecurringScreen;
