import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_CURRENCY, CURRENCIES } from '../constants/currencies';
import { DefaultCategories } from '../constants/categories';
import { APP_NAME, APP_VERSION, BACKUP_FORMAT } from '../constants/app';
import { v4 as uuidv4 } from 'uuid';

// Use a simple random string generator as fallback
const generateId = () => {
  return Math.random().toString(36).substring(2) + Date.now().toString(36);
};

// Try to use UUID v4, fall back to simple random string if not available
const generateUniqueId = () => {
  try {
    return uuidv4();
  } catch (error) {
    console.warn('UUID generation failed, using fallback:', error);
    return generateId();
  }
};

// Storage Keys
const TRANSACTIONS_KEY = '@neoledger_transactions';
const CATEGORIES_KEY = '@neoledger_categories';
const CURRENCY_KEY = '@neoledger_currency';
const BUDGET_KEY = '@neoledger_budget';

// Keys used by earlier versions of the app; migrated once on first read
const LEGACY_KEYS = {
  [TRANSACTIONS_KEY]: '@flowtrack_transactions',
  [CATEGORIES_KEY]: '@flowtrack_categories',
  [CURRENCY_KEY]: '@FlowTrack_currency',
};

let migrationPromise = null;

const migrateLegacyKeys = () => {
  if (!migrationPromise) {
    migrationPromise = (async () => {
      try {
        for (const [newKey, oldKey] of Object.entries(LEGACY_KEYS)) {
          const [current, legacy] = await Promise.all([
            AsyncStorage.getItem(newKey),
            AsyncStorage.getItem(oldKey),
          ]);
          if (current === null && legacy !== null) {
            await AsyncStorage.setItem(newKey, legacy);
          }
          if (legacy !== null) {
            await AsyncStorage.removeItem(oldKey);
          }
        }
      } catch (error) {
        console.warn('Legacy data migration failed:', error);
      }
    })();
  }
  return migrationPromise;
};

const readItem = async (key) => {
  await migrateLegacyKeys();
  return AsyncStorage.getItem(key);
};

// Transaction Operations
export const saveTransaction = async (transaction) => {
  try {
    // If there's no ID, generate one
    if (!transaction.id) {
      transaction.id = generateUniqueId();
    }

    const transactions = await getTransactions();
    const updatedTransactions = [...transactions, transaction];

    await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(updatedTransactions));
    return transaction;
  } catch (error) {
    console.error('Error saving transaction:', error);
    throw error;
  }
};

export const getTransactions = async () => {
  try {
    const data = await readItem(TRANSACTIONS_KEY);
    return data ? JSON.parse(data) : [];
  } catch (error) {
    console.error('Error getting transactions:', error);
    return [];
  }
};

export const getTransactionById = async (transactionId) => {
  const transactions = await getTransactions();
  return transactions.find(t => t.id === transactionId) || null;
};

export const updateTransaction = async (updatedTransaction) => {
  try {
    const transactions = await getTransactions();
    const index = transactions.findIndex(t => t.id === updatedTransaction.id);

    if (index === -1) {
      throw new Error('Transaction not found');
    }

    transactions[index] = updatedTransaction;
    await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));

    return updatedTransaction;
  } catch (error) {
    console.error('Error updating transaction:', error);
    throw error;
  }
};

export const deleteTransaction = async (transactionId) => {
  try {
    const transactions = await getTransactions();
    const updatedTransactions = transactions.filter(
      transaction => transaction.id !== transactionId
    );

    await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(updatedTransactions));
    return true;
  } catch (error) {
    console.error('Error deleting transaction:', error);
    throw error;
  }
};

// Category Operations
export const getCategories = async () => {
  try {
    const data = await readItem(CATEGORIES_KEY);
    const categories = data ? JSON.parse(data) : null;

    // If no categories exist yet, use the default categories
    if (!categories) {
      await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(DefaultCategories));
      return DefaultCategories;
    }

    return categories;
  } catch (error) {
    console.error('Error getting categories:', error);
    return DefaultCategories;
  }
};

