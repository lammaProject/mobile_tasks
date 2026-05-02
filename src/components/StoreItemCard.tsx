import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { StoreItem } from '../types';

interface StoreItemCardProps {
  item: StoreItem;
  availablePoints: number;
  purchasedCount: number;
  onRedeem: () => void;
}

export function StoreItemCard({
  item,
  availablePoints,
  purchasedCount,
  onRedeem,
}: StoreItemCardProps) {
  const canAfford = availablePoints >= item.price;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View>
          <Text style={styles.title}>{item.title}</Text>
          <Text style={styles.subtitle}>{item.subtitle}</Text>
        </View>
        <View style={[styles.pricePill, { borderColor: item.accent }]}>
          <Text style={[styles.priceText, { color: item.accent }]}>{item.price} очков</Text>
        </View>
      </View>

      <Text style={styles.description}>{item.description}</Text>

      <View style={styles.footerRow}>
        <Text style={styles.countText}>Куплено: {purchasedCount}</Text>
        <Pressable
          disabled={!canAfford}
          onPress={onRedeem}
          style={[styles.button, !canAfford && styles.buttonDisabled]}
        >
          <Text style={styles.buttonText}>{canAfford ? 'Купить' : 'Не хватает'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#0D1A2D',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    alignItems: 'flex-start',
  },
  title: {
    color: '#F4F7FB',
    fontSize: 20,
    fontWeight: '800',
  },
  subtitle: {
    color: '#8CA3C1',
    fontSize: 13,
    marginTop: 3,
  },
  pricePill: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    backgroundColor: 'rgba(255,255,255,0.03)',
  },
  priceText: {
    fontSize: 12,
    fontWeight: '800',
  },
  description: {
    color: '#D0D9E8',
    fontSize: 14,
    lineHeight: 21,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  countText: {
    color: '#8CA3C1',
    fontSize: 13,
    flex: 1,
  },
  button: {
    backgroundColor: '#F8B259',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  buttonDisabled: {
    backgroundColor: '#485A70',
  },
  buttonText: {
    color: '#111A29',
    fontSize: 14,
    fontWeight: '800',
  },
});
