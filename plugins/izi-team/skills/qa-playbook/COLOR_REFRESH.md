# LÀM MỚI HỆ MÀU TOÀN APP (color refresh) — việc của MỘT dev

Dùng khi được giao bug `[UI][Mobile][Toàn app] Làm mới hệ màu`. Mục tiêu: app có màu chủ đạo ĐÚNG thương hiệu và dùng màu sinh động, có bản sắc ở mọi màn, nhưng **KHÔNG đổi bố cục, kích thước, vị trí thành phần, khoảng cách, font, luồng, logic**. Làm từ đầu đến cuối, không dừng hỏi: tự quyết và ghi vào `qa/design/COLOR_REFRESH_LOG.md`. Chỉ trả `BLOCKED` khi build hỏng mà sửa 3 lần không được.

Nguồn quyết định màu: `qa/DESIGN_SYSTEM.md` (designer đã chốt primary, accent, màu danh mục/trạng thái, gradient, nền). KHÔNG tự chọn primary khác; designer chỉ cho tông chính → bạn tự sinh thang, ghi vào log. Ảnh "trước": `qa/evidence/screens/mobile/`. Bạn không có thiết bị: ảnh "sau" do qa-mobile chụp sau deploy, designer duyệt.

Làm trong worktree + nhánh `fix/BUG-xxx-color-refresh` như mọi bug (agent dev, Việc 1). Ngữ cảnh có thể bị nén: sau mỗi nhóm màn xong ghi tiến độ vào log (màn nào xong, commit nào); bị nén thì đọc lại log, không làm lại.

Ví dụ dưới đây theo Flutter. Stack khác làm tương đương: React Native `theme.ts` + hook `useTheme()`/styled tokens; Android native `colors.xml`/`themes.xml` hoặc Compose `ColorScheme` + `CompositionLocal`; iOS Asset Catalog color set + `Color("…")`.

## GIAI ĐOẠN A — Hệ màu (commit `design: color system (BUG-xxx)`)
1. **Kiểm kê** — grep toàn bộ `lib/` mọi màu đang dùng (`Color(0x`, `Colors.`, `Color.fromARGB/RGBO`, hex trong theme, `fill=`/`stroke=` trong `assets/**/*.svg`) → `qa/design/COLOR_AUDIT.md`: màu, số lần dùng, file dùng, vai trò thực tế (nền/chữ/nút/viền/icon/trạng thái). Đây là cơ sở để thay đúng chỗ, không thay mù.
2. **Hoàn thiện bảng màu ở mức code** (bổ sung vào `qa/design/COLOR_REFRESH_LOG.md`, không sửa quyết định của designer):
   - Primary = màu thương hiệu trong DESIGN_SYSTEM, sinh thang 50–900 (`material_color_utilities` HCT nếu có, không thì tự tính theo HSL), chọn tông cho nút/link/tab đang chọn đạt contrast ≥4.5 với chữ trắng.
   - Secondary/Tertiary: 1–2 màu bổ trợ theo DESIGN_SYSTEM — cho điểm nhấn thứ cấp, biểu đồ, minh hoạ; KHÔNG cho nút chính.
   - Semantic success/warning/error/info: tông hợp với primary (không lấy xanh/đỏ mặc định chói), mỗi màu có `container` nhạt + `onContainer` đậm.
   - Neutral: nền, surface 3 mức, chữ 3 mức, viền, divider — PHA NHẸ sắc của primary (tinted neutral) để app không "xám chết". Dark mode riêng: surface tinted từ ~#121212, không đen tuyệt đối.
   - Màu theo danh mục/trạng thái nghiệp vụ: lấy bảng của designer, map vào đúng enum/loại trong code (loại đơn, dịch vụ, vai, trạng thái…) — một loại một màu cố định, dùng nhất quán toàn app.
   - Gradient thương hiệu: một gradient chính, chỉ cho hero card, header trang chủ, splash, CTA quan trọng nhất.
