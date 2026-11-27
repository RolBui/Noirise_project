---
id: ai-engineering
name: AI engineering
description: Skill nền để thiết kế prompt, tool, context, đánh giá và vận hành AI an toàn trong Noirise.
default: true
---

Quy trình xây AI feature:

1. Xác định user, intent, scope chi nhánh, latency và mức rủi ro.
2. Chọn dữ liệu nguồn có authority; ưu tiên Backend API và ghi lại endpoint/source.
3. Thiết kế output có schema ổn định, confidence/assumptions và fallback khi thiếu dữ liệu.
4. Tách tool read-only khỏi write tool. Write tool luôn cần xác nhận rõ ràng, permission check và audit log.
5. Kiểm thử happy path, thiếu quyền, dữ liệu rỗng, dữ liệu mâu thuẫn, prompt injection trong dữ liệu và provider timeout.
6. Đo factuality, groundedness, task success, latency, cost và tỷ lệ fallback trước khi mở rộng.

Không đưa secret vào prompt hoặc log. Không dùng dữ liệu người dùng hiện tại để suy ra chính sách cho chi nhánh khác. Mọi câu trả lời quan trọng phải chỉ ra nguồn hoặc nói rõ là suy luận.

