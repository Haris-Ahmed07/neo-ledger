import React, { useState, useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { addMonths, format } from 'date-fns';
import Card from '../components/Card';
import Button from '../components/Button';
import { GlowBackground } from '../components/ui';
import { AmountField, TextField, DateField, TimeField, ToggleRow, OptionChips, FieldLabel } from '../components/forms';
import { Spacing, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { saveGoal, deleteGoal, goalSaved, goalMonthlyNeed } from '../storage/planService';
import { dayKey } from '../utils/analytics';
import { ensurePermission, rescheduleAll } from '../services/notifications';

const ICONS = [
  'flag', 'cellphone', 'laptop', 'car', 'home', 'airplane', 'mosque', 'school',
  'ring', 'shield-check', 'gift-outline', 'motorbike', 'medical-bag', 'piggy-bank',
];
const COLORS = ['#1EE8A0', '#00E5FF', '#3D8BFF', '#8B5CF6', '#FF3CAC', '#FFB547', '#FF6B3D', '#B7FF3D'];
const DAYS = [1, 5, 10, 15, 20, 25].map(d => ({ value: d, label: `${d}${d === 1 ? 'st' : 'th'}` }));

const GoalFormScreen = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const { selectedCurrency } = useCurrency();
  const existing = route.params?.goal;

  const [name, setName] = useState(existing?.name || '');
  const [target, setTarget] = useState(existing ? String(existing.target) : '');
  const [hasDeadline, setHasDeadline] = useState(!!existing?.deadline || !existing);
  const [deadline, setDeadline] = useState(existing?.deadline || dayKey(addMonths(new Date(), 6)));
  const [icon, setIcon] = useState(existing?.icon || 'flag');
  const [color, setColor] = useState(existing?.color || COLORS[0]);
  const [remind, setRemind] = useState(existing?.remind ?? true);
  const [remindDay, setRemindDay] = useState(existing?.remindDay || 1);
  const [remindTime, setRemindTime] = useState(existing?.remindTime || '10:00');
  const [startAmount, setStartAmount] = useState('');

  useLayoutEffect(() => {
    navigation.setOptions({ title: existing ? 'Edit Goal' : 'New Goal' });
  }, [navigation, existing]);

  const preview = {
    target: parseFloat(target) || 0,
    deadline: hasDeadline ? deadline : null,
    contributions: existing?.contributions || (parseFloat(startAmount) ? [{ amount: parseFloat(startAmount) }] : []),
  };
  const need = goalMonthlyNeed(preview);

  const save = async () => {
    const value = parseFloat(target);
    if (!name.trim()) return Alert.alert('Name needed', 'What are you saving for?');
    if (!value || value <= 0) return Alert.alert('Target needed', 'How much do you want to save?');
    const contributions =
      existing?.contributions ||
      (parseFloat(startAmount) > 0
        ? [{ id: 'start', amount: parseFloat(startAmount), note: 'Starting amount', date: new Date().toISOString() }]
        : []);
    await saveGoal({
      ...(existing || {}),
      name: name.trim(),
      target: value,
      deadline: hasDeadline ? deadline : null,
      icon,
      color,
      remind,
      remindDay,
      remindTime,
      contributions,
    });
    if (remind) await ensurePermission();
    await rescheduleAll();
    navigation.goBack();
  };

  const remove = () =>
    Alert.alert('Delete goal?', `${name} and its saving history will be removed.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteGoal(existing.id);
          await rescheduleAll();
          navigation.goBack();
        },
      },
    ]);

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <View style={styles.screen}>
        <GlowBackground />
        <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xxl }} keyboardShouldPersistTaps="handled">
          <Card style={[styles.preview, { borderColor: withAlpha(color, 0.45) }]}>
            <View style={[styles.previewIcon, { backgroundColor: withAlpha(color, 0.15) }]}>
              <MaterialCommunityIcons name={icon} size={30} color={color} />
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.previewName}>{name || 'Your goal'}</Text>
              <Text style={styles.previewSub}>
                {need === null
                  ? `Target ${formatAmount(preview.target, selectedCurrency)}`
                  : `Save ${formatAmount(Math.round(need), selectedCurrency)} / month`}
              </Text>
            </View>
          </Card>

          <TextField label="Goal name" value={name} onChangeText={setName} placeholder="e.g. Emergency fund, iPhone, Umrah" />
          <AmountField label="Target amount" value={target} onChange={setTarget} accent={color} />
          {!existing ? <AmountField label="Already saved (optional)" value={startAmount} onChange={setStartAmount} accent={color} /> : null}

          <FieldLabel>Deadline</FieldLabel>
          <Card style={styles.toggles}>
            <ToggleRow icon="calendar-check" title="Has a deadline" subtitle="Shows how much to save each month" value={hasDeadline} onChange={setHasDeadline} color={color} />
          </Card>
          {hasDeadline ? <DateField value={deadline} onChange={setDeadline} minimumDate={new Date()} /> : null}

          <FieldLabel>Icon</FieldLabel>
          <View style={styles.grid}>
            {ICONS.map(i => (
              <TouchableOpacity
                key={i}
                onPress={() => setIcon(i)}
                style={[styles.iconItem, icon === i && { borderColor: color, backgroundColor: withAlpha(color, 0.16) }]}
              >
                <MaterialCommunityIcons name={i} size={22} color={icon === i ? color : Colors.textSecondary} />
              </TouchableOpacity>
            ))}
          </View>

          <FieldLabel>Colour</FieldLabel>
          <View style={styles.grid}>
            {COLORS.map(c => (
              <TouchableOpacity
                key={c}
                onPress={() => setColor(c)}
                style={[styles.colorItem, { backgroundColor: c }, color === c && styles.colorActive]}
              >
                {color === c ? <MaterialCommunityIcons name="check" size={16} color="#05070F" /> : null}
              </TouchableOpacity>
            ))}
          </View>

          <FieldLabel>Monthly reminder</FieldLabel>
          <Card style={styles.toggles}>
            <ToggleRow icon="bell-ring-outline" title="Remind me to save" subtitle="A nudge every month until the goal is reached" value={remind} onChange={setRemind} color={Colors.warning} />
          </Card>
          {remind ? (
            <>
              <FieldLabel>Day of month</FieldLabel>
              <OptionChips options={DAYS} value={remindDay} onChange={setRemindDay} />
              <TimeField label="Time" value={remindTime} onChange={setRemindTime} />
            </>
          ) : null}

          <Button title={existing ? 'Save changes' : 'Create goal'} type="success" icon="flag-checkered" onPress={save} style={{ marginTop: Spacing.l }} />
          {existing ? (
            <Button title="Delete goal" type="ghost" icon="trash-can-outline" onPress={remove} style={{ marginTop: Spacing.s }} textStyle={{ color: Colors.expense }} />
          ) : null}

          {existing?.contributions?.length ? (
            <View>
              <FieldLabel hint={`${formatAmount(goalSaved(existing), selectedCurrency)} saved`}>History</FieldLabel>
              <Card style={{ marginTop: 0, paddingVertical: 4 }}>
                {existing.contributions.slice(0, 12).map(c => (
                  <View key={c.id} style={styles.historyRow}>
                    <Text style={styles.historyDate}>{format(new Date(c.date), 'd MMM yyyy')}{c.note ? ` · ${c.note}` : ''}</Text>
                    <Text style={[styles.historyAmount, { color: c.amount >= 0 ? Colors.income : Colors.expense }]}>
                      {c.amount >= 0 ? '+' : '−'}{formatAmount(Math.abs(c.amount), selectedCurrency)}
                    </Text>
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
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 0,
  },
  previewIcon: {
    width: 58,
    height: 58,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewName: {
    ...Typography.h3,
    color: Colors.text,
  },
  previewSub: {
    ...Typography.body2,
    color: Colors.textSecondary,
    marginTop: 3,
  },
  toggles: {
    marginTop: 0,
    paddingVertical: 0,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconItem: {
    width: 44,
    height: 44,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  colorItem: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorActive: {
    borderWidth: 2,
    borderColor: Colors.text,
  },
  historyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  historyDate: {
    ...Typography.caption,
    color: Colors.textSecondary,
    flex: 1,
  },
  historyAmount: {
    ...Typography.caption,
    fontWeight: '800',
  },
});

export default GoalFormScreen;
