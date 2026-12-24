# My Life – một ngày ở Hà Nội

Trang web 3D phong cách hoạt hình mô phỏng một ngày của tôi, chạy theo giờ thật ở múi giờ UTC+7.
Mở trang lúc nào thì nhân vật đang làm đúng việc của giờ đó: ngủ, đi xe máy đi làm, gõ terminal ở
văn phòng, ăn phở và uống trà đá buổi trưa, về phòng code tiếp, cuối tuần ngồi cà phê.

**Xem trực tiếp: https://quangthieu.pages.dev/**

![Nhân vật đi xe máy, đang chờ đèn đỏ ở ngã tư](docs/screenshots/xe-may.jpg)

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/van-phong.jpg" alt="Nhân vật ngồi code trước hai màn hình ở văn phòng" /><br />Làm việc ở văn phòng</td>
    <td width="50%"><img src="docs/screenshots/neovim.jpg" alt="Cửa sổ neovim với khung Claude Code bên phải" /><br />Code bằng neovim, nhờ Claude Code phụ một tay</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/gym.jpg" alt="Nhân vật squat với tạ trong phòng gym" /><br />Sáng sớm ở phòng gym</td>
    <td width="50%"><img src="docs/screenshots/an-trua.jpg" alt="Nhân vật ăn phở với bạn ở quán vỉa hè" /><br />Phở bò và trà đá vỉa hè</td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/tet.jpg" alt="Phòng trọ có cành đào và bánh chưng, nhân vật ngồi code buổi tối" /><br />Buổi tối ở phòng trọ, dịp Tết</td>
    <td width="50%"><img src="docs/screenshots/noel.jpg" alt="Quán cà phê có cây thông, nhân vật đội mũ ông già Noel" /><br />Cà phê tối với bạn, đêm Noel</td>
  </tr>
</table>

## Chạy

```bash
pnpm install
pnpm dev        # mở địa chỉ Vite in ra (mặc định http://localhost:5173)
pnpm test       # test lịch trong ngày và đồ thị đường
pnpm build      # kiểm tra kiểu + build ra thư mục dist/
```

## Sửa cho giống mình

| Muốn đổi | Sửa ở |
|---|---|
| Tên, màu áo, màu xe, biển số, khu đặt phòng trọ / văn phòng / quán cà phê, đường đi làm | `src/config/me.ts` |
| Khung giờ từng hoạt động, ngày thường và cuối tuần | `src/config/schedule.ts` |
| Những thứ đổi theo ngày: bài tập, món ăn, cơm hộp hay ăn ngoài, buổi tối, tăng ca | `src/config/routine.ts` |
| Lệnh gõ trong terminal và các sự cố | `src/terminal/scripts.ts` |
| Câu thoại, dáng và chỗ đứng theo từng hoạt động | `src/director/script.ts` |

Các khu có thể chọn (khoá `home`, `office`, `cafe` trong `me.ts`): `cau_giay`, `ba_dinh`, `dong_da`,
`thanh_xuan`, `ha_dong`, `tay_ho`, `hoan_kiem`, `hai_ba_trung`, `hoang_mai`, `long_bien`.
Danh sách đầy đủ nằm ở `PLACES` trong `src/world/roadGraph.ts`.

## Du hành thời gian

Thêm tham số vào địa chỉ trang:

| Tham số | Ý nghĩa |
|---|---|
| `?t=2026-12-25T09:15` | Nhảy tới thời điểm đó (giờ Hà Nội). Cũng nhận `?t=09:15` cho hôm nay. |
| `&speed=60` | Tua nhanh (tối đa 3600 lần). |
| `&weekend=cafe` hoặc `home` | Ép cuối tuần đi cà phê hoặc ở nhà. |
| `&rain=1` | Ép trời mưa (`0` là tạnh). |
| `&season=noel`, `tet`, `none` | Ép bật hoặc tắt trang trí theo mùa. |
| `&nvim=ts` | Mở ngay một buổi code trong neovim: `ts`, `tsx`, `py`, `go`, `codex`, `exporter`, `yaml`, `md`. |

Trên giao diện: bấm vào thanh thời gian để nhảy giờ, nút tốc độ để tua, "Bây giờ" để về giờ thật,
"Toàn cảnh" để xem bản đồ, "Terminal" để phóng to màn hình (có nút gây sự cố cho vui).
Kéo chuột để xoay camera, cuộn để phóng to thu nhỏ. Trên điện thoại: kéo một ngón để xoay, chụm hai
ngón để phóng to thu nhỏ, nút ⚙️ mở bảng tốc độ và lựa chọn ngày nghỉ.

