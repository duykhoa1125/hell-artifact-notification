# Hell Event Notifier – GitHub Actions miễn phí (public repo)

Python + OpenCV + GitHub Actions, tự động theo dõi bài `#Hell` mới nhất từ trang công khai https://t.me/s/LMEvents, nhận diện **7 loại nhiệm vụ** và **26 loại phần thưởng** (kèm text hashtag) trực tiếp từ ảnh sự kiện, và cho phép cấu hình bộ lọc ngay trong Telegram bằng lệnh `/` (lưu bền vững qua Private GitHub Gist). Không cần VPS hay đăng nhập tài khoản Telegram cá nhân.

## Tính năng chính

- **Nhận diện 7 loại nhiệm vụ** (`templates/tasks/`): `research` (Nghiên cứu), `merging` (Ghép Khế Ước), `training` (Luyện lính), `labyrinth` (Mê cung), `tycoon` (Trùm Vương Quốc), `artifact` (Cổ vật), `hunt` (Săn quái).
- **Nhận diện 26 loại phần thưởng** (`templates/rewards/`):
  - **13 phần thưởng ưu tiên**: `watcher`, `chaos_dragon`, `brilliant_orb`, `chaos_core`, `bright_orb`, `talent_orb`, `artifact_coin`, `artifact_book`, `artifact_brush`, `lucky_token`, `holy_star`, `exp_elixir`, `jewel_chest`.
  - **13 rương quái vật liệu**: `gargantua_chest`, `gryphon_chest`, `jade_wyrm_chest`, `frostwing_chest`, `saberfang_chest` và các mã `chest_r02`..`chest_r21`.
  - Kết hợp đối chiếu hashtag gốc (`#Watcher`, `#ChaosDragon`, `#BrilliantOrb`, `#ChaosCore`).
- **Bộ lọc đa rule linh hoạt** trực tiếp qua lệnh `/` trên Telegram: hỗ trợ kết hợp `AND` (`+`), nhánh `OR` (`|`), và loại trừ (`-`).
- **Chống trùng bền vững**: lưu lịch sử ID bài đã gửi trong Private Gist (kết hợp GitHub Actions cache làm lớp dự phòng).

---

## Cài đặt

### 1. Thiết lập cơ bản (bắt buộc)

1. Tạo GitHub repository **Public** và upload mã nguồn (giữ nguyên `.github/workflows/hell.yml`, `catalog.json` và thư mục `templates/`).
2. Tạo bot riêng với https://t.me/BotFather (`/newbot`), lưu token. Nhắn `/start` cho bot.
3. Lấy `chat_id` bằng cách mở `https://api.telegram.org/bot<TOKEN>/getUpdates` trên máy cá nhân, đọc `message.chat.id`. **KHÔNG** chia sẻ URL có token.
4. Vào **GitHub Repo → Settings → Secrets and variables → Actions → New repository secret**, thêm:
   - `TELEGRAM_BOT_TOKEN`
   - `TELEGRAM_CHAT_ID`

*(Chỉ với 2 secret trên, bot đã chạy ngay với rule mặc định `artifact` như bản cũ.)*

### 2. Bật lệnh `/` quản lý bộ lọc trên Telegram (khuyên dùng)

Để cấu hình bộ lọc trực tiếp bằng lệnh `/` trên Telegram mà vẫn giữ repo public sạch sẽ và riêng tư:

1. Truy cập https://gist.github.com/ → tạo một **Secret Gist** mới:
   - Filename: `hell_bot_state.json`
   - Nội dung ban đầu: `{}`
   - Sau khi bấm **Create secret gist**, copy chuỗi ID trên URL (dạng `https://gist.github.com/<user>/<GIST_ID>`).
2. Vào **GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens** (hoặc Classic token chỉ tick duy nhất quyền `gist`):
   - Tạo token **chỉ cấp quyền `Gists: Read and write`** (không cần cấp bất kỳ quyền repo nào).
