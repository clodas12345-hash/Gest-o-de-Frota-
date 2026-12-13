import { Vehicle, WeeklyPayment, isWeeklyPaymentPaid, isWeeklyPaymentPreviousContract } from '../types';
import { normalizeToIsoDate } from './driverHistory';

export const WEEKDAY_OPTIONS: Array<{ value: number; label: string; short: string; dueDayText: string }> = [
  { value: 0, label: 'Domingo', short: 'Dom', dueDayText: 'todo domingo, com vencimento até às 23h59' },
  { value: 1, label: 'Segunda-feira', short: 'Seg', dueDayText: 'toda segunda-feira, com vencimento até às 23h59' },
  { value: 2, label: 'Terça-feira', short: 'Ter', dueDayText: 'toda terça-feira, com vencimento até às 23h59' },
  { value: 3, label: 'Quarta-feira', short: 'Qua', dueDayText: 'toda quarta-feira, com vencimento até às 23h59' },
  { value: 4, label: 'Quinta-feira', short: 'Qui', dueDayText: 'toda quinta-feira, com vencimento até às 23h59' },
  { value: 5, label: 'Sexta-feira', short: 'Sex', dueDayText: 'toda sexta-feira, com vencimento até às 23h59' },
  { value: 6, label: 'Sábado', short: 'Sáb', dueDayText: 'todo sábado, com vencimento até às 23h59' },
];

export function getWeekdayLabel(dayOfWeek?: number | null): string {
  if (dayOfWeek === undefined || dayOfWeek === null) return 'Não definido';
  const found = WEEKDAY_OPTIONS.find((w) => w.value === dayOfWeek);
  return found ? found.label : 'Não definido';
}

export function getDueDayTextFromWeekday(dayOfWeek?: number | null): string {
  if (dayOfWeek === undefined || dayOfWeek === null) {
    return 'toda segunda-feira, com vencimento até às 23h59';
  }
  const found = WEEKDAY_OPTIONS.find((w) => w.value === dayOfWeek);
  return found ? found.dueDayText : 'toda segunda-feira, com vencimento até às 23h59';
}

export function parseWeekdayFromDueDay(dueDay?: string): number | null {
  if (!dueDay) return null;
  const lower = dueDay.toLowerCase();
  if (lower.includes('domingo')) return 0;
  if (lower.includes('segunda')) return 1;
  if (lower.includes('terça') || lower.includes('terca')) return 2;
  if (lower.includes('quarta')) return 3;
  if (lower.includes('quinta')) return 4;
  if (lower.includes('sexta')) return 5;
  if (lower.includes('sábado') || lower.includes('sabado')) return 6;
  return null;
}

export function resolveVehiclePaymentDayOfWeek(vehicle: Partial<Vehicle>): number | null {
  if (
    typeof vehicle.paymentDayOfWeek === 'number' &&
    vehicle.paymentDayOfWeek >= 0 &&
    vehicle.paymentDayOfWeek <= 6
  ) {
    return vehicle.paymentDayOfWeek;
  }

  const parsedDue = parseWeekdayFromDueDay(vehicle.dueDay);
  if (parsedDue !== null) return parsedDue;

  if (vehicle.startDate) {
    const d = new Date(vehicle.startDate + 'T12:00:00');
    if (!isNaN(d.getTime())) {
      return d.getDay();
    }
  }

  return null;
}

export function getWeekdayDatesInMonth(
  year: number,
  month: number,
  dayOfWeek: number,
  startDate?: string,
  endDate?: string
): string[] {
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const result: string[] = [];
  const normStart = normalizeToIsoDate(startDate);
  const normEnd = normalizeToIsoDate(endDate);

  for (let day = 1; day <= daysInMonth; day++) {
    const d = new Date(year, month, day, 12, 0, 0);
    if (d.getDay() === dayOfWeek) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (normStart && iso < normStart) continue;
      if (normEnd && iso > normEnd) continue;
      result.push(iso);
    }
  }

  return result;
}

function getLocalTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(fromIso + 'T12:00:00');
  const b = new Date(toIso + 'T12:00:00');
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return 0;
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function getMostRecentWeekdayBefore(refIso: string, dayOfWeek: number): string {
  const ref = new Date(refIso + 'T12:00:00');
  if (isNaN(ref.getTime())) return refIso;
  for (let offset = 1; offset <= 7; offset++) {
    const d = new Date(ref.getTime());
    d.setDate(d.getDate() - offset);
    if (d.getDay() === dayOfWeek) {
      return toIsoDate(d);
    }
  }
  return refIso;
}

function getNextWeekdayOnOrAfter(minIso: string, dayOfWeek: number, strictAfterIso?: string): string {
  const start = new Date(minIso + 'T12:00:00');
  if (isNaN(start.getTime())) return minIso;
  for (let offset = 0; offset <= 14; offset++) {
    const d = new Date(start.getTime());
    d.setDate(d.getDate() + offset);
    const iso = toIsoDate(d);
    if (strictAfterIso && iso <= strictAfterIso) continue;
    if (d.getDay() === dayOfWeek) {
      return iso;
    }
  }
  return minIso;
}

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function addDaysIso(dateIso: string, deltaDays: number): string {
  const d = new Date(dateIso + 'T12:00:00');
  if (isNaN(d.getTime())) return dateIso;
  d.setDate(d.getDate() + deltaDays);
  return toIsoDate(d);
}

