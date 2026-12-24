/**
 * Điều chỉnh lịch nghỉ theo công ty hoặc theo thông báo từng năm. Ngày viết dạng 'YYYY-MM-DD'.
 * Ngày lễ theo luật (kể cả nghỉ bù khi trùng cuối tuần) đã được tính tự động trong src/core/holidays.ts.
 */

/** Ngày được nghỉ thêm: công ty cho nghỉ, hoán đổi, nghỉ phép dài. */
export const EXTRA_DAYS_OFF: Record<string, string> = {
  // '2027-02-11': 'Công ty cho nghỉ thêm',
};

/** Ngày theo luật là nghỉ nhưng bạn vẫn đi làm (công ty chọn phương án nghỉ khác). */
export const WORK_ON: string[] = [];
