import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type {
  ActivityDefinition,
  ActivityPhase,
  ActivitySettings,
  SessionRecord,
} from '../types';
import { formatTime, getMinutesSinceMidnight } from '../utils/time';

interface ActivityCardProps {
  definition: ActivityDefinition;
  settings: ActivitySettings;
  session: SessionRecord;
  phase: ActivityPhase;
  now: Date;
  onEdit: () => void;
  onPrimaryAction: () => void;
}

function getPhaseCopy(
  phase: ActivityPhase,
  settings: ActivitySettings,
  session: SessionRecord,
  now: Date,
): {
  eyebrow: string;
  headline: string;
  ctaLabel: string | null;
  isActionEnabled: boolean;
  isClosed: boolean;
} {
  const currentMinutes = getMinutesSinceMidnight(now);

  switch (phase) {
    case 'upcoming':
      return {
        eyebrow: 'Ожидает',
        headline: `Старт в ${formatTime(settings.startMinutes)}`,
        ctaLabel: null,
        isActionEnabled: false,
        isClosed: false,
      };
    case 'readyToStart':
      return {
        eyebrow: 'Пора включаться',
        headline: 'Подтверди начало занятия',
        ctaLabel: 'Начал',
        isActionEnabled: true,
        isClosed: false,
      };
    case 'inProgress':
      return {
        eyebrow: 'В процессе',
        headline: `До финиша ${Math.max(settings.endMinutes - currentMinutes, 0)} мин`,
        ctaLabel: null,
        isActionEnabled: false,
        isClosed: false,
      };
    case 'readyToFinish':
      return {
        eyebrow: 'Пора закрыть слот',
        headline: 'Время вышло, зафиксируй завершение',
        ctaLabel: 'Завершил',
        isActionEnabled: true,
        isClosed: false,
      };
    case 'overdueStart':
      return {
        eyebrow: 'Окно ушло',
        headline: 'Сессию можно отправить в пропуск',
        ctaLabel: 'Пропустить',
        isActionEnabled: true,
        isClosed: false,
      };
    case 'completed':
      return {
        eyebrow: 'Готово',
        headline: session.finishedAt
          ? `Закрыто в ${session.finishedAt.slice(11, 16)}`
          : 'Слот ушёл в статистику',
        ctaLabel: null,
        isActionEnabled: false,
        isClosed: true,
      };
    case 'skipped':
      return {
        eyebrow: 'Пропуск',
        headline: 'Плитка убрана из активного дня',
        ctaLabel: null,
        isActionEnabled: false,
        isClosed: true,
      };
  }
}

export function ActivityCard({
  definition,
  settings,
  session,
  phase,
  now,
  onEdit,
  onPrimaryAction,
}: ActivityCardProps) {
  const copy = getPhaseCopy(phase, settings, session, now);
  const glowStyle = copy.isClosed
    ? styles.closedShadow
    : {
        shadowColor: definition.palette.glow,
      };

  return (
    <LinearGradient
      colors={definition.palette.gradient}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.card, glowStyle]}
    >
      <View style={styles.orbPrimary} />
      <View style={styles.orbSecondary} />

      <View style={styles.headerRow}>
        <View style={[styles.tag, { backgroundColor: definition.palette.tagBackground }]}>
          <Text style={[styles.tagText, { color: definition.palette.accent }]}>{copy.eyebrow}</Text>
        </View>

        <Pressable onPress={onEdit} style={styles.editButton}>
          <Text style={styles.editButtonText}>Время</Text>
        </Pressable>
      </View>

      <Text style={styles.title}>{definition.title}</Text>
      <Text style={styles.subtitle}>{definition.subtitle}</Text>
      <Text style={styles.description}>{definition.description}</Text>

      <View style={styles.timeRow}>
        <View style={styles.timeBlock}>
          <Text style={styles.timeLabel}>Окно</Text>
          <Text style={styles.timeValue}>
            {formatTime(settings.startMinutes)} - {formatTime(settings.endMinutes)}
          </Text>
        </View>
        <View style={styles.timeBlock}>
          <Text style={styles.timeLabel}>Статус</Text>
          <Text style={styles.timeValue}>{copy.headline}</Text>
        </View>
      </View>

      {copy.ctaLabel ? (
        <Pressable
          disabled={!copy.isActionEnabled}
          onPress={onPrimaryAction}
          style={[styles.actionButton, !copy.isActionEnabled && styles.actionButtonDisabled]}
        >
          <Text style={styles.actionButtonText}>{copy.ctaLabel}</Text>
        </Pressable>
      ) : (
        <View style={styles.placeholderButton}>
          <Text style={styles.placeholderText}>
            {copy.isClosed ? 'Плитка закрыта до следующего дня' : 'Ждём нужный момент'}
          </Text>
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    overflow: 'hidden',
    position: 'relative',
    borderRadius: 28,
    padding: 18,
    gap: 12,
    shadowOpacity: 0.35,
    shadowRadius: 22,
    shadowOffset: {
      width: 0,
      height: 10,
    },
    elevation: 10,
  },
  closedShadow: {
    shadowColor: '#0F1826',
    shadowOpacity: 0.12,
    elevation: 3,
  },
  orbPrimary: {
    position: 'absolute',
    top: -14,
    right: -18,
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  orbSecondary: {
    position: 'absolute',
    bottom: -24,
    left: -22,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tag: {
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tagText: {
    fontSize: 12,
    fontWeight: '700',
  },
  editButton: {
    backgroundColor: 'rgba(7,17,31,0.28)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  editButtonText: {
    color: '#F5F7FB',
    fontSize: 12,
    fontWeight: '700',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 15,
    fontWeight: '700',
  },
  description: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 14,
    lineHeight: 20,
  },
  timeRow: {
    gap: 10,
  },
  timeBlock: {
    backgroundColor: 'rgba(7,17,31,0.22)',
    borderRadius: 18,
    padding: 12,
    gap: 4,
  },
  timeLabel: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  timeValue: {
    color: '#F8FBFF',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 21,
  },
  actionButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButtonDisabled: {
    opacity: 0.5,
  },
  actionButtonText: {
    color: '#111A29',
    fontSize: 15,
    fontWeight: '800',
  },
  placeholderButton: {
    borderRadius: 18,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  placeholderText: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 14,
    fontWeight: '600',
  },
});
