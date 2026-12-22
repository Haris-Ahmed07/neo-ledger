import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addDays,
  addWeeks,
  addMonths,
  addYears,
  differenceInCalendarDays,
  format,
  getDaysInMonth,
  startOfDay,
} from 'date-fns';
import { saveTransaction } from './storageService';
import { dayKey, dayFromKey, filterByMonth, txAmount } from '../utils/analytics';

const RECURRING_KEY = '@neoledger_recurring';
const BILLS_KEY = '@neoledger_bills';
const GOALS_KEY = '@neoledger_goals';
const CATEGORY_BUDGETS_KEY = '@neoledger_category_budgets';
const QUICK_ADDS_KEY = '@neoledger_quick_adds';

export const PLAN_KEYS = { RECURRING_KEY, BILLS_KEY, GOALS_KEY, CATEGORY_BUDGETS_KEY, QUICK_ADDS_KEY };

const newId = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const readList = async (key) => {
  try {
    const data = await AsyncStorage.getItem(key);
    const list = data ? JSON.parse(data) : [];
    return Array.isArray(list) ? list : [];
  } catch (error) {
    console.error(`Error reading ${key}:`, error);
    return [];
  }
};

const writeList = (key, list) => AsyncStorage.setItem(key, JSON.stringify(list));

const upsert = async (key, item) => {
  const list = await readList(key);
  const saved = item.id ? item : { ...item, id: newId(), createdAt: new Date().toISOString() };
  const index = list.findIndex(i => i.id === saved.id);
  if (index === -1) list.push(saved);
  else list[index] = saved;
  await writeList(key, list);
  return saved;
};

const remove = async (key, id) => {
  const list = await readList(key);
  await writeList(key, list.filter(i => i.id !== id));
};

// ---- Dates -----------------------------------------------------------------

export const FREQUENCIES = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export const todayKey = () => dayKey(new Date());

// Moves a 'yyyy-MM-dd' date forward by one period. Monthly/yearly dates stick to
// their original day of the month (anchorDay), clamped for short months.
export const advanceDate = (key, frequency, interval = 1, anchorDay) => {
  const date = dayFromKey(key);
  let next;
  switch (frequency) {
    case 'daily':
      next = addDays(date, interval);
      break;
    case 'weekly':
      next = addWeeks(date, interval);
      break;
    case 'yearly':
      next = addYears(date, interval);
      break;
    case 'monthly':
    default:
      next = addMonths(date, interval);
  }
  if ((frequency === 'monthly' || frequency === 'yearly') && anchorDay) {
    next.setDate(Math.min(anchorDay, getDaysInMonth(next)));
  }
  return dayKey(next);
};

export const daysUntil = (key, from = new Date()) =>
  differenceInCalendarDays(dayFromKey(key), startOfDay(from));

export const describeFrequency = (frequency, interval = 1) => {
  const unit = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' }[frequency] || 'month';
  return interval > 1 ? `Every ${interval} ${unit}s` : `Every ${unit}`;
};

// Transaction timestamp for a scheduled day: now if it's today, otherwise midday
const timestampFor = (key) => {
  if (key === todayKey()) return new Date().toISOString();
  const d = dayFromKey(key);
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
};

// ---- Recurring transactions --------------------------------------------------

export const getRecurring = () => readList(RECURRING_KEY);

export const saveRecurring = (item) =>
  upsert(RECURRING_KEY, {
    active: true,
    interval: 1,
    anchorDay: dayFromKey(item.nextDate).getDate(),
    ...item,
  });

export const deleteRecurring = (id) => remove(RECURRING_KEY, id);

export const isRecurringDue = (item, today = todayKey()) => item.active && item.nextDate <= today;

// Records one occurrence as a real transaction and moves the item to its next date
export const postRecurring = async (item) => {
  const transaction = await saveTransaction({
    type: item.type,
    amount: item.amount,
    category: item.category,
    notes: item.notes || '',
    date: timestampFor(item.nextDate),
    recurringId: item.id,
  });
  const updated = await upsert(RECURRING_KEY, {
    ...item,
    lastAddedAt: new Date().toISOString(),
    nextDate: advanceDate(item.nextDate, item.frequency, item.interval, item.anchorDay),
  });
  return { transaction, item: updated };
};

