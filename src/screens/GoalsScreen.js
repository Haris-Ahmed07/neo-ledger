import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Circle, G } from 'react-native-svg';
import { format } from 'date-fns';
import Card from '../components/Card';
import { GlowBackground, LoadingView, EmptyState, SectionHeader } from '../components/ui';
import { AmountPrompt } from '../components/forms';
import { Radius, Spacing, Shadows, Typography } from '../constants/theme';
import { useTheme, useStyles } from '../context/ThemeContext';
import { useCurrency } from '../context/CurrencyContext';
import { formatAmount } from '../constants/currencies';
import { getGoals, goalSaved, goalMonthlyNeed, addGoalContribution, daysUntil, formatDayKey } from '../storage/planService';
import { notifyNow, rescheduleAll } from '../services/notifications';

const Ring = ({ progress, color, size = 76, stroke = 8 }) => {
  const { Colors } = useTheme();
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <Svg width={size} height={size}>
      <G rotation="-90" origin={`${size / 2}, ${size / 2}`}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={Colors.track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c * p} ${c}`}
          strokeLinecap="round"
        />
      </G>
    </Svg>
  );
};

const GoalsScreen = () => {
  const { Colors, Gradients } = useTheme();
  const styles = useStyles(createStyles);
  const navigation = useNavigation();
  const { selectedCurrency } = useCurrency();
  const money = (v) => formatAmount(Math.round(v), selectedCurrency);
  const [goals, setGoals] = useState(null);
  const [prompt, setPrompt] = useState(null); // { goal, mode: 'add' | 'withdraw' }

  const load = useCallback(() => {
    getGoals().then(setGoals);
  }, []);
  useFocusEffect(load);

  if (!goals) return <LoadingView />;

  const totalSaved = goals.reduce((s, g) => s + goalSaved(g), 0);
  const totalTarget = goals.reduce((s, g) => s + g.target, 0);
  const active = goals.filter(g => goalSaved(g) < g.target);
  const done = goals.filter(g => goalSaved(g) >= g.target);

  const submit = async (amount) => {
    const { goal, mode } = prompt;
    setPrompt(null);
    if (!amount) return;
    if (mode === 'withdraw' && amount > goalSaved(goal)) {
      Alert.alert('Too much', `Only ${money(goalSaved(goal))} is saved in this goal.`);
      return;
    }
    const result = await addGoalContribution(goal.id, mode === 'withdraw' ? -amount : amount);
    if (result.justCompleted) {
      await notifyNow(`🎉 Goal reached: ${goal.name}`, `You saved ${money(goal.target)}. Well done!`, { screen: 'Goals' });
      Alert.alert('🎉 Goal reached!', `You've saved ${money(goal.target)} for ${goal.name}.`);
    }
    await rescheduleAll();
    load();
  };

  const renderGoal = (goal) => {
    const saved = goalSaved(goal);
    const progress = goal.target > 0 ? saved / goal.target : 0;
    const need = goalMonthlyNeed(goal);
    const color = goal.color || Colors.income;
    const days = goal.deadline ? daysUntil(goal.deadline) : null;
    const complete = saved >= goal.target;
    return (
      <TouchableOpacity key={goal.id} activeOpacity={0.88} onPress={() => navigation.navigate('GoalForm', { goal })}>
        <Card style={styles.goal}>
          <View style={styles.goalTop}>
            <View style={styles.ringWrap}>
              <Ring progress={progress} color={color} />
              <View style={styles.ringCenter}>
                <MaterialCommunityIcons name={complete ? 'check-bold' : goal.icon || 'flag'} size={22} color={color} />
              </View>
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={styles.goalName} numberOfLines={1}>{goal.name}</Text>
              <Text style={styles.goalSaved}>
                <Text style={{ color, fontWeight: '800' }}>{money(saved)}</Text>
                <Text style={styles.goalOf}> of {money(goal.target)}</Text>
              </Text>
              <Text style={styles.goalMeta}>
                {complete
                  ? `Completed${goal.completedAt ? ' ' + format(new Date(goal.completedAt), 'd MMM yyyy') : ''}`
                  : goal.deadline
                    ? days < 0
                      ? `Deadline passed · ${money(goal.target - saved)} left`
                      : `${money(need)}/month · by ${formatDayKey(goal.deadline, 'MMM yyyy')}`
                    : `${money(goal.target - saved)} to go`}
              </Text>
            </View>
            <Text style={[styles.pct, { color }]}>{Math.min(100, Math.round(progress * 100))}%</Text>
          </View>
          {!complete ? (
            <View style={styles.goalActions}>
              <TouchableOpacity style={styles.ghostBtn} onPress={() => setPrompt({ goal, mode: 'withdraw' })}>
                <MaterialCommunityIcons name="minus" size={14} color={Colors.textSecondary} />
                <Text style={styles.ghostText}>Withdraw</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.solidBtn, { backgroundColor: color }]} onPress={() => setPrompt({ goal, mode: 'add' })}>
                <MaterialCommunityIcons name="plus" size={14} color="#FFFFFF" />
                <Text style={styles.solidText}>Add money</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </Card>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.screen}>
      <GlowBackground />
      <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 110 }}>
        {goals.length ? (
          <Card gradient style={styles.summary} accent={Gradients.income}>
            <Text style={styles.summaryLabel}>SAVED ACROSS ALL GOALS</Text>
            <Text style={styles.summaryValue} numberOfLines={1} adjustsFontSizeToFit>{money(totalSaved)}</Text>
            <Text style={styles.summarySub}>
              of {money(totalTarget)} · {done.length}/{goals.length} complete
            </Text>
          </Card>
        ) : (
          <EmptyState
            icon="flag-checkered"
            title="No savings goals yet"
            message="Set a target like a new phone, Umrah, an emergency fund or a car. Track deposits and see how much to save each month."
            actionLabel="Create a goal"
            onAction={() => navigation.navigate('GoalForm')}
          />
        )}

        {active.length ? <SectionHeader title={`In progress · ${active.length}`} /> : null}
        {active.map(renderGoal)}
        {done.length ? <SectionHeader title={`Achieved · ${done.length}`} /> : null}
        {done.map(renderGoal)}
      </ScrollView>

      <TouchableOpacity style={styles.fab} activeOpacity={0.85} onPress={() => navigation.navigate('GoalForm')}>
        <LinearGradient colors={Gradients.income} style={styles.fabInner}>
          <MaterialCommunityIcons name="plus" size={26} color="#FFFFFF" />
        </LinearGradient>
      </TouchableOpacity>

      <AmountPrompt
        visible={!!prompt}
        title={prompt?.mode === 'withdraw' ? `Withdraw from ${prompt?.goal.name}` : `Add to ${prompt?.goal.name}`}
        message={prompt ? `Currently saved: ${money(goalSaved(prompt.goal))}` : ''}
        confirmLabel={prompt?.mode === 'withdraw' ? 'Withdraw' : 'Add'}
        onCancel={() => setPrompt(null)}
        onConfirm={submit}
      />
    </View>
  );
};

