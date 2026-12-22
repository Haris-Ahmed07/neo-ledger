import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Switch,
  Modal,
  TouchableWithoutFeedback,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import { format } from 'date-fns';
import CategoryIcon from './CategoryIcon';
import Button from './Button';
import { Radius, Spacing, Typography, withAlpha } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { CURRENCIES } from '../constants/currencies';
import { getCategories } from '../storage/storageService';
import { dayKey, dayFromKey } from '../utils/analytics';

export const sanitizeAmount = (value) => {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const [whole, ...rest] = cleaned.split('.');
  return rest.length ? `${whole}.${rest.join('')}` : whole;
};

export const FieldLabel = ({ children, hint }) => {
  const styles = useStyles(createStyles);
  return (
    <View style={styles.labelRow}>
      <Text style={styles.label}>{children}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
};

export const TextField = ({ label, hint, style, ...props }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  return (
    <View style={style}>
      {label ? <FieldLabel hint={hint}>{label}</FieldLabel> : null}
      <TextInput
        placeholderTextColor={Colors.textMuted}
        selectionColor={Colors.primary}
        {...props}
        style={[styles.input, props.multiline && styles.multiline]}
      />
    </View>
  );
};

export const AmountField = ({ label = 'Amount', value, onChange, accent }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const { selectedCurrency } = useCurrency();
  const color = accent || Colors.primary;
  return (
    <View>
      <FieldLabel>{label}</FieldLabel>
      <View style={[styles.amountBox, { borderColor: withAlpha(color, 0.45) }]}>
        <Text style={[styles.amountSymbol, { color }]}>{CURRENCIES[selectedCurrency]?.symbol}</Text>
        <TextInput
          style={styles.amountInput}
          value={value}
          onChangeText={v => onChange(sanitizeAmount(v))}
          placeholder="0"
          placeholderTextColor={Colors.textMuted}
          keyboardType="decimal-pad"
          selectionColor={color}
        />
      </View>
    </View>
  );
};

// value: 'yyyy-MM-dd'
export const DateField = ({ label, value, onChange, minimumDate, maximumDate }) => {
  const { Colors, isDark } = useTheme();
  const styles = useStyles(createStyles);
  const [open, setOpen] = useState(false);
  return (
    <View>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <TouchableOpacity style={styles.pickerRow} onPress={() => setOpen(true)} activeOpacity={0.8}>
        <MaterialCommunityIcons name="calendar-blank" size={20} color={Colors.primary} />
        <Text style={styles.pickerText}>{format(dayFromKey(value), 'EEE, d MMMM yyyy')}</Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>
      {open ? (
        <DateTimePicker
          value={dayFromKey(value)}
          mode="date"
          display="default"
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          themeVariant={isDark ? 'dark' : 'light'}
          onChange={(event, date) => {
            setOpen(false);
            if (event?.type !== 'dismissed' && date) onChange(dayKey(date));
          }}
        />
      ) : null}
    </View>
  );
};

// value: 'HH:mm'
export const TimeField = ({ label, value = '09:00', onChange }) => {
  const { Colors, isDark } = useTheme();
  const styles = useStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [h, m] = value.split(':').map(Number);
  const date = new Date();
  date.setHours(h || 0, m || 0, 0, 0);
  return (
    <View>
      {label ? <FieldLabel>{label}</FieldLabel> : null}
      <TouchableOpacity style={styles.pickerRow} onPress={() => setOpen(true)} activeOpacity={0.8}>
        <MaterialCommunityIcons name="clock-outline" size={20} color={Colors.primary} />
        <Text style={styles.pickerText}>{format(date, 'hh:mm a')}</Text>
        <MaterialCommunityIcons name="chevron-down" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>
      {open ? (
        <DateTimePicker
          value={date}
          mode="time"
          display="default"
          themeVariant={isDark ? 'dark' : 'light'}
          onChange={(event, picked) => {
            setOpen(false);
            if (event?.type !== 'dismissed' && picked) onChange(format(picked, 'HH:mm'));
          }}
        />
      ) : null}
    </View>
  );
};

export const ToggleRow = ({ icon, title, subtitle, value, onChange, color }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const tint = color || Colors.primary;
  return (
    <View style={styles.toggleRow}>
      {icon ? (
        <View style={[styles.toggleIcon, { backgroundColor: withAlpha(tint, 0.12) }]}>
          <MaterialCommunityIcons name={icon} size={18} color={tint} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleTitle}>{title}</Text>
        {subtitle ? <Text style={styles.toggleSub}>{subtitle}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: Colors.track, true: withAlpha(tint, 0.5) }}
        thumbColor={value ? tint : Colors.textMuted}
      />
    </View>
  );
};

// Single-choice chips. options: [{ value, label }]
export const OptionChips = ({ options, value, onChange, multi = false }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const isActive = (v) => (multi ? (value || []).includes(v) : value === v);
  return (
    <View style={styles.chipsWrap}>
      {options.map(o => {
        const active = isActive(o.value);
        return (
          <TouchableOpacity
            key={String(o.value)}
            activeOpacity={0.8}
            onPress={() => {
              if (!multi) return onChange(o.value);
              const list = value || [];
              onChange(active ? list.filter(x => x !== o.value) : [...list, o.value]);
            }}
            style={[
              styles.chip,
              active && { borderColor: withAlpha(Colors.primary, 0.7), backgroundColor: withAlpha(Colors.primary, 0.14) },
            ]}
          >
            <Text style={[styles.chipText, active && { color: Colors.primary }]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

// Category grid for one transaction type; reloads when the screen regains focus
export const CategoryPicker = ({ type, value, onChange }) => {
  const { Colors } = useTheme();
  const styles = useStyles(createStyles);
  const [categories, setCategories] = useState([]);
  useFocusEffect(
    useCallback(() => {
      getCategories().then(all => setCategories(all.filter(c => c.type === type)));
    }, [type])
  );
  return (
    <View style={styles.categoryGrid}>
      {categories.map(c => {
        const active = value?.id === c.id;
        return (
          <TouchableOpacity
            key={c.id}
            activeOpacity={0.8}
            onPress={() => onChange(c)}
            style={[
              styles.categoryItem,
              active && { borderColor: c.color, backgroundColor: withAlpha(c.color || Colors.primary, 0.12) },
            ]}
          >
            <CategoryIcon icon={c.icon} color={c.color} size="small" />
            <Text style={[styles.categoryName, active && { color: Colors.text, fontWeight: '700' }]} numberOfLines={2}>
              {c.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

// Bottom sheet asking for one amount (goal deposits, budgets...)
export const AmountPrompt = ({ visible, title, message, initial = '', confirmLabel = 'Save', onCancel, onConfirm, extra }) => {
  const styles = useStyles(createStyles);
  const [value, setValue] = useState(initial);
  React.useEffect(() => {
    if (visible) setValue(initial);
  }, [visible, initial]);
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <TouchableWithoutFeedback onPress={onCancel}>
        <KeyboardAvoidingView
          style={styles.overlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <TouchableWithoutFeedback>
            <View style={styles.sheet}>
              <Text style={styles.sheetTitle}>{title}</Text>
              {message ? <Text style={styles.sheetMessage}>{message}</Text> : null}
              <View style={{ marginTop: Spacing.m }}>
                <AmountField label="Amount" value={value} onChange={setValue} />
              </View>
              {extra}
              <View style={styles.sheetButtons}>
                <Button title="Cancel" type="ghost" onPress={onCancel} style={{ flex: 1, marginRight: 8 }} />
                <Button
                  title={confirmLabel}
                  onPress={() => onConfirm(parseFloat(value) || 0)}
                  style={{ flex: 1 }}
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </Modal>
  );
};

const createStyles = (Colors) => StyleSheet.create({
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginTop: Spacing.l,
    marginBottom: Spacing.s,
  },
  label: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  hint: {
    ...Typography.caption,
    color: Colors.textMuted,
  },
  input: {
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.m,
    minHeight: 48,
    color: Colors.text,
    ...Typography.body1,
  },
  multiline: {
    minHeight: 84,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    paddingHorizontal: Spacing.m,
  },
  amountSymbol: {
    fontSize: 20,
    fontWeight: '800',
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    height: 54,
    fontSize: 24,
    fontWeight: '800',
    color: Colors.text,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.m,
    height: 50,
  },
  pickerText: {
    flex: 1,
    marginLeft: 10,
    ...Typography.body1,
    fontWeight: '600',
    color: Colors.text,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.divider,
  },
  toggleIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  toggleTitle: {
    ...Typography.body1,
    fontWeight: '600',
    color: Colors.text,
  },
  toggleSub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  chipText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -4,
  },
  categoryItem: {
    width: '25%',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: Radius.m,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  categoryName: {
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 5,
    textAlign: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    padding: Spacing.l,
  },
  sheet: {
    backgroundColor: Colors.backgroundAlt,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.l,
  },
  sheetTitle: {
    ...Typography.h3,
    color: Colors.text,
  },
  sheetMessage: {
    ...Typography.body2,
    color: Colors.textSecondary,
    marginTop: 6,
    lineHeight: 20,
  },
  sheetButtons: {
    flexDirection: 'row',
    marginTop: Spacing.l,
  },
});
