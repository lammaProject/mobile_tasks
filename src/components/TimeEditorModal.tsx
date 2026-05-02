import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { LockMode } from '../types';
import { formatTime, isScheduleValid, shiftMinutes } from '../utils/time';

interface TimeEditorModalProps {
  visible: boolean;
  title: string;
  startMinutes: number;
  endMinutes: number;
  lockMode: LockMode;
  onClose: () => void;
  onSave: (startMinutes: number, endMinutes: number, lockMode: LockMode) => void;
}

interface StepperProps {
  label: string;
  value: number;
  onChange: (nextValue: number) => void;
}

function TimeStepper({ label, value, onChange }: StepperProps) {
  return (
    <View style={styles.stepperCard}>
      <Text style={styles.stepperLabel}>{label}</Text>
      <Text style={styles.stepperValue}>{formatTime(value)}</Text>
      <View style={styles.stepperControls}>
        <Pressable onPress={() => onChange(shiftMinutes(value, -60))} style={styles.controlButton}>
          <Text style={styles.controlButtonText}>-1 ч</Text>
        </Pressable>
        <Pressable onPress={() => onChange(shiftMinutes(value, -15))} style={styles.controlButton}>
          <Text style={styles.controlButtonText}>-15</Text>
        </Pressable>
        <Pressable onPress={() => onChange(shiftMinutes(value, 15))} style={styles.controlButton}>
          <Text style={styles.controlButtonText}>+15</Text>
        </Pressable>
        <Pressable onPress={() => onChange(shiftMinutes(value, 60))} style={styles.controlButton}>
          <Text style={styles.controlButtonText}>+1 ч</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function TimeEditorModal({
  visible,
  title,
  startMinutes,
  endMinutes,
  lockMode,
  onClose,
  onSave,
}: TimeEditorModalProps) {
  const [draftStart, setDraftStart] = useState(startMinutes);
  const [draftEnd, setDraftEnd] = useState(endMinutes);
  const [draftLockMode, setDraftLockMode] = useState<LockMode>(lockMode);

  useEffect(() => {
    if (!visible) {
      return;
    }

    setDraftStart(startMinutes);
    setDraftEnd(endMinutes);
    setDraftLockMode(lockMode);
  }, [endMinutes, lockMode, startMinutes, visible]);

  const isValid = isScheduleValid(draftStart, draftEnd);

  return (
    <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text style={styles.sheetEyebrow}>Редактор времени</Text>
          <Text style={styles.sheetTitle}>{title}</Text>
          <Text style={styles.sheetSubtitle}>
            Задай свой интервал. Финиш должен быть позже старта в пределах того же дня.
          </Text>

          <TimeStepper label="Старт" value={draftStart} onChange={setDraftStart} />
          <TimeStepper label="Финиш" value={draftEnd} onChange={setDraftEnd} />

          <View style={styles.modeCard}>
            <Text style={styles.modeTitle}>Фокус-блокировка</Text>
            <Text style={styles.modeSubtitle}>
              Когда режим включён, во время сессии приложение перекрывает остальной интерфейс и
              фиксирует выход в фон.
            </Text>

            <View style={styles.modeRow}>
              <Pressable
                onPress={() => setDraftLockMode('none')}
                style={[
                  styles.modeButton,
                  draftLockMode === 'none' && styles.modeButtonActive,
                ]}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    draftLockMode === 'none' && styles.modeButtonTextActive,
                  ]}
                >
                  Выключена
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setDraftLockMode('focus')}
                style={[
                  styles.modeButton,
                  draftLockMode === 'focus' && styles.modeButtonActive,
                ]}
              >
                <Text
                  style={[
                    styles.modeButtonText,
                    draftLockMode === 'focus' && styles.modeButtonTextActive,
                  ]}
                >
                  Включена
                </Text>
              </Pressable>
            </View>
          </View>

          {!isValid ? (
            <Text style={styles.errorText}>Финиш должен идти позже старта.</Text>
          ) : null}

          <View style={styles.footerRow}>
            <Pressable onPress={onClose} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Отмена</Text>
            </Pressable>
            <Pressable
              disabled={!isValid}
              onPress={() => onSave(draftStart, draftEnd, draftLockMode)}
              style={[styles.primaryButton, !isValid && styles.primaryButtonDisabled]}
            >
              <Text style={styles.primaryButtonText}>Сохранить</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4,9,18,0.72)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: '#F7F2EA',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 28,
    gap: 14,
  },
  sheetEyebrow: {
    color: '#9F5F16',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  sheetTitle: {
    color: '#1B1822',
    fontSize: 28,
    fontWeight: '800',
  },
  sheetSubtitle: {
    color: '#5D5964',
    fontSize: 14,
    lineHeight: 21,
  },
  stepperCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    gap: 12,
  },
  modeCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    gap: 12,
  },
  stepperLabel: {
    color: '#665E6A',
    fontSize: 13,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  stepperValue: {
    color: '#1B1822',
    fontSize: 30,
    fontWeight: '800',
  },
  stepperControls: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  controlButton: {
    backgroundColor: '#F0E7DC',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  controlButtonText: {
    color: '#1B1822',
    fontSize: 13,
    fontWeight: '700',
  },
  modeTitle: {
    color: '#1B1822',
    fontSize: 18,
    fontWeight: '800',
  },
  modeSubtitle: {
    color: '#5D5964',
    fontSize: 14,
    lineHeight: 20,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modeButton: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#D8CCBE',
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F7F2EA',
  },
  modeButtonActive: {
    backgroundColor: '#1B1822',
    borderColor: '#1B1822',
  },
  modeButtonText: {
    color: '#4A414B',
    fontSize: 14,
    fontWeight: '700',
  },
  modeButtonTextActive: {
    color: '#FFF8EF',
  },
  errorText: {
    color: '#BE3A3A',
    fontSize: 13,
    lineHeight: 19,
  },
  footerRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  secondaryButton: {
    flex: 1,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#CFBEA8',
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    color: '#4A414B',
    fontSize: 14,
    fontWeight: '700',
  },
  primaryButton: {
    flex: 1,
    borderRadius: 18,
    backgroundColor: '#1B1822',
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.45,
  },
  primaryButtonText: {
    color: '#FFF8EF',
    fontSize: 14,
    fontWeight: '700',
  },
});
