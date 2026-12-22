import React, { useState, useCallback } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { format, isToday, isYesterday, subDays } from 'date-fns';
import { LinearGradient } from 'expo-linear-gradient';
import Button from './Button';
import CategoryIcon from './CategoryIcon';
import { GlowBackground, SegmentedControl, Chip } from './ui';
import { Radius, Typography, Spacing, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { getCategories } from '../storage/storageService';
import { useCurrency } from '../context/CurrencyContext';
import { CURRENCIES, DEFAULT_CURRENCY, formatAmount } from '../constants/currencies';
import { getQuickAdds, deleteQuickAdd, MAX_QUICK_ADDS } from '../storage/planService';

// Keeps only digits and a single decimal point
const sanitizeAmount = (value) => {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  return rest.length ? `${whole}.${rest.join('')}` : whole;
};

// Shared form used by the Add and Edit screens.
// onSubmit receives { type, amount, category, date, notes } and returns a promise.
const TransactionForm = ({ initial, submitLabel, onSubmit, onManageCategories, showQuickAdd = false }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency } = useCurrency();
  const [type, setType] = useState(initial?.type || 'expense');
  const [amount, setAmount] = useState(initial?.amount != null ? String(initial.amount) : '');
  const [selectedCategory, setSelectedCategory] = useState(initial?.category || null);
  const [categories, setCategories] = useState([]);
  const [date, setDate] = useState(initial?.date ? new Date(initial.date) : new Date());
  const [notes, setNotes] = useState(initial?.notes || '');
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  // Quick re-adds are created by the user; reloaded on focus after adding/editing one
  const [quick, setQuick] = useState([]);
  const loadQuick = useCallback(() => {
    if (showQuickAdd) getQuickAdds().then(setQuick).catch(() => {});
  }, [showQuickAdd]);
  useFocusEffect(loadQuick);

  // Fills the form from a quick re-add (date stays as chosen)
  const applyTemplate = (t) => {
    setType(t.type);
    setAmount(String(t.amount));
    setSelectedCategory(t.category);
    setNotes(t.notes || '');
  };

  // "+" pre-fills the new shortcut with whatever is already typed here
  const addQuick = () =>
    navigation.navigate('QuickAddForm', {
      prefill: { type, amount: amount || undefined, category: selectedCategory, notes: notes.trim() },
    });

  const quickOptions = (t) =>
    Alert.alert(t.notes || t.category?.name || 'Quick re-add', 'What do you want to do?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Edit', onPress: () => navigation.navigate('QuickAddForm', { item: t }) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteQuickAdd(t.id);
          loadQuick();
        },
      },
    ]);

  useFocusEffect(
    useCallback(() => {
      loadCategories();
    }, [type])
  );

  const loadCategories = async () => {
    try {
      const allCategories = await getCategories();
      setCategories(allCategories.filter(category => category.type === type));
    } catch (error) {
      console.error('Error loading categories:', error);
      Alert.alert('Error', 'Failed to load categories');
    }
  };

  const changeType = (newType) => {
    if (newType === type) return;
    setType(newType);
    // A category belongs to one type, so clear it when switching
    if (selectedCategory && selectedCategory.type !== newType) {
      setSelectedCategory(null);
    }
  };

  const handleSave = async () => {
    // Validate inputs
    const value = parseFloat(amount);
    if (!amount || isNaN(value) || value <= 0) {
      Alert.alert('Error', 'Please enter a valid amount');
      return;
    }

    if (!selectedCategory) {
      Alert.alert('Error', 'Please select a category');
      return;
    }

    setIsLoading(true);
    try {
      const saved = await onSubmit({
        type,
        amount: value,
        category: selectedCategory,
        date: date.toISOString(),
        notes: notes.trim(),
      });
      if (saved && saved.reset) {
        setAmount('');
        setSelectedCategory(null);
        setDate(new Date());
        setNotes('');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const onDateChange = (event, selectedDate) => {
    setShowDatePicker(false);
    if (event?.type !== 'dismissed' && selectedDate) {
      setDate(selectedDate);
    }
  };

  // Keep the time of day when choosing a quick date
  const setDay = (day) => {
    const next = new Date(day);
    next.setHours(date.getHours(), date.getMinutes(), date.getSeconds(), 0);
    setDate(next > new Date() ? new Date() : next);
  };

  const accent = type === 'income' ? Colors.income : Colors.expense;
  const symbol =
    CURRENCIES[selectedCurrency]?.symbol || CURRENCIES[DEFAULT_CURRENCY]?.symbol || '$';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: Colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
    >
      <GlowBackground />
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: Spacing.xxl }}
        keyboardShouldPersistTaps="handled"
      >
        {showQuickAdd ? (
          <View style={styles.quickWrap}>
            <View style={styles.quickHeader}>
              <Text style={styles.quickLabel}>QUICK RE-ADD · {quick.length}/{MAX_QUICK_ADDS}</Text>
              {quick.length ? <Text style={styles.quickHint}>Hold to edit or delete</Text> : null}
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.quickScroll}
              contentContainerStyle={styles.quickRow}
            >
              {quick.map(t => (
                <TouchableOpacity
                  key={t.id}
                  activeOpacity={0.8}
                  style={styles.quickChip}
                  onPress={() => applyTemplate(t)}
                  onLongPress={() => quickOptions(t)}
                  delayLongPress={350}
                >
                  <CategoryIcon icon={t.category?.icon} color={t.category?.color} size="small" />
                  <View style={{ marginLeft: 8 }}>
                    <Text style={styles.quickName} numberOfLines={1}>{t.notes || t.category?.name}</Text>
                    <Text style={[styles.quickAmount, { color: t.type === 'income' ? Colors.income : Colors.expense }]}>
                      {t.type === 'income' ? '+' : '−'}{formatAmount(t.amount, selectedCurrency)}
                    </Text>
                  </View>
                </TouchableOpacity>
              ))}
              {quick.length < MAX_QUICK_ADDS ? (
                <TouchableOpacity activeOpacity={0.8} style={[styles.quickChip, styles.quickAdd]} onPress={addQuick}>
                  <MaterialCommunityIcons name="plus" size={20} color={Colors.primary} />
                  {quick.length === 0 ? <Text style={styles.quickAddText}>Add a quick re-add</Text> : null}
                </TouchableOpacity>
              ) : null}
            </ScrollView>
          </View>
        ) : null}

        {/* Transaction Type Selector */}
        <SegmentedControl
          style={{ marginTop: Spacing.s }}
          value={type}
          onChange={changeType}
          options={[
            { value: 'expense', label: 'Expense', icon: 'arrow-top-right', color: Colors.expense },
            { value: 'income', label: 'Income', icon: 'arrow-bottom-left', color: Colors.income },
          ]}
        />

        {/* Amount Input */}
        <View style={[styles.amountCard, { borderColor: withAlpha(accent, 0.4) }]}>
          <LinearGradient
            colors={[withAlpha(accent, 0.1), withAlpha(accent, 0)]}
            style={StyleSheet.absoluteFill}
          />
          <Text style={styles.amountLabel}>AMOUNT</Text>
          <View style={styles.amountContainer}>
            <Text style={[styles.currencySymbol, { color: accent }]}>{symbol}</Text>
            <TextInput
              style={styles.amountInput}
              value={amount}
              onChangeText={v => setAmount(sanitizeAmount(v))}
              placeholder="0"
              keyboardType="decimal-pad"
              placeholderTextColor={Colors.textMuted}
              selectionColor={accent}
            />
          </View>
        </View>

        {/* Category Selector */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Category</Text>
          {onManageCategories ? (
            <TouchableOpacity onPress={onManageCategories}>
              <Text style={styles.sectionAction}>Manage</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <View style={styles.categoriesGrid}>
          {categories.map(category => {
            const active = selectedCategory?.id === category.id;
            return (
              <TouchableOpacity
                key={category.id}
                activeOpacity={0.8}
                style={[
                  styles.categoryItem,
                  active && {
                    borderColor: category.color,
                    backgroundColor: withAlpha(category.color, 0.12),
                  },
                ]}
                onPress={() => setSelectedCategory(category)}
              >
                <CategoryIcon icon={category.icon} color={category.color} size="medium" />
                <Text
                  style={[styles.categoryName, active && { color: Colors.text, fontWeight: '700' }]}
                  numberOfLines={2}
                >
                  {category.name}
                </Text>
                {active ? (
                  <View style={[styles.checkDot, { backgroundColor: category.color }]}>
                    <MaterialCommunityIcons name="check" size={10} color={Colors.background} />
                  </View>
                ) : null}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Date Picker */}
        <Text style={[styles.sectionTitle, styles.spaced]}>Date</Text>
        <TouchableOpacity style={styles.dateSelector} onPress={() => setShowDatePicker(true)}>
          <View style={styles.dateIcon}>
            <MaterialCommunityIcons name="calendar-blank" size={20} color={Colors.primary} />
          </View>
          <Text style={styles.dateText}>
            {isToday(date) ? 'Today · ' : isYesterday(date) ? 'Yesterday · ' : ''}
            {format(date, 'MMMM dd, yyyy')}
          </Text>
          <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
        </TouchableOpacity>
        <View style={styles.quickDates}>
          <Chip label="Today" active={isToday(date)} onPress={() => setDay(new Date())} />
          <Chip label="Yesterday" active={isYesterday(date)} onPress={() => setDay(subDays(new Date(), 1))} />
          <Chip label="2 days ago" onPress={() => setDay(subDays(new Date(), 2))} />
        </View>

        {showDatePicker && (
          <DateTimePicker
            value={date}
            mode="date"
            display="default"
            onChange={onDateChange}
            maximumDate={new Date()}
            themeVariant="dark"
          />
        )}

        {/* Notes Input */}
        <Text style={[styles.sectionTitle, styles.spaced]}>Notes (Optional)</Text>
        <TextInput
          style={styles.notesInput}
          value={notes}
          onChangeText={setNotes}
          placeholder="What was this for?"
          placeholderTextColor={Colors.textMuted}
          multiline
          numberOfLines={3}
          selectionColor={Colors.primary}
        />

        {/* Save Button */}
        <Button
          title={submitLabel}
          icon="check-circle-outline"
          onPress={handleSave}
          type={type === 'income' ? 'success' : 'danger'}
          loading={isLoading}
          style={styles.saveButton}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: Spacing.m,
  },
  quickWrap: {
    marginTop: Spacing.xs,
    marginBottom: Spacing.m,
  },
  quickHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.s,
  },
  quickLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  quickHint: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  // Let the row scroll edge to edge past the screen padding
  quickScroll: {
    marginHorizontal: -Spacing.m,
  },
  quickRow: {
    paddingHorizontal: Spacing.m,
  },
  quickAdd: {
    minHeight: 52,
    minWidth: 52,
    justifyContent: 'center',
    borderStyle: 'dashed',
    borderColor: withAlpha(Colors.primary, 0.5),
    backgroundColor: withAlpha(Colors.primary, 0.06),
  },
  quickAddText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.primary,
    marginLeft: 6,
  },
  quickChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginRight: 8,
    maxWidth: 190,
  },
  quickName: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.text,
    maxWidth: 120,
  },
  quickAmount: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 1,
  },
  amountCard: {
    marginTop: Spacing.l,
    borderRadius: Radius.xl,
    borderWidth: 1,
    backgroundColor: Colors.card,
    paddingVertical: Spacing.l,
    alignItems: 'center',
    overflow: 'hidden',
  },
  amountLabel: {
    ...Typography.label,
    color: Colors.textMuted,
  },
  amountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.s,
    paddingHorizontal: Spacing.m,
  },
  currencySymbol: {
    fontSize: 30,
    fontWeight: '800',
    marginRight: Spacing.s,
  },
  amountInput: {
    fontSize: 44,
    fontWeight: '800',
    color: Colors.text,
    textAlign: 'center',
    minWidth: 120,
    paddingVertical: 0,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: Spacing.l,
    marginBottom: Spacing.m,
  },
  sectionTitle: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  sectionAction: {
    ...Typography.caption,
    color: Colors.primary,
    fontWeight: '700',
  },
  spaced: {
    marginTop: Spacing.l,
    marginBottom: Spacing.m,
  },
  categoriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  categoryItem: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  categoryName: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 6,
    textAlign: 'center',
  },
  checkDot: {
    position: 'absolute',
    top: 6,
    right: 10,
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    padding: 12,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  dateIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(Colors.primary, 0.1),
  },
  dateText: {
    flex: 1,
    ...Typography.body1,
    marginLeft: Spacing.m,
    color: Colors.text,
    fontWeight: '600',
  },
  quickDates: {
    flexDirection: 'row',
    marginTop: Spacing.s,
  },
  notesInput: {
    backgroundColor: Colors.card,
    padding: Spacing.m,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    ...Typography.body1,
    color: Colors.text,
    minHeight: 96,
    textAlignVertical: 'top',
  },
  saveButton: {
    marginTop: Spacing.l,
  },
});

export default TransactionForm;
