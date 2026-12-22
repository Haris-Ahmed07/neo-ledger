import React, { useState, useLayoutEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import Button from '../components/Button';
import { GlowBackground, SegmentedControl } from '../components/ui';
import { AmountField, TextField, CategoryPicker, FieldLabel } from '../components/forms';
import { Spacing, Typography } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { saveQuickAdd, deleteQuickAdd, MAX_QUICK_ADDS } from '../storage/planService';

const QuickAddFormScreen = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const existing = route.params?.item;
  // Values already typed on the Add screen, so "+" can save them as a shortcut
  const prefill = route.params?.prefill || {};

  const [type, setType] = useState(existing?.type || prefill.type || 'expense');
  const [amount, setAmount] = useState(String(existing?.amount ?? prefill.amount ?? ''));
  const [category, setCategory] = useState(existing?.category || prefill.category || null);
  const [notes, setNotes] = useState(existing?.notes ?? prefill.notes ?? '');
  const [saving, setSaving] = useState(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: existing ? 'Edit Quick Re-add' : 'New Quick Re-add' });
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
      await saveQuickAdd({ ...(existing || {}), type, amount: value, category, notes: notes.trim() });
      navigation.goBack();
    } catch (error) {
      Alert.alert('Could not save', error.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    Alert.alert('Delete quick re-add?', 'Transactions you already added stay in your history.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteQuickAdd(existing.id);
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
          <TextField label="Name / note" hint="shown on the shortcut" value={notes} onChangeText={setNotes} placeholder="e.g. Petrol, Tea, Groceries" />

          <FieldLabel>Category</FieldLabel>
          <CategoryPicker type={type} value={category} onChange={setCategory} />

          <Button title={existing ? 'Save changes' : 'Add quick re-add'} icon="check" onPress={save} loading={saving} style={{ marginTop: Spacing.l }} />
          {existing ? (
            <Button title="Delete" type="ghost" icon="trash-can-outline" onPress={remove} style={{ marginTop: Spacing.s }} textStyle={{ color: Colors.expense }} />
          ) : null}
          <Text style={styles.footnote}>
            Tap a quick re-add on the New Transaction screen to fill in the form. You can keep up to {MAX_QUICK_ADDS}.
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
  footnote: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: Spacing.m,
    textAlign: 'center',
    lineHeight: 17,
  },
});

export default QuickAddFormScreen;
