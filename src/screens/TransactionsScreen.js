import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Alert,
  Modal,
  ScrollView,
  TouchableWithoutFeedback,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format, isToday, isYesterday } from 'date-fns';
import TransactionItem from '../components/TransactionItem';
import Button from '../components/Button';
import {
  GlowBackground,
  LoadingView,
  SegmentedControl,
  Chip,
  ChipRow,
  EmptyState,
} from '../components/ui';
import { Radius, Typography, Spacing, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { getTransactions, getCategories } from '../storage/storageService';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import {
  txDate,
  txAmount,
  totals,
  dayKey,
  dayFromKey,
  monthKey,
  monthFromKey,
  availableMonths,
} from '../utils/analytics';

const SORTS = [
  { value: 'newest', label: 'Newest', icon: 'sort-calendar-descending' },
  { value: 'oldest', label: 'Oldest', icon: 'sort-calendar-ascending' },
  { value: 'highest', label: 'Highest', icon: 'sort-numeric-descending' },
  { value: 'lowest', label: 'Lowest', icon: 'sort-numeric-ascending' },
];

const TransactionsScreen = ({ navigation }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const { selectedCurrency } = useCurrency();
  const [isLoading, setIsLoading] = useState(true);
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all', 'expense', 'income'
  const [monthFilter, setMonthFilter] = useState('all'); // 'all' or 'yyyy-MM'
  const [categoryFilter, setCategoryFilter] = useState([]); // category ids
  const [sortBy, setSortBy] = useState('newest');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const loadTransactions = useCallback(async () => {
    try {
      const [allTransactions, allCategories] = await Promise.all([
        getTransactions(),
        getCategories(),
      ]);
      setTransactions(allTransactions);
      setCategories(allCategories);
    } catch (error) {
      console.error('Error loading transactions:', error);
      Alert.alert('Error', 'Failed to load transactions');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // Refresh whenever the screen comes into focus
    const unsubscribe = navigation.addListener('focus', loadTransactions);
    loadTransactions();
    return unsubscribe;
  }, [navigation, loadTransactions]);

  const months = useMemo(() => availableMonths(transactions), [transactions]);

  // Categories to offer in the filter: saved ones plus any only found on transactions
  const filterCategories = useMemo(() => {
    const map = {};
    categories.forEach(c => { map[c.id] = c; });
    transactions.forEach(t => {
      if (t.category?.id && !map[t.category.id]) map[t.category.id] = t.category;
    });
    return Object.values(map)
      .filter(c => filterType === 'all' || c.type === filterType)
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [categories, transactions, filterType]);

  const filteredTransactions = useMemo(() => {
    let filtered = [...transactions];

    // Apply type filter
    if (filterType !== 'all') {
      filtered = filtered.filter(t => t.type === filterType);
    }

    if (monthFilter !== 'all') {
      filtered = filtered.filter(t => monthKey(txDate(t)) === monthFilter);
    }

    if (categoryFilter.length > 0) {
      filtered = filtered.filter(t => categoryFilter.includes(t.category?.id));
    }

    const min = parseFloat(minAmount);
    const max = parseFloat(maxAmount);
    if (!isNaN(min)) filtered = filtered.filter(t => txAmount(t) >= min);
    if (!isNaN(max)) filtered = filtered.filter(t => txAmount(t) <= max);

    // Apply search filter (search in category name, notes or amount)
    if (searchQuery.trim()) {
      const query = searchQuery.trim().toLowerCase();
      filtered = filtered.filter(t =>
        (t.category?.name || '').toLowerCase().includes(query) ||
        (t.notes && t.notes.toLowerCase().includes(query)) ||
        String(t.amount).includes(query)
      );
    }

    switch (sortBy) {
      case 'oldest':
        filtered.sort((a, b) => txDate(a) - txDate(b));
        break;
      case 'highest':
        filtered.sort((a, b) => txAmount(b) - txAmount(a));
        break;
      case 'lowest':
        filtered.sort((a, b) => txAmount(a) - txAmount(b));
        break;
      default:
        filtered.sort((a, b) => txDate(b) - txDate(a));
    }

    return filtered;
  }, [transactions, filterType, monthFilter, categoryFilter, minAmount, maxAmount, searchQuery, sortBy]);

  const summary = useMemo(() => totals(filteredTransactions), [filteredTransactions]);

  // Group transactions by local calendar day (only for date sorts)
  const listData = useMemo(() => {
    if (sortBy === 'highest' || sortBy === 'lowest') {
      return [{ key: 'all', transactions: filteredTransactions }];
    }
    const grouped = {};
    const order = [];
    filteredTransactions.forEach(transaction => {
      const key = dayKey(txDate(transaction));
      if (!grouped[key]) {
        grouped[key] = [];
        order.push(key);
      }
      grouped[key].push(transaction);
    });
    return order.map(key => ({ key, date: dayFromKey(key), transactions: grouped[key] }));
  }, [filteredTransactions, sortBy]);

  const advancedCount =
    categoryFilter.length +
    (sortBy !== 'newest' ? 1 : 0) +
    (minAmount || maxAmount ? 1 : 0);

  const hasAnyFilter =
    !!searchQuery || filterType !== 'all' || monthFilter !== 'all' || advancedCount > 0;

  const resetFilters = () => {
    setSearchQuery('');
    setFilterType('all');
    setMonthFilter('all');
    setCategoryFilter([]);
    setSortBy('newest');
    setMinAmount('');
    setMaxAmount('');
  };

  const toggleCategory = (id) => {
    setCategoryFilter(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const changeType = (value) => {
    setFilterType(value);
    // Drop selected categories that don't belong to the new type
    if (value !== 'all') {
      const allowed = new Set(
        filterCategories.filter(c => c.type === value).map(c => c.id)
      );
      setCategoryFilter(prev => prev.filter(id => allowed.has(id)));
    }
  };

  const renderDateHeader = (group) => {
    if (!group.date) return null;
    let dateLabel;
    if (isToday(group.date)) {
      dateLabel = 'Today';
    } else if (isYesterday(group.date)) {
      dateLabel = 'Yesterday';
    } else {
      dateLabel = format(group.date, 'EEEE, MMM dd yyyy');
    }
    const dayTotals = totals(group.transactions);

    return (
      <View style={styles.dateHeader}>
        <Text style={styles.dateText}>{dateLabel}</Text>
        <Text style={[styles.dateTotal, { color: dayTotals.net >= 0 ? Colors.income : Colors.expense }]}>
          {dayTotals.net >= 0 ? '+' : '−'}{formatAmount(Math.abs(dayTotals.net), selectedCurrency)}
        </Text>
      </View>
    );
  };

  const renderTransactionGroup = ({ item }) => {
    return (
      <View>
        {renderDateHeader(item)}
        {item.transactions.map(transaction => (
          <TransactionItem
            key={transaction.id}
            transaction={transaction}
            onPress={() => navigation.navigate('TransactionDetail', { transaction })}
            hideDate={!!item.date}
          />
        ))}
      </View>
    );
  };

  const renderFilterSheet = () => (
    <Modal
      visible={showFilters}
      transparent
      animationType="slide"
      onRequestClose={() => setShowFilters(false)}
    >
      <TouchableWithoutFeedback onPress={() => setShowFilters(false)}>
        <View style={styles.modalOverlay}>
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <View style={styles.sheetHandle} />
              <View style={styles.sheetHeader}>
                <Text style={styles.sheetTitle}>Filters</Text>
                <TouchableOpacity onPress={resetFilters}>
                  <Text style={styles.resetText}>Reset all</Text>
                </TouchableOpacity>
              </View>

              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.sheetLabel}>Sort by</Text>
                <View style={styles.wrapRow}>
                  {SORTS.map(s => (
                    <Chip
                      key={s.value}
                      label={s.label}
                      icon={s.icon}
                      active={sortBy === s.value}
                      onPress={() => setSortBy(s.value)}
                    />
                  ))}
                </View>

                <Text style={styles.sheetLabel}>Amount range</Text>
                <View style={styles.rangeRow}>
                  <TextInput
                    style={styles.rangeInput}
                    value={minAmount}
                    onChangeText={v => setMinAmount(v.replace(/[^0-9.]/g, ''))}
                    placeholder="Min"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="decimal-pad"
                  />
                  <View style={styles.rangeDash} />
                  <TextInput
                    style={styles.rangeInput}
                    value={maxAmount}
                    onChangeText={v => setMaxAmount(v.replace(/[^0-9.]/g, ''))}
                    placeholder="Max"
                    placeholderTextColor={Colors.textMuted}
                    keyboardType="decimal-pad"
                  />
                </View>

                <Text style={styles.sheetLabel}>
                  Categories {categoryFilter.length ? `· ${categoryFilter.length} selected` : ''}
                </Text>
                <View style={styles.wrapRow}>
                  {filterCategories.map(c => (
                    <Chip
                      key={c.id}
                      label={c.name}
                      icon={c.icon}
                      color={c.color || Colors.primary}
                      active={categoryFilter.includes(c.id)}
                      onPress={() => toggleCategory(c.id)}
                    />
                  ))}
                </View>
              </ScrollView>

              <Button
                title={`Show ${filteredTransactions.length} result${filteredTransactions.length === 1 ? '' : 's'}`}
                onPress={() => setShowFilters(false)}
                style={{ marginTop: Spacing.m }}
              />
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );

  if (isLoading) {
    return <LoadingView />;
  }

  return (
    <View style={styles.container}>
      <GlowBackground />
      {/* Search and Filter Header */}
      <View style={styles.searchContainer}>
        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <MaterialCommunityIcons
              name="magnify"
              size={22}
              color={Colors.textSecondary}
            />
            <TextInput
              style={styles.searchInput}
              placeholder="Search category, note or amount"
              placeholderTextColor={Colors.textMuted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <MaterialCommunityIcons
                  name="close-circle"
                  size={18}
                  color={Colors.textSecondary}
                />
              </TouchableOpacity>
            ) : null}
          </View>
          <TouchableOpacity
            style={[styles.filterButton, advancedCount > 0 && styles.filterButtonActive]}
            onPress={() => setShowFilters(true)}
          >
            <MaterialCommunityIcons
              name="tune-variant"
              size={22}
              color={advancedCount > 0 ? Colors.background : Colors.primary}
            />
            {advancedCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{advancedCount}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        <SegmentedControl
          style={{ marginTop: Spacing.m }}
          value={filterType}
          onChange={changeType}
          options={[
            { value: 'all', label: 'All', icon: 'all-inclusive' },
            { value: 'expense', label: 'Expenses', icon: 'arrow-top-right', color: Colors.expense },
            { value: 'income', label: 'Income', icon: 'arrow-bottom-left', color: Colors.income },
          ]}
        />

        <ChipRow style={{ marginTop: Spacing.m }}>
          <Chip
            label="All time"
            icon="infinity"
            active={monthFilter === 'all'}
            onPress={() => setMonthFilter('all')}
          />
          {months.map(key => (
            <Chip
              key={key}
              label={format(monthFromKey(key), 'MMM yyyy')}
              active={monthFilter === key}
              onPress={() => setMonthFilter(key)}
            />
          ))}
        </ChipRow>

        {/* Totals for whatever is currently shown */}
        <View style={styles.summaryStrip}>
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Results</Text>
            <Text style={styles.summaryValue}>{summary.count}</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>In</Text>
            <Text style={[styles.summaryValue, { color: Colors.income }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.income, selectedCurrency)}
            </Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryCell}>
            <Text style={styles.summaryLabel}>Out</Text>
            <Text style={[styles.summaryValue, { color: Colors.expense }]} numberOfLines={1} adjustsFontSizeToFit>
              {formatAmount(summary.expense, selectedCurrency)}
            </Text>
          </View>
        </View>
      </View>

      {/* Transactions List */}
      {filteredTransactions.length > 0 ? (
        <FlatList
          data={listData}
          renderItem={renderTransactionGroup}
          keyExtractor={item => item.key}
          contentContainerStyle={styles.transactionsList}
        />
      ) : (
        <EmptyState
          icon={hasAnyFilter ? 'filter-remove-outline' : 'orbit'}
          title={hasAnyFilter ? 'Nothing matches' : 'No transactions yet'}
          message={
            hasAnyFilter
              ? 'Try a different search or clear your filters.'
              : 'Your activity will appear here.'
          }
          actionLabel={hasAnyFilter ? 'Clear filters' : 'Add Transaction'}
          onAction={hasAnyFilter ? resetFilters : () => navigation.navigate('AddTab')}
        />
      )}

      {renderFilterSheet()}
    </View>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  searchContainer: {
    paddingHorizontal: Spacing.m,
    paddingTop: Spacing.s,
    paddingBottom: Spacing.s,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.m,
    height: 48,
  },
  searchInput: {
    flex: 1,
    ...Typography.body1,
    marginLeft: Spacing.s,
    color: Colors.text,
  },
  filterButton: {
    width: 48,
    height: 48,
    marginLeft: Spacing.s,
    borderRadius: Radius.m,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  filterButtonActive: {
    backgroundColor: Colors.primary,
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.white,
  },
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.m,
    backgroundColor: withAlpha(Colors.primary, 0.05),
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 10,
  },
  summaryCell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  summaryDivider: {
    width: 1,
    height: 26,
    backgroundColor: Colors.border,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.textMuted,
  },
  summaryValue: {
    ...Typography.body2,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 2,
  },
  transactionsList: {
    paddingHorizontal: Spacing.m,
    paddingBottom: Spacing.xl,
  },
  dateHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: Spacing.m,
    paddingBottom: Spacing.s,
  },
  dateText: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  dateTotal: {
    ...Typography.caption,
    fontWeight: '700',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.backgroundAlt,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.l,
    paddingBottom: Spacing.xl,
    maxHeight: '85%',
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.border,
    marginBottom: Spacing.m,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.s,
  },
  sheetTitle: {
    ...Typography.h2,
    color: Colors.text,
  },
  resetText: {
    ...Typography.body2,
    color: Colors.accent,
    fontWeight: '700',
  },
  sheetLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginTop: Spacing.l,
    marginBottom: Spacing.s,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 8,
  },
  rangeRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rangeInput: {
    flex: 1,
    height: 46,
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.m,
    color: Colors.text,
    ...Typography.body1,
  },
  rangeDash: {
    width: 14,
    height: 2,
    backgroundColor: Colors.textMuted,
    marginHorizontal: 10,
  },
});

export default TransactionsScreen;
