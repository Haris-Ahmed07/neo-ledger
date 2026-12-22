import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Share,
  ActivityIndicator,
  Modal,
  TouchableWithoutFeedback,
  TextInput,
  Platform,
  Image,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { format } from 'date-fns';
import Card from '../components/Card';
import Button from '../components/Button';
import { GlowBackground, SectionHeader, SegmentedControl } from '../components/ui';
import { ToggleRow, OptionChips } from '../components/forms';
import { Radius, Typography, Spacing, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import {
  getTransactions,
  clearAllData,
  resetCategories,
  setCurrency,
} from '../storage/storageService';
import {
  shareBackupFile,
  saveBackupToFolder,
  pickBackupFile,
  restoreBackup,
  shareCsv,
  getAutoBackupSettings,
  setAutoBackupSettings,
  chooseAutoBackupFolder,
  runAutoBackup,
  listAutoBackups,
  readAutoBackup,
  AUTO_FREQUENCIES,
} from '../storage/backupService';
import {
  getPermissionStatus,
  ensurePermission,
  openSystemSettings,
  sendTestNotification,
  rescheduleAll,
} from '../services/notifications';
import { CURRENCIES, formatAmount } from '../constants/currencies';
import { APP_NAME, APP_TAGLINE, APP_VERSION, DEVELOPER_NAME } from '../constants/app';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useCurrency } from '../context/CurrencyContext';
import { txDate, txAmount, monthKey, dayKey } from '../utils/analytics';

