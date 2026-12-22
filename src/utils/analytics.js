import {
  format,
  parseISO,
  startOfMonth,
  endOfMonth,
  startOfDay,
  endOfDay,
  subMonths,
  addMonths,
  eachDayOfInterval,
  isSameMonth,
  getDaysInMonth,
} from 'date-fns';
import { ChartPalette } from '../constants/theme';

// All grouping is done in the device's local time zone. Dates are stored as ISO
// strings in UTC, so splitting the string on "T" would put late-night entries on
// the wrong day — always go through these helpers instead.
export const txDate = (t) => (typeof t.date === 'string' ? parseISO(t.date) : new Date(t.date));
export const txAmount = (t) => {
  const value = parseFloat(t.amount);
  return isNaN(value) ? 0 : Math.abs(value);
};

export const monthKey = (date) => format(date, 'yyyy-MM');
export const dayKey = (date) => format(date, 'yyyy-MM-dd');

export const monthFromKey = (key) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1);
};

export const dayFromKey = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const filterByRange = (transactions, start, end) =>
  transactions.filter(t => {
    const d = txDate(t);
    return d >= start && d <= end;
  });

export const filterByMonth = (transactions, monthDate) =>
  filterByRange(transactions, startOfMonth(monthDate), endOfMonth(monthDate));

export const totals = (transactions) => {
  let income = 0;
  let expense = 0;
  transactions.forEach(t => {
    if (t.type === 'income') income += txAmount(t);
    else if (t.type === 'expense') expense += txAmount(t);
  });
  return { income, expense, net: income - expense, count: transactions.length };
};

export const groupByCategory = (transactions, type) => {
  const map = {};
  transactions
    .filter(t => t.type === type)
    .forEach(t => {
      const cat = t.category || {};
      const id = cat.id || cat.name || 'unknown';
      if (!map[id]) {
        map[id] = {
          id,
          name: cat.name || 'Uncategorised',
          icon: cat.icon || 'shape-outline',
          color: cat.color,
          amount: 0,
          count: 0,
        };
      }
      map[id].amount += txAmount(t);
      map[id].count += 1;
    });

  const list = Object.values(map).sort((a, b) => b.amount - a.amount);
  const total = list.reduce((sum, c) => sum + c.amount, 0);
  return list.map((c, i) => ({
    ...c,
    color: c.color || ChartPalette[i % ChartPalette.length],
    percent: total > 0 ? (c.amount / total) * 100 : 0,
  }));
};

// Income / expense per month for the `count` months ending at `endDate`
export const monthlySeries = (transactions, count = 6, endDate = new Date()) => {
  const end = startOfMonth(endDate);
  const buckets = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = subMonths(end, i);
    buckets.push({
      key: monthKey(date),
      date,
      label: format(date, 'MMM'),
      income: 0,
      expense: 0,
    });
  }
  const index = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
  transactions.forEach(t => {
    const i = index[monthKey(txDate(t))];
    if (i === undefined) return;
    if (t.type === 'income') buckets[i].income += txAmount(t);
    else if (t.type === 'expense') buckets[i].expense += txAmount(t);
  });
  return buckets.map(b => ({ ...b, net: b.income - b.expense }));
};

export const dailySeries = (transactions, start, end) => {
  const days = eachDayOfInterval({ start: startOfDay(start), end: startOfDay(end) });
  const buckets = days.map(date => ({ key: dayKey(date), date, income: 0, expense: 0 }));
  const index = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
  transactions.forEach(t => {
    const i = index[dayKey(txDate(t))];
    if (i === undefined) return;
    if (t.type === 'income') buckets[i].income += txAmount(t);
    else if (t.type === 'expense') buckets[i].expense += txAmount(t);
  });
  return buckets;
};

// Month keys that have at least one transaction (plus the current month), newest first
export const availableMonths = (transactions, includeCurrent = true) => {
  const keys = new Set(transactions.map(t => monthKey(txDate(t))));
  if (includeCurrent) keys.add(monthKey(new Date()));
  return Array.from(keys).sort((a, b) => (a < b ? 1 : -1));
};

// Amount spent/earned in a single category per month
export const categoryMonthlySeries = (transactions, categoryId, count = 12, endDate = new Date()) => {
  const relevant = transactions.filter(t => (t.category?.id || t.category?.name) === categoryId);
  const end = startOfMonth(endDate);
  const buckets = [];
  for (let i = count - 1; i >= 0; i--) {
    const date = subMonths(end, i);
    buckets.push({ key: monthKey(date), date, label: format(date, 'MMM'), amount: 0, count: 0 });
  }
  const index = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
  relevant.forEach(t => {
    const i = index[monthKey(txDate(t))];
    if (i === undefined) return;
    buckets[i].amount += txAmount(t);
    buckets[i].count += 1;
  });
  return buckets;
};

export const sortByDateDesc = (transactions) =>
  [...transactions].sort((a, b) => txDate(b) - txDate(a));

// Quick facts used on the month screens
export const monthInsights = (transactions, monthDate, now = new Date()) => {
  const monthTx = filterByMonth(transactions, monthDate);
  const { income, expense, net } = totals(monthTx);
  const isCurrent = isSameMonth(monthDate, now);
  const daysInMonth = getDaysInMonth(monthDate);
  const daysElapsed = isCurrent ? now.getDate() : daysInMonth;
  const dailyAverage = daysElapsed > 0 ? expense / daysElapsed : 0;
  const projected = isCurrent ? dailyAverage * daysInMonth : expense;
  const savingsRate = income > 0 ? (net / income) * 100 : null;

  const days = dailySeries(monthTx, startOfMonth(monthDate), endOfMonth(monthDate));
  const peakDay = days.reduce((best, d) => (d.expense > (best?.expense || 0) ? d : best), null);

  const expenses = monthTx.filter(t => t.type === 'expense');
  const largest = expenses.reduce((best, t) => (txAmount(t) > (best ? txAmount(best) : 0) ? t : best), null);

  const prev = totals(filterByMonth(transactions, subMonths(monthDate, 1)));
  const expenseChange = prev.expense > 0 ? ((expense - prev.expense) / prev.expense) * 100 : null;

  return {
    income,
    expense,
    net,
    count: monthTx.length,
    isCurrent,
    daysInMonth,
    daysElapsed,
    dailyAverage,
    projected,
    savingsRate,
    peakDay,
    largest,
    previous: prev,
    expenseChange,
  };
};

export { startOfMonth, endOfMonth, endOfDay, startOfDay, subMonths, addMonths, isSameMonth };
