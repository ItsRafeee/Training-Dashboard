import { format, parseISO, differenceInCalendarDays, subDays } from "date-fns";
import { fr } from "date-fns/locale";

export function isoDate(d: Date): string {
  return format(d, "yyyy-MM-dd");
}

export function today(): string {
  return isoDate(new Date());
}

export function daysAgoIso(n: number): string {
  return isoDate(subDays(new Date(), n));
}

export function daysBetween(a: string, b: string): number {
  return differenceInCalendarDays(parseISO(b), parseISO(a));
}

export function formatFr(dateIso: string): string {
  return format(parseISO(dateIso), "dd/MM/yyyy");
}

export function formatFrShort(dateIso: string): string {
  return format(parseISO(dateIso), "dd/MM");
}

export function formatFrWeekday(dateIso: string): string {
  return format(parseISO(dateIso), "EEEE dd MMMM", { locale: fr });
}
