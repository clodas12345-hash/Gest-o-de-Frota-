import { TireCategory, TireState, Vehicle } from '../types';

export interface TireCategorySpec {
  key: TireCategory;
  label: string;
  shortLabel: string;
  minKm: number;
  maxKm: number;
  defaultKm: number;
  rangeText: string;
  badgeClass: string;
}

export const TIRE_CATEGORIES: Record<TireCategory, TireCategorySpec> = {
  economico: {
    key: 'economico',
    label: 'Básico (Econômico)',
    shortLabel: 'Econômico',
    minKm: 25000,
    maxKm: 40000,
    defaultKm: 35000,
    rangeText: '25.000 a 40.000 km',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  intermediario: {
    key: 'intermediario',
    label: 'Médio (Intermediário)',
    shortLabel: 'Intermediário',
    minKm: 35000,
    maxKm: 50000,
    defaultKm: 45000,
    rangeText: '35.000 a 50.000 km',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  premium: {
    key: 'premium',
    label: 'Premium',
    shortLabel: 'Premium',
    minKm: 50000,
    maxKm: 70000,
    defaultKm: 60000,
    rangeText: '50.000 a 70.000 km',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
};

export const TIRE_CATEGORY_LIST: TireCategorySpec[] = [
  TIRE_CATEGORIES.economico,
  TIRE_CATEGORIES.intermediario,
  TIRE_CATEGORIES.premium,
];

export const DEFAULT_TIRE_ROTATION_INTERVAL_KM = 10000;

export function inferTireCategory(tire?: Partial<TireState>): TireCategory {
  if (tire?.category && TIRE_CATEGORIES[tire.category]) {
    return tire.category;
  }
  const life = Number(tire?.expectedLifeKm) || 0;
  if (life >= 50000) return 'premium';
  if (life > 0 && life < 35000) return 'economico';
  return 'intermediario';
}

export function getTireCategorySpec(tire?: Partial<TireState>): TireCategorySpec {
  return TIRE_CATEGORIES[inferTireCategory(tire)];
}

export function getEffectiveExpectedLifeKm(tire?: Partial<TireState>): number {
  const raw = Number(tire?.expectedLifeKm);
  if (raw > 0) return raw;
  return getTireCategorySpec(tire).defaultKm;
}

export function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function diffCalendarDays(targetIso?: string, baseIso: string = getLocalTodayIso()): number | null {
  if (!targetIso) return null;
  const target = new Date(`${targetIso}T12:00:00`);
  const base = new Date(`${baseIso}T12:00:00`);
  if (Number.isNaN(target.getTime()) || Number.isNaN(base.getTime())) return null;
  return Math.round((target.getTime() - base.getTime()) / (1000 * 60 * 60 * 24));
}

export interface TireHealthInfo {
  category: TireCategory;
  categorySpec: TireCategorySpec;
  expectedLifeKm: number;
  drivenKm: number;
  remainingKm: number;
  lifeRemainingPct: number;
  status: 'Good' | 'Warning' | 'Replace';
  needsReplacement: boolean;
  isWarning: boolean;
  kmSinceRotation: number;
  needsRotation: boolean;
  replacementDateDaysRemaining: number | null;
  isReplacementDateDue: boolean;
  isReplacementDateNear: boolean;
}

export function getTireHealthInfo(
  tire: TireState,
  currentKm: number,
  rotationIntervalKm: number = DEFAULT_TIRE_ROTATION_INTERVAL_KM,
  vehicleLastRotationKm?: number,
  todayIso: string = getLocalTodayIso()
): TireHealthInfo {
  const category = inferTireCategory(tire);
  const categorySpec = TIRE_CATEGORIES[category];
  const expectedLifeKm = getEffectiveExpectedLifeKm(tire);
  const safeCurrentKm = Math.max(0, Number(currentKm) || 0);
  const installedKm = Math.max(0, Number(tire.installedKm) || 0);
  const drivenKm = Math.max(0, safeCurrentKm - installedKm);
  const remainingKm = Math.max(0, expectedLifeKm - drivenKm);
  const lifeRemainingPct = Math.max(
    0,
    Math.min(100, Math.round(((expectedLifeKm - drivenKm) / expectedLifeKm) * 100))
  );

  const replacementDateDaysRemaining = diffCalendarDays(tire.replacementReminderDate, todayIso);
  const isReplacementDateDue = replacementDateDaysRemaining !== null && replacementDateDaysRemaining <= 0;
  const isReplacementDateNear =
    replacementDateDaysRemaining !== null &&
    replacementDateDaysRemaining > 0 &&
    replacementDateDaysRemaining <= 7;

  const isEstepe = tire.position === 'Estepe';
  const twi = tire.twiMm !== undefined && tire.twiMm !== null ? Number(tire.twiMm) : undefined;

  const needsReplacement =
    tire.status === 'Replace' ||
    drivenKm >= expectedLifeKm ||
    lifeRemainingPct < 25 ||
    (twi !== undefined && !Number.isNaN(twi) && twi <= 2.0) ||
    isReplacementDateDue;

  const isWarning =
    !needsReplacement &&
    (tire.status === 'Warning' ||
      lifeRemainingPct < 50 ||
      (twi !== undefined && !Number.isNaN(twi) && twi <= 3.5) ||
      isReplacementDateNear);

  const status: 'Good' | 'Warning' | 'Replace' = needsReplacement
    ? 'Replace'
    : isWarning
    ? 'Warning'
    : 'Good';

  const safeInterval = Math.max(1000, Number(rotationIntervalKm) || DEFAULT_TIRE_ROTATION_INTERVAL_KM);
  const rotationBaseKm = Math.max(
    Number(tire.lastRotationKm) || 0,
    Number(vehicleLastRotationKm) || 0,
    installedKm
  );
  const kmSinceRotation = isEstepe ? 0 : Math.max(0, safeCurrentKm - rotationBaseKm);
  const needsRotation = !isEstepe && kmSinceRotation >= safeInterval;

  return {
    category,
    categorySpec,
    expectedLifeKm,
    drivenKm,
    remainingKm,
    lifeRemainingPct,
    status,
    needsReplacement,
    isWarning,
    kmSinceRotation,
    needsRotation,
    replacementDateDaysRemaining,
    isReplacementDateDue,
    isReplacementDateNear,
  };
}

export interface VehicleTireRotationStatus {
  intervalKm: number;
  currentKm: number;
  lastKm: number | null;
  lastDate?: string;
  nextKm: number | null;
  kmRemaining: number | null;
  nextDate?: string;
  dateDaysRemaining: number | null;
  isKmOverdue: boolean;
  isKmNear: boolean;
  isDateDue: boolean;
  isDateNear: boolean;
  needsRotation: boolean;
  isNearRotation: boolean;
}

export function getVehicleTireRotationStatus(
  vehicle: Vehicle,
  todayIso: string = getLocalTodayIso()
): VehicleTireRotationStatus {
  const intervalKm = Math.max(
    1000,
    Number(vehicle.tireRotationIntervalKm) || DEFAULT_TIRE_ROTATION_INTERVAL_KM
  );
  const currentKm = Math.max(0, Number(vehicle.currentKm) || 0);

  let lastKm: number | null =
    typeof vehicle.tireRotationLastKm === 'number' && !Number.isNaN(vehicle.tireRotationLastKm)
      ? Math.max(0, vehicle.tireRotationLastKm)
      : null;

  if (lastKm === null && vehicle.tires && vehicle.tires.length > 0) {
    const roadTires = vehicle.tires.filter((t) => t.position !== 'Estepe');
    if (roadTires.length > 0) {
      const rotationPoints = roadTires.map((t) =>
        Math.max(Number(t.lastRotationKm) || 0, Number(t.installedKm) || 0)
      );
      lastKm = Math.min(...rotationPoints);
    }
  }

  let nextKm: number | null =
    typeof vehicle.tireRotationNextKm === 'number' && vehicle.tireRotationNextKm > 0
      ? vehicle.tireRotationNextKm
      : null;

  if (nextKm === null && lastKm !== null) {
    nextKm = lastKm + intervalKm;
  }

  const kmRemaining = nextKm !== null ? nextKm - currentKm : null;
  const isKmOverdue = kmRemaining !== null && kmRemaining <= 0;
  const isKmNear = kmRemaining !== null && kmRemaining > 0 && kmRemaining <= 1000;

  const nextDate = vehicle.tireRotationNextDate || undefined;
  const dateDaysRemaining = diffCalendarDays(nextDate, todayIso);
  const isDateDue = dateDaysRemaining !== null && dateDaysRemaining <= 0;
  const isDateNear = dateDaysRemaining !== null && dateDaysRemaining > 0 && dateDaysRemaining <= 3;

  const needsRotation = isKmOverdue || isDateDue;
  const isNearRotation = !needsRotation && (isKmNear || isDateNear);

  return {
    intervalKm,
    currentKm,
    lastKm,
    lastDate: vehicle.tireRotationLastDate,
    nextKm,
    kmRemaining,
    nextDate,
    dateDaysRemaining,
    isKmOverdue,
    isKmNear,
    isDateDue,
    isDateNear,
    needsRotation,
    isNearRotation,
  };
}

export interface VehicleTireReplacementSummary {
  replaceCount: number;
  warningCount: number;
  vehicleReminderDaysRemaining: number | null;
  isVehicleDateDue: boolean;
  isVehicleDateNear: boolean;
  needsReplacement: boolean;
  isNearReplacement: boolean;
}

export function getVehicleTireReplacementSummary(
  vehicle: Vehicle,
  todayIso: string = getLocalTodayIso()
): VehicleTireReplacementSummary {
  const tires = vehicle.tires || [];
  const intervalKm = Math.max(
    1000,
    Number(vehicle.tireRotationIntervalKm) || DEFAULT_TIRE_ROTATION_INTERVAL_KM
  );
  let replaceCount = 0;
  let warningCount = 0;

  for (const t of tires) {
    const info = getTireHealthInfo(
      t,
      vehicle.currentKm || 0,
      intervalKm,
      vehicle.tireRotationLastKm,
      todayIso
    );
    if (info.needsReplacement) replaceCount++;
    else if (info.isWarning) warningCount++;
  }

  const vehicleReminderDaysRemaining = diffCalendarDays(vehicle.tireReplacementReminderDate, todayIso);
  const isVehicleDateDue = vehicleReminderDaysRemaining !== null && vehicleReminderDaysRemaining <= 0;
  const isVehicleDateNear =
    vehicleReminderDaysRemaining !== null &&
    vehicleReminderDaysRemaining > 0 &&
    vehicleReminderDaysRemaining <= 7;

  const needsReplacement = replaceCount > 0 || isVehicleDateDue;
  const isNearReplacement = !needsReplacement && (warningCount > 0 || isVehicleDateNear);

  return {
    replaceCount,
    warningCount,
    vehicleReminderDaysRemaining,
    isVehicleDateDue,
    isVehicleDateNear,
    needsReplacement,
    isNearReplacement,
  };
}

export function buildRotatedVehicleTires(
  vehicle: Vehicle,
  rotationKm?: number,
  rotationDateIso?: string
): Vehicle {
  const currentKm = rotationKm !== undefined ? Math.max(0, rotationKm) : Math.max(0, Number(vehicle.currentKm) || 0);
  const todayIso = rotationDateIso || getLocalTodayIso();
  const intervalKm = Math.max(
    1000,
    Number(vehicle.tireRotationIntervalKm) || DEFAULT_TIRE_ROTATION_INTERVAL_KM
  );
  const existing = vehicle.tires || [];

  const getOrNull = (pos: TireState['position']) => existing.find((t) => t.position === pos);
  const fl = getOrNull('Frontal Esquerdo');
  const fr = getOrNull('Frontal Direito');
  const rl = getOrNull('Traseiro Esquerdo');
  const rr = getOrNull('Traseiro Direito');
  const sp = getOrNull('Estepe');

  let nextTires: TireState[] = existing;

  if (existing.length > 0 && (fl || fr || rl || rr)) {
    const fallbackBase = (pos: TireState['position']): TireState => ({
      id: `tire-${pos.replace(/\s+/g, '-').toLowerCase()}-${Date.now()}`,
      position: pos,
      brand: 'Não informado',
      category: 'intermediario',
      installedKm: currentKm,
      expectedLifeKm: 45000,
      status: 'Good',
      twiMm: 6.0,
      lastRotationKm: currentKm,
      lastRotationDate: todayIso,
    });

    const newFl = { ...(rl || fallbackBase('Frontal Esquerdo')), position: 'Frontal Esquerdo' as const, id: 'fl_rot', lastRotationKm: currentKm, lastRotationDate: todayIso };
    const newFr = { ...(rr || fallbackBase('Frontal Direito')), position: 'Frontal Direito' as const, id: 'fr_rot', lastRotationKm: currentKm, lastRotationDate: todayIso };
    const newRl = { ...(fl || fallbackBase('Traseiro Esquerdo')), position: 'Traseiro Esquerdo' as const, id: 'rl_rot', lastRotationKm: currentKm, lastRotationDate: todayIso };
    const newRr = { ...(fr || fallbackBase('Traseiro Direito')), position: 'Traseiro Direito' as const, id: 'rr_rot', lastRotationKm: currentKm, lastRotationDate: todayIso };

    nextTires = sp ? [newFl, newFr, newRl, newRr, sp] : [newFl, newFr, newRl, newRr];
  }

  return {
    ...vehicle,
    tires: nextTires,
    tireRotationIntervalKm: intervalKm,
    tireRotationLastKm: currentKm,
    tireRotationLastDate: todayIso,
    tireRotationNextKm: currentKm + intervalKm,
    tireRotationNextDate: '',
  };
}
