import { AgendaContact, Vehicle } from '../types';
import { isActiveContractVehicle, normalizeAgendaPhone } from './agendaSync';

export interface ParsedBirthDate {
  year: number;
  month: number; // 1..12
  day: number; // 1..31
  iso: string; // YYYY-MM-DD
}

export interface NextBirthdayResult {
  birthDateIso: string;
  formattedBirthDateBr: string;
  formattedDayMonthBr: string;
  nextBirthdayIso: string;
  nextBirthdayBr: string;
  reminderOneDayBeforeIso: string;
  reminderDateAt9Am: Date;
  nextYearReminderDateAt9Am: Date;
  daysUntilBirthday: number; // 0 = today, 1 = tomorrow, -1 = yesterday (day after event)
  isOneDayBefore: boolean;
  isToday: boolean;
  isDayAfter: boolean;
  turningAge?: number;
}

export interface DriverBirthdayEntry extends NextBirthdayResult {
  driverKey: string;
  driverName: string;
  phone?: string;
  vehicleId?: string;
  vehicleBrand?: string;
  vehicleModel?: string;
  vehiclePlate?: string;
  contactId?: string;
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function formatLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseBirthDateParts(birthDateStr?: string | null): ParsedBirthDate | null {
  if (!birthDateStr) return null;
  const trimmed = String(birthDateStr).trim();
  if (!trimmed) return null;

  let year = 0;
  let month = 0;
  let day = 0;

  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    year = parseInt(isoMatch[1], 10);
    month = parseInt(isoMatch[2], 10);
    day = parseInt(isoMatch[3], 10);
  } else {
    const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (brMatch) {
      day = parseInt(brMatch[1], 10);
      month = parseInt(brMatch[2], 10);
      year = parseInt(brMatch[3], 10);
    } else {
      return null;
    }
  }