export const skipRecurring = (item) =>
  upsert(RECURRING_KEY, {
    ...item,
    nextDate: advanceDate(item.nextDate, item.frequency, item.interval, item.anchorDay),
  });

// Adds every overdue occurrence of auto-add items. Returns what was added.
export const processAutoRecurring = async () => {
  const items = await getRecurring();
  const today = todayKey();
  const added = [];
  for (const original of items) {
    let item = original;
    let guard = 0;
    while (item.active && item.autoAdd && item.nextDate <= today && guard < 120) {
      const result = await postRecurring(item);
      added.push(result.transaction);
      item = result.item;
      guard += 1;
    }
  }
  return added;
};

// ---- Bills -------------------------------------------------------------------

export const getBills = () => readList(BILLS_KEY);

export const saveBill = (bill) =>
  upsert(BILLS_KEY, {
    active: true,
    repeat: 'monthly',
    remindDaysBefore: [3, 1, 0],
    remindTime: '09:00',
    alarm: false,
    history: [],
    anchorDay: dayFromKey(bill.dueDate).getDate(),
    ...bill,
  });

export const deleteBill = (id) => remove(BILLS_KEY, id);

// 'paid' | 'overdue' | 'today' | 'soon' | 'upcoming'
export const billStatus = (bill, today = new Date()) => {
  if (!bill.active) return 'paid';
  const days = daysUntil(bill.dueDate, today);
  if (days < 0) return 'overdue';
  if (days === 0) return 'today';
  if (days <= 3) return 'soon';
  return 'upcoming';
};

export const markBillPaid = async (bill, { addTransaction = true, amount } = {}) => {
  const paidAmount = amount ?? bill.amount;
  let transaction = null;
  if (addTransaction && paidAmount > 0) {
    transaction = await saveTransaction({
      type: 'expense',
      amount: paidAmount,
      category: bill.category || {
        id: 'bills',
        name: 'Bills & Utilities',
        icon: 'file-document-outline',
        color: '#FF4D7E',
        type: 'expense',
      },
      notes: bill.name,
      date: new Date().toISOString(),
      billId: bill.id,
    });
  }
  const history = [
    { dueDate: bill.dueDate, paidAt: new Date().toISOString(), amount: paidAmount, transactionId: transaction?.id || null },
    ...(bill.history || []),
  ].slice(0, 24);
  const updated =
    bill.repeat && bill.repeat !== 'none'
      ? { ...bill, history, dueDate: advanceDate(bill.dueDate, bill.repeat, 1, bill.anchorDay) }
      : { ...bill, history, active: false };
  await upsert(BILLS_KEY, updated);
  return { bill: updated, transaction };
};

// ---- Savings goals -------------------------------------------------------------

export const getGoals = () => readList(GOALS_KEY);

export const saveGoal = (goal) =>
  upsert(GOALS_KEY, {
    contributions: [],
    remind: false,
    remindDay: 1,
    remindTime: '10:00',
    ...goal,
  });

export const deleteGoal = (id) => remove(GOALS_KEY, id);

export const goalSaved = (goal) =>
  (goal.contributions || []).reduce((sum, c) => sum + (parseFloat(c.amount) || 0), 0);

// Amount still needed per month to hit the deadline (null without a deadline)
export const goalMonthlyNeed = (goal, now = new Date()) => {
  const remaining = Math.max(0, goal.target - goalSaved(goal));
  if (!goal.deadline || remaining === 0) return remaining === 0 ? 0 : null;
  const days = daysUntil(goal.deadline, now);
  const months = Math.max(1, Math.ceil(days / 30.44));
  return remaining / months;
};

