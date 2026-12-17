import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, FlatList } from 'react-native';
import { confirmAction } from '../lib/dialog';
import { Ionicons } from '@expo/vector-icons';
import { useApp, localDate, useStored } from '../lib/shared';

type Item = { id: string; title: string };
type DoneMap = Record<string, string[]>;

type Props = {
  title: string;
  subtitle: string;
  storageKey: string;
  defaults: string[];
  placeholder: string;
  onProgress?: (pct: number) => void;
  showProgress?: boolean;
};

const LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const BAR_H = 44;

export default function Checklist({ title, subtitle, storageKey, defaults, placeholder, onProgress, showProgress = true }: Props) {
  const { C, ui } = useApp();
  const [items, setItems] = useStored<Item[]>(
    storageKey + '_items',
    defaults.map((t, i) => ({ id: 'd' + i, title: t }))
  );
  const [done, setDone] = useStored<DoneMap>(storageKey + '_done', {});
  const [text, setText] = useState('');

  const today = localDate();
  const doneToday = done[today] ?? [];
  const count = items.filter((i) => doneToday.includes(i.id)).length;
  const percent = items.length ? Math.round((count / items.length) * 100) : 0;

  // ব্যাকগ্রাউন্ডের জন্য: শুধু মূল (ডিফল্ট) আইটেমের শতাংশ জানানো
  const core = items.filter((i) => i.id.startsWith('d'));
  const base = core.length ? core : items;
  const corePct = base.length ? Math.round((base.filter((i) => doneToday.includes(i.id)).length / base.length) * 100) : 0;
  useEffect(() => {
    onProgress?.(corePct);
  }, [corePct]);

  // রাত ১২টা পেরোলে তারিখ নিজে বদলাতে প্রতি মিনিটে পেজ নতুন করে আঁকা হয়
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = localDate(d);
    const ids = done[key] ?? [];
    const c = items.filter((it) => ids.includes(it.id)).length;
    return { key, letter: LETTERS[d.getDay()], count: c, pct: items.length ? c / items.length : 0 };
  });
  const weekDone = week.reduce((a, w) => a + w.count, 0);

  const toggle = (id: string) => {
    const next = doneToday.includes(id) ? doneToday.filter((x) => x !== id) : [...doneToday, id];
    setDone({ ...done, [today]: next });
  };
  const add = () => {
    const t = text.trim();
    if (!t) return;
    setItems([...items, { id: Date.now().toString(), title: t }]);
    setText('');
  };
  const remove = (item: Item) =>
    confirmAction('Delete item?', item.title, 'Delete', () => setItems((prev) => prev.filter((i) => i.id !== item.id)));

  return (
    <View style={{ flex: 1 }}>
      <Text style={ui.title}>{title}</Text>
      <Text style={ui.sub}>{subtitle}</Text>

      {showProgress && (
        <View style={ui.card}>
          <View style={ui.rowBetween}>
            <Text style={ui.cardLabel}>Today</Text>
            <Text style={[ui.cardLabel, { color: C.accent }]}>{percent}%</Text>
          </View>
          <View style={ui.barBg}>
            <View style={[ui.barFill, { width: `${percent}%` }]} />
          </View>
          <Text style={ui.sub}>
            {count} of {items.length} done
          </Text>
        </View>
      )}

      <View style={[ui.card, { marginTop: showProgress ? 12 : 18, paddingVertical: 12 }]}>
        <View style={ui.rowBetween}>
          <Text style={ui.cardLabel}>Last 7 days</Text>
          <Text style={ui.sub}>
            {weekDone} / {items.length * 7}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', marginTop: 10 }}>
          {week.map((w) => (
            <View key={w.key} style={{ flex: 1, alignItems: 'center' }}>
              <View style={{ width: 18, height: BAR_H, backgroundColor: C.border, borderRadius: 6, justifyContent: 'flex-end', overflow: 'hidden' }}>
                <View style={{ height: w.pct * BAR_H, backgroundColor: w.key === today ? C.accent : C.accentDim, borderRadius: 6 }} />
              </View>
              <Text style={{ color: w.key === today ? C.accent : C.sub, fontSize: 11, marginTop: 4 }}>{w.letter}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={ui.inputRow}>
        <TextInput
          style={ui.input}
          placeholder={placeholder}
          placeholderTextColor={C.sub}
          value={text}
          onChangeText={setText}
          onSubmitEditing={add}
        />
        <Pressable style={ui.addBtn} onPress={add}>
          <Ionicons name="add" size={26} color={C.onAccent} />
        </Pressable>
      </View>

      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={{ paddingBottom: 90 }}
        ListEmptyComponent={<Text style={ui.empty}>Nothing here yet. Add your first item.</Text>}
        renderItem={({ item }) => {
          const isDone = doneToday.includes(item.id);
          const color = isDone ? C.accent : C.danger;
          return (
            <View style={[ui.task, { borderLeftWidth: 4, borderLeftColor: color, paddingVertical: 4, paddingLeft: 14, paddingRight: 4 }]}>
              <Pressable onPress={() => toggle(item.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <Ionicons name={isDone ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={color} />
                <Text style={[ui.taskText, isDone && ui.taskDone]}>{item.title}</Text>
              </Pressable>
              <Pressable onPress={() => remove(item)} style={{ padding: 12 }}>
                <Ionicons name="trash-outline" size={20} color={C.sub} />
              </Pressable>
            </View>
          );
        }}
      />
    </View>
  );
}