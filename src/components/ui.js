import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { format } from 'date-fns';
import { Radius, Spacing, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';

// Soft neon glow painted behind a screen's content
export const GlowBackground = () => {
  const { Gradients } = useTheme();
  const styles = useStyles(createStyles);
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <LinearGradient colors={Gradients.screen} style={StyleSheet.absoluteFill} />
      <View style={[styles.orb, styles.orbCyan]} />
      <View style={[styles.orb, styles.orbViolet]} />
    </View>
  );
};

export const LoadingView = () => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.loading}>
      <GlowBackground />
      <ActivityIndicator size="large" color={Colors.primary} />
    </View>
  );
};

export const SectionHeader = ({ title, actionLabel, onAction, style }) => {
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionTitleRow}>
        <View style={styles.sectionDot} />
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {actionLabel ? (
        <TouchableOpacity onPress={onAction} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Text style={styles.sectionAction}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

// options: [{ value, label, icon?, color? }]
export const SegmentedControl = ({ options, value, onChange, style }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.segment, style]}>
      {options.map(option => {
        const active = option.value === value;
        const color = option.color || Colors.primary;
        return (
          <TouchableOpacity
            key={option.value}
            activeOpacity={0.8}
            style={[
              styles.segmentItem,
              active && { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.6) },
            ]}
            onPress={() => onChange(option.value)}
          >
            {option.icon ? (
              <MaterialCommunityIcons
                name={option.icon}
                size={16}
                color={active ? color : Colors.textSecondary}
                style={{ marginRight: 6 }}
              />
            ) : null}
            <Text style={[styles.segmentText, active && { color }]} numberOfLines={1}>
              {option.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

export const Chip = ({ label, active, onPress, color: colorProp, icon, onClear }) => {
  const { Colors } = useTheme();
  const color = colorProp || Colors.primary;
  const styles = useStyles(createStyles);
  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={onPress}
      style={[
        styles.chip,
        active && { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.7) },
      ]}
    >
      {icon ? (
        <MaterialCommunityIcons
          name={icon}
          size={14}
          color={active ? color : Colors.textSecondary}
          style={{ marginRight: 5 }}
        />
      ) : null}
      <Text style={[styles.chipText, active && { color }]}>{label}</Text>
      {onClear ? (
        <TouchableOpacity onPress={onClear} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <MaterialCommunityIcons name="close" size={14} color={color} style={{ marginLeft: 6 }} />
        </TouchableOpacity>
      ) : null}
    </TouchableOpacity>
  );
};

export const ChipRow = ({ children, style }) => {
  const styles = useStyles(createStyles);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[styles.chipRow, style]}
    >
      {children}
    </ScrollView>
  );
};

export const ProgressBar = ({ progress, color: colorProp, gradient, height = 8, style }) => {
  const { Colors } = useTheme();
  const color = colorProp || Colors.primary;
  const styles = useStyles(createStyles);
  const pct = Math.max(0, Math.min(1, progress || 0)) * 100;
  return (
    <View style={[styles.track, { height, borderRadius: height / 2 }, style]}>
      <LinearGradient
        colors={gradient || [color, withAlpha(color, 0.55)]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ width: `${pct}%`, height: '100%', borderRadius: height / 2 }}
      />
    </View>
  );
};

