# Noirise frontend plan

## Architecture

- Một Next.js App Router + TypeScript duy nhất.
- Route nghiệp vụ nằm dưới `app/`; code domain nằm dưới `src/modules/`.
- `/admin` dùng ManagementShell; `/pos` và `/kitchen` dùng OperationalShell; `/staff` dùng MobileShell.
- Dùng `@kitchenflow/ui` làm nguồn primitive và token chung theo quy ước repository.
- Browser-only behavior chỉ chạy trong client boundary của từng module.

## Domain boundaries

- Admin quản lý master data, staff, cài đặt và báo cáo.
- POS xử lý order và bàn.
- Kitchen xử lý ticket và in phiếu.
- Inventory xử lý chứng từ, tồn kho, kiểm kê và ledger.
- Staff xử lý thao tác di động ngắn.

## API contract

- Browser gọi `/api/v1`; Next proxy tới backend qua biến server-only `API_INTERNAL_URL`.
- Không đặt URL backend hoặc port production trong component.
- Backend tự xác định branch từ bearer session; client không được chọn branch tùy ý cho request nghiệp vụ.
