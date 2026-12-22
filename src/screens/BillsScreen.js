import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Card from '../components/Card';
import { GlowBackground, LoadingView, SectionHeader, EmptyState } from '../components/ui';
import { Radius, Spacing, Shadows, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { getBills, billStatus, markBillPaid, daysUntil, formatDayKey } from '../storage/planService';
import { rescheduleAll, getPermissionStatus, ensurePermission } from '../services/notifications';
import { checkBudgetAlerts } from '../services/alerts';

const REPEAT_LABEL = { none: 'One-time', weekly: 'Weekly', monthly: 'Monthly', yearly: 'Yearly' };

const BillsScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency } = useCurrency();
  const money = (v) => formatAmount(v, selectedCurrency);
  const [bills, setBills] = useState(null);
  const [permission, setPermission] = useState('granted');

  const load = useCallback(() => {
    getBills().then(list => setBills([...list].sort((a, b) => (a.dueDate < b.dueDate ? -1 : 1))));
    getPermissionStatus().then(setPermission).catch(() => {});
  }, []);

  useFocusEffect(load);

  if (!bills) return <LoadingView />;

  const statusInfo = (bill) => {
    const s = billStatus(bill);
    const d = daysUntil(bill.dueDate);
    switch (s) {
      case 'paid':
        return { label: 'Paid', color: Colors.income };
      case 'overdue':
        return { label: `Overdue by ${-d} day${d === -1 ? '' : 's'}`, color: Colors.expense };
      case 'today':
        return { label: 'Due today', color: Colors.warning };
      case 'soon':
        return { label: `Due in ${d} day${d === 1 ? '' : 's'}`, color: Colors.warning };
      default:
        return { label: `Due in ${d} days`, color: Colors.primary };
    }
  };

  const groups = [
    { title: 'Overdue', items: bills.filter(b => billStatus(b) === 'overdue') },
    { title: 'Due soon', items: bills.filter(b => ['today', 'soon'].includes(billStatus(b))) },
    { title: 'Upcoming', items: bills.filter(b => billStatus(b) === 'upcoming') },
    { title: 'Paid', items: bills.filter(b => billStatus(b) === 'paid') },
  ];

  const upcoming30 = bills.filter(b => b.active && daysUntil(b.dueDate) <= 30);
  const due30 = upcoming30.reduce((s, b) => s + b.amount, 0);

  const pay = (bill) =>
    Alert.alert(`Mark ${bill.name} as paid?`, `${money(bill.amount)} will be recorded as an expense${bill.repeat !== 'none' ? ' and the next due date set' : ''}.`, [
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

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 110 }}>
        {permission !== 'granted' ? (
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={async () => {
              await ensurePermission();
              await rescheduleAll();
              load();
            }}
          >
            <Card style={[styles.warn, { borderColor: withAlpha(Colors.warning, 0.5) }]}>
              <MaterialCommunityIcons name="bell-off-outline" size={22} color={Colors.warning} />
              <Text style={styles.warnText}>Notifications are off, so reminders and alarms can't ring. Tap to allow them.</Text>
            </Card>
          </TouchableOpacity>
        ) : null}

        <Card gradient style={styles.summary} accent={Gradients.expense}>
          <Text style={styles.summaryLabel}>DUE IN NEXT 30 DAYS</Text>
          <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>{money(due30)}</Text>
          <Text style={styles.summarySub}>
            {upcoming30.length} bill{upcoming30.length === 1 ? '' : 's'} · {groups[0].items.length} overdue
          </Text>
        </Card>

        {bills.length === 0 ? (
          <EmptyState
            icon="bell-ring-outline"
            title="No bills yet"
            message="Add electricity, gas, internet, rent, credit cards or school fees. You'll get reminders before they're due, and loud alarms for the important ones."
            actionLabel="Add a bill"
            onAction={() => navigation.navigate('BillForm')}
          />
        ) : null}

        {groups.filter(g => g.items.length).map(group => (
          <View key={group.title}>
            <SectionHeader title={`${group.title} · ${group.items.length}`} />
            {group.items.map(bill => {
              const st = statusInfo(bill);
              return (
                <TouchableOpacity key={bill.id} activeOpacity={0.85} onPress={() => navigation.navigate('BillForm', { bill })}>
                  <Card style={[styles.bill, !bill.active && { opacity: 0.6 }]}>
                    <View style={[styles.stripe, { backgroundColor: st.color }]} />
                    <View style={styles.billTop}>
                      <View style={[styles.billIcon, { backgroundColor: withAlpha(st.color, 0.14) }]}>
                        <MaterialCommunityIcons name={bill.alarm ? 'alarm' : bill.category?.icon || 'file-document-outline'} size={20} color={st.color} />
                      </View>
                      <View style={{ flex: 1, marginHorizontal: 12 }}>
                        <Text style={styles.billName} numberOfLines={1}>{bill.name}</Text>
                        <Text style={styles.billMeta}>
                          {formatDayKey(bill.dueDate, 'EEE, d MMM')} · {REPEAT_LABEL[bill.repeat] || 'Monthly'}
                          {bill.alarm ? ' · alarm' : ''}
                        </Text>
                      </View>
                      <Text style={styles.billAmount}>{money(bill.amount)}</Text>
                    </View>
                    <View style={styles.billBottom}>
                      <View style={[styles.pill, { backgroundColor: withAlpha(st.color, 0.14) }]}>
                        <Text style={[styles.pillText, { color: st.color }]}>{st.label}</Text>
                      </View>
                      {bill.active ? (
                        <TouchableOpacity style={[styles.payBtn, { backgroundColor: st.color }]} onPress={() => pay(bill)}>
                          <MaterialCommunityIcons name="check" size={14} color="#FFFFFF" />
                          <Text style={styles.payText}>Mark paid</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </Card>
                </TouchableOpacity>
              );
            })}
          </View>
        ))}
      </ScrollView>

      <TouchableOpacity style={styles.fab} activeOpacity={0.85} onPress={() => navigation.navigate('BillForm')}>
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
  warn: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 0,
  },
  warnText: {
    flex: 1,
    marginLeft: 10,
    ...Typography.body2,
    color: Colors.text,
    lineHeight: 20,
  },
  summary: {
    marginTop: 0,
    paddingVertical: 18,
  },
  summaryLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 6,
  },
  summarySub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  bill: {
    marginVertical: 5,
    padding: 14,
    paddingLeft: 18,
  },
  stripe: {
    position: 'absolute',
    left: 0,
    top: 12,
    bottom: 12,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
  },
  billTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  billIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  billName: {
    ...Typography.body1,
    fontWeight: '700',
    color: Colors.text,
  },
  billMeta: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  billAmount: {
    ...Typography.body1,
    fontWeight: '800',
    color: Colors.text,
  },
  billBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  pillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: Radius.s,
  },
  payText: {
    ...Typography.caption,
    fontWeight: '800',
    color: '#FFFFFF',
    marginLeft: 4,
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

export default BillsScreen;
