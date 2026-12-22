import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Radius, Typography } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { format } from 'date-fns';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { txDate, txAmount } from '../utils/analytics';
import CategoryIcon from './CategoryIcon';

const TransactionItem = ({
  transaction,
  onPress,
  hideDate = false,
  compact = false,
}) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const { type, category = {}, notes } = transaction;
  const { selectedCurrency } = useCurrency();
  const isExpense = type === 'expense';

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      style={[styles.container, compact && styles.compact]}
      onPress={() => onPress && onPress(transaction)}
    >
      <CategoryIcon icon={category.icon} color={category.color} size="medium" />

      <View style={styles.detailsContainer}>
        <Text style={styles.categoryName} numberOfLines={1}>{category.name}</Text>
        {notes ? <Text style={styles.notes} numberOfLines={1}>{notes}</Text> : null}
        {!hideDate && (
          <Text style={styles.date}>
            {format(txDate(transaction), 'MMM dd, yyyy')}
          </Text>
        )}
      </View>

      <View style={styles.amountWrap}>
        <Text style={[
          styles.amount,
          { color: isExpense ? Colors.expense : Colors.income }
        ]}>
          {isExpense ? '−' : '+'}{formatAmount(txAmount(transaction), selectedCurrency)}
        </Text>
        <Text style={styles.typeTag}>{isExpense ? 'OUT' : 'IN'}</Text>
      </View>
    </TouchableOpacity>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 8,
  },
  compact: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    paddingHorizontal: 0,
    borderRadius: 0,
    marginBottom: 0,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  detailsContainer: {
    flex: 1,
    marginLeft: 12,
  },
  categoryName: {
    ...Typography.body1,
    fontWeight: '600',
    color: Colors.text,
    marginBottom: 2,
  },
  notes: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  date: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  amountWrap: {
    alignItems: 'flex-end',
    marginLeft: 8,
  },
  amount: {
    ...Typography.body1,
    fontWeight: '800',
  },
  typeTag: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
});

export default TransactionItem;
