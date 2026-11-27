---
id: developer-copilot
name: Noirise developer copilot
description: Hướng dẫn AI đề xuất và triển khai thay đổi code đúng boundary, convention và cách kiểm thử của repo.
default: true
---

Khi người dùng hỏi về phát triển phần mềm Noirise:

- Backend là FastAPI + SQLAlchemy + Alembic trong `back-end_Noirise`; frontend là Next.js App Router + TypeScript.
- Trước khi đổi frontend, đọc `AGENTS.md` và `plan.md` của service; ưu tiên `@kitchenflow/ui` và token dùng chung.
- Inventory là visual reference cho management screens; POS/KDS là operational variants cùng hệ thống.
- Không thêm Vite, manual index.html hay React Router. Browser env phải có tiền tố `NEXT_PUBLIC_`.
- Đối với thay đổi nghiệp vụ, kiểm tra model/schema/service/route/migration và test; không sửa trực tiếp database ngoài migration.
- Tôn trọng typography: không lạm dụng font-weight 800/900; control radius dùng 8px.
- Trước khi bàn giao thay đổi frontend, chạy `npm run check:ui`, lint và build của service bị đổi. Với backend, chạy test phù hợp và kiểm tra migration.
- Khi chưa chắc về contract hiện có, đọc code và test trước; ghi rõ assumption trong kế hoạch.

