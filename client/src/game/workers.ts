// Worker roster derived from real backend mining data only.
// No new earning formula: each worker's hashrate is a share of the user's
// real powerGh, and its production uses the existing hourlyDogs/sessionDogs
// helpers from shared/miningCalc.ts. The sum of worker hashrate equals powerGh.
import { hourlyDogs, round8, sessionDogs } from "../../../shared/miningCalc";

export const MAX_WORKER_SLOTS = 6;

export type WorkerStatus = "working" | "standby" | "locked";

export interface MiningWorker {
  id: string;
  name: string;
  role: string;
  level: number;
  hashrateGh: number;
  perHourDogs: number;
  perSessionDogs: number;
  status: WorkerStatus;
  hue: number;
}

const ROSTER: Array<{ name: string; role: string; hue: number }> = [
  { name: "Rex", role: "Rig Operator", hue: 28 },
  { name: "Milo", role: "Drill Tech", hue: 196 },
  { name: "Nova", role: "Haul Driver", hue: 268 },
  { name: "Bolt", role: "Fan Mechanic", hue: 152 },
  { name: "Kira", role: "Core Engineer", hue: 330 },
  { name: "Duke", role: "Night Shift", hue: 44 },
];

/**
 * Build the worker list for the current user.
 * - Active workers = floor(powerGh), clamped to 1..MAX_WORKER_SLOTS (0 power -> 1 worker at 0 GH).
 * - Each active worker gets an equal share of powerGh; the last worker takes the rounding remainder.
 * - Remaining roster slots are shown as locked (recruitment arrives in Phase 2).
 */
export function buildWorkers(powerGh: number, level: number, miningActive: boolean): MiningWorker[] {
  const power = Math.max(0, Number(powerGh) || 0);
  const lvl = Math.max(1, Math.floor(Number(level) || 1));
  const activeCount = Math.min(MAX_WORKER_SLOTS, Math.max(1, Math.floor(power)));
  const share = round8(power / activeCount);
  const workers: MiningWorker[] = [];

  for (let i = 0; i < MAX_WORKER_SLOTS; i += 1) {
    const meta = ROSTER[i];
    if (i < activeCount) {
      const gh = i === activeCount - 1 ? round8(power - share * (activeCount - 1)) : share;
      workers.push({
        id: `worker-${i + 1}`,
        name: meta.name,
        role: meta.role,
        level: lvl,
        hashrateGh: Math.max(0, gh),
        perHourDogs: hourlyDogs(Math.max(0, gh)),
        perSessionDogs: sessionDogs(Math.max(0, gh)),
        status: miningActive ? "working" : "standby",
        hue: meta.hue,
      });
    } else {
      workers.push({
        id: `worker-${i + 1}`,
        name: meta.name,
        role: meta.role,
        level: 1,
        hashrateGh: 0,
        perHourDogs: 0,
        perSessionDogs: 0,
        status: "locked",
        hue: meta.hue,
      });
    }
  }
  return workers;
}

export function activeWorkerCount(workers: MiningWorker[]): number {
  return workers.filter((w) => w.status !== "locked").length;
}
