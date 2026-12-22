import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import { LineChart } from 'react-native-chart-kit';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Radius, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { formatAmount } from '../constants/currencies';
import { ProgressBar } from './ui';

// Compact number for axis/labels: 1.2k, 3.4M
export const compactNumber = (value) => {
  const n = Math.abs(value);
  if (n >= 1e9) return `${(value / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${(value / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${(value / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k`;
  return `${Math.round(value)}`;
};

// Donut chart. data: [{ id, name, amount, color }]
export const DonutChart = ({ data, size = 190, thickness = 18, centerLabel, centerValue, centerSub }) => {
  const styles = useStyles(createStyles);
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = data.reduce((sum, d) => sum + d.amount, 0);
  const gap = data.length > 1 ? 3 : 0;

  let offset = 0;
  const segments = total > 0
    ? data.map(d => {
        const length = (d.amount / total) * circumference;
        const seg = {
          id: d.id,
          color: d.color,
          dash: Math.max(length - gap, 0.5),
          offset,
        };
        offset += length;
        return seg;
      })
    : [];

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="rgba(255,255,255,0.05)"
            strokeWidth={thickness}
            fill="none"
          />
          {segments.map(seg => (
            <Circle
              key={seg.id}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              stroke={seg.color}
              strokeWidth={thickness}
              strokeDasharray={`${seg.dash} ${circumference}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="butt"
              fill="none"
            />
          ))}
        </G>
      </Svg>
      <View style={styles.donutCenter} pointerEvents="none">
        {centerLabel ? <Text style={styles.donutLabel}>{centerLabel}</Text> : null}
        {centerValue ? (
          <Text style={styles.donutValue} numberOfLines={1} adjustsFontSizeToFit>
            {centerValue}
          </Text>
        ) : null}
        {centerSub ? <Text style={styles.donutSub}>{centerSub}</Text> : null}
      </View>
    </View>
  );
};

// Ranked category list with share bars. Tapping a row calls onPress(category).
export const CategoryBreakdown = ({ data, currency, onPress, limit }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const rows = limit ? data.slice(0, limit) : data;
  return (
    <View>
      {rows.map(item => (
        <TouchableOpacity
          key={item.id}
          activeOpacity={onPress ? 0.7 : 1}
          disabled={!onPress}
          onPress={() => onPress && onPress(item)}
          style={styles.breakdownRow}
        >
          <View style={styles.breakdownTop}>
            <View style={[styles.legendSwatch, { backgroundColor: item.color }]} />
            <Text style={styles.breakdownName} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.breakdownPct}>{item.percent.toFixed(1)}%</Text>
            <Text style={styles.breakdownAmount}>{formatAmount(item.amount, currency)}</Text>
            {onPress ? (
              <MaterialCommunityIcons name="chevron-right" size={18} color={Colors.textMuted} />
            ) : null}
          </View>
          <ProgressBar progress={item.percent / 100} color={item.color} height={5} style={{ marginTop: 8 }} />
        </TouchableOpacity>
      ))}
    </View>
  );
};

const Legend = ({ items }) => {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.legend}>
      {items.map(item => (
        <View key={item.label} style={styles.legendItem}>
          <View style={[styles.legendSwatch, { backgroundColor: item.color }]} />
          <Text style={styles.legendText}>{item.label}</Text>
        </View>
      ))}
    </View>
  );
};

// Income vs expense per month. data: [{ key, label, date, income, expense }]
// Tap a month to see its exact values; long-press / "open" calls onOpen(item).
export const MonthlyBarChart = ({ data, currency, height = 170, onOpen, showIncome = true }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const [selected, setSelected] = useState(data.length - 1);
  useEffect(() => {
    setSelected(data.length - 1);
  }, [data.length]);

  const max = Math.max(1, ...data.map(d => Math.max(showIncome ? d.income : 0, d.expense)));
  const active = data[selected] || data[data.length - 1];
  const groupWidth = data.length > 8 ? 34 : undefined;

  const bars = (
    <View style={[styles.barArea, { height }]}>
      {[0.25, 0.5, 0.75, 1].map(f => (
        <View key={f} style={[styles.gridLine, { bottom: f * height }]} />
      ))}
      {data.map((d, i) => {
        const isActive = i === selected;
        return (
          <TouchableOpacity
            key={d.key}
            activeOpacity={0.8}
            style={[styles.barGroup, { height }, groupWidth ? { width: groupWidth } : { flex: 1 }]}
            onPress={() => setSelected(i)}
          >
            {isActive ? <View style={styles.barHighlight} /> : null}
            <View style={styles.barPair}>
              {showIncome ? (
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max((d.income / max) * (height - 8), d.income > 0 ? 3 : 0),
                      backgroundColor: isActive ? Colors.income : withAlpha(Colors.income, 0.55),
                    },
                  ]}
                />
              ) : null}
              <View
                style={[
                  styles.bar,
                  {
                    height: Math.max((d.expense / max) * (height - 8), d.expense > 0 ? 3 : 0),
                    backgroundColor: isActive ? Colors.expense : withAlpha(Colors.expense, 0.55),
                  },
                ]}
              />
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const labels = (
    <View style={styles.barLabels}>
      {data.map((d, i) => (
        <Text
          key={d.key}
          style={[
            styles.barLabel,
            groupWidth ? { width: groupWidth } : { flex: 1 },
            i === selected && { color: Colors.primary },
          ]}
        >
          {d.label}
        </Text>
      ))}
    </View>
  );

  return (
    <View>
      {active ? (
        <TouchableOpacity
          activeOpacity={onOpen ? 0.75 : 1}
          disabled={!onOpen}
          onPress={() => onOpen && onOpen(active)}
          style={styles.tooltip}
        >
          <Text style={styles.tooltipTitle}>{format(active.date, 'MMMM yyyy')}</Text>
          <View style={styles.tooltipValues}>
            {showIncome ? (
              <Text style={styles.tooltipText}>
                <Text style={{ color: Colors.income }}>● </Text>
                {formatAmount(active.income, currency)}
              </Text>
            ) : null}
            <Text style={styles.tooltipText}>
              <Text style={{ color: Colors.expense }}>● </Text>
              {formatAmount(active.expense, currency)}
            </Text>
            {onOpen ? (
              <MaterialCommunityIcons name="arrow-top-right" size={16} color={Colors.primary} />
            ) : null}
          </View>
        </TouchableOpacity>
      ) : null}
      {groupWidth ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            {bars}
            {labels}
          </View>
        </ScrollView>
      ) : (
        <>
          {bars}
          {labels}
        </>
      )}
      <Legend
        items={[
          ...(showIncome ? [{ label: 'Income', color: Colors.income }] : []),
          { label: 'Expenses', color: Colors.expense },
        ]}
      />
    </View>
  );
};

// Single-series bars (e.g. one category per month, or spending per day).
// data: [{ key, label, value, date? }]
export const SimpleBarChart = ({
  data,
  currency,
  color: colorProp,
  height = 140,
  barWidth,
  formatTitle,
  averageLine,
}) => {
  const { Colors } = useTheme();
  const color = colorProp || Colors.primary;
  const styles = useStyles(createStyles);
  const lastNonZero = data.reduce((idx, d, i) => (d.value > 0 ? i : idx), data.length - 1);
  const [selected, setSelected] = useState(lastNonZero);
  useEffect(() => {
    setSelected(lastNonZero);
  }, [data.length, lastNonZero]);

  const max = Math.max(1, ...data.map(d => d.value), averageLine || 0);
  const active = data[selected];
  const scroll = !!barWidth;
  const scrollRef = useRef(null);

  const chart = (
    <View>
      <View style={[styles.barArea, { height }]}>
        {[0.5, 1].map(f => (
          <View key={f} style={[styles.gridLine, { bottom: f * height }]} />
        ))}
        {averageLine ? (
          <View style={[styles.avgLine, { bottom: (averageLine / max) * (height - 8) }]}>
            <Text style={styles.avgText}>avg</Text>
          </View>
        ) : null}
        {data.map((d, i) => {
          const isActive = i === selected;
          return (
            <TouchableOpacity
              key={d.key}
              activeOpacity={0.8}
              onPress={() => setSelected(i)}
              style={[styles.simpleBarSlot, { height }, scroll ? { width: barWidth } : { flex: 1 }]}
            >
              <View
                style={[
                  styles.simpleBar,
                  {
                    width: scroll ? Math.min(Math.round(barWidth * 0.62), 22) : 14,
                    height: Math.max((d.value / max) * (height - 8), d.value > 0 ? 3 : 0),
                    backgroundColor: isActive ? color : withAlpha(color, 0.45),
                  },
                ]}
              />
            </TouchableOpacity>
          );
        })}
      </View>
      <View style={styles.barLabels}>
        {data.map((d, i) => (
          <Text
            key={d.key}
            style={[
              styles.barLabel,
              scroll ? { width: barWidth } : { flex: 1 },
              i === selected && { color: Colors.primary },
            ]}
            numberOfLines={1}
          >
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );

  return (
    <View>
      {active ? (
        <View style={styles.tooltip}>
          <Text style={styles.tooltipTitle}>
            {formatTitle ? formatTitle(active) : active.label}
          </Text>
          <Text style={styles.tooltipText}>
            <Text style={{ color }}>● </Text>
            {formatAmount(active.value, currency)}
          </Text>
        </View>
      ) : null}
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
        >
          {chart}
        </ScrollView>
      ) : (
        chart
      )}
    </View>
  );
};

// Line chart of daily income/expense with a series toggle. Income tends to arrive
// in a few large payments, which flattens the spending line, so spending is the default.
// days: [{ key, date, income, expense }]
export const TrendChart = ({ days, width, labelFormat = 'EEE', labelEvery = 1 }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const [mode, setMode] = useState('expense');
  const series = [];
  if (mode !== 'income') series.push({ key: 'expense', label: 'Expenses', color: Colors.expense });
  if (mode !== 'expense') series.push({ key: 'income', label: 'Income', color: Colors.income });

  const hasData = series.some(s => days.some(d => d[s.key] > 0));
  const chartData = {
    labels: days.map((d, i) => (i % labelEvery === 0 ? format(d.date, labelFormat) : '')),
    datasets: series.map(s => ({
      data: days.map(d => d[s.key]),
      color: () => s.color,
      strokeWidth: 2,
    })),
  };

  return (
    <View>
      <View style={styles.trendToggle}>
        {[
          { value: 'expense', label: 'Spending', color: Colors.expense },
          { value: 'income', label: 'Income', color: Colors.income },
          { value: 'both', label: 'Both', color: Colors.primary },
        ].map(o => (
          <TouchableOpacity
            key={o.value}
            onPress={() => setMode(o.value)}
            style={[
              styles.trendChip,
              mode === o.value && { borderColor: withAlpha(o.color, 0.7), backgroundColor: withAlpha(o.color, 0.14) },
            ]}
          >
            <Text style={[styles.trendChipText, mode === o.value && { color: o.color }]}>{o.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {!hasData ? (
        <View style={styles.trendEmpty}>
          <Text style={styles.trendEmptyText}>Nothing recorded in this period.</Text>
        </View>
      ) : (
        <LineChart
          data={chartData}
          width={width}
          height={190}
          chartConfig={chartConfig(Colors)}
          bezier
          style={{ marginLeft: -12, borderRadius: 16 }}
          withVerticalLines={false}
          withOuterLines={false}
          withDots={days.length <= 10}
          segments={4}
          fromZero
        />
      )}
      {series.length > 1 ? <Legend items={series} /> : null}
    </View>
  );
};

// Shared react-native-chart-kit config for the active theme
export const chartConfig = (Colors, decimalPlaces = 0) => ({
  backgroundColor: Colors.card,
  backgroundGradientFrom: Colors.card,
  backgroundGradientFromOpacity: 0,
  backgroundGradientTo: Colors.card,
  backgroundGradientToOpacity: 0,
  decimalPlaces,
  color: () => Colors.primary,
  labelColor: () => Colors.textMuted,
  propsForBackgroundLines: {
    stroke: Colors.chartGrid,
    strokeDasharray: '',
  },
  propsForDots: {
    r: '4',
    strokeWidth: '2',
    stroke: Colors.card,
  },
  propsForLabels: {
    fontSize: 10,
  },
  formatYLabel: (v) => compactNumber(parseFloat(v)),
});

export { Legend };

const createStyles = (Colors, Gradients) => StyleSheet.create({
  donutCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: '62%',
  },
  donutLabel: {
    ...Typography.label,
    fontSize: 10,
    color: Colors.textMuted,
  },
  donutValue: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 4,
  },
  donutSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  breakdownRow: {
    paddingVertical: 10,
  },
  breakdownTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  breakdownName: {
    flex: 1,
    ...Typography.body2,
    fontWeight: '600',
    color: Colors.text,
  },
  breakdownPct: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginRight: 10,
    fontWeight: '600',
  },
  breakdownAmount: {
    ...Typography.body2,
    color: Colors.text,
    fontWeight: '700',
  },
  legend: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 10,
  },
  legendSwatch: {
    width: 10,
    height: 10,
    borderRadius: 3,
    marginRight: 8,
  },
  legendText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  barArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    position: 'relative',
  },
  gridLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: Colors.chartGrid,
  },
  avgLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: withAlpha(Colors.warning, 0.7),
  },
  avgText: {
    position: 'absolute',
    right: 0,
    top: -15,
    fontSize: 9,
    fontWeight: '700',
    color: Colors.warning,
    letterSpacing: 1,
  },
  barGroup: {
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 3,
    right: 3,
    borderRadius: 8,
    backgroundColor: withAlpha(Colors.primary, 0.06),
  },
  barPair: {
    flexDirection: 'row',
    alignItems: 'flex-end',
  },
  bar: {
    width: 9,
    marginHorizontal: 1,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  simpleBarSlot: {
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  simpleBar: {
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
  },
  barLabels: {
    flexDirection: 'row',
    marginTop: 6,
  },
  barLabel: {
    textAlign: 'center',
    fontSize: 10,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  trendToggle: {
    flexDirection: 'row',
    marginBottom: 12,
  },
  trendChip: {
    paddingVertical: 5,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 8,
  },
  trendChipText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  trendEmpty: {
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trendEmptyText: {
    ...Typography.body2,
    color: Colors.textSecondary,
  },
  tooltip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.cardAlt,
    borderRadius: Radius.s,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  tooltipTitle: {
    ...Typography.caption,
    color: Colors.text,
    fontWeight: '700',
  },
  tooltipValues: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tooltipText: {
    ...Typography.caption,
    color: Colors.text,
    fontWeight: '700',
    marginLeft: 12,
  },
});
