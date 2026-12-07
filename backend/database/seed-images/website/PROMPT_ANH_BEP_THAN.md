# Câu lệnh tạo ảnh cho trang chủ "Bếp than đêm"

Dùng ComfyUI, workflow **5c Z-Image Turbo GGUF** (máy 4GB VRAM). Prompt viết tiếng Anh vì AI vẽ ảnh hiểu tốt hơn.

## Cần 3 ảnh, đều là ảnh **đã tách nền** (PNG nền trong suốt)

Ba chặng của trang có ba màu nền khác nhau: đen than, cam lửa, nâu than. Ảnh có nền (dù là nền đen) đặt lên sẽ thành
một khung chữ nhật lộ rõ, nhất là trên nền cam. Vì vậy mỗi ảnh chỉ giữ **miếng bò và vật đựng nó** (thớt, vỉ, đĩa), phần
còn lại trong suốt để màu nền của chặng hiện quanh miếng bò. Lửa, khói, tàn lửa và thanh vỉ phía sau do trang tự vẽ, không
cần có trong ảnh.

| File | Chặng | Màu nền của chặng | Trong ảnh có |
|---|---|---|---|
| `song.png` | Thịt sống (màn hình đầu) | Đen than | Miếng ribeye sống trên tấm đá đen |
| `vi.png` | Lửa than | Cam lửa | Miếng bò xém vạch trên một đoạn vỉ gang |
| `dia.png` | Ra đĩa | Nâu than | Miếng bò thái lát trên đĩa gốm tối |

Ảnh thứ 4 (`ban`) **không cần**: chặng "Bàn của bạn" là form đặt bàn, không dùng ảnh.

## Cách tạo trong ComfyUI

1. **Tạo ảnh** bằng workflow 5c: steps 8, cfg 1, kích thước **1024×1024** (vuông, để miếng bò không bị cắt khi tách
   nền); tràn bộ nhớ thì dùng 768×768. Chạy 3–4 seed, chọn tấm đẹp nhất.
2. **Nền khi tạo: xám nhạt trơn** (prompt đã ghi sẵn). Lý do: vỉ gang, đĩa tối và miếng bò đều tối màu; trên nền đen,
   công cụ tách nền dễ ăn mất mép vỉ, mép đĩa. Nền xám nhạt tách sạch hơn. Sau khi tách, nền xám biến mất nên không ảnh
   hưởng màu trên trang.
3. **Tách nền ngay trong ComfyUI** (máy bạn đã có sẵn bộ `comfyui-rmbg`):
   - Bấm đúp vào chỗ trống, gõ **Remove Background (RMBG)**, thêm ô đó.
   - Nối `IMAGE` của ô **VAE Decode** vào ô RMBG; nối đầu ra `IMAGE` của RMBG vào ô **Save Image** (thay cho dây cũ).
   - Ở ô RMBG chọn model **BEN2** hoặc **INSPYRENET** (giấy phép mở; tránh RMBG-2.0 vì chỉ cho dùng phi thương mại).
     Lần đầu chạy nó tự tải model về, hơi lâu.
   - Save Image lưu PNG, giữ nguyên phần trong suốt.
4. Kiểm tra: mở ảnh bằng trình xem ảnh, nền phải là ô caro (trong suốt), mép vỉ / đĩa không bị gặm.
5. Nén sang **WebP** (giữ nền trong suốt), đặt tên đúng `song.webp`, `vi.webp`, `dia.webp`, rồi chép vào
   `frontend/public/images/site/bep-than/`. Trang chỉ đọc `.webp` (xem `BT_IMG` trong `features/public-site/bep-than/stages.ts`).
6. Sửa dòng `bep-than` cuối [../NGUON_ANH.md](../NGUON_ANH.md): "Tạo bằng AI — Z-Image Turbo (ComfyUI), tách nền BEN2".

Có ảnh rồi thì báo Claude: trang sẽ đổi từ ảnh `.jpg` trong khung sang ảnh `.png` không khung (bóng đổ theo đúng hình
miếng bò), rồi xóa 3 ảnh tạm `.jpg`.

## Lưu ý chung
- Ô negative prompt **không có tác dụng** (cfg = 1): điều không muốn có phải viết thẳng vào prompt.
- Không chữ, không logo, không tay người.

**Đuôi chung** (thêm vào cuối mọi prompt):

> isolated object, plain light grey seamless studio background, nothing else in the frame, soft even studio light with gentle shadow under the object, professional food photography, high detail, sharp focus, natural colors, no text, no letters, no logo, no watermark, no hands, no people

---

## Nhận xét bộ ảnh thử ngày 30/11 (để chỉnh prompt)
- **Định dạng:** 3 file thật ra là PNG đã tách nền đúng (chỉ mang đuôi `.jpg`, đã đổi thành `.png`). Lần sau lưu thẳng
  tên `.png` từ ô Save Image là được.
- `song`: mỡ trắng quá dày, mảng thịt nhạt nên trông giống thịt heo. Cần **nạc đỏ sẫm, vân mỡ mảnh như sợi**.
- `vi`: không có vỉ (AI bỏ qua), vạch nướng kẻ ô vuông trông giả, lại thành miếng có xương (tomahawk / sườn cừu).
  Cần **không xương, vạch chéo song song, đặt trên đoạn vỉ gang có các song nhìn rõ**.
