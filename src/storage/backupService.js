import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { format, differenceInHours } from 'date-fns';
import { exportData, importData, parseBackup, getTransactions, getCurrency } from './storageService';
import { txDate, txAmount } from '../utils/analytics';

const backupFileName = () => `neoledger-backup-${format(new Date(), 'yyyy-MM-dd-HHmm')}.json`;

const writeBackupToCache = async () => {
  const json = await exportData();
  const uri = `${FileSystem.cacheDirectory}${backupFileName()}`;
  await FileSystem.writeAsStringAsync(uri, json, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return { uri, json };
};

// Opens the system share sheet with the backup .json file attached
export const shareBackupFile = async () => {
  const { uri } = await writeBackupToCache();
  if (!(await Sharing.isAvailableAsync())) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(uri, {
    mimeType: 'application/json',
    dialogTitle: 'Export NeoLedger backup',
    UTI: 'public.json',
  });
  return uri;
};

// Android only: lets the user pick a folder (e.g. Downloads) and saves the file there.
// Returns false if the user cancelled the folder picker.
export const saveBackupToFolder = async () => {
  if (Platform.OS !== 'android') {
    await shareBackupFile();
    return true;
  }
  const { StorageAccessFramework } = FileSystem;
  const permission = await StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) {
    return false;
  }
  const json = await exportData();
  const name = backupFileName().replace(/\.json$/, '');
  const fileUri = await StorageAccessFramework.createFileAsync(
    permission.directoryUri,
    name,
    'application/json'
  );
  await FileSystem.writeAsStringAsync(fileUri, json, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  return true;
};

// Lets the user pick a backup file and returns its parsed summary plus raw text,
// or null if they cancelled.
export const pickBackupFile = async () => {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled || !result.assets?.length) {
    return null;
  }
  const asset = result.assets[0];
  const json = await FileSystem.readAsStringAsync(asset.uri, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  const summary = parseBackup(json);
  return { json, summary, fileName: asset.name };
};

// Saves a snapshot of the current data first, so an import can always be undone
// from Settings > Automatic backups
export const restoreBackup = async (json) => {
  try {
    await runAutoBackup({ force: true });
  } catch (error) {
    throw new Error('Could not save a safety backup of your current data, so nothing was imported.');
  }
  return importData(json);
};

// ---- CSV ---------------------------------------------------------------------

const csvCell = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const buildCsv = (transactions, currency) => {
  const header = ['Date', 'Time', 'Type', 'Category', 'Amount', 'Signed Amount', 'Currency', 'Notes', 'ID'];
  const rows = [...transactions]
    .sort((a, b) => txDate(b) - txDate(a))
    .map(t => {
      const d = txDate(t);
      const amount = txAmount(t);
      return [
        format(d, 'yyyy-MM-dd'),
        format(d, 'HH:mm'),
        t.type === 'income' ? 'Income' : 'Expense',
        t.category?.name || '',
        amount.toFixed(2),
        (t.type === 'income' ? amount : -amount).toFixed(2),
        currency,
        t.notes || '',
        t.id || '',
      ];
    });
  // BOM so Excel opens it as UTF-8 (currency symbols, Urdu notes)
  return '﻿' + [header, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
};

// Shares all transactions (or the given subset) as a .csv spreadsheet
export const shareCsv = async (subset) => {
  const [transactions, currency] = await Promise.all([
    subset ? Promise.resolve(subset) : getTransactions(),
    getCurrency(),
  ]);
  const uri = `${FileSystem.cacheDirectory}neoledger-transactions-${format(new Date(), 'yyyy-MM-dd')}.csv`;
  await FileSystem.writeAsStringAsync(uri, buildCsv(transactions, currency), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  await Sharing.shareAsync(uri, {
    mimeType: 'text/csv',
    dialogTitle: 'Export transactions (CSV)',
    UTI: 'public.comma-separated-values-text',
  });
};

// ---- Automatic backups -------------------------------------------------------

const AUTO_KEY = '@neoledger_autobackup';
const AUTO_DIR = `${FileSystem.documentDirectory}auto-backups/`;

export const AUTO_FREQUENCIES = [
  { value: 'daily', label: 'Daily', hours: 24 },
  { value: 'weekly', label: 'Weekly', hours: 24 * 7 },
];

const defaultAuto = { enabled: false, frequency: 'daily', keep: 10, folderUri: null, lastBackupAt: null, lastError: null };

export const getAutoBackupSettings = async () => {
  try {
    const data = await AsyncStorage.getItem(AUTO_KEY);
    return { ...defaultAuto, ...(data ? JSON.parse(data) : {}) };
  } catch (error) {
    return { ...defaultAuto };
  }
};

export const setAutoBackupSettings = async (patch) => {
  const next = { ...(await getAutoBackupSettings()), ...patch };
  await AsyncStorage.setItem(AUTO_KEY, JSON.stringify(next));
  return next;
};

// Android: pick a folder (e.g. Download/NeoLedger) that every auto backup is also copied into
export const chooseAutoBackupFolder = async () => {
  if (Platform.OS !== 'android') return null;
  const permission = await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!permission.granted) return null;
  await setAutoBackupSettings({ folderUri: permission.directoryUri });
  return permission.directoryUri;
};

export const listAutoBackups = async () => {
  const info = await FileSystem.getInfoAsync(AUTO_DIR);
  if (!info.exists) return [];
  const names = await FileSystem.readDirectoryAsync(AUTO_DIR);
  return names
    .filter(n => n.endsWith('.json'))
    .sort()
    .reverse()
    .map(name => ({ name, uri: AUTO_DIR + name }));
};

export const readAutoBackup = (uri) =>
  FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.UTF8 });

// Writes a backup into the app's private folder (keeping the newest `keep` files)
// and, on Android, into the chosen folder too. Runs only when due unless forced.
export const runAutoBackup = async ({ force = false } = {}) => {
  const settings = await getAutoBackupSettings();
  if (!force && !settings.enabled) return null;
  const freq = AUTO_FREQUENCIES.find(f => f.value === settings.frequency) || AUTO_FREQUENCIES[0];
  if (!force && settings.lastBackupAt && differenceInHours(new Date(), new Date(settings.lastBackupAt)) < freq.hours) {
    return null;
  }

  const json = await exportData();
  const name = `neoledger-auto-${format(new Date(), 'yyyy-MM-dd-HHmm')}.json`;
  await FileSystem.makeDirectoryAsync(AUTO_DIR, { intermediates: true }).catch(() => {});
  await FileSystem.writeAsStringAsync(AUTO_DIR + name, json, { encoding: FileSystem.EncodingType.UTF8 });

  const existing = await listAutoBackups();
  for (const old of existing.slice(settings.keep || 10)) {
    await FileSystem.deleteAsync(old.uri, { idempotent: true });
  }

  let lastError = null;
  if (Platform.OS === 'android' && settings.folderUri) {
    try {
      const fileUri = await FileSystem.StorageAccessFramework.createFileAsync(
        settings.folderUri,
        name.replace(/\.json$/, ''),
        'application/json'
      );
      await FileSystem.writeAsStringAsync(fileUri, json, { encoding: FileSystem.EncodingType.UTF8 });
    } catch (error) {
      lastError = 'Could not write to the chosen folder. Pick it again in Settings.';
    }
  }

  return setAutoBackupSettings({ lastBackupAt: new Date().toISOString(), lastError });
};