export const EmptyState = ({ icon = 'orbit', title, message, actionLabel, onAction }) => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIconRing}>
        <MaterialCommunityIcons name={icon} size={36} color={Colors.primary} />
      </View>
      {title ? <Text style={styles.emptyTitle}>{title}</Text> : null}
      {message ? <Text style={styles.emptyText}>{message}</Text> : null}
      {actionLabel ? (
        <TouchableOpacity onPress={onAction} activeOpacity={0.85} style={{ marginTop: Spacing.l }}>
          <LinearGradient
            colors={Gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.emptyButton}
          >
            <Text style={styles.emptyButtonText}>{actionLabel}</Text>
          </LinearGradient>
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

export const MonthSwitcher = ({ month, onChange, canGoNext = true }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  return (
    <View style={styles.monthSwitcher}>
      <TouchableOpacity
        style={styles.monthArrow}
        onPress={() => onChange(-1)}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <MaterialCommunityIcons name="chevron-left" size={24} color={Colors.primary} />
      </TouchableOpacity>
      <View style={styles.monthLabelWrap}>
        <Text style={styles.monthLabel}>{format(month, 'MMMM')}</Text>
        <Text style={styles.monthYear}>{format(month, 'yyyy')}</Text>
      </View>
      <TouchableOpacity
        style={[styles.monthArrow, !canGoNext && { opacity: 0.3 }]}
        onPress={() => canGoNext && onChange(1)}
        disabled={!canGoNext}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      >
        <MaterialCommunityIcons name="chevron-right" size={24} color={Colors.primary} />
      </TouchableOpacity>
    </View>
  );
};

export const StatTile = ({ label, value, icon, color: colorProp, sub, style }) => {
  const { Colors } = useTheme();
  const color = colorProp || Colors.primary;
  const styles = useStyles(createStyles);
  return (
    <View style={[styles.statTile, style]}>
      <View style={[styles.statIcon, { backgroundColor: withAlpha(color, 0.14) }]}>
        <MaterialCommunityIcons name={icon} size={16} color={color} />
      </View>
      <Text style={styles.statLabel} numberOfLines={1}>{label}</Text>
      <Text style={[styles.statValue, { color }]} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      {sub ? <Text style={styles.statSub} numberOfLines={1}>{sub}</Text> : null}
    </View>
  );
};

// Small coloured pill showing a percentage change; for spending, up is bad.
export const DeltaBadge = ({ change, inverse = true }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  if (change === null || change === undefined || !isFinite(change)) return null;
  const up = change >= 0;
  const good = inverse ? !up : up;
  const color = good ? Colors.income : Colors.expense;
  return (
    <View style={[styles.delta, { backgroundColor: withAlpha(color, 0.14) }]}>
      <MaterialCommunityIcons name={up ? 'trending-up' : 'trending-down'} size={12} color={color} />
      <Text style={[styles.deltaText, { color }]}>{Math.abs(change).toFixed(0)}%</Text>
    </View>
  );
};

const createStyles = (Colors, Gradients) => StyleSheet.create({
  orb: {
    position: 'absolute',
    borderRadius: 999,
  },
  orbCyan: {
    width: 320,
    height: 320,
    top: -160,
    right: -120,
    backgroundColor: withAlpha(Colors.primary, 0.07),
  },
  orbViolet: {
    width: 360,
    height: 360,
    top: 220,
    left: -220,
    backgroundColor: withAlpha(Colors.secondary, 0.07),
  },
  loading: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.l,
    marginBottom: Spacing.s,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sectionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
    marginRight: 8,
    shadowColor: Colors.primary,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 0 },
  },
  sectionTitle: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  sectionAction: {
    ...Typography.caption,
    color: Colors.primary,
    fontWeight: '700',
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 4,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: Radius.s,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  segmentText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  chipRow: {
    paddingVertical: 2,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: Radius.pill,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 8,
  },
  chipText: {
    ...Typography.caption,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  track: {
    width: '100%',
    backgroundColor: Colors.track,
    overflow: 'hidden',
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: Spacing.xl,
    paddingHorizontal: Spacing.l,
  },
  emptyIconRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    backgroundColor: withAlpha(Colors.primary, 0.06),
    marginBottom: Spacing.m,
  },
  emptyTitle: {
    ...Typography.h3,
    color: Colors.text,
    marginBottom: 6,
    textAlign: 'center',
  },
  emptyText: {
    ...Typography.body2,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  emptyButton: {
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: Radius.m,
  },
  emptyButtonText: {
    ...Typography.button,
    color: Colors.white,
  },
  monthSwitcher: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    borderRadius: Radius.l,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  monthArrow: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: withAlpha(Colors.primary, 0.08),
    borderWidth: 1,
    borderColor: Colors.border,
  },
  monthLabelWrap: {
    alignItems: 'center',
  },
  monthLabel: {
    ...Typography.h3,
    color: Colors.text,
  },
  monthYear: {
    ...Typography.label,
    color: Colors.primary,
    marginTop: 2,
  },
  statTile: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  statIcon: {
    width: 28,
    height: 28,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: Colors.textMuted,
    marginBottom: 4,
  },
  statValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  statSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  delta: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radius.pill,
  },
  deltaText: {
    fontSize: 11,
    fontWeight: '800',
    marginLeft: 3,
  },
});
