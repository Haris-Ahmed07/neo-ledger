import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView
} from 'react-native';
import { useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Radius, Typography, Spacing, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { deleteTransaction, getTransactionById } from '../storage/storageService';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { txDate, txAmount, monthKey } from '../utils/analytics';
import Card from '../components/Card';
import CategoryIcon from '../components/CategoryIcon';
import { GlowBackground } from '../components/ui';

const TransactionDetailScreen = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const route = useRoute();
  const { selectedCurrency } = useCurrency();
  const [transaction, setTransaction] = useState(route.params.transaction);

  // Re-read from storage so edits made on the Edit screen show up here
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getTransactionById(route.params.transaction.id).then(latest => {
        if (!active) return;
        if (latest) {
          setTransaction(latest);
        } else {
          navigation.goBack();
        }
      });
      return () => {
        active = false;
      };
    }, [route.params.transaction.id])
  );

  const handleDelete = async () => {
    Alert.alert(
      'Delete Transaction',
      'Are you sure you want to delete this transaction?',
      [
        {
          text: 'Cancel',
          style: 'cancel'
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteTransaction(transaction.id);
              navigation.goBack();
            } catch (error) {
              console.error('Error deleting transaction:', error);
              Alert.alert('Error', 'Failed to delete transaction');
            }
          }
        }
      ]
    );
  };

  const handleEdit = () => {
    navigation.navigate('EditTransaction', { transaction });
  };

  const isIncome = transaction.type === 'income';
  const accent = isIncome ? Colors.income : Colors.expense;
  const category = transaction.category || {};
  const date = txDate(transaction);

  const rows = [
    { icon: 'shape-outline', label: 'Category', value: category.name },
    { icon: 'calendar-blank', label: 'Date', value: format(date, 'EEEE, MMMM dd, yyyy') },
    { icon: 'clock-outline', label: 'Time', value: format(date, 'hh:mm a') },
    {
      icon: isIncome ? 'arrow-bottom-left' : 'arrow-top-right',
      label: 'Type',
      value: transaction.type.charAt(0).toUpperCase() + transaction.type.slice(1),
      color: accent,
    },
  ];

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xl }}>
        <Card style={[styles.amountCard, { borderColor: withAlpha(accent, 0.4) }]} gradient={[withAlpha(accent, 0.14), withAlpha(Colors.card, 0.6)]}>
          <CategoryIcon icon={category.icon} color={category.color} size="large" />
          <Text style={styles.categoryTitle}>{category.name}</Text>
          <Text style={[styles.amount, { color: accent }]} numberOfLines={1} adjustsFontSizeToFit>
            {isIncome ? '+' : '−'}{formatAmount(txAmount(transaction), selectedCurrency)}
          </Text>
          <View style={[styles.typeBadge, { backgroundColor: withAlpha(accent, 0.14) }]}>
            <Text style={[styles.typeBadgeText, { color: accent }]}>
              {isIncome ? 'MONEY IN' : 'MONEY OUT'}
            </Text>
          </View>
        </Card>

        <Card style={styles.detailsCard}>
          {rows.map((row, i) => (
            <View key={row.label} style={[styles.detailRow, i === rows.length - 1 && !transaction.notes && styles.lastRow]}>
              <MaterialCommunityIcons name={row.icon} size={18} color={Colors.textMuted} />
              <Text style={styles.detailLabel}>{row.label}</Text>
              <Text style={[styles.detailValue, row.color && { color: row.color }]}>{row.value}</Text>
            </View>
          ))}

          {transaction.notes ? (
            <View style={styles.notesBlock}>
              <Text style={styles.notesLabel}>NOTES</Text>
              <Text style={styles.notesText}>{transaction.notes}</Text>
            </View>
          ) : null}
        </Card>

        <TouchableOpacity
          style={styles.linkRow}
          onPress={() => navigation.navigate('MonthDetail', { month: monthKey(date) })}
        >
          <MaterialCommunityIcons name="calendar-month-outline" size={20} color={Colors.primary} />
          <Text style={styles.linkText}>View {format(date, 'MMMM yyyy')} insights</Text>
          <MaterialCommunityIcons name="chevron-right" size={20} color={Colors.textMuted} />
        </TouchableOpacity>

        <View style={[styles.buttonContainer, { marginBottom: Spacing.m }]}>
          <TouchableOpacity
            style={[styles.button, styles.editButton]}
            onPress={() =>
              navigation.navigate('AddTab', {
                screen: 'AddTransaction',
                params: {
                  template: {
                    type: transaction.type,
                    amount: transaction.amount,
                    category: transaction.category,
                    notes: transaction.notes,
                  },
                  templateKey: Date.now(),
                },
              })
            }
          >
            <MaterialCommunityIcons name="content-copy" size={20} color={Colors.primary} />
            <Text style={styles.editButtonText}>Repeat</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.editButton]}
            onPress={() =>
              navigation.navigate('RecurringForm', {
                prefill: {
                  type: transaction.type,
                  amount: transaction.amount,
                  category: transaction.category,
                  notes: transaction.notes,
                },
              })
            }
          >
            <MaterialCommunityIcons name="autorenew" size={20} color={Colors.primary} />
            <Text style={styles.editButtonText}>Recurring</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.button, styles.editButton]}
            onPress={handleEdit}
          >
            <MaterialCommunityIcons name="pencil-outline" size={20} color={Colors.primary} />
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, styles.deleteButton]}
            onPress={handleDelete}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={20} color={Colors.error} />
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    padding: Spacing.m,
  },
  amountCard: {
    alignItems: 'center',
    paddingVertical: Spacing.xl,
    marginBottom: Spacing.m,
  },
  categoryTitle: {
    ...Typography.body1,
    color: Colors.textSecondary,
    marginTop: Spacing.m,
    fontWeight: '600',
  },
  amount: {
    fontSize: 40,
    fontWeight: '800',
    letterSpacing: -1,
    marginTop: 6,
  },
  typeBadge: {
    marginTop: Spacing.m,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  typeBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.8,
  },
  detailsCard: {
    marginBottom: Spacing.m,
    paddingVertical: 4,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  detailLabel: {
    ...Typography.body2,
    color: Colors.textSecondary,
    marginLeft: 10,
  },
  detailValue: {
    ...Typography.body2,
    fontWeight: '700',
    color: Colors.text,
    textAlign: 'right',
    flex: 1,
    marginLeft: Spacing.m,
  },
  notesBlock: {
    paddingVertical: 14,
  },
  notesLabel: {
    ...Typography.label,
    color: Colors.textMuted,
    marginBottom: 6,
  },
  notesText: {
    ...Typography.body1,
    color: Colors.text,
    lineHeight: 22,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.m,
    borderRadius: Radius.m,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.m,
  },
  linkText: {
    flex: 1,
    ...Typography.body2,
    color: Colors.text,
    fontWeight: '600',
    marginLeft: 10,
  },
  buttonContainer: {
    flexDirection: 'row',
    gap: Spacing.m,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.m,
    borderRadius: Radius.m,
    borderWidth: 1,
  },
  editButton: {
    backgroundColor: withAlpha(Colors.primary, 0.08),
    borderColor: Colors.borderStrong,
  },
  deleteButton: {
    backgroundColor: withAlpha(Colors.expense, 0.08),
    borderColor: withAlpha(Colors.expense, 0.35),
  },
  editButtonText: {
    ...Typography.button,
    color: Colors.primary,
    marginLeft: Spacing.s,
  },
  deleteButtonText: {
    ...Typography.button,
    color: Colors.error,
    marginLeft: Spacing.s,
  },
});

export default TransactionDetailScreen;