  if (
    !Number.isFinite(year) ||
    !Number.isFinite(month) ||
    !Number.isFinite(day) ||
    year < 1900 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const checkDate = new Date(year, month - 1, day);
  if (
    checkDate.getFullYear() !== year ||
    checkDate.getMonth() !== month - 1 ||
    checkDate.getDate() !== day
  ) {
    return null;
  }

  return {
    year,
    month,
    day,
    iso: `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
  };
}

export function getBirthdayDateForYear(month: number, day: number, targetYear: number): Date {
  const safeDay = month === 2 && day === 29 && !isLeapYear(targetYear) ? 28 : day;
  return new Date(targetYear, month - 1, safeDay, 9, 0, 0, 0);
}

export function getNextBirthdayInfo(
  birthDateStr?: string | null,
  referenceDate: Date = new Date()
): NextBirthdayResult | null {
  const parsed = parseBirthDateParts(birthDateStr);
  if (!parsed) return null;

  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
    0,
    0,
    0,
    0
  );

  const thisYear = referenceDate.getFullYear();
  const bdayThisYearAt9 = getBirthdayDateForYear(parsed.month, parsed.day, thisYear);
  const bdayThisYearMidnight = new Date(
    bdayThisYearAt9.getFullYear(),
    bdayThisYearAt9.getMonth(),
    bdayThisYearAt9.getDate(),
    0,
    0,
    0,
    0
  );

  const diffDaysThisYear = Math.round(
    (bdayThisYearMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
  );

  let targetBdayAt9 = bdayThisYearAt9;
  let diffDays = diffDaysThisYear;

  // If this year's birthday was more than 1 day ago (diffDays < -1), use next year's birthday
  if (diffDaysThisYear < -1) {
    const bdayNextYearAt9 = getBirthdayDateForYear(parsed.month, parsed.day, thisYear + 1);
    const bdayNextYearMidnight = new Date(
      bdayNextYearAt9.getFullYear(),
      bdayNextYearAt9.getMonth(),
      bdayNextYearAt9.getDate(),
      0,
      0,
      0,
      0
    );
    targetBdayAt9 = bdayNextYearAt9;
    diffDays = Math.round(
      (bdayNextYearMidnight.getTime() - todayMidnight.getTime()) / (1000 * 60 * 60 * 24)
    );
  }

  const reminderDateAt9Am = new Date(targetBdayAt9);
  reminderDateAt9Am.setDate(reminderDateAt9Am.getDate() - 1);
  reminderDateAt9Am.setHours(9, 0, 0, 0);

  const followingBirthdayAt9 = getBirthdayDateForYear(
    parsed.month,
    parsed.day,
    targetBdayAt9.getFullYear() + 1
  );
  const nextYearReminderDateAt9Am = new Date(followingBirthdayAt9);
  nextYearReminderDateAt9Am.setDate(nextYearReminderDateAt9Am.getDate() - 1);
  nextYearReminderDateAt9Am.setHours(9, 0, 0, 0);

  const turningAge =
    targetBdayAt9.getFullYear() > parsed.year
      ? targetBdayAt9.getFullYear() - parsed.year
      : undefined;

  const dd = String(parsed.day).padStart(2, '0');
  const mm = String(parsed.month).padStart(2, '0');

  return {
    birthDateIso: parsed.iso,
    formattedBirthDateBr: `${dd}/${mm}/${parsed.year}`,
    formattedDayMonthBr: `${dd}/${mm}`,
    nextBirthdayIso: formatLocalDateIso(targetBdayAt9),
    nextBirthdayBr: targetBdayAt9.toLocaleDateString('pt-BR'),
    reminderOneDayBeforeIso: formatLocalDateIso(reminderDateAt9Am),
    reminderDateAt9Am,
    nextYearReminderDateAt9Am,
    daysUntilBirthday: diffDays,
    isOneDayBefore: diffDays === 1,
    isToday: diffDays === 0,
    isDayAfter: diffDays === -1,
    turningAge,
  };
}

function getPhoneSuffix(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  return digits.length >= 8 ? digits.slice(-8) : digits;
}

function cleanCpfDigits(raw?: string): string {
  return (raw || '').replace(/\D/g, '');
}

function makeDriverDedupKey(name?: string, phone?: string, cpf?: string): string {
  const cpfDigits = cleanCpfDigits(cpf);
  if (cpfDigits.length >= 11) return `cpf:${cpfDigits}`;
  const suffix = getPhoneSuffix(phone);
  if (suffix.length >= 8) return `tel:${suffix}`;
  const normName = (name || '').trim().toLowerCase();
  if (normName) return `name:${normName}`;
  return '';
}

export function collectDriverBirthdays(
  vehicles: Vehicle[],
  contacts: AgendaContact[] = [],
  referenceDate: Date = new Date()
): DriverBirthdayEntry[] {
  const entriesByKey = new Map<string, {
    driverName: string;
    birthDate?: string;
    phone?: string;
    cpf?: string;
    vehicleId?: string;
    vehicleBrand?: string;
    vehicleModel?: string;
    vehiclePlate?: string;
    contactId?: string;
  }>();

  const findExistingKey = (name?: string, phone?: string, cpf?: string, plate?: string): string | null => {
    const cpfDigits = cleanCpfDigits(cpf);
    const suffix = getPhoneSuffix(phone);
    const normName = (name || '').trim().toLowerCase();
    const upperPlate = (plate || '').trim().toUpperCase();

    for (const [k, item] of entriesByKey.entries()) {
      if (cpfDigits.length >= 11 && cleanCpfDigits(item.cpf) === cpfDigits) return k;
      if (suffix.length >= 8 && getPhoneSuffix(item.phone) === suffix) return k;
      if (normName && item.driverName.trim().toLowerCase() === normName) return k;
      if (upperPlate && item.vehiclePlate && item.vehiclePlate.toUpperCase() === upperPlate) {
        if (!normName || item.driverName.trim().toLowerCase() === normName) return k;
      }
    }
    return null;
  };

  // 1. Active drivers on vehicles first (preserves live vehicle details)
  for (const v of vehicles) {
    if (!isActiveContractVehicle(v)) continue;
    const key =
      findExistingKey(v.driver, v.driverPhone, v.tenantCpfCnpj, v.plate) ||
      makeDriverDedupKey(v.driver, v.driverPhone, v.tenantCpfCnpj) ||
      `veh:${v.id}`;

    const existing = entriesByKey.get(key);
    if (existing) {
      if (!existing.birthDate && v.driverBirthDate) existing.birthDate = v.driverBirthDate;
      if (!existing.phone && v.driverPhone) existing.phone = normalizeAgendaPhone(v.driverPhone) || v.driverPhone;
      if (!existing.vehicleId) {
        existing.vehicleId = v.id;
        existing.vehicleBrand = v.brand;
        existing.vehicleModel = v.model;
        existing.vehiclePlate = v.plate;
      }
    } else {
      entriesByKey.set(key, {
        driverName: v.driver.trim(),
        birthDate: v.driverBirthDate || undefined,
        phone: normalizeAgendaPhone(v.driverPhone) || v.driverPhone || undefined,
        cpf: v.tenantCpfCnpj,
        vehicleId: v.id,
        vehicleBrand: v.brand,
        vehicleModel: v.model,
        vehiclePlate: v.plate,
      });
    }
  }

  // 2. Agenda contacts (fills missing birthdates on vehicles and adds unlinked drivers)
  for (const c of contacts) {
    if (!c.name || !c.name.trim()) continue;
    const matchedKey = findExistingKey(c.name, c.phone, c.cpfCnpj, c.activeVehiclePlate);
    if (matchedKey) {
      const existing = entriesByKey.get(matchedKey)!;
      if (!existing.birthDate && c.birthDate) existing.birthDate = c.birthDate;
      if (!existing.phone && c.phone) existing.phone = normalizeAgendaPhone(c.phone) || c.phone;
      if (!existing.contactId) existing.contactId = c.id;
      continue;
    }

    if (!c.birthDate) continue;

    const linkedVehicle = vehicles.find((v) => {
      if (c.activeVehiclePlate && v.plate.toUpperCase() === c.activeVehiclePlate.toUpperCase()) return true;
      return isActiveContractVehicle(v) && v.driver.trim().toLowerCase() === c.name.trim().toLowerCase();
    });

    const key =
      makeDriverDedupKey(c.name, c.phone, c.cpfCnpj) ||
      `cnt:${c.id}`;

    entriesByKey.set(key, {
      driverName: c.name.trim(),
      birthDate: c.birthDate,
      phone: normalizeAgendaPhone(c.phone) || c.phone || linkedVehicle?.driverPhone || undefined,
      cpf: c.cpfCnpj,
      vehicleId: linkedVehicle?.id,
      vehicleBrand: linkedVehicle?.brand,
      vehicleModel: linkedVehicle?.model,
      vehiclePlate: linkedVehicle?.plate || c.activeVehiclePlate,
      contactId: c.id,
    });
  }

  const results: DriverBirthdayEntry[] = [];
  for (const [driverKey, raw] of entriesByKey.entries()) {
    if (!raw.birthDate) continue;
    const info = getNextBirthdayInfo(raw.birthDate, referenceDate);
    if (!info) continue;

    results.push({
      driverKey,
      driverName: raw.driverName,
      phone: raw.phone,
      vehicleId: raw.vehicleId,
      vehicleBrand: raw.vehicleBrand,
      vehicleModel: raw.vehicleModel,
      vehiclePlate: raw.vehiclePlate,
      contactId: raw.contactId,
      ...info,
    });
  }

  results.sort((a, b) => a.daysUntilBirthday - b.daysUntilBirthday || a.driverName.localeCompare(b.driverName, 'pt-BR'));
  return results;
}
