# 🐾 Ghét Nhau Ném Đá — Party Animals × Gunny Online

Game ném tọa độ nhiều người chơi (1v1 & 2v2 Online qua SSE, Đấu Máy AI, Chung Máy) với 10 thú cưng 3D xương mềm WebGL (Spine2D/Live2D), 9 vũ khí Gunny HD, âm thanh SFX CC0 + thoại cà khịa, tường gạch vỡ dần, bóng bay tiếp tế và 3 cấp thương tích bó bột.

---

## 🚀 Cách đẩy lên GitHub & Deploy Web Miễn Phí (Render.com)

### Bước 1: Tạo Repo mới trên GitHub
1. Vào [github.com/new](https://github.com/new)
2. Đặt tên repo: **`ghet-nhau-nem-da`**
3. Chọn **Private** (khuyên dùng) → bấm **Create repository** (không cần tích README/.gitignore vì thư mục này đã có sẵn).

### Bước 2: Push code từ máy bạn lên GitHub
Mở PowerShell tại thư mục `ghet-nhau-nem-da` và chạy (thay `<TEN_GITHUB>` bằng username GitHub của bạn):

```powershell
git remote add origin https://github.com/<TEN_GITHUB>/ghet-nhau-nem-da.git
git push -u origin main
```

### Bước 3: Bấm Deploy miễn phí trên Render.com
1. Vào [dashboard.render.com](https://dashboard.render.com) → đăng nhập bằng tài khoản GitHub.
2. Bấm **New +** → chọn **Web Service** → chọn repo `ghet-nhau-nem-da` (kể cả repo Private vẫn chọn được).
3. Render tự nhận **`Dockerfile`** (hoặc dùng **New + → Blueprint** để đọc `render.yaml`):
   - **Language / Runtime:** `Docker`
   - **Instance Type:** `Free`
   - **Health Check Path:** `/health`
4. Bấm **Deploy Web Service** → chờ ~3–5 phút biên dịch lần đầu.
5. Xong là có ngay link `https://ghet-nhau-nem-da.onrender.com` gửi bạn bè mở máy tính/điện thoại chơi chung 1v1 & 2v2!

> *Lưu ý gói Free của Render:* Sau 15 phút không có người truy cập server sẽ tạm ngủ; người đầu tiên mở lại link sẽ chờ ~30 giây để server thức dậy.

---

## 💻 Chạy thử ngay trên máy (Local / LAN)
Double-click file `start_local.bat` rồi mở trình duyệt tại `http://localhost:3001`.
