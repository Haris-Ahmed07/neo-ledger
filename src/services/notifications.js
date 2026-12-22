import { Platform, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import { getBills, getRecurring, getGoals, goalSaved } from '../storage/planService';
import { formatAmount } from '../constants/currencies';
import { getCurrency } from '../storage/storageService';
import { dayFromKey } from '../utils/analytics';

// Android channels can't be changed after creation, so the ids carry a version
export const CHANNELS = {
  reminders: 'neoledger-reminders-v1',
  alarms: 'neoledger-alarms-v1',
  alerts: 'neoledger-alerts-v1',
};

let configured = false;

// Show notifications as banners even while the app is open
export const configureNotifications = async () => {
  if (configured) return;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNELS.reminders, {
      name: 'Reminders',
      description: 'Bill, recurring and savings reminders',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 200, 250],
      lightColor: '#00E5FF',
      sound: 'default',
    });
    await Notifications.setNotificationChannelAsync(CHANNELS.alarms, {
      name: 'Bill alarms',
      description: 'Loud alarm-style alerts for bills marked as alarms',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 900, 400, 900, 400, 900, 400, 900],
      lightColor: '#FF4D7E',
      sound: 'default',
      bypassDnd: true,
      enableVibrate: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      audioAttributes: {
        usage: Notifications.AndroidAudioUsage.ALARM,
        contentType: Notifications.AndroidAudioContentType.SONIFICATION,
      },
    });
    await Notifications.setNotificationChannelAsync(CHANNELS.alerts, {
      name: 'Budget & goal alerts',
      description: 'Instant alerts when budgets are crossed or goals are reached',
      importance: Notifications.AndroidImportance.HIGH,
      lightColor: '#FFB547',
      sound: 'default',
    });
  }
};

export const getPermissionStatus = async () => {
  const { status } = await Notifications.getPermissionsAsync();
  return status;
};

// Asks once; returns true if notifications are allowed
export const ensurePermission = async () => {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  const next = await Notifications.requestPermissionsAsync();
  return next.granted;
};

export const openSystemSettings = () => Linking.openSettings();

// Fires immediately (budget crossed, goal reached, auto-added recurring...)
export const notifyNow = async (title, body, data = {}) => {
  try {
    const status = await getPermissionStatus();
    if (status !== 'granted') return;
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data, sound: 'default' },
      trigger: Platform.OS === 'android' ? { channelId: CHANNELS.alerts } : null,
    });
  } catch (error) {
    console.warn('notifyNow failed:', error);
  }
};

const atTime = (key, time = '09:00', daysOffset = 0) => {
  const [h, m] = time.split(':').map(Number);
  const d = dayFromKey(key);
  d.setDate(d.getDate() + daysOffset);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};

const scheduleAt = (date, content, channelId) =>
  Notifications.scheduleNotificationAsync({
    content: { sound: 'default', ...content },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId },
  });

// Rebuilds every scheduled reminder from current data. Cheap enough to call
// after any change and whenever the app comes to the foreground.
export const rescheduleAll = async () => {
  try {
    const status = await getPermissionStatus();
    if (status !== 'granted') return 0;

    await Notifications.cancelAllScheduledNotificationsAsync();
    const [bills, recurring, goals, currency] = await Promise.all([
      getBills(),
      getRecurring(),
      getGoals(),
      getCurrency(),
    ]);
    const money = (v) => formatAmount(v, currency);
    const now = Date.now();
    let count = 0;

    for (const bill of bills.filter(b => b.active)) {
      const offsets = Array.from(new Set(bill.remindDaysBefore || [0]));
      for (const before of offsets) {
        const when = atTime(bill.dueDate, bill.remindTime, -before);
        if (when.getTime() <= now) continue;
        const loud = bill.alarm && before === 0;
        await scheduleAt(
          when,
          {
            title: loud ? `⏰ ${bill.name} is due today` : `${bill.name} due ${before === 1 ? 'tomorrow' : before === 0 ? 'today' : `in ${before} days`}`,
            body: `${money(bill.amount)} · tap to mark it paid`,
            data: { screen: 'Bills', billId: bill.id },
            priority: loud ? Notifications.AndroidNotificationPriority.MAX : Notifications.AndroidNotificationPriority.HIGH,
            sticky: loud,
          },
          loud ? CHANNELS.alarms : CHANNELS.reminders
        );
        count += 1;
      }
      // One nudge the day after if it's still unpaid
      const overdue = atTime(bill.dueDate, bill.remindTime, 1);
      if (overdue.getTime() > now) {
        await scheduleAt(
          overdue,
          {
            title: `${bill.name} is overdue`,
            body: `${money(bill.amount)} was due yesterday`,
            data: { screen: 'Bills', billId: bill.id },
          },
          bill.alarm ? CHANNELS.alarms : CHANNELS.reminders
        );
        count += 1;
      }
    }

    for (const item of recurring.filter(r => r.active && r.remind)) {
      const when = atTime(item.nextDate, item.remindTime || '09:00');
      if (when.getTime() <= now) continue;
      await scheduleAt(
        when,
        {
          title: item.autoAdd ? `Recurring ${item.type} added` : `Recurring ${item.type} due`,
          body: `${item.category?.name || 'Transaction'} · ${money(item.amount)}${item.autoAdd ? '' : ' · tap to add it'}`,
          data: { screen: 'Recurring' },
        },
        CHANNELS.reminders
      );
      count += 1;
    }

    for (const goal of goals.filter(g => g.remind && goalSaved(g) < g.target)) {
      const [h, m] = (goal.remindTime || '10:00').split(':').map(Number);
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Savings goal: ${goal.name}`,
          body: `${money(goal.target - goalSaved(goal))} to go. Add this month's savings?`,
          data: { screen: 'Goals', goalId: goal.id },
          sound: 'default',
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.MONTHLY,
          day: Math.min(28, Math.max(1, goal.remindDay || 1)),
          hour: h || 10,
          minute: m || 0,
          channelId: CHANNELS.reminders,
        },
      });
      count += 1;
    }

    return count;
  } catch (error) {
    console.warn('rescheduleAll failed:', error);
    return 0;
  }
};

export const sendTestNotification = async (alarm = false) => {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: alarm ? '⏰ NeoLedger alarm test' : 'NeoLedger test',
      body: alarm ? 'This is how a bill alarm will sound.' : 'Notifications are working.',
      sound: 'default',
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 3,
      channelId: alarm ? CHANNELS.alarms : CHANNELS.reminders,
    },
  });
};

export const addResponseListener = (handler) =>
  Notifications.addNotificationResponseReceivedListener(response => {
    handler(response.notification.request.content.data || {});
  });

export const getLastResponse = () => Notifications.getLastNotificationResponseAsync();
