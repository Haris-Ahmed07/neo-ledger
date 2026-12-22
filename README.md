<div align="center">

<img src="assets/logo-mark.png" alt="NeoLedger logo" width="96" height="96" />

# NeoLedger

**A futuristic, offline-first personal finance tracker for Android and iOS.**

[![Download APK](https://img.shields.io/badge/download-APK%20v2.0.0-00E5A0?logo=android&logoColor=white)](https://github.com/Haris-Ahmed07/neo-ledger/releases/latest)
![Expo](https://img.shields.io/badge/Expo-SDK%2053-000020?logo=expo&logoColor=white)
![React Native](https://img.shields.io/badge/React%20Native-0.79-61DAFB?logo=react&logoColor=black)
![Platform](https://img.shields.io/badge/platform-Android%20%7C%20iOS-lightgrey)
![License](https://img.shields.io/badge/license-0BSD-blue)

[Features](#features) · [Screenshots](#screenshots) · [Download](#download) · [Getting started](#getting-started) · [Build](#build)

</div>

---

NeoLedger helps you track income and expenses, plan bills and budgets, and see where your money goes. It needs no account and no internet. All your data stays on your phone.

![NeoLedger screens](docs/screenshots/banner.png)

## Features

**Track**
- Income and expenses with categories, notes and dates
- Custom categories with icons and colours
- Quick re-add of recent transactions and a "Repeat" button on any transaction
- 18 currencies

**Understand**
- Dashboard with this month's balance, budget progress, a 7-day pulse chart and category donuts
- Insights for week, month, year and all time
- Monthly Explorer: income vs expenses per month and a category × month heat grid
- Month Insights: daily average, projected spend, biggest day and changes vs the previous month
- Category Trend over 6 or 12 months
- Year in Review: records, habits, no-spend streaks and top categories

**Plan**
- Monthly and per-category budgets with alerts at 80% and 100%
- Recurring transactions: daily, weekly, monthly or yearly, automatic or one-tap confirm
- Bills and reminders with notifications before, on and after the due date, plus an optional alarm mode
- Savings goals with deposits, withdrawals, a deadline and the monthly amount you need

**Your data**
- Works fully offline. No account, no tracking, no server
- Automatic daily or weekly backups with restore
- Export and import a `.json` backup to move to a new phone
- CSV export for Excel and Google Sheets
- Dark, light or system theme

## Screenshots

| Home | Activity | Insights | Plan |
| --- | --- | --- | --- |
| <img src="docs/screenshots/home.png" width="200" alt="Home"> | <img src="docs/screenshots/activity.png" width="200" alt="Activity"> | <img src="docs/screenshots/insights.png" width="200" alt="Insights"> | <img src="docs/screenshots/plan.png" width="200" alt="Plan"> |

<sub>Screenshots use demo data.</sub>

## Download

Get the latest Android APK from the [Releases page](https://github.com/Haris-Ahmed07/neo-ledger/releases/latest).

1. Download `NeoLedger-v2.0.apk` on your phone.
2. Open the file and allow "Install unknown apps" when Android asks.
3. Open NeoLedger.

## Getting started

### Requirements

- [Node.js](https://nodejs.org) 18 or newer
- An Android or iOS device with [Expo Go](https://expo.dev/go), or an emulator

### Run it

```bash
git clone https://github.com/Haris-Ahmed07/neo-ledger.git
cd neo-ledger
npm install
npm start          # press a for Android or i for iOS
```

File import and export use native modules. Expo Go runs everything except "save to a folder" on some devices. Use a development build for the full app.

## Build

NeoLedger uses [EAS Build](https://docs.expo.dev/build/introduction/).

```bash
npx eas-cli init                                  # first time only: link to your Expo account
npx eas-cli build -p android --profile preview    # APK
npx eas-cli build -p android --profile production # Play Store bundle
```

## Tips

### Exact alarms on Android

For bill alarms to ring on time:

1. Allow **Alarms & reminders** for NeoLedger.
2. Set its battery usage to **Unrestricted**.

In the app, **Settings → Notifications & alarms → Exact alarms & battery** opens the right page.

### Move your data to a new phone

1. On the old phone, go to **Settings → Export Data → Share backup file**.
2. Copy the `.json` file to the new phone.
3. On the new phone, go to **Settings → Import Backup**, pick the file and confirm **Replace**.

Import replaces all data. NeoLedger keeps your previous data as a safety backup.

## Tech stack

- [Expo](https://expo.dev) SDK 53 and React Native 0.79
- React Navigation (bottom tabs and stack)
- AsyncStorage for local data
- expo-notifications for reminders and alarms
- react-native-svg and react-native-chart-kit for charts
- date-fns for dates

## Project structure

```text
App.js                 app entry and providers
src/
  screens/             all app screens
  components/          shared UI, forms and charts
  navigation/          tab and stack navigators
  storage/             data, backups and plan storage
  services/            notifications and budget alerts
  context/             theme and currency
  constants/           theme, categories and currencies
assets/                icons and splash
docs/screenshots/      README images
```

## Contributing

Issues and pull requests are welcome. For a big change, open an issue first so we can talk about it.

## License

[0BSD](https://opensource.org/license/0bsd) © Haris Ahmed
