/**
 * Cấu hình cá nhân. Sửa file này để đổi tên, màu áo, màu xe và các địa điểm.
 * Mã khu phố hợp lệ nằm trong PLACES của src/world/roadGraph.ts.
 */
export const ME = {
  /** Tên hiện trên giao diện. */
  name: 'Quang Thiều',
  /** Tên người dùng hiện trong terminal. */
  termUser: 'quangthieu',

  /** Khu phòng trọ, văn phòng, quán cà phê quen, phòng gym. */
  home: 'thanh_xuan',
  office: 'hai_ba_trung',
  cafe: 'tay_ho',
  gym: 'gym_thanh_xuan',
  /** Sân cầu lông sáng Chủ nhật, phố đi bộ, quán bia (gần phòng trọ để đi bộ được). */
  court: 'cau_giay',
  lake: 'ho_guom_tay_nam',
  beer: 'bia_thanh_xuan',
  /** Quê: chỉ là tên hiển thị, không có trên bản đồ. Lịch về quê nằm ở QUE trong schedule.ts. */
  que: 'Ninh Bình',

  /**
   * Các điểm đi qua trên đường đi làm (đi vòng ngắm cảnh cho đủ 20 phút).
   * Để mảng rỗng nếu muốn đi đường ngắn nhất.
   */
  commuteVia: ['dong_da', 'cot_co', 'ho_guom_tay_bac', 'ho_guom_dong_bac'],
  cafeVia: ['ho_tay_nam'],

  look: {
    skin: '#f7cba6',
    hair: '#2b2431',
    shirt: '#3d9bff',
    pants: '#3c4763',
    shoes: '#fafafa',
    glasses: true,
  },

  bike: {
    color: '#e9483d',
    plate: '29-B1 686.86',
  },

  /** Lấy thời tiết thật của Hà Nội từ Open-Meteo. Tắt thì dùng thời tiết ngẫu nhiên theo ngày. */
  liveWeather: true,
};
