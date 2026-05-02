import { LinearGradient } from 'expo-linear-gradient';
import type { GestureResponderHandlers } from 'react-native';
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
  onEditTime: () => void;
  onPrimaryAction: () => void;
  dragHandleProps?: GestureResponderHandlers;
  isDragging?: boolean;
}

function getPhaseCopy(
  definition: ActivityDefinition,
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
        eyebrow: 'Пора завершать',
        headline: 'Время вышло, подтверди завершение',
        ctaLabel: 'Завершил',
        isActionEnabled: true,
        isClosed: false,
      };
    case 'missed':
      return {
        eyebrow: 'Просрочено',
        headline: 'Пользователь не начал задачу вовремя',
        ctaLabel: null,
        isActionEnabled: false,
        isClosed: true,
      };
    case 'completed':
      return {
        eyebrow: 'Готово',
        headline: session.finishedAt
          ? `Ритм +${definition.rewardPoints}. Закрыто в ${session.finishedAt.slice(11, 16)}`
          : `Ритм +${definition.rewardPoints}. Слот ушёл в статистику`,
        ctaLabel: null,
        isActionEnabled: false,
        isClosed: true,
      };
    case 'skipped':
      return {
        eyebrow: 'Закрыто',
        headline: 'Старая запись из предыдущей версии',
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
  onEditTime,
  onPrimaryAction,
  dragHandleProps,
  isDragging = false,
}: ActivityCardProps) {
  const copy = getPhaseCopy(definition, phase, settings, session, now);
  const isMissed = phase === 'missed';
  const isArchived = phase === 'completed' || phase === 'skipped' || isMissed;
  const gradientColors = isMissed
    ? (['#8F2E39', '#2E1218'] as const)
    : definition.palette.gradient;
  const glowStyle = isArchived
    ? styles.closedShadow
    : {
        shadowColor: definition.palette.glow,
      };

  return (
    <LinearGradient
      colors={gradientColors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.card, glowStyle, isDragging && styles.cardDragging]}
    >
      <View style={styles.orbPrimary} />
      <View style={styles.orbSecondary} />

      <View style={styles.headerRow}>
        <View
          style={[
            styles.tag,
            {
              backgroundColor: isMissed ? 'rgba(255,255,255,0.14)' : definition.palette.tagBackground,
            },
          ]}
        >
          <Text
            style={[
              styles.tagText,
              {
                color: isMissed ? '#FFD0D0' : definition.palette.accent,
              },
            ]}
          >
            {copy.eyebrow}
          </Text>
        </View>

        <View style={styles.dragHandle} {...dragHandleProps}>
          <View style={styles.dragBar} />
          <View style={styles.dragBar} />
          <View style={styles.dragBar} />
        </View>
      </View>

      <Text style={styles.title}>{definition.title}</Text>
      <Text style={styles.subtitle}>{definition.subtitle}</Text>
      <Text style={styles.description}>{definition.description}</Text>

      {settings.lockMode === 'focus' ? (
        <View style={styles.focusPill}>
          <Text style={styles.focusPillText}>Фокус-блокировка включена</Text>
        </View>
      ) : null}

      <View style={styles.timeRow}>
        <Pressable onPress={onEditTime} style={({ pressed }) => [styles.timeBlock, pressed && styles.timeBlockPressed]}>
          <Text style={styles.timeLabel}>Интервал</Text>
          <Text style={styles.timeValue}>
            {formatTime(settings.startMinutes)} - {formatTime(settings.endMinutes)}
          </Text>
        </Pressable>
        <View style={styles.timeBlock}>
          <Text style={styles.timeLabel}>Статус</Text>
          <Text style={styles.timeValue}>{copy.headline}</Text>
        </View>
      </View>

      {copy.ctaLabel ? (
        <Pressable
          disabled={!copy.isActionEnabled || isDragging}
          onPress={onPrimaryAction}
          style={[styles.actionButton, (!copy.isActionEnabled || isDragging) && styles.actionButtonDisabled]}
        >
          <Text style={styles.actionButtonText}>{copy.ctaLabel}</Text>
        </Pressable>
      ) : (
        <View style={[styles.placeholderButton, isMissed && styles.placeholderButtonMissed]}>
          <Text style={styles.placeholderText}>
            {isMissed
              ? 'Задача не началась в срок и не попала в статистику'
              : copy.isClosed
                ? 'Плитка закрыта до следующего дня'
                : 'Ждём нужный момент'}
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
  cardDragging: {
    opacity: 0.96,
  },
  closedShadow: {
    shadowColor: '#0F1826',
    shadowOpacity: 0.16,
    elevation: 4,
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
  dragHandle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(7,17,31,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dragBar: {
    width: 16,
    height: 2,
    borderRadius: 999,
    backgroundColor: '#F5F7FB',
    opacity: 0.92,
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
  focusPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: 'rgba(7,17,31,0.26)',
  },
  focusPillText: {
    color: '#FFF2CF',
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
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
  timeBlockPressed: {
    backgroundColor: 'rgba(7,17,31,0.34)',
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
  placeholderButtonMissed: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  placeholderText: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