export const saveCategory = async (category) => {
  try {
    // If there's no ID, generate one
    if (!category.id) {
      category.id = generateUniqueId();
    }

    const categories = await getCategories();
    const updatedCategories = [...categories, category];

    await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(updatedCategories));
    return category;
  } catch (error) {
    console.error('Error saving category:', error);
    throw error;
  }
};

export const updateCategory = async (updatedCategory) => {
  try {
    const categories = await getCategories();
    const updatedCategories = categories.map(category =>
      category.id === updatedCategory.id ? updatedCategory : category
    );

    await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(updatedCategories));

    // Transactions keep a copy of their category, so refresh those copies too
    const transactions = await getTransactions();
    let changed = false;
    const updatedTransactions = transactions.map(t => {
      if (t.category?.id === updatedCategory.id) {
        changed = true;
        return { ...t, category: { ...t.category, ...updatedCategory } };
      }
      return t;
    });
    if (changed) {
      await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(updatedTransactions));
    }

    return updatedCategory;
  } catch (error) {
    console.error('Error updating category:', error);
    throw error;
  }
};

export const deleteCategory = async (categoryId) => {
  try {
    const categories = await getCategories();
    const updatedCategories = categories.filter(
      category => category.id !== categoryId
    );

    await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(updatedCategories));
    return true;
  } catch (error) {
    console.error('Error deleting category:', error);
    throw error;
  }
};

// Data Export/Import
export const exportData = async () => {
  try {
    const [transactions, categories, currency, budget] = await Promise.all([
      getTransactions(),
      getCategories(),
      getCurrency(),
      getBudget(),
    ]);
    // Required lazily: planService itself imports this module
    const plan = await require('./planService').exportPlanData();

    return JSON.stringify({
      app: APP_NAME,
      format: BACKUP_FORMAT,
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      currency,
      budget,
      transactions,
      categories,
      ...plan,
    }, null, 2);
  } catch (error) {
    console.error('Error exporting data:', error);
    throw error;
  }
};

const isValidTransaction = (t) =>
  t &&
  typeof t === 'object' &&
  (t.type === 'income' || t.type === 'expense') &&
  !isNaN(parseFloat(t.amount)) &&
  t.category &&
  typeof t.category === 'object' &&
  typeof t.date === 'string' &&
  !isNaN(new Date(t.date).getTime());

const isValidCategory = (c) =>
  c &&
  typeof c === 'object' &&
  typeof c.name === 'string' &&
  (c.type === 'income' || c.type === 'expense');

// Parses and validates a backup file. Throws a readable error if it is not usable.
export const parseBackup = (jsonData) => {
  let data;
  try {
    // Files saved by some editors / apps start with an invisible byte-order mark
    data = JSON.parse(String(jsonData).replace(/^﻿/, '').trim());
  } catch (error) {
    throw new Error('The selected file is not valid JSON.');
  }

  if (!data || typeof data !== 'object' || !Array.isArray(data.transactions)) {
    throw new Error('This file does not look like a NeoLedger backup.');
  }

  const transactions = data.transactions
    .filter(isValidTransaction)
    .map(t => ({ ...t, amount: parseFloat(t.amount) }));
  const categories = Array.isArray(data.categories)
    ? data.categories.filter(isValidCategory)
    : [];

  return {
    transactions,
    categories,
    skipped: data.transactions.length - transactions.length,
    currency: CURRENCIES[data.currency] ? data.currency : null,
    budget: typeof data.budget === 'number' && data.budget >= 0 ? data.budget : null,
    exportedAt: data.exportedAt || null,
    plan: {
      recurring: Array.isArray(data.recurring) ? data.recurring : undefined,
      bills: Array.isArray(data.bills) ? data.bills : undefined,
      goals: Array.isArray(data.goals) ? data.goals : undefined,
      categoryBudgets: data.categoryBudgets && typeof data.categoryBudgets === 'object' ? data.categoryBudgets : undefined,
      quickAdds: Array.isArray(data.quickAdds) ? data.quickAdds : undefined,
    },
  };
};