Bấm nút 🔇 ở góc trên bên phải để bật âm thanh nền: tiếng xe cộ và còi ngoài phố, tiếng máy xe khi đi
đường, tiếng mưa, tiếng gõ phím, chuông báo khi có sự cố, tiếng rì rầm ở quán cà phê, tiếng dế ban
đêm. Toàn bộ được tổng hợp bằng Web Audio, không dùng tệp âm thanh; mặc định tắt và trang nhớ lựa
chọn cho lần sau.

## Ghi chú

- Thời tiết thật lấy từ Open-Meteo, chỉ gửi toạ độ chung của Hà Nội. Tắt bằng `liveWeather: false`
  trong `me.ts`; khi tắt hoặc mất mạng thì mưa nắng được mô phỏng theo ngày.
- Nhân vật, xe máy, nội thất và nhà phố dựng bằng code. Một số cây, đài phun nước, nhà nhỏ trong
  công viên và xe bán tải dùng model của Kenney, xem `public/models/CREDITS.md`.
- Trang trí theo mùa tự bật theo ngày mô phỏng: Noel (1–26/12) có cây thông, dây đèn, mũ ông già
  Noel; Tết Nguyên đán (7 ngày trước đến 7 ngày sau mùng 1, theo bảng 2025–2035 trong
  `src/core/season.ts`) có đào, quất, đèn lồng, cờ đỏ sao vàng và pháo hoa trên Hồ Gươm lúc giao thừa.

## Triển khai

Trang là web tĩnh hoàn toàn (không có backend, không cần biến môi trường): `pnpm build` tạo ra thư
mục `dist/`, đặt ở đâu cũng chạy được.

### Cloudflare Pages

```bash
pnpm build
pnpm dlx wrangler pages deploy dist --project-name quangthieu
```

### Docker

Image dùng nginx không đặc quyền: chạy bằng uid 101, lắng nghe cổng 8080, hệ thống file gốc chỉ
đọc, chỉ cần ghi vào `/tmp`. Kiểm tra sức khoẻ ở `/healthz`.

```bash
docker build -t life-in-hanoi:local .
docker run --rm -p 8080:8080 --read-only --tmpfs /tmp life-in-hanoi:local   # http://localhost:8080
docker compose up --build -d                                          # hoặc dùng compose
HOST_PORT=9000 docker compose up --build -d                           # đổi cổng trên máy
```

Máy Apple Silicon build ra image `arm64`. Cụm chạy `amd64` thì thêm `--platform linux/amd64`.

### Kubernetes

Manifest nằm trong `deploy/k8s/` (Deployment, Service, Ingress, `kustomization.yaml`). Trước khi áp
dụng cần thay các giá trị giữ chỗ:

| Giá trị giữ chỗ | Ở file | Thay bằng |
|---|---|---|
| `REGISTRY/life-in-hanoi` (dòng `newName`) và `TAG` (dòng `newTag`) | `deploy/k8s/kustomization.yaml` | Tên image trên registry của bạn và một tag cố định |
| `life-in-hanoi.example.com` | `deploy/k8s/ingress.yaml` | Tên miền thật |
| `INGRESS_CLASS` | `deploy/k8s/ingress.yaml` | IngressClass của cụm |
| Khối `tls:` và annotation cert-manager (đang để trong chú thích) | `deploy/k8s/ingress.yaml` | Bỏ chú thích nếu dùng HTTPS |

```bash
docker build -t REGISTRY/life-in-hanoi:TAG . && docker push REGISTRY/life-in-hanoi:TAG
kubectl kustomize deploy/k8s     # xem trước, chỉ chạy trên máy
kubectl apply -k deploy/k8s
```

Cấu hình nginx ở `deploy/nginx/`. Chính sách CSP trong `security-headers.conf` chỉ cho phép gọi tới
`https://api.open-meteo.com`; nếu sau này trang tải tài nguyên từ tên miền khác thì phải bổ sung.
CI (`.github/workflows/ci.yml`) chạy test, build và build thử image mỗi lần push, chưa có bước đẩy
image lên registry.

## Giấy phép

Mã nguồn theo giấy phép [MIT](LICENSE). Model 3D và font đi kèm giữ giấy phép riêng của tác giả gốc, xem
[public/models/CREDITS.md](public/models/CREDITS.md) và
[src/terminal/nvim/CREDITS.md](src/terminal/nvim/CREDITS.md).