const createStyles = (Colors) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  container: {
    flex: 1,
    padding: Spacing.m,
  },
  summary: {
    marginTop: 0,
    paddingVertical: 18,
  },
  summaryLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
  },
  summaryValue: {
    fontSize: 30,
    fontWeight: '800',
    color: Colors.text,
    marginTop: 6,
  },
  summarySub: {
    ...Typography.caption,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  goal: {
    marginVertical: 6,
  },
  goalTop: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  ringWrap: {
    width: 76,
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringCenter: {
    position: 'absolute',
  },
  goalName: {
    ...Typography.h4,
    color: Colors.text,
  },
  goalSaved: {
    ...Typography.body2,
    marginTop: 4,
  },
  goalOf: {
    color: Colors.textSecondary,
  },
  goalMeta: {
    ...Typography.caption,
    color: Colors.textMuted,
    marginTop: 4,
  },
  pct: {
    fontSize: 18,
    fontWeight: '800',
    marginLeft: 8,
  },
  goalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
  },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: Radius.s,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: 8,
  },
  ghostText: {
    ...Typography.caption,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginLeft: 4,
  },
  solidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: Radius.s,
  },
  solidText: {
    ...Typography.caption,
    fontWeight: '800',
    color: '#FFFFFF',
    marginLeft: 4,
  },
  fab: {
    position: 'absolute',
    right: Spacing.l,
    bottom: Spacing.l,
    borderRadius: 20,
    ...Shadows.glow,
  },
  fabInner: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default GoalsScreen;
