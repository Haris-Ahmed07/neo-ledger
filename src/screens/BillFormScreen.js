import React, { useState, useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { format } from 'date-fns';
import Card from '../components/Card';
import Button from '../components/Button';
import { GlowBackground } from '../components/ui';
import {
  AmountField,
  TextField,
  DateField,
  TimeField,
  ToggleRow,
  OptionChips,
  CategoryPicker,
  FieldLabel,
} from '../components/forms';
import { Spacing, Typography } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { saveBill, deleteBill, todayKey, formatDayKey } from '../storage/planService';
import { ensurePermission, rescheduleAll, sendTestNotification } from '../services/notifications';

const REPEATS = [
  { value: 'none', label: 'One-time' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

const REMIND_OPTIONS = [
  { value: 7, label: '1 week before' },
  { value: 3, label: '3 days before' },
  { value: 1, label: '1 day before' },
  { value: 0, label: 'On the day' },
];

const BillFormScreen = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const { selectedCurrency } = useCurrency();
  const existing = route.params?.bill;

  const [name, setName] = useState(existing?.name || '');
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '');
  const [category, setCategory] = useState(existing?.category || null);
  const [dueDate, setDueDate] = useState(existing?.dueDate || todayKey());
  const [repeat, setRepeat] = useState(existing?.repeat || 'monthly');
  const [remindDaysBefore, setRemindDaysBefore] = useState(existing?.remindDaysBefore || [3, 1, 0]);
  const [remindTime, setRemindTime] = useState(existing?.remindTime || '09:00');
  const [alarm, setAlarm] = useState(existing?.alarm ?? false);
  const [notes, setNotes] = useState(existing?.notes || '');
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: existing ? 'Edit Bill' : 'New Bill' });
  }, [navigation, existing]);

  const save = async () => {
    if (!name.trim()) return Alert.alert('Name needed', 'What is this bill called?');
    const value = parseFloat(amount) || 0;
    setSaving(true);
    try {
      await saveBill({
        ...(existing || {}),
        name: name.trim(),
        amount: value,
        category,
        dueDate,
        anchorDay: Number(dueDate.slice(8, 10)),
        repeat,
        remindDaysBefore,
        remindTime,
        alarm,
        notes: notes.trim(),
        active: existing ? (existing.active || dueDate !== existing.dueDate) : true,
      });
      const allowed = await ensurePermission();
      await rescheduleAll();
      if (!allowed) {
        Alert.alert('Saved', 'Notifications are blocked, so this bill will only show inside the app. You can allow them in Settings.');
      }
      navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete this bill?', 'Its reminders will be cancelled.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteBill(existing.id);
          await rescheduleAll();
          navigation.goBack();
        },
      },
    ]);

  const testAlarm = async () => {
    if (await ensurePermission()) {
      await sendTestNotification(true);
      Alert.alert('Test scheduled', 'An alarm-style notification will fire in 3 seconds. Lock the screen to hear it.');
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <View style={styles.screen}>
        <GlowBackground />
        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xxl }} keyboardShouldPersistTaps="handled">
          <TextField label="Bill name" value={name} onChangeText={setName} placeholder="e.g. Electricity (LESCO), Internet, Rent" />
          <AmountField value={amount} onChange={setAmount} accent={Colors.expense} />
          <DateField label={existing ? 'Next due date' : 'Due date'} value={dueDate} onChange={setDueDate} />

          <FieldLabel>Repeats</FieldLabel>
          <OptionChips options={REPEATS} value={repeat} onChange={setRepeat} />

          <FieldLabel hint="pick any">Remind me</FieldLabel>
          <OptionChips options={REMIND_OPTIONS} value={remindDaysBefore} onChange={setRemindDaysBefore} multi />
          <TimeField label="Reminder time" value={remindTime} onChange={setRemindTime} />

          <FieldLabel>Alarm</FieldLabel>
          <Card style={styles.toggles}>
            <ToggleRow
              icon="alarm"
              title="Alarm mode"
              subtitle="On the due day: loud alarm sound, long vibration, shows on the lock screen and rings through Do Not Disturb"
              value={alarm}
              onChange={setAlarm}
              color={Colors.expense}
            />
          </Card>
          {alarm ? (
            <Button title="Test alarm (3 sec)" type="outline" size="small" icon="bell-ring" onPress={testAlarm} style={{ marginTop: Spacing.s, alignSelf: 'flex-start' }} />
          ) : null}

          <FieldLabel hint="optional">Category for the expense</FieldLabel>
          <CategoryPicker type="expense" value={category} onChange={setCategory} />

          <TextField label="Notes" hint="optional" value={notes} onChangeText={setNotes} placeholder="Account number, how to pay…" multiline />

          <Button title={existing ? 'Save changes' : 'Add bill'} icon="check" onPress={save} loading={saving} style={{ marginTop: Spacing.l }} />
          {existing ? (
            <Button title="Delete bill" type="ghost" icon="trash-can-outline" onPress={remove} style={{ marginTop: Spacing.s }} textStyle={{ color: Colors.expense }} />
          ) : null}

          {existing?.history?.length ? (
            <View style={{ marginTop: Spacing.l }}>
              <FieldLabel>Payment history</FieldLabel>
              <Card style={{ marginTop: 0, paddingVertical: 4 }}>
                {existing.history.slice(0, 8).map((h, i) => (
                  <View key={i} style={styles.historyRow}>
                    <Text style={styles.historyText}>Due {formatDayKey(h.dueDate, 'd MMM yyyy')}</Text>
                    <Text style={styles.historyText}>paid {format(new Date(h.paidAt), 'd MMM')}</Text>
                    <Text style={styles.historyAmount}>{formatAmount(h.amount, selectedCurrency)}</Text>
                  </View>
                ))}
              </Card>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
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
  toggles: {
    marginTop: 0,
    paddingVertical: 0,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  historyText: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  historyAmount: {
    ...Typography.caption,
    fontWeight: '800',
    color: Colors.text,
  },
});

export default BillFormScreen;