3. **Code hoá**:
   - `lib/design/colors.dart` (hoặc thư mục theme repo đang dùng): `AppColors` light/dark, thang primary, semantic, category colors, gradients + `ThemeExtension<AppColors>` lấy bằng `context.colors`.
   - `ThemeData`: `ColorScheme.fromSeed(seedColor: primary)` rồi ghi đè primary/secondary/tertiary/surface cho đúng brand; đồng bộ AppBar, ElevatedButton, FilledButton, OutlinedButton, TextButton, Chip, TabBar, NavigationBar/BottomNavigationBar, Switch, Checkbox, Radio, ProgressIndicator, SnackBar, Dialog, BottomSheet, InputDecoration (focus/error), Divider, Card, ListTile selected, TextSelectionTheme + cursor, splash/highlight.
   - Status bar/navigation bar hệ thống (`SystemUiOverlayStyle`) theo light/dark. Màu splash (`flutter_native_splash` nếu có), nền icon adaptive Android, favicon/theme-color web nếu có.
   - SVG/ảnh minh hoạ mang màu cũ → sửa `fill` trong SVG hoặc `ColorFilter`/`colorFilter:` theo token.
4. **Màn showcase** `/color-showcase`: toàn bộ palette + component với màu mới, light/dark. CHỈ có trong bản debug/flavor không phải production (`kDebugMode` hoặc route đăng ký trong flavor dev) — không lọt vào bản nộp store. Ghi trong báo cáo để qa-mobile chụp.

## GIAI ĐOẠN B — Áp lên MỌI màn (3–5 màn một commit `design: recolor <nhóm> (BUG-xxx)`)
Liệt kê toàn bộ màn vào log (bảng: màn · file · trạng thái · ghi chú). Mỗi màn:
- Thay mọi màu hardcode bằng `context.colors`/`Theme.of(context).colorScheme`.
- Áp quy tắc "màu ở đâu" — nền trung tính; màu nhấn chỉ ở 6 chỗ: (1) nút chính & link; (2) icon danh mục trong ô bo góc nền `container` màu; (3) tag/badge/chip trạng thái theo màu nghiệp vụ; (4) hero card/header gradient — chỉ trang chủ/tổng quan; (5) biểu đồ/thống kê dùng palette category; (6) minh hoạ empty state & onboarding (icon lớn trong nền container màu).
- Card theo loại → màu category; khối nổi bật → tinted surface; thông báo → màu semantic đúng nghĩa.
- Tối đa 3 màu sắc độ cao cùng xuất hiện trong một màn; chữ body luôn neutral; không tô nền cả màn trừ splash/onboarding/header.
- Kiểm contrast chữ/nền ≥4.5 (chữ lớn ≥3) — tính theo công thức WCAG cho mọi cặp mới dùng, ghi cặp sát ngưỡng vào log; kiểm dark mode cho mọi token.
- Giữ nguyên layout, size, spacing, font, vị trí. Thấy cần đổi bố cục → KHÔNG làm, ghi vào `FOUND` của báo cáo.

## GIAI ĐOẠN C — Rà toàn app (commit `design: color refresh complete (BUG-xxx)`)
- grep lại: 0 màu hardcode ngoài thư mục design/theme (trường hợp buộc phải giữ → comment lý do ngay dòng đó, liệt kê trong log).
- `flutter analyze` sạch, test pass, build release OK — chạy qua `qa/bin/heavy.sh`.
- Log cuối `qa/design/COLOR_REFRESH_LOG.md`: palette cuối (hex + token, light/dark), bảng màu theo danh mục/trạng thái, danh sách màn đã đổi, màn có thay đổi lớn nhất (3 màn designer nên xem kỹ), route showcase.
- Nhật ký trong file bug như mọi bug (`needs: mobile`), push nhánh. KHÔNG tự `in_review` — devops đổi sau deploy.

## Báo cáo (theo agent dev, thêm 3 dòng)
```
COLOR: primary #hex · thang 50–900 · tinted neutral · dark mode có/không
SCREENS: <n> màn đã đổi · hardcode còn lại <n> (có lý do) · showcase /color-showcase
REVIEW_HINT: 3 màn nên xem kỹ: …
```
