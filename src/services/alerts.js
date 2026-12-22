import { getTransactions, getBudget, getCurrency } from '../storage/storageService';
import { getCategoryBudgets, monthSpendByCategory } from '../storage/planService';
import { filterByMonth, totals, txDate, txAmount } from '../utils/analytics';
import { formatAmount } from '../constants/currencies';
import { notifyNow } from './notifications';

const THRESHOLDS = [1, 0.8];

const crossed = (before, after, limit) =>
  THRESHOLDS.find(t => before < limit * t && after >= limit * t);

// Call after saving expense transactions. Sends an instant notification when one
// of them pushes a category budget or the overall monthly budget past 80% / 100%.
// Returns the alert messages so the caller can also show them in-app.
export const checkBudgetAlerts = async (newTransactions) => {
  const list = (Array.isArray(newTransactions) ? newTransactions : [newTransactions]).filter(
    t => t && t.type === 'expense'
  );
  if (list.length === 0) return [];

  const [transactions, categoryBudgets, monthlyBudget, currency] = await Promise.all([
    getTransactions(),
    getCategoryBudgets(),
    getBudget(),
    getCurrency(),
  ]);
  const money = (v) => formatAmount(v, currency);
  const messages = [];
  const now = new Date();
  const thisMonth = list.filter(t => {
    const d = txDate(t);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  });
  if (thisMonth.length === 0) return [];

  const ids = new Set(thisMonth.map(t => t.id));
  const before = transactions.filter(t => !ids.has(t.id));
  const spendBefore = monthSpendByCategory(before, now);
  const spendAfter = monthSpendByCategory(transactions, now);

  const categories = {};
  thisMonth.forEach(t => {
    if (t.category?.id) categories[t.category.id] = t.category;
  });
  Object.values(categories).forEach(cat => {
    const limit = categoryBudgets[cat.id];
    if (!limit) return;
    const b = spendBefore[cat.id] || 0;
    const a = spendAfter[cat.id] || 0;
    const t = crossed(b, a, limit);
    if (t) {
      messages.push({
        title: t >= 1 ? `${cat.name} budget exceeded` : `${cat.name} budget at 80%`,
        body: `${money(a)} of ${money(limit)} spent this month`,
      });
    }
  });

  if (monthlyBudget > 0) {
    const b = totals(filterByMonth(before, now)).expense;
    const a = b + thisMonth.reduce((sum, t) => sum + txAmount(t), 0);
    const t = crossed(b, a, monthlyBudget);
    if (t) {
      messages.push({
        title: t >= 1 ? 'Monthly budget exceeded' : 'Monthly budget at 80%',
        body: `${money(a)} of ${money(monthlyBudget)} spent this month`,
      });
    }
  }

  for (const m of messages) {
    await notifyNow(m.title, m.body, { screen: 'Budgets' });
  }
  return messages;
};