3. Thêm 2 secrets vào **Repository Secrets**:
   - `GIST_TOKEN`: token vừa tạo
   - `GIST_ID`: ID của Secret Gist
4. Vào tab **Actions → Hell Event Notification → Run workflow** để chạy thử. Mặc định GitHub tự chạy ở phút `03, 18, 33, 48` UTC (~15 phút/lần).

---

## Danh sách lệnh `/` trên Telegram

| Lệnh | Tác dụng |
| --- | --- |
| `/help` | Xem hướng dẫn nhanh và ví dụ cú pháp |
| `/catalog` | Xem mã 7 nhiệm vụ và 13 phần thưởng ưu tiên |
| `/catalog chests` | Xem mã 13 loại rương quái |
| `/filters` | Xem danh sách rule lọc đang cài và trạng thái bot |
| `/add <điều kiện>` | Thêm 1 rule lọc mới |
| `/del <số>` | Xóa rule theo số thứ tự |
| `/on <số>` / `/off <số>` | Bật / tắt tạm 1 rule |
| `/pause` / `/resume` | Tạm dừng / bật lại toàn bộ thông báo |
| `/reset` | Khôi phục rule mặc định (`artifact`) |
| `/status` | Xem thống kê trạng thái bot |
| `/test` | Thử đọc & phân tích ngay bài `#Hell` gần nhất trên kênh gốc |

### Ví dụ cú pháp `/add`

- **Đơn giản:** `/add artifact` hoặc `/add watcher` *(cũng hỗ trợ tên gọn tiếng Việt không dấu như `covat`, `nghiencuu`, `ghep`, `luyen`, `mecung`, `sanquai`, `rong`, `ngocvang`, `loi`)*
- **Kết hợp AND (`+`):** `/add research + watcher` *(chỉ báo khi vừa có Nghiên cứu vừa có Watcher)*
- **Kết hợp OR nhánh (`|`):** `/add research|merging + chaos_dragon` *(báo Chaos Dragon khi là Nghiên cứu hoặc Ghép Khế Ước)*
- **Loại trừ (`-`):** `/add watcher -labyrinth -hunt` *(báo Watcher nhưng bỏ qua Mê cung và Săn quái)*

> **Lưu ý:** Vì bot chạy không cần server (100% GitHub Actions), lệnh `/` bạn nhắn sẽ được bot đọc và phản hồi ở lượt cron tiếp theo (tối đa ~15 phút), hoặc ngay lập tức nếu bạn bấm **Run workflow** trên GitHub.

---

## Bảo mật và chống trùng

- Workflow chỉ cấp quyền `contents: read`; **không thể push/commit code** bằng `GITHUB_TOKEN`.
- Chỉ chấp nhận lệnh `/` từ đúng `TELEGRAM_CHAT_ID` của bạn; tin nhắn từ người lạ bị bỏ qua hoàn toàn.
- Không bao giờ ghi `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `GIST_TOKEN`, `GIST_ID`, nội dung chat cá nhân hay response body API ra Actions logs.
- Chỉ tải ảnh từ các tên miền CDN Telegram trong allowlist (`safe_photo_url`) và giới hạn tối đa 5 MB.
- Toàn bộ GitHub Actions của bên thứ ba đều được **ghim SHA 40 ký tự**.

---

## Kiểm thử trên máy cá nhân

```bash
python -m pip install -r requirements.txt

# Kiểm tra phân loại ảnh và thử khớp rule
python bot.py test-image --file tests/hell_sample_1.png --rule "artifact"
python bot.py test-image --file tests/hell_sample_hunt_watcher.jpg --hashtags "#Hell #Watcher" --rule "watcher -hunt"
python bot.py test-image --file tests/hell_sample_merging_training_chaoscore.jpg --hashtags "#Hell #ChaosCore" --rule "merging + chaos_core"

# Kiểm tra lệnh / offline (lưu tạm vào file local_state.json)
python bot.py test-cmd --cmd "/add research|merging + watcher -labyrinth" --state-file local_state.json
python bot.py test-cmd --cmd "/filters" --state-file local_state.json
```
