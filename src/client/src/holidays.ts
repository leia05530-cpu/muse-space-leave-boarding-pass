// 2027 年中国大陆法定节假日安排
// 来源：国务院办公厅《关于2027年部分节假日安排的通知》（国办发明电〔2026〕10号，2026-11-05）
// 转载页：https://www.gd.gov.cn/zwgk/zcjd/gnzcsd/content/post_4975859.html

export type HolidayKey =
  | "newyear"
  | "spring"
  | "qingming"
  | "labour"
  | "dragon"
  | "midautumn"
  | "national";

export interface Holiday {
  key: HolidayKey;
  name: string;
  code: string;
  start: string; // 放假首日 YYYY-MM-DD
  end: string; // 放假末日
  note: string;
}

export const HOLIDAYS: Holiday[] = [
  { key: "newyear", name: "元旦", code: "YD", start: "2027-01-01", end: "2027-01-03", note: "周五至周日，无调休" },
  { key: "spring", name: "春节", code: "CJ", start: "2027-02-05", end: "2027-02-13", note: "除夕至正月初八；1月31日、2月14日上班" },
  { key: "qingming", name: "清明节", code: "QM", start: "2027-04-03", end: "2027-04-05", note: "周六至周一，无调休" },
  { key: "labour", name: "劳动节", code: "LD", start: "2027-05-01", end: "2027-05-05", note: "周六至周三；5月8日上班" },
  { key: "dragon", name: "端午节", code: "DW", start: "2027-06-09", end: "2027-06-09", note: "周三单日假" },
  { key: "midautumn", name: "中秋节", code: "ZQ", start: "2027-09-15", end: "2027-09-15", note: "周三单日假" },
  { key: "national", name: "国庆节", code: "GQ", start: "2027-10-01", end: "2027-10-07", note: "周五至周四；9月26日、10月9日上班" },
];

/** 调休上班日（周末但要上班） */
export const MAKEUP_DAYS = new Set([
  "2027-01-31",
  "2027-02-14",
  "2027-05-08",
  "2027-09-26",
  "2027-10-09",
]);

export const SOURCE_URL =
  "https://www.gd.gov.cn/zwgk/zcjd/gnzcsd/content/post_4975859.html";

const DAY_MS = 86400000;

export function parseDate(iso: string): Date {
  return new Date(`${iso}T00:00:00`);
}

export function toISO(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDays(iso: string, n: number): string {
  return toISO(new Date(parseDate(iso).getTime() + n * DAY_MS));
}

export function diffDays(fromIso: string, toIso: string): number {
  return Math.round((parseDate(toIso).getTime() - parseDate(fromIso).getTime()) / DAY_MS);
}

export function todayISO(): string {
  return toISO(new Date());
}

const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];

export function weekLabel(iso: string): string {
  return WEEK[parseDate(iso).getDay()] ?? "";
}

/** 1月5日 周二 */
export function fmtDate(iso: string): string {
  const d = parseDate(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
}

export function fmtDateWeek(iso: string): string {
  return `${fmtDate(iso)} ${weekLabel(iso)}`;
}

export function holidayOf(iso: string): Holiday | undefined {
  return HOLIDAYS.find((h) => iso >= h.start && iso <= h.end);
}

export type DayKind = "holiday" | "weekend" | "makeup" | "workday";

export function dayKind(iso: string): DayKind {
  if (holidayOf(iso)) return "holiday";
  if (MAKEUP_DAYS.has(iso)) return "makeup";
  const dow = parseDate(iso).getDay();
  if (dow === 0 || dow === 6) return "weekend";
  return "workday";
}

export function isOff(iso: string): boolean {
  const k = dayKind(iso);
  return k === "holiday" || k === "weekend";
}

export interface Streak {
  start: string;
  end: string;
  totalDays: number;
  leaveDays: number;
  leaveDates: string[];
}

/**
 * 在假期前后各请 leaveBefore / leaveAfter 个工作日（年假），
 * 算出连休区间。周末与法定假免费并入；调休上班日请假才并入。
 */
export function computeStreak(h: Holiday, leaveBefore: number, leaveAfter: number): Streak {
  const leaveDates: string[] = [];

  let start = h.start;
  let remaining = leaveBefore;
  let cursor = addDays(h.start, -1);
  for (let guard = 0; guard < 120; guard++) {
    if (isOff(cursor)) {
      start = cursor;
      cursor = addDays(cursor, -1);
    } else if (remaining > 0) {
      remaining--;
      leaveDates.push(cursor);
      start = cursor;
      cursor = addDays(cursor, -1);
    } else break;
  }

  let end = h.end;
  remaining = leaveAfter;
  cursor = addDays(h.end, 1);
  for (let guard = 0; guard < 120; guard++) {
    if (isOff(cursor)) {
      end = cursor;
      cursor = addDays(cursor, 1);
    } else if (remaining > 0) {
      remaining--;
      leaveDates.push(cursor);
      end = cursor;
      cursor = addDays(cursor, 1);
    } else break;
  }

  leaveDates.sort();
  return {
    start,
    end,
    totalDays: diffDays(start, end) + 1,
    leaveDays: leaveBefore + leaveAfter,
    leaveDates,
  };
}

export interface Preset {
  leaveBefore: number;
  leaveAfter: number;
  streak: Streak;
}

/** 请 0–5 天年假时各档的最优拼法（连休天数有提升才保留） */
export function presetsFor(h: Holiday): Preset[] {
  const out: Preset[] = [];
  let bestTotal = -1;
  for (let total = 0; total <= 5; total++) {
    let best: Preset | null = null;
    for (let before = 0; before <= total; before++) {
      const after = total - before;
      const streak = computeStreak(h, before, after);
      if (!best || streak.totalDays > best.streak.totalDays) {
        best = { leaveBefore: before, leaveAfter: after, streak };
      }
    }
    if (best && best.streak.totalDays > bestTotal) {
      out.push(best);
      bestTotal = best.streak.totalDays;
    }
  }
  return out;
}

/** 下一个还没结束的假期；都过了则返回最后一个 */
export function nextHoliday(today: string): Holiday {
  return HOLIDAYS.find((h) => h.end >= today) ?? HOLIDAYS[HOLIDAYS.length - 1]!;
}
