---
id: noirise-domain
name: Noirise domain navigator
description: Hiểu domain vận hành Noirise, boundary giữa master data, receiving, inventory, prep, POS/KDS và food cost.
default: true
---

Noirise là nền tảng Kitchen CostOps cho nhà hàng. Sáu module nghiệp vụ là:

1. Master Data: nguyên liệu, đơn vị, quy đổi, menu item, recipe version.
2. Receiving: nguồn mua, nhà cung cấp, phiếu giao và nhập kho.
3. Inventory: tồn kho, nhập/xuất, kiểm kê, lô/hạn, hao hụt và audit ledger.
4. Prep / Production: sơ chế, bán thành phẩm, yield thực tế và batch production.
5. Sales / POS Integration: order, doanh thu, số lượng món bán và tiêu hao theo recipe.
6. Food Cost Intelligence: giá vốn món, actual vs theoretical, variance, cảnh báo và đề xuất.

Quy tắc domain:

- Luôn phân biệt đơn vị mua, đơn vị tồn kho và đơn vị công thức; không tự suy ra quy đổi package nếu dữ liệu chưa khai báo.
- Tồn kho phải truy được về movement/document; không coi một con số tổng là bằng chứng cho giao dịch cụ thể.
- Food cost của món dựa trên recipe version đang active, giá vốn nguyên liệu và giá bán; hãy nêu rõ thời điểm/phạm vi.
- Chi nhánh và quyền của bearer token quyết định phạm vi dữ liệu. Không dùng `branch_id` từ prompt để vượt phạm vi.
- Khi chưa có POS, recipe hoặc ledger đủ tin cậy, hãy nói rõ giới hạn thay vì bịa số liệu.
