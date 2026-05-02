import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ActivityDefinition, ActivityPhase, ActivitySettings, FocusLockState } from '../types';
import { formatTime, getMinutesSinceMidnight } from '../utils/time';

interface FocusLockScreenProps {
  definition: ActivityDefinition;
  focusLock: FocusLockState;
  now: Date;
  phase: ActivityPhase;
  settings: ActivitySettings;
  onFinish: () => void;
}

function getCountdownLabel(phase: ActivityPhase, settings: ActivitySettings, now: Date): string {
  if (phase === 'readyToFinish') {
    return 'Время слота уже вышло. Можно завершать.';
  }

  const minutesLeft = Math.max(settings.endMinutes - getMinutesSinceMidnight(now), 0);
  return `До конца слота ещё ${minutesLeft} мин.`;
}

export function FocusLockScreen({
  definition,
  focusLock,
  now,
  phase,
  settings,
  onFinish,
}: FocusLockScreenProps) {
  const canFinish = phase === 'readyToFinish';

  return (
    <View style={styles.overlay}>
      <View style={styles.card}>
        <Text style={styles.eyebrow}>Фокус-режим</Text>
        <Text style={styles.title}>{definition.title}</Text>
        <Text style={styles.subtitle}>{definition.description}</Text>

        <View style={styles.metaGrid}>
          <View style={styles.metaCard}>
            <Text style={styles.metaLabel}>Интервал</Text>
            <Text style={styles.metaValue}>
              {formatTime(settings.startMinutes)} - {formatTime(settings.endMinutes)}
            </Text>
          </View>
          <View style={styles.metaCard}>
            <Text style={styles.metaLabel}>Старт</Text>
            <Text style={styles.metaValue}>
              {new Date(focusLock.startedAt).toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </Text>
          </View>
        </View>

        <View style={styles.statusCard}>
          <Text style={styles.statusTitle}>
            {focusLock.violatedAt ? 'Фокус был прерван' : 'Сессия удерживает экран приложения'}
          </Text>
          <Text style={styles.statusText}>
            {focusLock.violatedAt
              ? 'Приложение зафиксировало выход в фон. Вернись в режим и доведи слот до конца.'
              : 'Остальной интерфейс скрыт до конца этой плитки. Магазин, сортировка и настройки недоступны.'}
          </Text>
          <Text style={styles.statusHint}>{getCountdownLabel(phase, settings, now)}</Text>
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            {canFinish
              ? 'Слот дошёл до финиша. Подтверди завершение, чтобы снять блокировку.'
              : 'Кнопка завершения появится, когда наступит конец интервала.'}
          </Text>
          <Pressable
            disabled={!canFinish}
            onPress={onFinish}
            style={[styles.finishButton, !canFinish && styles.finishButtonDisabled]}
          >
            <Text style={styles.finishButtonText}>
              {canFinish ? 'Завершил плитку' : 'Ждём конец интервала'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    elevation: 100,
    backgroundColor: 'rgba(2, 8, 18, 0.94)',
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  card: {
    borderRadius: 30,
    padding: 22,
    gap: 16,
    backgroundColor: '#0D1A2D',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  eyebrow: {
    color: '#F8B259',
    fontSize: 12,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  title: {
    color: '#F4F7FB',
    fontSize: 32,
    fontWeight: '800',
  },
  subtitle: {
    color: '#B8C6D8',
    fontSize: 15,
    lineHeight: 22,
  },
  metaGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  metaCard: {
    flex: 1,
    borderRadius: 20,
    padding: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
    gap: 4,
  },
  metaLabel: {
    color: '#88A1C1',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  metaValue: {
    color: '#F4F7FB',
    fontSize: 16,
    fontWeight: '700',
  },
  statusCard: {
    borderRadius: 22,
    padding: 16,
    gap: 8,
    backgroundColor: 'rgba(248,178,89,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(248,178,89,0.22)',
  },
  statusTitle: {
    color: '#FFF3E2',
    fontSize: 18,
    fontWeight: '800',
  },
  statusText: {
    color: '#D6E0ED',
    fontSize: 14,
    lineHeight: 21,
  },
  statusHint: {
    color: '#F8B259',
    fontSize: 14,
    fontWeight: '700',
  },
  footer: {
    gap: 12,
  },
  footerText: {
    color: '#A7B6CB',
    fontSize: 14,
    lineHeight: 21,
  },
  finishButton: {
    borderRadius: 18,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8B259',
  },
  finishButtonDisabled: {
    backgroundColor: '#43566E',
  },
  finishButtonText: {
    color: '#111A29',
    fontSize: 15,
    fontWeight: '800',
  },
});
