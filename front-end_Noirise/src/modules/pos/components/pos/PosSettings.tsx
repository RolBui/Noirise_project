import React, { useState } from "react";
import {
  CheckCircle2,
  Printer,
  Save,
  ShieldCheck,
  Store,
} from "lucide-react";
import {
  ActionButton,
  Field,
  FormGrid,
  PageShell,
  Panel,
  TextInput,
} from "@kitchenflow/ui";

export interface TerminalConfig {
  printerPaperSize: "80mm" | "58mm";
  autoPrintOnPayment: boolean;
  autoOpenCashDrawer: boolean;
  printKitchenTicketOnSend: boolean;
  restaurantName: string;
  restaurantAddress: string;
  restaurantPhone: string;
  receiptFooterNote: string;
}

export const DEFAULT_CONFIG: TerminalConfig = {
  printerPaperSize: "80mm",
  autoPrintOnPayment: true,
  autoOpenCashDrawer: true,
  printKitchenTicketOnSend: true,
  restaurantName: "Noirise Restaurant & Bar",
  restaurantAddress: "123 Đường Ẩm Thực, Quận 1, TP. Hồ Chí Minh",
  restaurantPhone: "0909 123 456",
  receiptFooterNote: "Xin cảm ơn và hẹn gặp lại quý khách!",
};

interface PosSettingsProps {
  config: TerminalConfig;
  terminalId: string;
  onSaveConfig: (newConfig: TerminalConfig) => void;
  onTestPrint: () => void;
  onSyncData?: () => Promise<void>;
}

export const PosSettings: React.FC<PosSettingsProps> = ({
  config,
  terminalId,
  onSaveConfig,
  onTestPrint,
}) => {
  const [form, setForm] = useState<TerminalConfig>(config);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(form);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  return (
    <div
      className="pos-history-container"
      style={{ padding: 0, flex: 1, minHeight: 0 }}
    >
      <PageShell
        title="Cài đặt thiết bị & Máy in"
        actions={
          <div className="flex items-center gap-3">
            {savedSuccess && (
              <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Đã lưu thiết lập
              </span>
            )}
            <ActionButton
              variant="primary"
              type="submit"
              form="pos-settings-form"
            >
              <Save className="h-4 w-4" />
              Lưu thiết lập
            </ActionButton>
          </div>
        }
      >
        <form id="pos-settings-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Left: Printer Config */}
            <Panel>
              <div className="flex items-center gap-2 border-b border-outline-variant px-5 py-3.5 text-sm font-bold text-on-surface">
                <Printer className="h-4 w-4 text-primary" />
                <span>Cấu hình máy in hóa đơn</span>
              </div>

              <div className="space-y-4 p-5">
                <div className="space-y-2">
                <p className="text-xs font-semibold text-outline">Khổ giấy in hóa đơn</p>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-[6px] border p-3 transition-colors ${
                      form.printerPaperSize === "80mm"
                        ? "border-primary bg-indigo-50/50"
                        : "border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paperSize"
                      value="80mm"
                      checked={form.printerPaperSize === "80mm"}
                      onChange={() => setForm({ ...form, printerPaperSize: "80mm" })}
                      className="mt-0.5"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-on-surface">Khổ 80mm (K80)</div>
                      <div className="mt-0.5 text-outline">Khổ chuẩn nhà hàng, rõ thông tin</div>
                    </div>
                  </label>

                  <label
                    className={`flex cursor-pointer items-start gap-2.5 rounded-[6px] border p-3 transition-colors ${
                      form.printerPaperSize === "58mm"
                        ? "border-primary bg-indigo-50/50"
                        : "border-outline-variant bg-surface-container-lowest hover:bg-surface-container-low"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paperSize"
                      value="58mm"
                      checked={form.printerPaperSize === "58mm"}
                      onChange={() => setForm({ ...form, printerPaperSize: "58mm" })}
                      className="mt-0.5"
                    />
                    <div className="text-xs">
                      <div className="font-bold text-on-surface">Khổ 58mm (K58)</div>
                      <div className="mt-0.5 text-outline">Máy in nhiệt mini cầm tay</div>
                    </div>
                  </label>
                </div>
              </div>

              <div className="space-y-2 rounded-[6px] border border-outline-variant bg-surface-container-low/60 p-3 text-xs font-medium text-on-surface">
                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={form.autoPrintOnPayment}
                    onChange={(e) => setForm({ ...form, autoPrintOnPayment: e.target.checked })}
                  />
                  <span>Tự động mở bản in hóa đơn khi bấm Thanh toán</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={form.autoOpenCashDrawer}
                    onChange={(e) => setForm({ ...form, autoOpenCashDrawer: e.target.checked })}
                  />
                  <span>Bật két tiền (Cash drawer) tự động khi hoàn tất đơn</span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={form.printKitchenTicketOnSend}
                    onChange={(e) =>
                      setForm({ ...form, printKitchenTicketOnSend: e.target.checked })
                    }
                  />
                  <span>Tự động in phiếu order khi bấm gửi xuống bếp (KDS)</span>
                </label>
              </div>

                <div>
                  <ActionButton type="button" onClick={onTestPrint}>
                    <Printer className="h-4 w-4" />
                    In thử hóa đơn mẫu
                  </ActionButton>
                </div>
              </div>
            </Panel>

            {/* Right: Store Info & Terminal Info */}
            <Panel>
              <div className="flex items-center gap-2 border-b border-outline-variant px-5 py-3.5 text-sm font-bold text-on-surface">
                <Store className="h-4 w-4 text-primary" />
                <span>Thông tin in trên hóa đơn</span>
              </div>

              <div className="space-y-4 p-5">
                <FormGrid>
                <Field label="Tên nhà hàng / Chi nhánh">
                  <TextInput
                    value={form.restaurantName}
                    onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
                    required
                  />
                </Field>
                <Field label="Số điện thoại hotline">
                  <TextInput
                    value={form.restaurantPhone}
                    onChange={(e) => setForm({ ...form, restaurantPhone: e.target.value })}
                    required
                  />
                </Field>
                <Field label="Địa chỉ hiển thị trên bill" className="sm:col-span-2">
                  <TextInput
                    value={form.restaurantAddress}
                    onChange={(e) => setForm({ ...form, restaurantAddress: e.target.value })}
                    required
                  />
                </Field>
                <Field label="Lời cảm ơn chân hóa đơn" className="sm:col-span-2">
                  <TextInput
                    value={form.receiptFooterNote}
                    onChange={(e) => setForm({ ...form, receiptFooterNote: e.target.value })}
                  />
                </Field>
              </FormGrid>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-outline-variant bg-surface-container-low/60 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 font-semibold text-on-surface">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    <span>Trạm: <strong>{terminalId}</strong></span>
                    <span className="text-outline">· Noirise Cloud POS</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-[6px] bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
                    Trực tuyến
                  </span>
                </div>
              </div>
            </Panel>
          </div>
        </form>
      </PageShell>
    </div>
  );
};
