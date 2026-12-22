# NeoLedger

A futuristic personal finance tracker for Android and iOS, built with Expo / React Native.

**Developer:** Haris Ahmed

![NeoLedger screens](docs/screenshots/banner.png)

## Screenshots

| Home | Activity | Insights | Plan |
|---|---|---|---|
| <img src="docs/screenshots/home.png" width="200" alt="Home"> | <img src="docs/screenshots/activity.png" width="200" alt="Activity"> | <img src="docs/screenshots/insights.png" width="200" alt="Insights"> | <img src="docs/screenshots/plan.png" width="200" alt="Plan"> |

The screenshots use demo data.

## Features

- Track income and expenses with categories, notes and dates
- Dashboard with this month's net balance, budget progress, a 7-day pulse chart and category donuts
- Activity list with search, type and month filters, plus category, amount range and sort options
- Insights for week / month / year / all time
- Monthly Explorer: income vs expenses per month, a category × month heat grid and a card for every month
- Month Insights: any month's totals, daily average, projected spend, biggest day, largest expense, daily spending bars and category changes vs the previous month
- Category Trend: one category's amount per month over 6 or 12 months
- Optional monthly budget, plus per-category budgets with alerts at 80% and 100%
- **Plan** tab:
  - Recurring transactions you set up yourself (daily / weekly / monthly / yearly), added automatically or waiting for one-tap confirmation
  - Bills & reminders with notifications days before, on the day and when overdue, plus an optional loud alarm mode
  - Savings goals with deposits/withdrawals, deadline and required monthly saving, monthly reminder
  - Category budgets
  - Year in Review: records, habits, no-spend streaks, top categories
- Quick re-add of recent transactions and a "Repeat" button on any transaction
- Dark, light or system theme
- Automatic backups (daily or weekly) with restore, and CSV export for Excel / Google Sheets
- Custom categories with icons and colours
- 18 currencies
- Backup & restore: export everything to a `.json` file and import it on another device (import replaces everything; your previous data is kept as a safety backup)
- All data stays on the device

## Getting started

```bash
npm install
npm start          # then press a for Android or i for iOS
```

Because file import/export uses native modules, use a development build or a production build
(Expo Go also works for everything except saving to a folder on some devices).

## Building

```bash
npx eas-cli init    # links the project to your own Expo account (first time only)
npx eas-cli build -p android --profile preview
```

## Notes on alarms (Android)

For alarms to ring exactly on time, allow **Alarms & reminders** for NeoLedger and set its battery usage to
**Unrestricted** (Settings → Notifications & alarms → Exact alarms & battery opens the right page).

## Moving data to another phone

1. Settings → Export Data → *Share backup file* (or *Save backup to a folder* on Android)
2. Copy the `.json` file to the new phone
3. Settings → Import Backup → pick the file → confirm **Replace**
