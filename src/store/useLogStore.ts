import { create } from "zustand";

export type LogLevel = "info" | "warn" | "error" | "debug";

export interface AppLogEntry {
  id: string;
  timestamp: number;
  level: LogLevel;
  tag: string;
  message: string;
  details?: string;
}

const MAX_LOG_ENTRIES = 200;

interface LogState {
  logs: AppLogEntry[];
  addLog: (
    level: LogLevel,
    tag: string,
    message: string,
    details?: unknown,
  ) => void;
  clearLogs: () => void;
}

function serializeDetails(details: unknown): string | undefined {
  if (details === undefined || details === null) return undefined;
  if (typeof details === "string") return details;
  if (details instanceof Error) {
    return details.stack
      ? `${details.message}\n${details.stack}`
      : details.message;
  }
  try {
    return JSON.stringify(details, null, 2);
  } catch {
    return String(details);
  }
}

export const useLogStore = create<LogState>()((set) => ({
  logs: [],
  addLog: (level, tag, message, details) => {
    if (typeof __DEV__ !== "undefined" && !__DEV__) return;
    const serialized = serializeDetails(details);
    const entry: AppLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
      level,
      tag,
      message,
      details: serialized,
    };
    set((state) => ({
      logs: [entry, ...state.logs].slice(0, MAX_LOG_ENTRIES),
    }));
  },
  clearLogs: () => set({ logs: [] }),
}));

function emitLog(
  level: LogLevel,
  tag: string,
  message: string,
  details?: unknown,
) {
  if (typeof __DEV__ !== "undefined" && !__DEV__) return;
  useLogStore.getState().addLog(level, tag, message, details);
  const prefix = `[${tag}] ${message}`;
  if (level === "error") {
    console.error(prefix, details ?? "");
  } else if (level === "warn") {
    console.warn(prefix, details ?? "");
  } else {
    console.log(prefix, details ?? "");
  }
}

export const appLog = {
  info: (tag: string, message: string, details?: unknown) =>
    emitLog("info", tag, message, details),
  warn: (tag: string, message: string, details?: unknown) =>
    emitLog("warn", tag, message, details),
  error: (tag: string, message: string, details?: unknown) =>
    emitLog("error", tag, message, details),
  debug: (tag: string, message: string, details?: unknown) =>
    emitLog("debug", tag, message, details),
};