function getIsoWeekKey(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr + 'T12:00:00');
  if (isNaN(d.getTime())) return '';
  const dayNum = d.getDay() || 7;
  d.setDate(d.getDate() + 4 - dayNum);
  const year = d.getFullYear();
  const yearStart = new Date(year, 0, 1, 12, 0, 0);
  const weekNo = Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${year}-W${String(weekNo).padStart(2, '0')}`;
}

export function getRentAmountFromPayment(
  payment: Pick<WeeklyPayment, 'amount' | 'weeklyBaseAmount' | 'tollAmount'>,
  fallbackVehicle?: Partial<Pick<Vehicle, 'valorSemanal' | 'valorRecebido'>>
): number {
  if (typeof payment.weeklyBaseAmount === 'number' && !isNaN(payment.weeklyBaseAmount)) {
    return Math.max(0, roundCurrency(payment.weeklyBaseAmount));
  }
  const total = Number(payment.amount) || 0;
  const toll = Math.max(0, Number(payment.tollAmount) || 0);
  if (total > 0 || toll > 0) {
    return Math.max(0, roundCurrency(total - toll));
  }
  return Math.max(0, roundCurrency(Number(fallbackVehicle?.valorSemanal) || Number(fallbackVehicle?.valorRecebido) || 0));
}

export interface PaymentPeriodInfo {
  startIso: string;
  endIso: string;
  days: number;
  rentAmount: number;
  tollAmount: number;
  dailyRate: number;
}

export function getPaymentPeriodInfo(
  payment: WeeklyPayment,
  vehicle?: Partial<Pick<Vehicle, 'valorSemanal' | 'valorRecebido'>>
): PaymentPeriodInfo {
  const endIso =
    normalizeToIsoDate(payment.isManualDate ? payment.date : (payment.scheduledDate || payment.date)) ||
    normalizeToIsoDate(payment.date) ||
    getLocalTodayIso();

  let days = 7;
  if (payment.isProportional && typeof payment.proportionalDays === 'number' && payment.proportionalDays > 0) {
    days = Math.max(1, Math.round(payment.proportionalDays));
  } else if (payment.isProportional && payment.proportionalBaseDate) {
    const baseIso = normalizeToIsoDate(payment.proportionalBaseDate);
    if (baseIso && baseIso < endIso) {
      days = Math.max(1, diffDaysIso(baseIso, endIso));
    }
  }

  const startIso = addDaysIso(endIso, -(days - 1));
  const rentAmount = getRentAmountFromPayment(payment, vehicle);
  const tollAmount = Math.max(0, roundCurrency(Number(payment.tollAmount) || 0));
  const dailyRate = days > 0 ? rentAmount / days : 0;

  return {
    startIso,
    endIso,
    days,
    rentAmount,
    tollAmount,
    dailyRate,
  };
}

export interface PaymentMonthShare {
  monthKey: string;
  daysInMonth: number;
  totalDays: number;
  overlapStartIso: string;
  overlapEndIso: string;
  proportionalRent: number;
  tollInMonth: number;
  totalInMonth: number;
  touchesMonth: boolean;
  isCrossMonth: boolean;
  isPaymentDatedInMonth: boolean;
}

export function getPaymentMonthShare(
  payment: WeeklyPayment,
  month: number,
  year: number,
  vehicle?: Partial<Pick<Vehicle, 'valorSemanal' | 'valorRecebido'>>
): PaymentMonthShare {
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const daysInCalMonth = new Date(year, month + 1, 0).getDate();
  const monthStartIso = `${monthKey}-01`;
  const monthEndIso = `${monthKey}-${String(daysInCalMonth).padStart(2, '0')}`;

  const period = getPaymentPeriodInfo(payment, vehicle);
  const overlapStartIso = period.startIso > monthStartIso ? period.startIso : monthStartIso;
  const overlapEndIso = period.endIso < monthEndIso ? period.endIso : monthEndIso;
  const daysInMonth =
    overlapStartIso <= overlapEndIso ? diffDaysIso(overlapStartIso, overlapEndIso) + 1 : 0;

  const proportionalRent =
    daysInMonth <= 0
      ? 0
      : daysInMonth === period.days
      ? period.rentAmount
      : roundCurrency(period.rentAmount * (daysInMonth / period.days));

  const paymentIso = normalizeToIsoDate(payment.date);
  const isPaymentDatedInMonth = Boolean(paymentIso && paymentIso.startsWith(monthKey));
  const tollInMonth = isPaymentDatedInMonth ? period.tollAmount : 0;
  const totalInMonth = roundCurrency(proportionalRent + tollInMonth);

  return {
    monthKey,
    daysInMonth,
    totalDays: period.days,
    overlapStartIso: daysInMonth > 0 ? overlapStartIso : '',
    overlapEndIso: daysInMonth > 0 ? overlapEndIso : '',
    proportionalRent,
    tollInMonth,
    totalInMonth,
    touchesMonth: daysInMonth > 0 || tollInMonth > 0,
    isCrossMonth: daysInMonth > 0 && daysInMonth < period.days,
    isPaymentDatedInMonth,
  };
}

export interface MonthProportionalAccrual {
  monthKey: string;
  paidProportionalRent: number;
  paidTollInMonth: number;
  paidTotalCompetencia: number;
  paidDaysInMonth: number;
  cashPaidInMonth: number;
  pendingProportionalRent: number;
  pendingTollInMonth: number;
  pendingTotalCompetencia: number;
  pendingDaysInMonth: number;
  crossMonthContributions: Array<{
    payment: WeeklyPayment;
    share: PaymentMonthShare;
    isPaid: boolean;
  }>;
}

export function calculateMonthProportionalAccrual(
  vehicle: Vehicle,
  month: number,
  year: number
): MonthProportionalAccrual {
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const payments = vehicle.weeklyPayments || [];

  let paidProportionalRent = 0;
  let paidTollInMonth = 0;
  let paidDaysInMonth = 0;
  let cashPaidInMonth = 0;

  let pendingProportionalRent = 0;
  let pendingTollInMonth = 0;
  let pendingDaysInMonth = 0;

  const crossMonthContributions: MonthProportionalAccrual['crossMonthContributions'] = [];

  for (const p of payments) {
    const share = getPaymentMonthShare(p, month, year, vehicle);
    const isPaid = isWeeklyPaymentPaid(p);
    const isPrev = isWeeklyPaymentPreviousContract(p);

    if (isPaid && share.isPaymentDatedInMonth) {
      cashPaidInMonth += Number(p.amount) || 0;
    }

    if (!share.touchesMonth) continue;

    if (isPaid) {
      paidProportionalRent += share.proportionalRent;
      paidTollInMonth += share.tollInMonth;
      paidDaysInMonth += share.daysInMonth;
    } else if (!isPrev) {
      pendingProportionalRent += share.proportionalRent;
      pendingTollInMonth += share.tollInMonth;
      pendingDaysInMonth += share.daysInMonth;
    }

    if (!share.isPaymentDatedInMonth && share.daysInMonth > 0 && !isPrev) {
      crossMonthContributions.push({ payment: p, share, isPaid });
    }
  }

  return {
    monthKey,
    paidProportionalRent: roundCurrency(paidProportionalRent),
    paidTollInMonth: roundCurrency(paidTollInMonth),
    paidTotalCompetencia: roundCurrency(paidProportionalRent + paidTollInMonth),
    paidDaysInMonth,
    cashPaidInMonth: roundCurrency(cashPaidInMonth),
    pendingProportionalRent: roundCurrency(pendingProportionalRent),
    pendingTollInMonth: roundCurrency(pendingTollInMonth),
    pendingTotalCompetencia: roundCurrency(pendingProportionalRent + pendingTollInMonth),
    pendingDaysInMonth,
    crossMonthContributions,
  };
}

export interface VehicleDailyBalance {
  hasStartDate: boolean;
  startDateIso: string;
  referenceDateIso: string;
  weeklyRate: number;
  dailyRate: number;
  daysElapsed: number;
  expectedRentToDate: number;
  totalRentPaid: number;
  totalTollPaid: number;
  paidDaysEquivalent: number;
  balance: number; // > 0 credit/surplus, < 0 debt
  balanceDaysEquivalent: number;
  status: 'credit' | 'debt' | 'even';
}

export function calculateVehicleDailyBalance(
  vehicle: Pick<Vehicle, 'startDate' | 'valorSemanal' | 'valorRecebido' | 'weeklyPayments'>,
  referenceDateIso?: string
): VehicleDailyBalance {
  const refIso = normalizeToIsoDate(referenceDateIso) || getLocalTodayIso();
  const startIso = normalizeToIsoDate(vehicle.startDate);
  const weeklyRate = Math.max(0, Number(vehicle.valorSemanal) || Number(vehicle.valorRecebido) || 0);
  const dailyRate = weeklyRate > 0 ? weeklyRate / 7 : 0;

  let daysElapsed = 0;
  if (startIso) {
    if (refIso >= startIso) {
      daysElapsed = Math.max(1, diffDaysIso(startIso, refIso) + 1);
    }
  } else {
    const dueOrPaid = (vehicle.weeklyPayments || []).filter(
      (p) => !isWeeklyPaymentPreviousContract(p) && !p.isResidual && (isWeeklyPaymentPaid(p) || (p.date && p.date <= refIso))
    );
    daysElapsed = dueOrPaid.reduce((sum, p) => sum + getPaymentPeriodInfo(p, vehicle).days, 0);
  }

  const paidPayments = (vehicle.weeklyPayments || []).filter(isWeeklyPaymentPaid);
  const totalRentPaid = roundCurrency(
    paidPayments.reduce((sum, p) => sum + getRentAmountFromPayment(p, vehicle), 0)
  );
  const totalTollPaid = roundCurrency(
    paidPayments.reduce((sum, p) => sum + Math.max(0, Number(p.tollAmount) || 0), 0)
  );
  const expectedRentToDate = roundCurrency(daysElapsed * dailyRate);
  const paidDaysEquivalent = dailyRate > 0 ? Number((totalRentPaid / dailyRate).toFixed(2)) : 0;
  const balance = roundCurrency(totalRentPaid - expectedRentToDate);
  const balanceDaysEquivalent = dailyRate > 0 ? Number((Math.abs(balance) / dailyRate).toFixed(1)) : 0;

  const status: 'credit' | 'debt' | 'even' =
    balance > 0.01 ? 'credit' : balance < -0.01 ? 'debt' : 'even';

  return {
    hasStartDate: Boolean(startIso),
    startDateIso: startIso,
    referenceDateIso: refIso,
    weeklyRate,
    dailyRate,
    daysElapsed,
    expectedRentToDate,
    totalRentPaid,
    totalTollPaid,
    paidDaysEquivalent,
    balance,
    balanceDaysEquivalent,
    status,
  };
}

export function recalculatePaymentsAfterDateEdit(
  vehicle: Vehicle,
  paymentId: string,
  newDate: string
): Vehicle {
  if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) return vehicle;
  const existingList = vehicle.weeklyPayments || [];
  const weeklyRate = Math.max(0, Number(vehicle.valorSemanal) || Number(vehicle.valorRecebido) || 0);

  let updatedList: WeeklyPayment[] = existingList.map((p) =>
    p.id === paymentId
      ? {
          ...p,
          scheduledDate: newDate,
          date: newDate,
          paidDate: p.isPaid ? newDate : p.paidDate,
          isManualDate: true,
        }
      : p
  );

  if (weeklyRate <= 0) {
    return {
      ...vehicle,
      weeklyPayments: updatedList,
    };
  }

  const sorted = updatedList
    .slice()
    .sort((a, b) => (a.scheduledDate || a.date || '').localeCompare(b.scheduledDate || b.date || ''));

  const editedIdx = sorted.findIndex((p) => p.id === paymentId);
  if (editedIdx === -1) {
    return { ...vehicle, weeklyPayments: updatedList };
  }

  const normStart = normalizeToIsoDate(vehicle.startDate);
  const editedPayment = sorted[editedIdx];

  const applyDaysToPayment = (target: WeeklyPayment, daysDiff: number, baseAnchorIso: string): WeeklyPayment => {
    const existingToll = Math.max(0, Number(target.tollAmount) || 0);
    if (daysDiff === 7) {
      const nextTotal = roundCurrency(weeklyRate + existingToll);
      const nextP: WeeklyPayment = {
        ...target,
        amount: nextTotal,
        ...(existingToll > 0 ? { weeklyBaseAmount: weeklyRate } : { weeklyBaseAmount: undefined }),
        isProportional: undefined,
        proportionalDays: undefined,
        proportionalBaseDate: undefined,
      };
      return nextP;
    }
    const propRent = roundCurrency((weeklyRate / 7) * daysDiff);
    const nextTotal = roundCurrency(propRent + existingToll);
    return {
      ...target,
      amount: nextTotal,
      ...(existingToll > 0 ? { weeklyBaseAmount: propRent } : { weeklyBaseAmount: undefined }),
      isProportional: true,
      proportionalDays: daysDiff,
      proportionalBaseDate: baseAnchorIso,
    };
  };

  // 1. Recalculate the edited payment proportionally if it is unpaid and not manually priced
  if (
    !isWeeklyPaymentPaid(editedPayment) &&
    !isWeeklyPaymentPreviousContract(editedPayment) &&
    !editedPayment.isManualAmount &&
    !editedPayment.isResidual
  ) {
    const prevPayment = editedIdx > 0 ? sorted[editedIdx - 1] : undefined;
    if (prevPayment) {
      const prevAnchor = normalizeToIsoDate(prevPayment.scheduledDate || prevPayment.date);
      const daysDiff = prevAnchor ? diffDaysIso(prevAnchor, newDate) : 0;
      if (daysDiff > 0 && daysDiff <= 31) {
        sorted[editedIdx] = applyDaysToPayment(editedPayment, daysDiff, prevAnchor);
      }
    } else if (normStart && newDate > normStart) {
      const rawDiff = diffDaysIso(normStart, newDate);
      const daysFromStart = rawDiff < 6 ? rawDiff + 1 : rawDiff === 6 ? 7 : rawDiff;
      if (daysFromStart > 0 && daysFromStart <= 31) {
        sorted[editedIdx] = applyDaysToPayment(editedPayment, daysFromStart, normStart);
      }
    }
  }

  // 2. Recalculate the immediate next unpaid auto/proportional payment so there is no gap or overlap
  if (editedIdx + 1 < sorted.length) {
    const nextPayment = sorted[editedIdx + 1];
    const isNextAutoOrProp = Boolean(nextPayment.id?.startsWith('wp-auto-') || nextPayment.isProportional);
    if (
      !isWeeklyPaymentPaid(nextPayment) &&
      !isWeeklyPaymentPreviousContract(nextPayment) &&
      !nextPayment.isManualAmount &&
      !nextPayment.isResidual &&
      isNextAutoOrProp
    ) {
      const nextEndIso = normalizeToIsoDate(nextPayment.scheduledDate || nextPayment.date);
      const gapDays = nextEndIso ? diffDaysIso(newDate, nextEndIso) : 0;
      if (gapDays > 0 && gapDays <= 31) {
        sorted[editedIdx + 1] = applyDaysToPayment(nextPayment, gapDays, newDate);
      }
    }
  }

  const byId = new Map(sorted.map((p) => [p.id, p]));
  updatedList = updatedList.map((p) => byId.get(p.id) || p);

  return {
    ...vehicle,
    weeklyPayments: updatedList,
  };
}

export interface ProportionalOverride {
  dateIso: string;
  amount: number;
  days: number;
  baseDateIso: string;
}

export interface GenerateMonthlyPaymentsOptions {
  forceSyncUnpaid?: boolean;
  minCreateDateIso?: string;
  proportionalOverride?: ProportionalOverride;
}

export function generateMonthlyPaymentsForVehicle(
  vehicle: Vehicle,
  month: number,
  year: number,
  options?: GenerateMonthlyPaymentsOptions
): { vehicle: Vehicle; addedCount: number; updatedCount: number; monthKey: string; changed: boolean } {
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const amount = Number(vehicle.valorSemanal) || Number(vehicle.valorRecebido) || 0;
  const dayOfWeek = resolveVehiclePaymentDayOfWeek(vehicle);

  if (amount <= 0 || dayOfWeek === null) {
    return { vehicle, addedCount: 0, updatedCount: 0, monthKey, changed: false };
  }

  const forceSyncUnpaid = Boolean(options?.forceSyncUnpaid);
  const minCreateDateIso = options?.minCreateDateIso;
  const propOverride = options?.proportionalOverride;
  const todayIso = getLocalTodayIso();
  const targetDates = getWeekdayDatesInMonth(year, month, dayOfWeek, vehicle.startDate, vehicle.endDate);
  const targetDateSet = new Set(targetDates);
  const existingPayments = vehicle.weeklyPayments || [];

  // Identify confirmed payments so today's payment covers its billing week and anchors retroactive cleanup
  const paidPayments = existingPayments.filter((p) => isWeeklyPaymentPaid(p));
  const paidScheduledDates = new Set(
    paidPayments.map((p) => p.scheduledDate).filter((d): d is string => Boolean(d))
  );
  const paidWeekKeys = new Set(
    paidPayments.map((p) => getIsoWeekKey(p.scheduledDate || p.date)).filter(Boolean)
  );
  const latestPaidAnchor = paidPayments
    .map((p) => p.scheduledDate || p.date)
    .filter(Boolean)
    .sort((a, b) => b.localeCompare(a))[0] || '';

  const isDateCoveredByPaid = (dateIso: string): boolean => {
    if (!dateIso) return false;
    if (propOverride && propOverride.dateIso === dateIso) return false;
    if (paidScheduledDates.has(dateIso)) return true;
    const wk = getIsoWeekKey(dateIso);
    return Boolean(wk && paidWeekKeys.has(wk));
  };

  let changedPayments = false;
  let updatedCount = 0;

  // 1. Remove duplicate unpaid auto-generated installments already covered by a paid payment in the same week
  // 2. Remove stale unpaid auto-generated installments in this month if weekday/startDate/endDate changed
  // 3. Mark retroactive unpaid auto-generated installments prior to latest confirmed payment as paidInPreviousContract
  // 4. Sync active unpaid installment amounts to the vehicle's current weekly rate (preserving proportional charges)
  const syncedExisting: WeeklyPayment[] = [];
  for (const p of existingPayments) {
    if (p.isResidual) {
      syncedExisting.push(p);
      continue;
    }
    const isInMonth = typeof p.date === 'string' && p.date.startsWith(monthKey);
    const isPaid = isWeeklyPaymentPaid(p);
    const isPrevContract = isWeeklyPaymentPreviousContract(p);
    const isAutoGenerated = Boolean(p.id?.startsWith('wp-auto-'));
    const isPropEntry = Boolean(p.isProportional);
    const isManualDate = Boolean(p.isManualDate);

    if (!isPaid && !isPrevContract && isAutoGenerated && !isPropEntry && !isManualDate && isDateCoveredByPaid(p.date)) {
      changedPayments = true;
      continue;
    }

    const keepPastDueOnDayChange =
      Boolean(propOverride) &&
      p.date < todayIso &&
      (!vehicle.startDate || p.date >= vehicle.startDate);

    if (
      !keepPastDueOnDayChange &&
      !isManualDate &&
      isInMonth &&
      !isPaid &&
      !isPrevContract &&
      isAutoGenerated &&
      !targetDateSet.has(p.date)
    ) {
      changedPayments = true;
      continue;
    }

    if (!isPaid && !isPrevContract && isAutoGenerated && !isManualDate && latestPaidAnchor && p.date < latestPaidAnchor) {
      syncedExisting.push({
        ...p,
        isPaid: false,
        paidInPreviousContract: true,
      });
      changedPayments = true;
      continue;
    }

    if (isInMonth && !isPaid && !isPrevContract) {
      const existingToll = Number(p.tollAmount) || 0;

      if (propOverride && propOverride.dateIso === p.date) {
        const expectedTotal = roundCurrency(propOverride.amount + existingToll);
        if (
          p.amount !== expectedTotal ||
          !p.isProportional ||
          p.proportionalDays !== propOverride.days ||
          p.proportionalBaseDate !== propOverride.baseDateIso ||
          (existingToll > 0 && p.weeklyBaseAmount !== propOverride.amount)
        ) {
          const nextProp: WeeklyPayment = {
            ...p,
            amount: expectedTotal,
            weeklyBaseAmount: existingToll > 0 ? propOverride.amount : undefined,
            isProportional: true,
            proportionalDays: propOverride.days,
            proportionalBaseDate: propOverride.baseDateIso,
          };
          delete nextProp.isManualAmount;
          syncedExisting.push(nextProp);
          changedPayments = true;
          updatedCount += 1;
          continue;
        }
        syncedExisting.push(p);
        continue;
      }

      if (p.isProportional && p.proportionalDays && !p.isManualAmount) {
        const expectedPropBase = roundCurrency((amount / 7) * p.proportionalDays);
        const expectedPropAmount = roundCurrency(expectedPropBase + existingToll);
        if (p.amount !== expectedPropAmount || (existingToll > 0 && p.weeklyBaseAmount !== expectedPropBase)) {
          syncedExisting.push({
            ...p,
            amount: expectedPropAmount,
            weeklyBaseAmount: existingToll > 0 ? expectedPropBase : undefined,
          });
          changedPayments = true;
          updatedCount += 1;
          continue;
        }
        syncedExisting.push(p);
        continue;
      }

      const shouldSyncAmount = forceSyncUnpaid || (isAutoGenerated && !p.isManualAmount);
      const expectedRegularTotal = roundCurrency(amount + existingToll);
      if (
        shouldSyncAmount &&
        (p.amount !== expectedRegularTotal ||
          (existingToll > 0 && p.weeklyBaseAmount !== amount) ||
          (forceSyncUnpaid && p.isManualAmount))
      ) {
        const nextPayment: WeeklyPayment = {
          ...p,
          amount: expectedRegularTotal,
          ...(existingToll > 0 ? { weeklyBaseAmount: amount } : {}),
        };
        if (forceSyncUnpaid && nextPayment.isManualAmount) {
          delete nextPayment.isManualAmount;
        }
        syncedExisting.push(nextPayment);
        changedPayments = true;
        updatedCount += 1;
        continue;
      }
    }

    syncedExisting.push(p);
  }

  const existingDateSet = new Set<string>();
  for (const p of syncedExisting) {
    if (p.date) existingDateSet.add(p.date);
    if (p.scheduledDate) existingDateSet.add(p.scheduledDate);
  }
  const newPayments: WeeklyPayment[] = [];
  const normStartIso = normalizeToIsoDate(vehicle.startDate);
  const hasAnyPaymentBefore = (dateIso: string): boolean =>
    syncedExisting.some((p) => {
      const pIso = normalizeToIsoDate(p.scheduledDate || p.date);
      return Boolean(pIso && pIso < dateIso);
    }) || newPayments.some((p) => p.date < dateIso);

  for (const dateIso of targetDates) {
    if (minCreateDateIso && dateIso < minCreateDateIso) {
      continue;
    }

    // Do not auto-create an unpaid installment on the exact startDate of the contract
    if (normStartIso && dateIso === normStartIso && !existingDateSet.has(dateIso) && !(propOverride && propOverride.dateIso === dateIso)) {
      continue;
    }

    if (propOverride && propOverride.dateIso === dateIso) {
      if (!existingDateSet.has(dateIso)) {
        newPayments.push({
          id: `wp-auto-${monthKey}-${dateIso}-${Math.random().toString(36).slice(2, 6)}`,
          date: dateIso,
          amount: propOverride.amount,
          isPaid: false,
          isProportional: true,
          proportionalDays: propOverride.days,
          proportionalBaseDate: propOverride.baseDateIso,
        });
      }
      continue;
    }

    if (!existingDateSet.has(dateIso) && !isDateCoveredByPaid(dateIso)) {
      const isRetroactiveBeforePaid = Boolean(latestPaidAnchor && dateIso < latestPaidAnchor);
      let firstWeekProp: { isProportional: true; proportionalDays: number; proportionalBaseDate: string; amount: number } | null = null;
      if (!isRetroactiveBeforePaid && normStartIso && dateIso > normStartIso && !hasAnyPaymentBefore(dateIso)) {
        const rawDiff = diffDaysIso(normStartIso, dateIso);
        if (rawDiff > 0 && rawDiff < 6) {
          const propDays = rawDiff + 1;
          firstWeekProp = {
            isProportional: true,
            proportionalDays: propDays,
            proportionalBaseDate: normStartIso,
            amount: roundCurrency((amount / 7) * propDays),
          };
        }
      }

      newPayments.push({
        id: `wp-auto-${monthKey}-${dateIso}-${Math.random().toString(36).slice(2, 6)}`,
        date: dateIso,
        amount: firstWeekProp ? firstWeekProp.amount : amount,
        isPaid: false,
        ...(firstWeekProp ? {
          isProportional: true,
          proportionalDays: firstWeekProp.proportionalDays,
          proportionalBaseDate: firstWeekProp.proportionalBaseDate,
        } : {}),
        ...(isRetroactiveBeforePaid ? { paidInPreviousContract: true } : {}),
      });
    }
  }

  if (newPayments.length > 0) {
    changedPayments = true;
  }

  const prevMonths = vehicle.autoGeneratedPaymentMonths || [];
  const hasMonthKey = prevMonths.includes(monthKey);
  const updatedMonths = hasMonthKey ? prevMonths : [...prevMonths, monthKey];
  const needsAutoFlag = vehicle.autoMonthlyPayments !== true;

  if (!changedPayments && hasMonthKey && !needsAutoFlag) {
    return { vehicle, addedCount: 0, updatedCount: 0, monthKey, changed: false };
  }

  const mergedPayments = changedPayments
    ? [...syncedExisting, ...newPayments].sort((a, b) => b.date.localeCompare(a.date))
    : existingPayments;

  return {
    vehicle: {
      ...vehicle,
      autoMonthlyPayments: true,
      weeklyPayments: mergedPayments,
      autoGeneratedPaymentMonths: updatedMonths,
    },
    addedCount: newPayments.length,
    updatedCount,
    monthKey,
    changed: true,
  };
}

export interface SyncCadastroOptions {
  previousPaymentDayOfWeek?: number | null;
  referenceDateIso?: string;
}

export function syncVehiclePaymentsOnCadastroChange(
  vehicle: Vehicle,
  selectedMonth?: number,
  selectedYear?: number,
  options?: SyncCadastroOptions
): Vehicle {
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth();
  const curMonthKey = `${curYear}-${String(curMonth + 1).padStart(2, '0')}`;
  const todayIso = options?.referenceDateIso || getLocalTodayIso();

  // Normalize & sort promises chronologically by due date so nextPendingPromise is always accurate
  const sortedPromises = vehicle.promisePayments
    ? [...vehicle.promisePayments].sort((a, b) => (a.date || '').localeCompare(b.date || ''))
    : undefined;

  let currentVeh: Vehicle = {
    ...vehicle,
    autoMonthlyPayments: true,
    ...(sortedPromises !== undefined ? { promisePayments: sortedPromises } : {}),
  };

  const amount = Number(currentVeh.valorSemanal) || Number(currentVeh.valorRecebido) || 0;
  const newDayOfWeek = resolveVehiclePaymentDayOfWeek(currentVeh);
  const prevDayOfWeek = options?.previousPaymentDayOfWeek;
  const dayChanged =
    prevDayOfWeek !== undefined &&
    prevDayOfWeek !== null &&
    newDayOfWeek !== null &&
    prevDayOfWeek !== newDayOfWeek;

  // Collect all current & future months to sync
  const monthKeysToSync = new Set<string>([curMonthKey]);

  if (selectedMonth !== undefined && selectedYear !== undefined) {
    const selKey = `${selectedYear}-${String(selectedMonth + 1).padStart(2, '0')}`;
    if (selKey >= curMonthKey) {
      monthKeysToSync.add(selKey);
    }
  }

  for (const mk of currentVeh.autoGeneratedPaymentMonths || []) {
    if (mk >= curMonthKey) {
      monthKeysToSync.add(mk);
    }
  }

  for (const wp of currentVeh.weeklyPayments || []) {
    if (typeof wp.date === 'string' && wp.date.length >= 7) {
      const mk = wp.date.slice(0, 7);
      if (mk >= curMonthKey && !isWeeklyPaymentPaid(wp)) {
        monthKeysToSync.add(mk);
      }
    }
  }

  let minCreateDateIso: string | undefined;
  let proportionalOverride: ProportionalOverride | undefined;

  if (dayChanged && amount > 0 && newDayOfWeek !== null && prevDayOfWeek !== null && prevDayOfWeek !== undefined) {
    // 1. Clean out unpaid future/today auto-generated (and old unpaid proportional) installments
    //    while preserving genuinely overdue past-due items (< todayIso) and all paid items.
    const existingList = currentVeh.weeklyPayments || [];
    const cleanedForTransition = existingList.filter((p) => {
      if (isWeeklyPaymentPaid(p) || isWeeklyPaymentPreviousContract(p) || p.isManualDate || p.isResidual) return true;
      const isAutoOrProp = Boolean(p.id?.startsWith('wp-auto-') || p.isProportional);
      if (isAutoOrProp && p.date >= todayIso) {
        return false;
      }
      return true;
    });

    if (cleanedForTransition.length !== existingList.length) {
      currentVeh = {
        ...currentVeh,
        weeklyPayments: cleanedForTransition,
      };
    }

    // 2. Find the latest covered anchor date (last paid scheduled/paid date, or last past-due date < todayIso)
    const paidPayments = cleanedForTransition.filter((p) => isWeeklyPaymentPaid(p));
    const latestPaidDate =
      paidPayments
        .map((p) => p.scheduledDate || p.date)
        .filter(Boolean)
        .sort((a, b) => b.localeCompare(a))[0] || '';

    const latestPastPendingDate =
      cleanedForTransition
        .filter((p) => !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p) && p.date < todayIso)
        .map((p) => p.date)
        .filter(Boolean)
        .sort((a, b) => b.localeCompare(a))[0] || '';

    let anchorDate = '';
    let anchoredOnStartDate = false;
    if (latestPaidDate && latestPastPendingDate) {
      anchorDate = latestPaidDate >= latestPastPendingDate ? latestPaidDate : latestPastPendingDate;
    } else if (latestPaidDate || latestPastPendingDate) {
      anchorDate = latestPaidDate || latestPastPendingDate;
    } else if (
      currentVeh.startDate &&
      diffDaysIso(currentVeh.startDate, todayIso) >= 0 &&
      diffDaysIso(currentVeh.startDate, todayIso) <= 14
    ) {
      anchorDate = currentVeh.startDate;
      anchoredOnStartDate = true;
    } else {
      anchorDate = getMostRecentWeekdayBefore(todayIso, prevDayOfWeek);
    }

    // 3. Find the first upcoming due date on the new weekday strictly after the anchor
    const firstNewDate = getNextWeekdayOnOrAfter(todayIso, newDayOfWeek, anchorDate);
    if (!currentVeh.endDate || firstNewDate <= currentVeh.endDate) {
      minCreateDateIso = firstNewDate;
      if (firstNewDate.length >= 7) {
        monthKeysToSync.add(firstNewDate.slice(0, 7));
      }

      const rawDiff = diffDaysIso(anchorDate, firstNewDate);
      const daysDiff = anchoredOnStartDate
        ? (rawDiff < 6 ? rawDiff + 1 : rawDiff === 6 ? 7 : rawDiff)
        : rawDiff;
      if (daysDiff > 0 && daysDiff !== 7) {
        const propAmt = roundCurrency((amount / 7) * daysDiff);
        proportionalOverride = {
          dateIso: firstNewDate,
          amount: propAmt,
          days: daysDiff,
          baseDateIso: anchorDate,
        };
      }
    }
  }

  for (const mk of monthKeysToSync) {
    const [yStr, mStr] = mk.split('-');
    const y = parseInt(yStr, 10);
    const m = parseInt(mStr, 10) - 1;
    if (!isNaN(y) && !isNaN(m) && m >= 0 && m <= 11) {
      currentVeh = generateMonthlyPaymentsForVehicle(currentVeh, m, y, {
        forceSyncUnpaid: true,
        minCreateDateIso,
        proportionalOverride,
      }).vehicle;
    }
  }

  // Fallback sweep: ensure any unpaid current/future weekly payment matches the updated weekly rate
  // (or proportional rate if it is a proportional transition payment), preserving any tollAmount
  if (amount > 0 && currentVeh.weeklyPayments && currentVeh.weeklyPayments.length > 0) {
    let anyExtraChanged = false;
    const sweptPayments = currentVeh.weeklyPayments.map((p) => {
      if (p.isResidual) return p;
      const mk = typeof p.date === 'string' ? p.date.slice(0, 7) : '';
      if (mk >= curMonthKey && !isWeeklyPaymentPaid(p) && !isWeeklyPaymentPreviousContract(p)) {
        const existingToll = Number(p.tollAmount) || 0;
        if (p.isProportional && p.proportionalDays && !p.isManualAmount) {
          const expectedPropBase = roundCurrency((amount / 7) * p.proportionalDays);
          const expectedPropTotal = roundCurrency(expectedPropBase + existingToll);
          if (p.amount !== expectedPropTotal || (existingToll > 0 && p.weeklyBaseAmount !== expectedPropBase)) {
            anyExtraChanged = true;
            return {
              ...p,
              amount: expectedPropTotal,
              ...(existingToll > 0 ? { weeklyBaseAmount: expectedPropBase } : {}),
            };
          }
          return p;
        }
        const expectedTotal = roundCurrency(amount + existingToll);
        if (
          !p.isProportional &&
          (p.amount !== expectedTotal ||
            (existingToll > 0 && p.weeklyBaseAmount !== amount) ||
            p.isManualAmount)
        ) {
          anyExtraChanged = true;
          const cleaned: WeeklyPayment = {
            ...p,
            amount: expectedTotal,
            ...(existingToll > 0 ? { weeklyBaseAmount: amount } : {}),
          };
          delete cleaned.isManualAmount;
          return cleaned;
        }
      }
      return p;
    });
    if (anyExtraChanged) {
      currentVeh = {
        ...currentVeh,
        weeklyPayments: sweptPayments,
      };
    }
  }

  return currentVeh;
}


