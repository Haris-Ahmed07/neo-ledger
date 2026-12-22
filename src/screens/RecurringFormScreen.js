import React, { useState, useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Card from '../components/Card';
import Button from '../components/Button';
import { GlowBackground, SegmentedControl } from '../components/ui';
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
import { saveRecurring, deleteRecurring, FREQUENCIES, todayKey, describeFrequency } from '../storage/planService';
import { ensurePermission, rescheduleAll } from '../services/notifications';

const INTERVALS = [1, 2, 3, 4, 6].map(n => ({ value: n, label: n === 1 ? 'Every' : `Every ${n}` }));

const RecurringFormScreen = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const existing = route.params?.item;
  const prefill = route.params?.prefill || {};

  const [type, setType] = useState(existing?.type || prefill.type || 'expense');
  const [amount, setAmount] = useState(String(existing?.amount ?? prefill.amount ?? ''));
  const [category, setCategory] = useState(existing?.category || prefill.category || null);
  const [notes, setNotes] = useState(existing?.notes ?? prefill.notes ?? '');
  const [frequency, setFrequency] = useState(existing?.frequency || 'monthly');
  const [interval, setRepeatEvery] = useState(existing?.interval || 1);
  const [nextDate, setNextDate] = useState(existing?.nextDate || todayKey());
  const [autoAdd, setAutoAdd] = useState(existing?.autoAdd ?? false);
  const [remind, setRemind] = useState(existing?.remind ?? true);
  const [remindTime, setRemindTime] = useState(existing?.remindTime || '09:00');
  const [active, setActive] = useState(existing?.active ?? true);
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: existing ? 'Edit Recurring' : 'New Recurring' });
  }, [navigation, existing]);

  const changeType = (t) => {
    setType(t);
    if (category && category.type !== t) setCategory(null);
  };

  const save = async () => {
    const value = parseFloat(amount);
    if (!value || value <= 0) return Alert.alert('Amount needed', 'Please enter an amount.');
    if (!category) return Alert.alert('Category needed', 'Please pick a category.');
    setSaving(true);
    try {
      await saveRecurring({
        ...(existing || {}),
        type,
        amount: value,
        category,
        notes: notes.trim(),
        frequency,
        interval,
        nextDate,
        anchorDay: Number(nextDate.slice(8, 10)),
        autoAdd,
        remind,
        remindTime,
        active,
      });
      if (remind) await ensurePermission();
      await rescheduleAll();
      navigation.goBack();
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete recurring item?', 'Transactions already added stay in your history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteRecurring(existing.id);
          await rescheduleAll();
          navigation.goBack();
        },
      },
    ]);

  const accent = type === 'income' ? Colors.income : Colors.expense;

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <View style={styles.screen}>
        <GlowBackground />
        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xxl }} keyboardShouldPersistTaps="handled">
          <SegmentedControl
            value={type}
            onChange={changeType}
            options={[
              { value: 'expense', label: 'Expense', icon: 'arrow-top-right', color: Colors.expense },
              { value: 'income', label: 'Income', icon: 'arrow-bottom-left', color: Colors.income },
            ]}
          />
          <AmountField value={amount} onChange={setAmount} accent={accent} />
          <TextField label="Name / note" hint="optional" value={notes} onChangeText={setNotes} placeholder="e.g. House rent, Netflix, Salary" />

          <FieldLabel>Category</FieldLabel>
          <CategoryPicker type={type} value={category} onChange={setCategory} />

          <FieldLabel hint={describeFrequency(frequency, interval)}>Repeats</FieldLabel>
          <OptionChips options={FREQUENCIES} value={frequency} onChange={setFrequency} />
          <View style={{ height: 8 }} />
          <OptionChips options={INTERVALS} value={interval} onChange={setRepeatEvery} />

          <DateField label={existing ? 'Next date' : 'First date'} value={nextDate} onChange={setNextDate} />

          <FieldLabel>Behaviour</FieldLabel>
          <Card style={styles.toggles}>
            <ToggleRow
              icon="lightning-bolt"
              title="Add automatically"
              subtitle={autoAdd ? 'Recorded on its date without asking' : 'Waits in "Needs attention" until you tap Add'}
              value={autoAdd}
              onChange={setAutoAdd}
            />
            <ToggleRow
              icon="bell-ring-outline"
              title="Remind me"
              subtitle="Notification on the date"
              value={remind}
              onChange={setRemind}
              color={Colors.warning}
            />
            {existing ? (
              <ToggleRow
                icon="pause-circle-outline"
                title="Active"
                subtitle={active ? 'Running' : 'Paused, nothing will be added'}
                value={active}
                onChange={setActive}
                color={Colors.secondary}
              />
            ) : null}
          </Card>
          {remind ? <TimeField label="Reminder time" value={remindTime} onChange={setRemindTime} /> : null}

          <Button title={existing ? 'Save changes' : 'Create recurring'} icon="check" onPress={save} loading={saving} style={{ marginTop: Spacing.l }} />
          {existing ? (
            <Button title="Delete" type="ghost" icon="trash-can-outline" onPress={remove} style={{ marginTop: Spacing.s }} textStyle={{ color: Colors.expense }} />
          ) : null}
          <Text style={styles.footnote}>
            Auto-add runs whenever you open the app, so nothing is missed even if the phone was off on the date.
          </Text>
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
  footnote: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: Spacing.m,
    textAlign: 'center',
    lineHeight: 17,
  },
});

export default RecurringFormScreen;
