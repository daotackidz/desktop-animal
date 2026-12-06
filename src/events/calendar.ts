/**
 * Ngày lễ âm lịch tra cứu từ bảng cứng (docs/pm-random-events-plan.md mục 4); ngày địa phương "MM-DD".
 * Đã đối chiếu 12/2026 theo lịch Việt (múi giờ UTC+7): trăng non tính bằng thuật toán Meeus, lấy giờ UTC+7;
 * 2027 (thuvienphapluat.vn), 2031 (ngaydep.com), 2032 và 2035 (baolamdong.vn) khớp nguồn báo Việt.
 * Hai năm lệch lịch Trung (UTC+8) vì trăng non rơi 23:00–24:00 giờ Việt: Tết 2030 là 02/02 (không phải 03/02),
 * Trung Thu 2034 là 26/09 (không phải 27/09). Trung Thu 2032 là 19/09 (nguồn ghi 21/09 là sai).
 */
const TET: Record<number, string> = {
  2026: "02-17", 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-02",
  2031: "01-23", 2032: "02-11", 2033: "01-31", 2034: "02-19", 2035: "02-08",
};
const MID_AUTUMN: Record<number, string> = {
  2026: "09-25", 2027: "09-15", 2028: "10-03", 2029: "09-22", 2030: "09-12",
  2031: "10-01", 2032: "09-19", 2033: "09-08", 2034: "09-26", 2035: "09-16",
};

let warned = false;

/** Ngày lễ âm của năm `year` (giờ 12:00 địa phương để cộng/trừ ngày không bị lệch giờ), null nếu năm ngoài bảng. */
function lunarDay(table: Record<number, string>, year: number): Date | null {
  const md = table[year];
  if (!md) {
    if (!warned) {
      warned = true;
      console.warn(`events: năm ${year} ngoài bảng âm lịch, tắt sự kiện Tết và Trung Thu`);
    }
    return null;
  }
  return new Date(year, Number(md.slice(0, 2)) - 1, Number(md.slice(3)), 12);
}

export const tetOf = (year: number) => lunarDay(TET, year);
export const midAutumnOf = (year: number) => lunarDay(MID_AUTUMN, year);

/** Số ngày kể từ mùng 1 Tết của năm `d` (âm = trước Tết); null nếu năm ngoài bảng. */
export function tetOffset(d: Date): number | null {
  const tet = tetOf(d.getFullYear());
  if (!tet) return null;
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() - tet.getTime()) / 864e5);
}

/** Cửa sổ Tết: từ Tết − 7 (23 tháng Chạp) đến mùng 7. */
export function inTetWindow(d: Date): boolean {
  const o = tetOffset(d);
  return o !== null && o >= -7 && o <= 6;
}

export const isValentine = (d: Date) => inDayRange(d, 2, 14, 14);

export interface NewYearNight {
  /** Khóa mốc bảo đảm. */
  id: "fwTet" | "fwSolar";
  /** Năm của năm mới. */
  year: number;
  /** Giây tới 00:00 (âm = đã qua). */
  secs: number;
}

/** Khung giao thừa 23:50 → 00:30 (dương lịch 31/12, âm lịch đêm 30 Tết); null ngoài khung. */
export function newYearNight(d: Date): NewYearNight | null {
  const min = d.getHours() * 60 + d.getMinutes();
  const sec = min * 60 + d.getSeconds();
  const before = min >= 23 * 60 + 50;
  const after = min <= 30;
  if (!before && !after) return null;
  const secs = before ? 86400 - sec : -sec;
  if (inDayRange(d, 12, 31, 31) && before) return { id: "fwSolar", year: d.getFullYear() + 1, secs };
  if (inDayRange(d, 1, 1, 1) && after) return { id: "fwSolar", year: d.getFullYear(), secs };
  const o = tetOffset(d);
  if ((o === -1 && before) || (o === 0 && after)) return { id: "fwTet", year: d.getFullYear(), secs };
  return null;
}

/** Ngày trong tháng `month` (1–12) từ `from` đến `to`, tính cả hai đầu. */
export function inDayRange(d: Date, month: number, from: number, to: number): boolean {
  return d.getMonth() + 1 === month && d.getDate() >= from && d.getDate() <= to;
}

/** Cửa sổ Giáng sinh 15/12–26/12. */
export const inChristmasWindow = (d: Date) => inDayRange(d, 12, 15, 26);

/** Ngày chính: 24/12 từ 18:00 đến hết 25/12. */
export function inChristmasMain(d: Date): boolean {
  return inDayRange(d, 12, 25, 25) || (inDayRange(d, 12, 24, 24) && d.getHours() >= 18);
}

/** Số ngày kể từ rằm tháng 8 âm (Trung Thu) của năm `d`; null nếu năm ngoài bảng. */
function midAutumnOffset(d: Date): number | null {
  const m = midAutumnOf(d.getFullYear());
  if (!m) return null;
  return Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12).getTime() - m.getTime()) / 864e5);
}

/** Cửa sổ Trung Thu: từ rằm − 6 đến rằm + 1. */
export function inMidAutumnWindow(d: Date): boolean {
  const o = midAutumnOffset(d);
  return o !== null && o >= -6 && o <= 1;
}

/** Đêm rằm sau 19:00: mốc bảo đảm của Trung Thu. */
export const isMidAutumnNight = (d: Date) => midAutumnOffset(d) === 0 && d.getHours() >= 19;

/** Halloween: 25/10–31/10. */
export const inHalloweenWindow = (d: Date) => inDayRange(d, 10, 25, 31);

/** 8/3 và 20/10. */
export const isWomenDay = (d: Date) => inDayRange(d, 3, 8, 8) || inDayRange(d, 10, 20, 20);

/** Hôm nay là sinh nhật của người dùng (`birthday` "MM-DD", trống thì không có). */
export function isBirthday(d: Date, birthday: string): boolean {
  return birthday !== "" && inDayRange(d, Number(birthday.slice(0, 2)), Number(birthday.slice(3)), Number(birthday.slice(3)));
}