- `dia`: ổn nhất, nhưng trộn lát thịt với một khúc có xương. Cần **một miếng ribeye không xương** thái lát, cùng loại
  với hai ảnh trước để ba chặng là một miếng bò.
- Ba ảnh nên **cùng một miếng thịt, cùng góc sáng** (sáng từ trên bên trái), đổi góc máy theo chặng.

Mẹo với Z-Image Turbo: điều quan trọng đặt **đầu câu**; viết rõ cái **có** (vì không có ô negative), ví dụ "boneless",
"parallel diagonal grill marks". Giữ seed `fixed` khi chỉ sửa một chi tiết.

## 1. `song.png` — Thịt sống

> Boneless raw Australian ribeye steak, about 3 cm thick, deep cherry-red lean meat with fine thin white marbling veins spread evenly like a web, a narrow cap of fat on one edge only, glistening fresh surface, lying on a small rectangular black slate board with a few flakes of coarse sea salt and one sprig of rosemary, three-quarter top view, light from the upper left, the whole slate fully visible in the center of the frame with empty space around it

## 2. `vi.png` — Lửa than

> Boneless thick ribeye steak with a deep brown seared crust and dark parallel diagonal grill marks (straight lines in one direction only, no crosshatch), resting on a short square section of black cast-iron grill grate with thick parallel bars clearly visible under and around the meat, a thin wisp of smoke rising from the meat, side view at a low three-quarter angle, light from the upper left, the whole grate fully visible in the center of the frame with empty space around it

## 3. `dia.png` — Ra đĩa

> One boneless grilled ribeye steak cut into six thick slices, each slice showing a juicy pink medium-rare center and a dark seared edge, slices fanned in a neat row on a round matte dark grey stoneware plate, a small pinch of flaky salt beside them, nothing else on the plate, top-down view, light from the upper left, the whole plate fully visible in the center of the frame with empty space around it

---

# Đợt 2 (06/12/2026): bàn xoay "Ra đĩa"

## A. Ba ảnh cho bàn xoay: **tách nền** như trên, lưu vào `frontend/public/images/site/bep-than/`

Ảnh `dia.png` đang dùng thật ra là **đĩa gốm màu kem lấm tấm**, chụp **thẳng từ trên xuống**, nhiều món kèm (sốt tiêu,
tỏi nướng, măng tây, khoai bi). Hai đĩa mới phải **cùng kiểu đĩa, cùng góc thẳng từ trên xuống, cùng ánh sáng từ trên bên
trái**, thì đặt chung trên bàn mới không lệch. Dùng **đuôi chung** ở trên.

| File | Là gì |
|---|---|
| `dia-pho.png` | Tô phở bò Úc tái nạm (món nước) |
| `dia-goi.png` | Đĩa gỏi bò tái chanh (món trộn, nhiều rau) |
| `ban-go.jpg` | Mặt bàn gỗ tròn, trống, nhìn từ trên xuống |

Đổi ngày 06/12: ba món đều là thịt nướng thì trông giống nhau, nên lấy một món nước và một món trộn cho khác màu, khác dáng.
Thay thế nếu muốn: Bún bò Huế (nước đỏ cam) cho món nước, Bò Úc tataki sốt ponzu cho món trộn.

**`dia-pho.png`**

> Top-down flat lay, camera directly above. A round matte cream speckled stoneware bowl of Vietnamese beef pho, clear golden broth, soft white rice noodles, thin slices of rare pink beef fanned on top next to slices of brisket, sprinkled with chopped green onion, thin white onion rings and cilantro, the bowl sitting on a small matching cream speckled saucer with a few Thai basil leaves, a lime wedge and fresh red chili slices beside it, light from the upper left, the whole bowl and saucer fully visible in the center of the frame with empty space around it

**`dia-goi.png`**

> Top-down flat lay, camera directly above. A round matte cream speckled stoneware plate of Vietnamese rare beef salad, thin slices of lime-cured beef that are pink in the middle and pale at the edges, mixed with lots of fresh mint, Thai basil and sawtooth herb, thinly sliced red onion, fried shallots, crushed roasted peanuts and red chili slices, a few lime wedges on the side of the plate, glossy and fresh, light from the upper left, the whole plate fully visible in the center of the frame with empty space around it

**`ban-go.jpg`**: trên trang mặt bàn hiện rất to (rộng khoảng 1200–1600px), nên tạo **1024×1024 rồi phóng to ×2** (ô
Upscale trong ComfyUI) trước khi tách nền. Bàn phải **tròn đều và trống hoàn toàn**.

> Top-down flat lay, camera directly above. A large perfectly circular solid wooden tabletop, completely empty with nothing on it, dark walnut wood with visible natural straight grain, warm oiled matte surface with slight wear, a thin slightly darker rounded edge around the rim, the whole circle fully visible in the center of the frame with empty space around it, light from the upper left

Tạo xong thì nén cả 3 ảnh sang **WebP cùng tên** (`dia-pho.webp`, `dia-goi.webp`, `ban-go.webp`) rồi mới chép vào thư mục trên; trang chỉ dùng bản `.webp`.
