import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, Keyboard } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp, useStored, localDate, addDays, prettyDay, fmt12, calcStreaks } from '../lib/shared';
import { scheduleOnce, cancelNotif, whenOf } from '../lib/notify';
import { confirmAction } from '../lib/dialog';

type Prio = 0 | 1 | 2 | 3;
type Task = { id: string; title: string; done: boolean; date: string; time?: string; priority?: Prio };

const PRIO: Record<Prio, { label: string; color: string }> = {
  0: { label: 'Normal', color: '#8A91A0' },
  1: { label: 'Low', color: '#4DA3FF' },
  2: { label: 'Medium', color: '#FFB020' },
  3: { label: 'High', color: '#FF5C5C' },
};
const PRIO_ORDER: Prio[] = [0, 1, 2, 3];

function TaskRow({
  t,
  showDate,
  onToggle,
  onDelete,
}: {
  t: Task;
  showDate?: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { C, ui } = useApp();
  const p: Prio = t.priority ?? 0;
  const color = t.done ? C.accent : PRIO[p].color;
  const meta: string[] = [];
  if (showDate) meta.push(prettyDay(t.date));
  if (t.time) {
    const [h, m] = t.time.split(':').map(Number);
    meta.push('🔔 ' + fmt12(h, m));
  }
  return (
    <View style={[ui.task, { borderLeftWidth: 4, borderLeftColor: color, paddingVertical: 4, paddingLeft: 14, paddingRight: 4 }]}>
      <Pressable onPress={onToggle} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
        <Ionicons name={t.done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={color} />
        <View style={{ flex: 1 }}>
          <Text style={[ui.taskText, t.done && ui.taskDone]}>{t.title}</Text>
          {(meta.length > 0 || p > 0) && (
            <Text style={{ color: C.sub, fontSize: 12, marginTop: 2 }}>
              {meta.join('   ')}
              {p > 0 ? (
                <Text style={{ color: PRIO[p].color, fontWeight: '700' }}>
                  {meta.length ? '   ' : ''}● {PRIO[p].label}
                </Text>
              ) : null}
            </Text>
          )}
        </View>
      </Pressable>
      <Pressable onPress={onDelete} style={{ padding: 12 }}>
        <Ionicons name="trash-outline" size={20} color={C.sub} />
      </Pressable>
    </View>
  );
}

export default function Today() {
  const { C, ui } = useApp();
  const [tasks, setTasks] = useStored<Task[]>('tasks', []);
  const [text, setText] = useState('');
  const [day, setDay] = useState<'today' | 'tomorrow'>('today');
  const [picking, setPicking] = useState(false);

  // রাত ১২টা পেরোলে তারিখ নিজে বদলাতে প্রতি মিনিটে পেজ নতুন করে আঁকা হয়
  const [, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 60000);
    return () => clearInterval(id);
  }, []);

  const today = localDate();
  const tomorrow = localDate(addDays(1));
  const yesterday = localDate(addDays(-1));
  const pr = (t: Task) => t.priority ?? 0;

  const todayList = tasks.filter((t) => t.date === today).sort((a, b) => pr(b) - pr(a));
  const overdue = tasks.filter((t) => t.date === yesterday && !t.done); // এক দিন পরে হোম থেকে সরে যায়, ইতিহাসে থাকে
  const upcoming = tasks.filter((t) => t.date > today).sort((a, b) => pr(b) - pr(a));
  const upDates = Array.from(new Set(upcoming.map((t) => t.date))).sort();

  const doneCount = todayList.filter((t) => t.done).length;
  const percent = todayList.length ? Math.round((doneCount / todayList.length) * 100) : 0;
  const streak = calcStreaks(tasks).current;

  // + চাপলে আগে প্রায়োরিটির অপশন দেখায়
  const openPicker = () => {
    if (!text.trim()) return;
    Keyboard.dismiss();
    setPicking(true);
  };

  const commit = (p: Prio) => {
    const title = text.trim();
    if (!title) return;
    setTasks((prev) => [
      ...prev,
      { id: Date.now().toString(), title, done: false, date: day === 'tomorrow' ? tomorrow : today, priority: p },
    ]);
    setText('');
    setPicking(false);
  };

  const toggle = (t: Task) => {
    const next = !t.done;
    setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: next } : x)));
    if (next) {
      cancelNotif('task-' + t.id);
    } else if (t.time) {
      const when = whenOf(t.date, t.time);
      if (when.getTime() > Date.now()) scheduleOnce(t.id, t.title, when);
    }
  };

  const remove = (t: Task) =>
    confirmAction('Delete task?', t.title, 'Delete', () => {
      cancelNotif('task-' + t.id);
      setTasks((prev) => prev.filter((x) => x.id !== t.id));
    });

  return (
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 90 }}>
      <Text style={ui.title}>Today</Text>
      <Text style={ui.sub}>{new Date().toDateString()}</Text>
      <Text style={[ui.sub, { color: C.accent, fontWeight: '600' }]}>🔥 {streak} day streak</Text>

      <View style={ui.card}>
        <View style={ui.rowBetween}>
          <Text style={ui.cardLabel}>Daily progress</Text>
          <Text style={[ui.cardLabel, { color: C.accent }]}>{percent}%</Text>
        </View>
        <View style={ui.barBg}>
          <View style={[ui.barFill, { width: `${percent}%` }]} />
        </View>
        <Text style={ui.sub}>
          {doneCount} of {todayList.length} tasks done
        </Text>
      </View>

      <View style={ui.inputRow}>
        <TextInput
          style={ui.input}
          placeholder="Add a new task..."
          placeholderTextColor={C.sub}
          value={text}
          onChangeText={(v) => {
            setText(v);
            if (picking) setPicking(false);
          }}
          onSubmitEditing={openPicker}
        />
        <Pressable style={ui.addBtn} onPress={openPicker}>
          <Ionicons name="add" size={26} color={C.onAccent} />
        </Pressable>
      </View>

      {/* Today | Tomorrow */}
      <View
        style={{
          alignSelf: 'center',
          flexDirection: 'row',
          backgroundColor: C.card,
          borderRadius: 22,
          borderWidth: 1,
          borderColor: C.border,
          padding: 3,
          marginTop: -6,
        }}
      >
        {(
          [
            { key: 'today', label: 'Today' },
            { key: 'tomorrow', label: 'Tomorrow' },
          ] as const
        ).map((o) => {
          const active = day === o.key;
          return (
            <Pressable
              key={o.key}
              onPress={() => setDay(o.key)}
              style={{ paddingVertical: 8, paddingHorizontal: 24, borderRadius: 19, backgroundColor: active ? C.accent : 'transparent' }}
            >
              <Text style={{ color: active ? C.onAccent : C.text, fontWeight: '700', fontSize: 13 }}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>

      {/* প্রায়োরিটি বাছাই */}
      {picking && (
        <View style={[ui.card, { marginTop: 14 }]}>
          <View style={ui.rowBetween}>
            <View>
              <Text style={ui.cardLabel}>Choose priority</Text>
              <Text style={[ui.sub, { marginTop: 2 }]}>Adding to {day === 'tomorrow' ? 'tomorrow' : 'today'}</Text>
            </View>
            <Pressable onPress={() => setPicking(false)} style={{ padding: 6 }}>
              <Ionicons name="close" size={22} color={C.sub} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
            {PRIO_ORDER.map((p) => (
              <Pressable
                key={p}
                onPress={() => commit(p)}
                style={{
                  flex: 1,
                  alignItems: 'center',
                  gap: 6,
                  paddingVertical: 12,
                  borderRadius: 14,
                  borderWidth: 1.5,
                  borderColor: PRIO[p].color,
                }}
              >
                <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: PRIO[p].color }} />
                <Text style={{ color: C.text, fontWeight: '600', fontSize: 12 }}>{PRIO[p].label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {overdue.length > 0 && (
        <>
          <Text style={[ui.section, { color: C.danger }]}>MISSED YESTERDAY</Text>
          {overdue.map((t) => (
            <TaskRow key={t.id} t={t} showDate onToggle={() => toggle(t)} onDelete={() => remove(t)} />
          ))}
        </>
      )}

      <Text style={ui.section}>TODAY</Text>
      {todayList.length === 0 && <Text style={[ui.empty, { marginTop: 10, marginBottom: 10 }]}>No tasks for today. Add your first one.</Text>}
      {todayList.map((t) => (
        <TaskRow key={t.id} t={t} onToggle={() => toggle(t)} onDelete={() => remove(t)} />
      ))}

      {upDates.map((d) => (
        <View key={d}>
          <Text style={ui.section}>{prettyDay(d).toUpperCase()}</Text>
          {upcoming
            .filter((t) => t.date === d)
            .map((t) => (
              <TaskRow key={t.id} t={t} onToggle={() => toggle(t)} onDelete={() => remove(t)} />
            ))}
        </View>
      ))}
    </ScrollView>
  );
}