const SettingsScreen = () => {
  const { Colors, Gradients, mode, setMode } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency, updateCurrency, monthlyBudget, updateBudget, reloadSettings } = useCurrency();
  const [notifStatus, setNotifStatus] = useState('undetermined');
  const [auto, setAuto] = useState(null);
  const [autoList, setAutoList] = useState(null);

  useFocusEffect(
    useCallback(() => {
      getPermissionStatus().then(setNotifStatus).catch(() => {});
      getAutoBackupSettings().then(setAuto);
    }, [])
  );

  const allowNotifications = async () => {
    const granted = await ensurePermission();
    setNotifStatus(granted ? 'granted' : 'denied');
    if (granted) await rescheduleAll();
    else openSystemSettings();
  };

  const updateAuto = async (patch) => {
    setAuto(await setAutoBackupSettings(patch));
  };

  const backupNow = async () => {
    setBusy('auto');
    try {
      const next = await runAutoBackup({ force: true });
      setAuto(next);
      Alert.alert('Backup saved', next?.lastError || 'A fresh backup was saved on this device' + (next?.folderUri ? ' and in your chosen folder.' : '.'));
    } catch (error) {
      Alert.alert('Backup failed', error.message || 'Could not save the backup.');
    } finally {
      setBusy(null);
    }
  };

  const restoreAuto = (item) =>
    Alert.alert('Restore this backup?', `${item.name}\n\nYour current data will be replaced.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Restore',
        style: 'destructive',
        onPress: async () => {
          setAutoList(null);
          try {
            const json = await readAutoBackup(item.uri);
            const result = await restoreBackup(json);
            await reloadSettings();
            await rescheduleAll();
            Alert.alert('Restored', `${result.transactions} transactions restored.`);
          } catch (error) {
            Alert.alert('Restore failed', error.message || 'Could not read that backup.');
          }
        },
      },
    ]);
  const [busy, setBusy] = useState(null); // 'export' | 'import' | 'clear' | 'report'
  const [showExportOptions, setShowExportOptions] = useState(false);
  const [showCurrencyModal, setShowCurrencyModal] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [budgetInput, setBudgetInput] = useState('');
  const [currencySearch, setCurrencySearch] = useState('');

  const handleCurrencySelect = async (currencyCode) => {
    await setCurrency(currencyCode);
    updateCurrency(currencyCode);
    setShowCurrencyModal(false);
    setCurrencySearch('');
  };

  const handleManageCategories = () => {
    navigation.navigate('CategoryManagement');
  };

  const openBudget = () => {
    setBudgetInput(monthlyBudget > 0 ? String(monthlyBudget) : '');
    setShowBudgetModal(true);
  };

  const saveBudget = async () => {
    const value = parseFloat(budgetInput);
    await updateBudget(isNaN(value) || value < 0 ? 0 : value);
    setShowBudgetModal(false);
  };

  // ---- Backup -------------------------------------------------------------

  const runExport = async (action) => {
    setShowExportOptions(false);
    setBusy('export');
    try {
      const saved = await action();
      if (saved === true && Platform.OS === 'android' && action === saveBackupToFolder) {
        Alert.alert('Backup saved', 'Your NeoLedger backup was saved to the selected folder.');
      }
    } catch (error) {
      console.error('Error exporting JSON:', error);
      Alert.alert('Export Failed', error.message || 'There was an error exporting your data.');
    } finally {
      setBusy(null);
    }
  };

  const handleImport = async () => {
    setBusy('import');
    let picked;
    try {
      picked = await pickBackupFile();
    } catch (error) {
      console.error('Error reading backup:', error);
      Alert.alert('Import Failed', error.message || 'Could not read that file.');
      setBusy(null);
      return;
    }
    setBusy(null);
    if (!picked) return;

    const { summary, json, fileName } = picked;
    const details =
      `${fileName}\n\n` +
      `${summary.transactions.length} transactions · ${summary.categories.length} categories` +
      (summary.exportedAt ? `\nExported ${format(new Date(summary.exportedAt), 'MMM d, yyyy h:mm a')}` : '') +
      (summary.skipped ? `\n${summary.skipped} invalid entries will be skipped.` : '') +
      '\n\nAll current transactions, categories, budgets, recurring items, bills and goals will be removed and replaced with this backup.';

    const run = async () => {
      setBusy('import');
      try {
        const result = await restoreBackup(json);
        await reloadSettings();
        await rescheduleAll();
        Alert.alert(
          'Import complete',
          `You now have ${result.transactions} transactions and ${result.categories} categories.` +
            '\n\nYour previous data was saved under Automatic backups in case you need it back.'
        );
      } catch (error) {
        Alert.alert('Import Failed', error.message || 'There was an error importing your data.');
      } finally {
        setBusy(null);
      }
    };

    Alert.alert('Replace all data?', details, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Replace', style: 'destructive', onPress: run },
    ]);
  };

  const handleClearData = () => {
    Alert.alert(
      'Clear All Data',
      'Are you sure you want to clear all your data? This action cannot be undone! Consider exporting a backup first.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Data',
          style: 'destructive',
          onPress: async () => {
            setBusy('clear');

            try {
              await clearAllData();
              // Reset to default categories
              await resetCategories();
              await reloadSettings();
              await rescheduleAll();
              Alert.alert('Success', 'All data has been cleared');
              navigation.navigate('DashboardTab', { screen: 'Dashboard' });
            } catch (error) {
              console.error('Error clearing data:', error);
              Alert.alert('Error', 'Failed to clear data');
            } finally {
              setBusy(null);
            }
          }
        },
      ]
    );
  };

  // ---- Text reports -------------------------------------------------------

  const money = (value) => formatAmount(value, selectedCurrency);

  const shareMonthlyReport = async () => {
    setShowExportOptions(false);
    setBusy('report');
    try {
      const transactions = await getTransactions();

      let report = `${APP_NAME} Monthly Summary Report\n`;
      report += 'Generated on: ' + format(new Date(), 'MMM d, yyyy') + '\n\n';

      // Group transactions by month
      const monthlyData = {};
      transactions.forEach(transaction => {
        const key = monthKey(txDate(transaction));

        if (!monthlyData[key]) {
          monthlyData[key] = {
            label: format(txDate(transaction), 'MMMM yyyy'),
            income: 0,
            expenses: 0,
            categories: {}
          };
        }

        const amount = txAmount(transaction);
        if (transaction.type === 'income') {
          monthlyData[key].income += amount;
        } else {
          monthlyData[key].expenses += amount;
        }

        // Track category totals
        const categoryKey = transaction.category?.name || 'Uncategorised';
        if (!monthlyData[key].categories[categoryKey]) {
          monthlyData[key].categories[categoryKey] = {
            amount: 0,
            type: transaction.type
          };
        }
        monthlyData[key].categories[categoryKey].amount += amount;
      });

      // Generate report content, newest month first
      Object.keys(monthlyData)
        .sort((a, b) => (a < b ? 1 : -1))
        .forEach(key => {
          const data = monthlyData[key];
          report += `\n=== ${data.label} ===\n`;
          report += `Total Income: ${money(data.income)}\n`;
          report += `Total Expenses: ${money(data.expenses)}\n`;
          const balance = data.income - data.expenses;
          report += `Net: ${balance >= 0 ? '+' : '-'}${money(Math.abs(balance))}\n\n`;

          // Category breakdown
          report += 'Category Breakdown:\n';
          Object.entries(data.categories)
            .sort((a, b) => b[1].amount - a[1].amount)
            .forEach(([category, info]) => {
              report += `${category}: ${money(info.amount)} (${info.type})\n`;
            });
          report += '\n';
        });

      report += `\n--- Generated by ${APP_NAME} ---\n`;

      await Share.share({
        message: report,
        title: `${APP_NAME} Monthly Summary`,
      });
    } catch (error) {
      console.error('Error exporting report:', error);
      Alert.alert('Export Failed', 'There was an error generating the report.');
    } finally {
      setBusy(null);
    }
  };

  const shareTransactionList = async () => {
    setShowExportOptions(false);
    setBusy('report');
    try {
      const transactions = await getTransactions();

      let history = `${APP_NAME} Detailed Transaction List\n`;
      history += 'Generated on: ' + format(new Date(), 'MMM d, yyyy') + '\n\n';

      // Group by local date
      const groupedTransactions = {};
      transactions.forEach(t => {
        const key = dayKey(txDate(t));
        if (!groupedTransactions[key]) {
          groupedTransactions[key] = [];
        }
        groupedTransactions[key].push(t);
      });

      // Sort dates in reverse chronological order
      Object.keys(groupedTransactions)
        .sort((a, b) => (a < b ? 1 : -1))
        .forEach(key => {
          const items = groupedTransactions[key];
          history += `Date: ${format(txDate(items[0]), 'EEE, MMM d, yyyy')}\n`;
          history += '----------------------------------------\n';

          items
            .sort((a, b) => {
              // Sort by type (income first) then by amount
              if (a.type !== b.type) return a.type === 'income' ? -1 : 1;
              return txAmount(b) - txAmount(a);
            })
            .forEach(t => {
              history += `${t.type === 'income' ? 'Income' : 'Expense'}: ${money(txAmount(t))}\n`;
              history += `Category: ${t.category?.name || 'Uncategorised'}\n`;
              if (t.notes) history += `Note: ${t.notes}\n`;
              history += '----------------------------------------\n';
            });

          history += '\n';
        });

      history += `\n--- Generated by ${APP_NAME} ---\n`;

      await Share.share({
        message: history,
        title: `${APP_NAME} Transactions`,
      });
    } catch (error) {
      console.error('Error exporting history:', error);
      Alert.alert('Export Failed', 'There was an error generating the transaction list.');
    } finally {
      setBusy(null);
    }
  };

  const renderSettingItem = ({ icon, title, subtitle, onPress, rightElement, color = Colors.primary, last }) => (
    <TouchableOpacity
      key={title}
      style={[styles.settingItem, last && styles.lastItem]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
    >
      <View style={[styles.settingIconContainer, { backgroundColor: withAlpha(color, 0.12), borderColor: withAlpha(color, 0.3) }]}>
        <MaterialCommunityIcons
          name={icon}
          size={20}
          color={color}
        />
      </View>
      <View style={styles.settingContent}>
        <Text style={styles.settingTitle}>{title}</Text>
        {subtitle ? <Text style={styles.settingSubtitle}>{subtitle}</Text> : null}
      </View>
      {rightElement ? (
        rightElement
      ) : (
        onPress && (
          <MaterialCommunityIcons
            name="chevron-right"
            size={22}
            color={Colors.textMuted}
          />
        )
      )}
    </TouchableOpacity>
  );

  const spinner = (key, color = Colors.primary) =>
    busy === key ? <ActivityIndicator size="small" color={color} /> : null;

  const renderExportOptions = () => {
    const options = [
      {
        title: 'Share backup file (.json)',
        subtitle: 'Send to Drive, email, WhatsApp or Files',
        icon: 'code-json',
        onPress: () => runExport(shareBackupFile),
      },
      ...(Platform.OS === 'android'
        ? [{
            title: 'Save backup to a folder',
            subtitle: 'Pick a folder such as Downloads',
            icon: 'folder-download-outline',
            onPress: () => runExport(saveBackupToFolder),
          }]
        : []),
      {
        title: 'Spreadsheet (.csv)',
        subtitle: 'Open in Excel or Google Sheets',
        icon: 'file-excel-outline',
        onPress: () => runExport(shareCsv),
      },
      {
        title: 'Monthly Summary Report',
        subtitle: 'Plain-text summary per month',
        icon: 'file-document-outline',
        onPress: shareMonthlyReport,
      },
      {
        title: 'Detailed Transaction List',
        subtitle: 'Plain-text list grouped by day',
        icon: 'format-list-text',
        onPress: shareTransactionList,
      }
    ];

    return (
      <Modal
        visible={showExportOptions}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowExportOptions(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowExportOptions(false)}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Export Data</Text>
                  <TouchableOpacity
                    onPress={() => setShowExportOptions(false)}
                    style={styles.closeButton}
                  >
                    <MaterialCommunityIcons name="close" size={22} color={Colors.text} />
                  </TouchableOpacity>
                </View>

                {options.map((option, index) => (
                  <TouchableOpacity
                    key={option.title}
                    style={[styles.exportOption, index === options.length - 1 && styles.lastItem]}
                    onPress={option.onPress}
                  >
                    <View style={styles.exportIcon}>
                      <MaterialCommunityIcons name={option.icon} size={22} color={Colors.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.exportOptionText}>{option.title}</Text>
                      <Text style={styles.settingSubtitle}>{option.subtitle}</Text>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    );
  };

  const currencyList = Object.values(CURRENCIES).filter(c => {
    const q = currencySearch.trim().toLowerCase();
    return !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q);
  });

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: Spacing.xxl }}>
        {/* Brand card */}
        <LinearGradient
          colors={Gradients.hero}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.brandCard}
        >
          <View style={styles.brandLogo}>
            <Image source={require('../../assets/logo-mark.png')} style={styles.brandLogoImage} />
          </View>
          <View style={{ flex: 1, marginLeft: Spacing.m }}>
            <Text style={styles.brandName}>{APP_NAME}</Text>
            <Text style={styles.brandTagline}>{APP_TAGLINE}</Text>
            <Text style={styles.brandMeta}>v{APP_VERSION} · by {DEVELOPER_NAME}</Text>
          </View>
        </LinearGradient>

        {/* Preferences */}
        <SectionHeader title="Preferences" />
        <Card style={styles.section}>
          {renderSettingItem({
            icon: 'currency-usd',
            title: 'Currency',
            subtitle: `${CURRENCIES[selectedCurrency]?.name} (${CURRENCIES[selectedCurrency]?.symbol})`,
            onPress: () => setShowCurrencyModal(true),
          })}
          {renderSettingItem({
            icon: 'target',
            title: 'Monthly Budget',
            subtitle: monthlyBudget > 0
              ? `${formatAmount(monthlyBudget, selectedCurrency)} spending limit per month`
              : 'Set a spending limit to track progress',
            onPress: openBudget,
            color: Colors.warning,
          })}
          {renderSettingItem({
            icon: 'shape',
            title: 'Manage Categories',
            subtitle: 'Add, edit or delete expense and income categories',
            onPress: handleManageCategories,
            color: Colors.secondary,
            last: true,
          })}
        </Card>

        {/* Appearance */}
        <SectionHeader title="Appearance" />
        <Card style={styles.section}>
          <View style={{ paddingVertical: 12 }}>
            <SegmentedControl
              value={mode}
              onChange={setMode}
              options={[
                { value: 'dark', label: 'Dark', icon: 'weather-night' },
                { value: 'light', label: 'Light', icon: 'white-balance-sunny' },
                { value: 'system', label: 'System', icon: 'cellphone' },
              ]}
            />
          </View>
        </Card>

        {/* Notifications */}
        <SectionHeader title="Notifications & alarms" />
        <Card style={styles.section}>
          {renderSettingItem({
            icon: notifStatus === 'granted' ? 'bell-check-outline' : 'bell-off-outline',
            title: notifStatus === 'granted' ? 'Notifications allowed' : 'Notifications are off',
            subtitle: notifStatus === 'granted'
              ? 'Bill reminders, alarms, budget and goal alerts are active'
              : 'Tap to allow. Needed for reminders and alarms',
            onPress: notifStatus === 'granted' ? undefined : allowNotifications,
            color: notifStatus === 'granted' ? Colors.income : Colors.warning,
          })}
          {Platform.OS === 'android'
            ? renderSettingItem({
                icon: 'alarm-check',
                title: 'Exact alarms & battery',
                subtitle: 'For on-time alarms, allow "Alarms & reminders" and set battery to Unrestricted for NeoLedger',
                onPress: openSystemSettings,
                color: Colors.secondary,
              })
            : null}
          {renderSettingItem({
            icon: 'bell-ring-outline',
            title: 'Send a test notification',
            subtitle: 'Arrives in 3 seconds',
            onPress: async () => (await ensurePermission()) && sendTestNotification(false),
          })}
          {renderSettingItem({
            icon: 'alarm',
            title: 'Test alarm sound',
            subtitle: 'Loud alarm-style alert used for bills',
            onPress: async () => (await ensurePermission()) && sendTestNotification(true),
            color: Colors.expense,
            last: true,
          })}
        </Card>

        {/* Automatic backups */}
        <SectionHeader title="Automatic backups" />
        {auto ? (
          <Card style={styles.section}>
            <ToggleRow
              icon="backup-restore"
              title="Back up automatically"
              subtitle={
                auto.lastBackupAt
                  ? `Last backup ${format(new Date(auto.lastBackupAt), 'd MMM yyyy, h:mm a')}`
                  : 'Saves a copy when you open or leave the app'
              }
              value={auto.enabled}
              onChange={(v) => updateAuto({ enabled: v })}
              color={Colors.income}
            />
            {auto.enabled ? (
              <View style={{ paddingVertical: 12 }}>
                <OptionChips
                  options={AUTO_FREQUENCIES.map(f => ({ value: f.value, label: f.label }))}
                  value={auto.frequency}
                  onChange={(v) => updateAuto({ frequency: v })}
                />
              </View>
            ) : null}
            {auto.lastError ? <Text style={styles.autoError}>{auto.lastError}</Text> : null}
            {Platform.OS === 'android'
              ? renderSettingItem({
                  icon: 'folder-sync-outline',
                  title: auto.folderUri ? 'Backup folder chosen' : 'Also save to a folder',
                  subtitle: auto.folderUri
                    ? decodeURIComponent(auto.folderUri.split('%3A').pop() || '').replace(/%2F/g, '/') || 'Tap to change'
                    : 'e.g. Download or a Google Drive synced folder',
                  onPress: async () => {
                    const uri = await chooseAutoBackupFolder();
                    if (uri) setAuto(await getAutoBackupSettings());
                  },
                  color: Colors.primary,
                })
              : null}
            {renderSettingItem({
              icon: 'content-save-outline',
              title: 'Back up now',
              subtitle: 'Keeps the 10 most recent copies on this device',
              rightElement: spinner('auto'),
              onPress: backupNow,
              color: Colors.income,
            })}
            {renderSettingItem({
              icon: 'history',
              title: 'Restore an automatic backup',
              subtitle: 'Pick one of the saved copies',
              onPress: async () => setAutoList(await listAutoBackups()),
              color: Colors.warning,
              last: true,
            })}
          </Card>
        ) : null}

        {/* Data Management Section */}
        <SectionHeader title="Backup & data" />
        <Card style={styles.section}>
          {renderSettingItem({
            icon: 'database-export',
            title: 'Export Data',
            subtitle: 'Backup file (.json) or text reports',
            rightElement: busy === 'export' || busy === 'report' ? spinner(busy) : null,
            onPress: () => setShowExportOptions(true),
            color: Colors.income,
          })}
          {renderSettingItem({
            icon: 'database-import',
            title: 'Import Backup',
            subtitle: 'Restore from a NeoLedger .json file',
            rightElement: spinner('import'),
            onPress: handleImport,
            color: Colors.primary,
          })}
          {renderSettingItem({
            icon: 'delete-forever',
            title: 'Clear All Data',
            subtitle: 'Delete all transactions and reset the app',
            rightElement: spinner('clear', Colors.expense),
            onPress: handleClearData,
            color: Colors.expense,
            last: true,
          })}
        </Card>

        {/* About Section */}
        <SectionHeader title="About" />
        <Card style={styles.section}>
          {renderSettingItem({
            icon: 'information',
            title: 'App Version',
            subtitle: APP_VERSION,
          })}
          {renderSettingItem({
            icon: 'account-circle-outline',
            title: 'Developer',
            subtitle: DEVELOPER_NAME,
            color: Colors.accent,
          })}
          {renderSettingItem({
            icon: 'shield-lock-outline',
            title: 'Privacy',
            subtitle: 'Your data never leaves your device',
            onPress: () =>
              Alert.alert(
                'Privacy',
                `${APP_NAME} stores everything locally on this device. Nothing is uploaded anywhere. ` +
                  'Data only leaves the device when you export a backup yourself.'
              ),
            color: Colors.income,
          })}
          {renderSettingItem({
            icon: 'help-circle',
            title: 'Help & Support',
            onPress: () =>
              Alert.alert(
                'Quick tips',
                '• Tap + to add income or expenses.\n' +
                  '• Insights → Monthly Explorer shows every month and a category heat grid.\n' +
                  '• Tap any category to see its month-by-month trend.\n' +
                  '• Use Export → backup file to move your data to another phone, then Import it there.'
              ),
            last: true,
          })}
        </Card>

        {renderExportOptions()}

        {/* Auto backup list */}
        <Modal visible={!!autoList} transparent animationType="fade" onRequestClose={() => setAutoList(null)}>
          <TouchableWithoutFeedback onPress={() => setAutoList(null)}>
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.modalContent}>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Automatic backups</Text>
                    <TouchableOpacity onPress={() => setAutoList(null)} style={styles.closeButton}>
                      <MaterialCommunityIcons name="close" size={22} color={Colors.text} />
                    </TouchableOpacity>
                  </View>
                  {autoList && autoList.length === 0 ? (
                    <Text style={styles.settingSubtitle}>No automatic backups yet. Tap "Back up now" to create one.</Text>
                  ) : null}
                  <ScrollView style={{ maxHeight: 380 }}>
                    {(autoList || []).map((item, i) => (
                      <TouchableOpacity key={item.uri} style={[styles.exportOption, i === autoList.length - 1 && styles.lastItem]} onPress={() => restoreAuto(item)}>
                        <View style={styles.exportIcon}>
                          <MaterialCommunityIcons name="file-clock-outline" size={20} color={Colors.primary} />
                        </View>
                        <Text style={[styles.exportOptionText, { flex: 1 }]} numberOfLines={1}>
                          {item.name.replace('neoledger-auto-', '').replace('.json', '')}
                        </Text>
                        <MaterialCommunityIcons name="restore" size={20} color={Colors.textMuted} />
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {/* Currency Selection Modal */}
        <Modal
          visible={showCurrencyModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowCurrencyModal(false)}
        >
          <TouchableWithoutFeedback onPress={() => setShowCurrencyModal(false)}>
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.modalContent}>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Select Currency</Text>
                    <TouchableOpacity
                      onPress={() => setShowCurrencyModal(false)}
                      style={styles.closeButton}
                    >
                      <MaterialCommunityIcons name="close" size={22} color={Colors.text} />
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    style={styles.input}
                    value={currencySearch}
                    onChangeText={setCurrencySearch}
                    placeholder="Search currency"
                    placeholderTextColor={Colors.textMuted}
                  />
                  <ScrollView style={styles.currencyList}>
                    {currencyList.map((currency) => {
                      const active = selectedCurrency === currency.code;
                      return (
                        <TouchableOpacity
                          key={currency.code}
                          style={[
                            styles.currencyItem,
                            active && styles.selectedCurrencyItem
                          ]}
                          onPress={() => handleCurrencySelect(currency.code)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={[styles.currencyName, active && { color: Colors.primary }]}>{currency.name}</Text>
                            <Text style={styles.currencyCode}>{currency.code}</Text>
                          </View>
                          <Text style={styles.currencySymbol}>{currency.symbol}</Text>
                          {active ? (
                            <MaterialCommunityIcons name="check-circle" size={18} color={Colors.primary} style={{ marginLeft: 10 }} />
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>

        {/* Budget Modal */}
        <Modal
          visible={showBudgetModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowBudgetModal(false)}
        >
          <TouchableWithoutFeedback onPress={() => setShowBudgetModal(false)}>
            <View style={styles.modalOverlay}>
              <TouchableWithoutFeedback>
                <View style={styles.modalContent}>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>Monthly Budget</Text>
                    <TouchableOpacity onPress={() => setShowBudgetModal(false)} style={styles.closeButton}>
                      <MaterialCommunityIcons name="close" size={22} color={Colors.text} />
                    </TouchableOpacity>
                  </View>
                  <Text style={styles.settingSubtitle}>
                    How much do you want to spend at most each month? Leave empty or 0 to turn it off.
                  </Text>
                  <View style={styles.budgetInputRow}>
                    <Text style={styles.budgetSymbol}>{CURRENCIES[selectedCurrency]?.symbol}</Text>
                    <TextInput
                      style={styles.budgetInput}
                      value={budgetInput}
                      onChangeText={v => setBudgetInput(v.replace(/[^0-9.]/g, ''))}
                      placeholder="0"
                      placeholderTextColor={Colors.textMuted}
                      keyboardType="decimal-pad"
                      autoFocus
                    />
                  </View>
                  <Button title="Save Budget" icon="target" onPress={saveBudget} />
                </View>
              </TouchableWithoutFeedback>
            </View>
          </TouchableWithoutFeedback>
        </Modal>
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
  autoError: {
    ...Typography.caption,
    color: Colors.expense,
    paddingBottom: 8,
  },
  brandCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radius.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  brandLogo: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  brandLogoImage: {
    width: 56,
    height: 56,
  },
  brandName: {
    ...Typography.h2,
    color: Colors.text,
  },
  brandTagline: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  brandMeta: {
    ...Typography.label,
    fontSize: 10,
    color: Colors.primary,
    marginTop: 8,
  },
  section: {
    marginTop: 0,
    paddingVertical: 4,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  lastItem: {
    borderBottomWidth: 0,
  },
  settingIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: Spacing.m,
  },
  settingContent: {
    flex: 1,
  },
  settingTitle: {
    ...Typography.body1,
    fontWeight: '600',
    color: Colors.text,
  },
  settingSubtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: Colors.backgroundAlt,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.l,
    width: '88%',
    maxWidth: 420,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.m,
  },
  modalTitle: {
    ...Typography.h3,
    color: Colors.text,
  },
  closeButton: {
    padding: Spacing.xs,
  },
  exportOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  exportIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(Colors.primary, 0.1),
    marginRight: Spacing.m,
  },
  exportOptionText: {
    ...Typography.body1,
    fontWeight: '600',
    color: Colors.text,
  },
  input: {
    height: 44,
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.m,
    color: Colors.text,
    marginBottom: Spacing.s,
  },
  currencyList: {
    maxHeight: 380,
  },
  currencyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: Radius.s,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  selectedCurrencyItem: {
    backgroundColor: withAlpha(Colors.primary, 0.08),
  },
  currencyName: {
    ...Typography.body1,
    color: Colors.text,
    fontWeight: '600',
  },
  currencyCode: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 1,
  },
  currencySymbol: {
    ...Typography.body1,
    color: Colors.textSecondary,
    fontWeight: '700',
  },
  budgetInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: Spacing.m,
    marginVertical: Spacing.l,
  },
  budgetSymbol: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.warning,
    marginRight: 8,
  },
  budgetInput: {
    flex: 1,
    height: 56,
    fontSize: 26,
    fontWeight: '800',
    color: Colors.text,
  },
});

export default SettingsScreen;
