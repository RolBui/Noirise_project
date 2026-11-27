import React, { useState } from "react";
import {
  Printer,
  Store,
  Sliders,
  CheckCircle2,
  RefreshCw,
  Info,
  ShieldCheck,
  Save,
} from "lucide-react";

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
  onSyncData: () => Promise<void>;
}

export const PosSettings: React.FC<PosSettingsProps> = ({
  config,
  terminalId,
  onSaveConfig,
  onTestPrint,
  onSyncData,
}) => {
  const [form, setForm] = useState<TerminalConfig>(config);
  const [syncing, setSyncing] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveConfig(form);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncData();
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="pos-settings-container">
      <div className="pos-settings-header">
        <div>
          <h1 className="pos-catalog-title">Cài đặt thiết bị & Máy in</h1>
          <p style={{ margin: "4px 0 0 0", color: "#888c94", fontSize: "13.5px" }}>
            Cấu hình khổ giấy in hóa đơn, kết nối két tiền và thông tin cửa hàng tại máy quầy.
          </p>
        </div>

        <button
          type="button"
          className="pos-btn-sync"
          onClick={handleSync}
          disabled={syncing}
        >
          <RefreshCw size={15} className={syncing ? "spin" : ""} />
          <span>{syncing ? "Đang đồng bộ..." : "Đồng bộ dữ liệu"}</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="pos-settings-form">
        {/* Section 1: Printer Config */}
        <div className="pos-settings-card">
          <div className="card-title">
            <Printer size={18} color="#f05256" />
            <span>Cấu hình máy in hóa đơn (Receipt Printer)</span>
          </div>

          <div className="pos-settings-grid">
            <div className="setting-field">
              <label>Khổ giấy in hóa đơn:</label>
              <div className="pos-radio-group">
                <label className={`pos-radio-box ${form.printerPaperSize === "80mm" ? "checked" : ""}`}>
                  <input
                    type="radio"
                    name="paperSize"
                    value="80mm"
                    checked={form.printerPaperSize === "80mm"}
                    onChange={() => setForm({ ...form, printerPaperSize: "80mm" })}
                  />
                  <div>
                    <strong>Khổ 80mm (K80)</strong>
                    <small>Khổ tiêu chuẩn nhà hàng, sắc nét, rõ thông tin</small>
                  </div>
                </label>

                <label className={`pos-radio-box ${form.printerPaperSize === "58mm" ? "checked" : ""}`}>
                  <input
                    type="radio"
                    name="paperSize"
                    value="58mm"
                    checked={form.printerPaperSize === "58mm"}
                    onChange={() => setForm({ ...form, printerPaperSize: "58mm" })}
                  />
                  <div>
                    <strong>Khổ 58mm (K58)</strong>
                    <small>Dành cho máy in nhiệt mini cầm tay</small>
                  </div>
                </label>
              </div>
            </div>

            <div className="setting-toggles">
              <label className="pos-checkbox-line">
                <input
                  type="checkbox"
                  checked={form.autoPrintOnPayment}
                  onChange={(e) => setForm({ ...form, autoPrintOnPayment: e.target.checked })}
                />
                <span>Tự động mở bản in hóa đơn khi bấm Thanh toán</span>
              </label>

              <label className="pos-checkbox-line">
                <input
                  type="checkbox"
                  checked={form.autoOpenCashDrawer}
                  onChange={(e) => setForm({ ...form, autoOpenCashDrawer: e.target.checked })}
                />
                <span>Bật két tiền (Cash drawer) tự động khi hoàn tất đơn</span>
              </label>

              <label className="pos-checkbox-line">
                <input
                  type="checkbox"
                  checked={form.printKitchenTicketOnSend}
                  onChange={(e) => setForm({ ...form, printKitchenTicketOnSend: e.target.checked })}
                />
                <span>Tự động in phiếu order khi bấm gửi xuống bếp (KDS)</span>
              </label>
            </div>

            <div style={{ marginTop: "12px" }}>
              <button
                type="button"
                className="pos-btn-test-print"
                onClick={onTestPrint}
              >
                <Printer size={15} />
                <span>In thử hóa đơn mẫu</span>
              </button>
            </div>
          </div>
        </div>

        {/* Section 2: Store Info printed on receipt */}
        <div className="pos-settings-card">
          <div className="card-title">
            <Store size={18} color="#f05256" />
            <span>Thông tin in trên đầu & chân hóa đơn</span>
          </div>

          <div className="pos-settings-grid-fields">
            <div className="input-group">
              <label>Tên nhà hàng / Chi nhánh:</label>
              <input
                type="text"
                value={form.restaurantName}
                onChange={(e) => setForm({ ...form, restaurantName: e.target.value })}
                required
              />
            </div>

            <div className="input-group">
              <label>Số điện thoại hotline:</label>
              <input
                type="text"
                value={form.restaurantPhone}
                onChange={(e) => setForm({ ...form, restaurantPhone: e.target.value })}
                required
              />
            </div>

            <div className="input-group full">
              <label>Địa chỉ hiển thị trên bill:</label>
              <input
                type="text"
                value={form.restaurantAddress}
                onChange={(e) => setForm({ ...form, restaurantAddress: e.target.value })}
                required
              />
            </div>

            <div className="input-group full">
              <label>Lời cảm ơn chân hóa đơn:</label>
              <input
                type="text"
                value={form.receiptFooterNote}
                onChange={(e) => setForm({ ...form, receiptFooterNote: e.target.value })}
              />
            </div>
          </div>
        </div>

        {/* Section 3: Terminal Info */}
        <div className="pos-settings-card terminal-info">
          <div className="card-title">
            <ShieldCheck size={18} color="#10b981" />
            <span>Thông tin trạm bán hàng (POS Terminal)</span>
          </div>

          <div className="pos-terminal-meta">
            <div>
              <span className="lbl">Mã trạm máy:</span>
              <strong>{terminalId}</strong>
            </div>
            <div>
              <span className="lbl">Hệ thống:</span>
              <strong>Noirise Cloud POS v1.2.0</strong>
            </div>
            <div>
              <span className="lbl">Trạng thái:</span>
              <span className="pos-online-tag">● Trực tuyến (Sẵn sàng bán hàng)</span>
            </div>
          </div>
        </div>

        {/* Form Submit bar */}
        <div className="pos-settings-submit-bar">
          {savedSuccess && (
            <div className="saved-indicator">
              <CheckCircle2 size={16} />
              <span>Đã lưu cấu hình thiết bị thành công!</span>
            </div>
          )}
          <button type="submit" className="pos-btn-save-settings">
            <Save size={16} />
            <span>Lưu thiết lập</span>
          </button>
        </div>
      </form>
    </div>
  );
};

