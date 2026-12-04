/** Ngày lễ âm lịch tra cứu từ bảng cứng (docs/pm-random-events-plan.md mục 4); ngày địa phương "MM-DD". */
const TET: Record<number, string> = {
  2026: "02-17", 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03",
  2031: "01-23", 2032: "02-11", 2033: "01-31", 2034: "02-19", 2035: "02-08",
};
const MID_AUTUMN: Record<number, string> = {
  2026: "09-25", 2027: "09-15", 2028: "10-03", 2029: "09-22", 2030: "09-12",
  2031: "10-01", 2032: "09-19", 2033: "09-08", 2034: "09-27", 2035: "09-16",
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