// Positive amount adds money, negative withdraws. Returns { goal, justCompleted }.
export const addGoalContribution = async (goalId, amount, note = '') => {
  const goals = await getGoals();
  const goal = goals.find(g => g.id === goalId);
  if (!goal) throw new Error('Goal not found');
  const before = goalSaved(goal);
  const updated = {
    ...goal,
    contributions: [
      { id: newId(), amount, note, date: new Date().toISOString() },
      ...(goal.contributions || []),
    ],
  };
  const after = goalSaved(updated);
  const justCompleted = before < goal.target && after >= goal.target;
  if (justCompleted) updated.completedAt = new Date().toISOString();
  if (after < goal.target) delete updated.completedAt;
  await upsert(GOALS_KEY, updated);
  return { goal: updated, justCompleted };
};

// ---- Per-category budgets ---------------------------------------------------------

export const getCategoryBudgets = async () => {
  try {
    const data = await AsyncStorage.getItem(CATEGORY_BUDGETS_KEY);
    const map = data ? JSON.parse(data) : {};
    return map && typeof map === 'object' ? map : {};
  } catch (error) {
    return {};
  }
};

export const setCategoryBudget = async (categoryId, amount) => {
  const map = await getCategoryBudgets();
  if (!amount || amount <= 0) delete map[categoryId];
  else map[categoryId] = amount;
  await AsyncStorage.setItem(CATEGORY_BUDGETS_KEY, JSON.stringify(map));
  return map;
};

// Spending this month per category id
export const monthSpendByCategory = (transactions, month = new Date()) => {
  const spend = {};
  filterByMonth(transactions, month)
    .filter(t => t.type === 'expense')
    .forEach(t => {
      const id = t.category?.id;
      if (id) spend[id] = (spend[id] || 0) + txAmount(t);
    });
  return spend;
};

// ---- Quick re-add ------------------------------------------------------------------

// Shortcuts the user creates themselves (shown on the Add screen), max 5
export const MAX_QUICK_ADDS = 5;
export const getQuickAdds = () => readList(QUICK_ADDS_KEY);
export const deleteQuickAdd = (id) => remove(QUICK_ADDS_KEY, id);
export const saveQuickAdd = async (item) => {
  if (!item.id && (await getQuickAdds()).length >= MAX_QUICK_ADDS) {
    throw new Error(`You can keep up to ${MAX_QUICK_ADDS} quick re-adds. Delete one first.`);
  }
  return upsert(QUICK_ADDS_KEY, item);
};

// ---- Backup helpers -----------------------------------------------------------------

export const exportPlanData = async () => ({
  recurring: await getRecurring(),
  bills: await getBills(),
  goals: await getGoals(),
  categoryBudgets: await getCategoryBudgets(),
  quickAdds: await getQuickAdds(),
});

// Replaces all plan data with the backup's. Anything the backup doesn't have
// (e.g. files from older versions) ends up empty, not left over from before.
export const importPlanData = async (data) => {
  const replaceList = (key, incoming) =>
    writeList(key, Array.isArray(incoming) ? incoming.filter(Boolean) : []);
  await replaceList(RECURRING_KEY, data.recurring);
  await replaceList(BILLS_KEY, data.bills);
  await replaceList(GOALS_KEY, data.goals);
  await replaceList(QUICK_ADDS_KEY, Array.isArray(data.quickAdds) ? data.quickAdds.slice(0, MAX_QUICK_ADDS) : []);
  await AsyncStorage.setItem(
    CATEGORY_BUDGETS_KEY,
    JSON.stringify(data.categoryBudgets && typeof data.categoryBudgets === 'object' ? data.categoryBudgets : {})
  );
};

export const clearPlanData = async () => {
  await Promise.all([RECURRING_KEY, BILLS_KEY, GOALS_KEY, CATEGORY_BUDGETS_KEY, QUICK_ADDS_KEY].map(k => AsyncStorage.removeItem(k)));
};

export const formatDayKey = (key, pattern = 'EEE, d MMM yyyy') => format(dayFromKey(key), pattern);
