import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useApp } from '../lib/shared';
import Checklist from './Checklist';

// নিচ থেকে ওঠা হালকা আভা (গ্রেডিয়েন্টের মতো) + ঝাপসা ইমোজি
function Glow({ color, opacity, emoji }: { color: string; opacity: number; emoji: string }) {
  if (opacity <= 0.02) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -20, right: -20, top: 0, bottom: 0, opacity }}>
      <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: color, opacity: 0.04 }} />
      {Array.from({ length: 8 }, (_, i) => (
        <View
          key={i}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${(i + 1) * 12}%`, backgroundColor: color, opacity: 0.025 }}
        />
      ))}
      <Text style={{ position: 'absolute', bottom: 8, left: 0, right: 0, textAlign: 'center', fontSize: 52, opacity: 0.22, letterSpacing: 8 }}>
        {emoji}
      </Text>
    </View>
  );
}

export default function Prayer() {
  const { C } = useApp();
  const [mode, setMode] = useState<'prayers' | 'islamic'>('prayers');
  const [pct, setPct] = useState(0); // আজকের ওয়াক্তের শতাংশ

  const p = Math.max(0, Math.min(100, pct)) / 100;

  return (
    <View style={{ flex: 1 }}>
      {/* ০ ওয়াক্ত = আগুন, ৫ ওয়াক্ত = বাগান, মাঝখানে মিশ্রণ */}
      <Glow color="#FF5A1F" opacity={1 - p} emoji="🔥🔥🔥🔥" />
      <Glow color="#2ECC71" opacity={p} emoji="🌿🌳🌸🌳🌿" />

      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
        {(
          [
            { key: 'prayers', label: 'Prayers' },
            { key: 'islamic', label: 'Islamic study' },
          ] as const
        ).map((m) => {
          const active = mode === m.key;
          return (
            <Pressable
              key={m.key}
              onPress={() => setMode(m.key)}
              style={{
                flex: 1,
                paddingVertical: 10,
                borderRadius: 12,
                alignItems: 'center',
                backgroundColor: active ? C.accent : C.card,
                borderWidth: 1,
                borderColor: active ? C.accent : C.border,
              }}
            >
              <Text style={{ color: active ? C.onAccent : C.text, fontWeight: '700' }}>{m.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {mode === 'prayers' ? (
        <Checklist
          key="prayers"
          title="Prayer"
          subtitle="Daily prayers, nafl and zikr"
          storageKey="prayer"
          defaults={['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']}
          placeholder="Add nafl / zikr..."
          onProgress={setPct}
          showProgress={false}
        />
      ) : (
        <Checklist
          key="islamic"
          title="Islamic study"
          subtitle="Quran, hadith and Islamic books"
          storageKey="islamic"
          defaults={[]}
          placeholder="e.g. Quran 1 page"
        />
      )}
    </View>
  );
}