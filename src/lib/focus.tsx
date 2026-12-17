import AsyncStorage from "@react-native-async-storage/async-storage";
import type { ReactNode } from "react";
import { createContext, useContext, useEffect, useState } from "react";
import { Vibration } from "react-native";
import { cancelNotif, ensurePermission, scheduleFocusEnd } from "./notify";
import { localDate, useApp } from "./shared";

export type Phase = "focus" | "break" | "long";
type Status = "idle" | "running" | "paused";
type St = {
  phase: Phase;
  status: Status;
  endAt: number;
  left: number;
  cycle: number;
};

export const LABEL: Record<Phase, string> = {
  focus: "Focus",
  break: "Short break",
  long: "Long break",
};
const INITIAL: St = {
  phase: "focus",
  status: "idle",
  endAt: 0,
  left: 0,
  cycle: 0,
};

export const fmtClock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  const m = Math.floor(s / 60);
  return `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

export type FocusApi = {
  phase: Phase;
  status: Status;
  remaining: number;
  total: number;
  progress: number;
  cycle: number;
  stats: { sessions: number; minutes: number };
  start: () => void;
  pause: () => void;
  reset: () => void;
  skip: () => void;
  choosePhase: (p: Phase) => void;
};

const Ctx = createContext<FocusApi | null>(null);

export function useFocus(): FocusApi {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFocus must be used inside FocusProvider");
  return v;
}

export function FocusProvider({ children }: { children: ReactNode }) {
  const { settings } = useApp();
  const [st, setSt] = useState<St>(INITIAL);
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  const [stats, setStats] = useState({ sessions: 0, minutes: 0 });

  const durationOf = (p: Phase) =>
    (p === "focus"
      ? settings.focusMin
      : p === "break"
        ? settings.breakMin
        : settings.longMin) * 60000;

  const loadStats = async () => {
    try {
      const raw = await AsyncStorage.getItem("focus_log");
      const log = raw ? JSON.parse(raw) : {};
      setStats(log[localDate()] ?? { sessions: 0, minutes: 0 });
    } catch {}
  };

  const logSession = async (minutes: number) => {
    try {
      const raw = await AsyncStorage.getItem("focus_log");
      const log = raw ? JSON.parse(raw) : {};
      const d = localDate();
      const cur = log[d] ?? { sessions: 0, minutes: 0 };
      log[d] = { sessions: cur.sessions + 1, minutes: cur.minutes + minutes };
      await AsyncStorage.setItem("focus_log", JSON.stringify(log));
    } catch {}
    loadStats();
  };

  // শুরুতে আগের অবস্থা ফিরিয়ে আনা
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem("focus_state");
        if (raw) setSt({ ...INITIAL, ...JSON.parse(raw) });
      } catch {}
      await loadStats();
      setNow(Date.now());
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (loaded)
      AsyncStorage.setItem("focus_state", JSON.stringify(st)).catch(() => {});
  }, [st, loaded]);

  // চলার সময় প্রতি ০.২৫ সেকেন্ডে সময় মিলিয়ে নেওয়া
  useEffect(() => {
    if (st.status !== "running") return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [st.status]);

  const finish = () => {
    cancelNotif("focus-end");
    Vibration.vibrate([0, 400, 200, 400]);
    if (st.phase === "focus") {
      logSession(settings.focusMin);
      const cycle = st.cycle + 1;
      setSt({
        phase: cycle % 4 === 0 ? "long" : "break",
        status: "idle",
        endAt: 0,
        left: 0,
        cycle,
      });
    } else {
      setSt({
        phase: "focus",
        status: "idle",
        endAt: 0,
        left: 0,
        cycle: st.phase === "long" ? 0 : st.cycle,
      });
    }
  };

  useEffect(() => {
    if (st.status === "running" && now >= st.endAt) finish();
  }, [now, st]);

  const total = durationOf(st.phase);
  const remaining =
    st.status === "running"
      ? Math.max(0, st.endAt - now)
      : st.status === "paused"
        ? st.left
        : total;
  const progress = total ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0;

  const start = async () => {
    const left = st.status === "paused" ? st.left : total;
    const endAt = Date.now() + left;
    setNow(Date.now());
    setSt({ ...st, status: "running", endAt, left });
    if (await ensurePermission())
      await scheduleFocusEnd(st.phase, new Date(endAt));
  };

  const pause = () => {
    const left = Math.max(0, st.endAt - Date.now());
    setSt({ ...st, status: "paused", left });
    cancelNotif("focus-end");
  };

  const reset = () => {
    setSt({ ...st, status: "idle", endAt: 0, left: 0 });
    cancelNotif("focus-end");
  };

  // এড়িয়ে যাওয়া: সেশন গোনা হয় না
  const skip = () => {
    cancelNotif("focus-end");
    if (st.phase === "focus")
      setSt({
        phase: "break",
        status: "idle",
        endAt: 0,
        left: 0,
        cycle: st.cycle,
      });
    else
      setSt({
        phase: "focus",
        status: "idle",
        endAt: 0,
        left: 0,
        cycle: st.phase === "long" ? 0 : st.cycle,
      });
  };

  const choosePhase = (p: Phase) => {
    if (st.status === "running") return;
    cancelNotif("focus-end");
    setSt({ ...st, phase: p, status: "idle", endAt: 0, left: 0 });
  };

  const api: FocusApi = {
    phase: st.phase,
    status: st.status,
    remaining,
    total,
    progress,
    cycle: st.cycle,
    stats,
    start,
    pause,
    reset,
    skip,
    choosePhase,
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}