const categoryKey = (c) => `${c.type}:${String(c.name).trim().toLowerCase()}`;

// Uses the backup's category list as-is and points every transaction at the
// current version of its category (so a category renamed after a transaction
// was added shows its new name). A category used by a transaction but missing
// from the list is added, so it still appears in pickers and budgets.
const buildCategories = (fileCategories, fileTransactions) => {
  const list = fileCategories.map(c => (c.id ? c : { ...c, id: generateUniqueId() }));
  const byId = new Map(list.map(c => [c.id, c]));
  const byKey = new Map(list.map(c => [categoryKey(c), c]));

  const resolve = (cat) => {
    const found = cat.id ? byId.get(cat.id) : byKey.get(categoryKey(cat));
    if (found) return found;
    const created = {
      id: cat.id || generateUniqueId(),
      name: String(cat.name).trim(),
      type: cat.type,
      icon: cat.icon || 'shape-outline',
      color: cat.color || '#607D8B',
    };
    list.push(created);
    byId.set(created.id, created);
    byKey.set(categoryKey(created), created);
    return created;
  };

  const transactions = fileTransactions.map(t => {
    const raw = t.category;
    const usable = isValidCategory(raw) ? raw : { ...raw, name: raw.name || 'Other', type: t.type };
    return { ...t, category: { ...resolve(usable) } };
  });
  return { categories: list, transactions };
};

// Replaces ALL data (transactions, categories, budgets, recurring, bills, goals)
// with the backup's contents. Only the currency is kept when the file has none.
export const importData = async (jsonData) => {
  try {
    const backup = parseBackup(jsonData);
    const withIds = (items) =>
      items.map(item => (item.id ? item : { ...item, id: generateUniqueId() }));

    let { categories, transactions } = buildCategories(backup.categories, withIds(backup.transactions));
    // An empty backup still needs something to pick from
    if (categories.length === 0) categories = DefaultCategories;

    await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
    await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(categories));

    if (backup.currency) {
      await setCurrency(backup.currency);
    }
    await setBudget(backup.budget ?? 0);
    await require('./planService').importPlanData(backup.plan);

    return {
      transactions: transactions.length,
      categories: categories.length,
      skipped: backup.skipped,
      currency: backup.currency,
    };
  } catch (error) {
    console.error('Error importing data:', error);
    throw error;
  }
};

// Clear all data
export const clearAllData = async () => {
  try {
    await AsyncStorage.removeItem(TRANSACTIONS_KEY);
    await AsyncStorage.removeItem(CATEGORIES_KEY);
    await AsyncStorage.removeItem(BUDGET_KEY);
    await require('./planService').clearPlanData();
    return true;
  } catch (error) {
    console.error('Error clearing data:', error);
    throw error;
  }
};

export const resetCategories = async () => {
  await AsyncStorage.setItem(CATEGORIES_KEY, JSON.stringify(DefaultCategories));
};

export const getCurrency = async () => {
  try {
    const currency = await readItem(CURRENCY_KEY);
    return CURRENCIES[currency] ? currency : DEFAULT_CURRENCY;
  } catch (error) {
    console.error('Error getting currency:', error);
    return DEFAULT_CURRENCY;
  }
};

export const setCurrency = async (currencyCode) => {
  try {
    await AsyncStorage.setItem(CURRENCY_KEY, currencyCode);
  } catch (error) {
    console.error('Error setting currency:', error);
  }
};

// Monthly spending budget (0 means no budget set)
export const getBudget = async () => {
  try {
    const value = await AsyncStorage.getItem(BUDGET_KEY);
    const budget = parseFloat(value);
    return isNaN(budget) ? 0 : budget;
  } catch (error) {
    console.error('Error getting budget:', error);
    return 0;
  }
};

export const setBudget = async (amount) => {
  try {
    await AsyncStorage.setItem(BUDGET_KEY, String(amount || 0));
  } catch (error) {
    console.error('Error setting budget:', error);
  }
};
