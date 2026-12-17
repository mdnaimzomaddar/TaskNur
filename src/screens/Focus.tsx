import { useEffect, useState } from 'react';
import { View, Text, Pressable, Animated, Easing, useWindowDimensions } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useApp } from '../lib/shared';
import { useFocus, LABEL, fmtClock } from '../lib/focus';
import type { Phase } from '../lib/focus';

const phaseColor = (p: Phase, accent: string) => (p === 'focus' ? accent : p === 'break' ? '#4DA3FF' : '#B388FF');

const keepOn = () => {
  try {
    (activateKeepAwakeAsync('focus') as any)?.catch?.(() => {});
  } catch {}
};
const keepOff = () => {
  try {
    (deactivateKeepAwake('focus') as any)?.catch?.(() => {});
  } catch {}
};

export default function FocusScreen({ onClose }: { onClose: () => void }) {
  const { C, ui } = useApp();
  const f = useFocus();
  const { width } = useWindowDimensions();
  const SIZE = Math.min(300, width - 80);
  const STROKE = 12;
  const R = (SIZE - STROKE) / 2;
  const CIRC = 2 * Math.PI * R;
  const color = phaseColor(f.phase, C.accent);
  const running = f.status === 'running';

  // শ্বাসের মতো ওঠানামা করা আভা
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!running) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [running]);
  const glowScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const glowOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.1, 0.3] });

  // টাইমার চলার সময় স্ক্রিন জাগিয়ে রাখা
  useEffect(() => {
    if (running) keepOn();
    else keepOff();
    return () => keepOff();
  }, [running]);

  const emoji = f.phase !== 'focus' ? '☕' : f.progress < 0.25 ? '🌱' : f.progress < 0.6 ? '🌿' : '🌳';
  const grow = f.phase === 'focus' ? 0.85 + 0.35 * f.progress : 1;
  const filledDots = f.phase === 'long' ? 4 : f.cycle % 4;

  const circleBtn = {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={ui.rowBetween}>
        <Text style={[ui.title, { fontSize: 24 }]}>Focus</Text>
        <Pressable onPress={onClose} style={{ padding: 8 }}>
          <Ionicons name="chevron-down" size={28} color={C.text} />
        </Pressable>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 14 }}>
        {(['focus', 'break', 'long'] as const).map((p) => {
          const active = f.phase === p;
          return (
            <Pressable
              key={p}
              onPress={() => f.choosePhase(p)}
              style={{
                paddingVertical: 7,
                paddingHorizontal: 14,
                borderRadius: 18,
                backgroundColor: active ? phaseColor(p, C.accent) : C.card,
                borderWidth: 1,
                borderColor: active ? phaseColor(p, C.accent) : C.border,
              }}
            >
              <Text style={{ color: active ? '#0F1115' : C.sub, fontWeight: '700', fontSize: 12 }}>{LABEL[p]}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: SIZE, height: SIZE, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View
            style={{
              position: 'absolute',
              width: SIZE,
              height: SIZE,
              borderRadius: SIZE / 2,
              backgroundColor: color,
              opacity: glowOpacity,
              transform: [{ scale: glowScale }],
            }}
          />
          <Svg width={SIZE} height={SIZE} style={{ position: 'absolute' }}>
            <Circle cx={SIZE / 2} cy={SIZE / 2} r={R} stroke={C.border} strokeWidth={STROKE} fill="none" />
            <Circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              stroke={color}
              strokeWidth={STROKE}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${CIRC}`}
              strokeDashoffset={CIRC * (1 - f.progress)}
              rotation={-90}
              originX={SIZE / 2}
              originY={SIZE / 2}
            />
          </Svg>
          <Text style={{ fontSize: 46, transform: [{ scale: grow }], marginBottom: 4 }}>{emoji}</Text>
          <Text style={{ color: C.text, fontSize: 52, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{fmtClock(f.remaining)}</Text>
          <Text style={{ color: C.sub, fontSize: 14, marginTop: 2 }}>
            {f.status === 'paused' ? 'Paused' : f.status === 'idle' ? 'Ready' : LABEL[f.phase]}
          </Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 22 }}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i < filledDots ? C.accent : C.border }} />
          ))}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 26, marginTop: 26 }}>
          <Pressable onPress={f.reset} disabled={f.status === 'idle'} style={[circleBtn, { opacity: f.status === 'idle' ? 0.4 : 1 }]}>
            <Ionicons name="refresh" size={22} color={C.text} />
          </Pressable>
          <Pressable
            onPress={running ? f.pause : f.start}
            style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name={running ? 'pause' : 'play'} size={36} color="#0F1115" style={{ marginLeft: running ? 0 : 4 }} />
          </Pressable>
          <Pressable onPress={f.skip} style={circleBtn}>
            <Ionicons name="play-skip-forward" size={22} color={C.text} />
          </Pressable>
        </View>
      </View>

      <View style={{ alignItems: 'center', paddingBottom: 12 }}>
        <Text style={{ color: C.text, fontWeight: '600' }}>
          Today: {f.stats.sessions} {f.stats.sessions === 1 ? 'session' : 'sessions'} · {f.stats.minutes} min
        </Text>
        <Text style={[ui.sub, { marginTop: 4, textAlign: 'center' }]}>You can close this screen. The timer keeps running.</Text>
      </View>
    </View>
  );
}

// ভাসমান বাটন (টাইমার চললে বাকি সময় দেখায়)
export function FocusFab({ onPress }: { onPress: () => void }) {
  const { C } = useApp();
  const f = useFocus();
  const active = f.status !== 'idle';
  const color = phaseColor(f.phase, C.accent);
  return (
    <Pressable
      onPress={onPress}
      style={{
        position: 'absolute',
        right: 14,
        bottom: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        height: 56,
        minWidth: 56,
        paddingHorizontal: active ? 18 : 0,
        borderRadius: 28,
        backgroundColor: color,
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.3,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 3 },
      }}
    >
      <Ionicons name={f.status === 'paused' ? 'pause' : 'timer-outline'} size={26} color="#0F1115" />
      {active && <Text style={{ color: '#0F1115', fontWeight: '800', fontSize: 16 }}>{fmtClock(f.remaining)}</Text>}
    </Pressable>
  );
}