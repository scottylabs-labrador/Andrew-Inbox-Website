export type Source = 'Canvas' | 'Gradescope' | 'Manual' | 'Recurring';
export interface Col { id: string; name: string }
export interface Sub { id: string; taskId: string; t: string; day: number; state: string; pos: number }
export interface Slip { from: number; at: number }
export interface Task {
  id: string; title: string; course: string; source: Source;
  due: number; dueTime: string | null; sched: number; orig: number; slips: number;
  done: boolean; doneOn: number | null; exam: boolean;
  /** nice-to-have: great if done today, fine if not — never overdue, never a slip, rolls forward quietly */
  ideal: boolean;
  /** each slip: the working day it left (`from`) and the day you moved it (`at`) — drives the daily score */
  slipLog: Slip[];
  multi: boolean; start: number | null; end: number | null; stage: string; cols: Col[] | null;
  notes: string; remind: string; externalId: string | null; link: string | null;
  dueChanged: string | null; archived: boolean; deletedAt: string | null; log: string[]; createdAt: string;
}
export interface Course { id: string; num: string; name: string; hue: number; archived: boolean }
export interface Settings {
  tonight: boolean; digest: boolean; nudge: boolean; quiet: boolean;
  streaks: boolean; xp: boolean; celebrate: boolean; freq: string; goal: number; staleDays: number;
  /** target daily score, 0-100 */
  par: number;
}
export interface FocusSession { start: number; end: number; picks: string[]; newIds: string[] }
export interface UserState {
  xp: number; freezes: number; clearedDays: number[]; startedOn: number;
  settings: Settings; focus: FocusSession | null; feedUrl: string; lastSync: number | null;
  canvasBaseUrl: string; canvasConnected: boolean;
  /** ISO time the Canvas token expires; null = never / not known yet */
  tokenExpiresAt: string | null; tokenStatus: 'ok' | 'invalid' | null;
}
export type View = 'home' | 'today' | 'focus' | 'calendar' | 'progress' | 'settings' | 'task';
