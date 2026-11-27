import { useState } from "react";
import {
  AlertTriangle,
  Bell,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Send,
  UserRound,
} from "lucide-react";

const initialChecklist = [
  { id: "C01", label: "Kiểm tra đồng phục và vệ sinh cá nhân", done: true },
  { id: "C02", label: "Set up khu vực phục vụ trước 17:00", done: true },
  { id: "C03", label: "Xác nhận món hết hàng với bếp", done: false },
  { id: "C04", label: "Kiểm tra máy POS và giấy in bill", done: false },
];

const tasks = [
  { title: "Hỗ trợ Bàn 12", detail: "Khách cần thêm sốt tiêu xanh", time: "18:20" },
  { title: "Nhận món từ expo", detail: "Cá hồi sốt chanh dây đã sẵn sàng", time: "18:27" },
  { title: "Báo hết rau romaine", detail: "Kho yêu cầu xác nhận tại line salad", time: "18:31" },
];

export default function App() {
  const [checklist, setChecklist] = useState(initialChecklist);
  const doneCount = checklist.filter((item) => item.done).length;

  const toggleChecklist = (id: string) => {
    setChecklist((current) =>
      current.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item,
      ),
    );
  };

  return (
    <main className="phone-shell">
      <section className="phone-frame">
        <header className="topbar">
        <div className="brand">
          <span className="brand-logo-crop">
            <img
              className="brand-logo"
              src="/image/logo_ngang2.png"
              alt="Logo nhà hàng"
            />
          </span>
          <small className="brand-shift">Ca tối · Quận 1</small>
        </div>
          <button aria-label="Thông báo" type="button">
            <Bell size={20} />
          </button>
        </header>

        <section className="profile-card">
          <div className="avatar">
            <UserRound size={28} />
          </div>
          <div>
            <span>Xin chào</span>
            <h1>Mai Trần</h1>
            <p>Phục vụ · Khu A · 17:00-23:00</p>
          </div>
        </section>

        <section className="quick-grid">
          <article>
            <CalendarDays size={20} />
            <strong>6h</strong>
            <span>Ca hôm nay</span>
          </article>
          <article>
            <ClipboardCheck size={20} />
            <strong>
              {doneCount}/{checklist.length}
            </strong>
            <span>Checklist</span>
          </article>
          <article>
            <Clock3 size={20} />
            <strong>3</strong>
            <span>Task mở</span>
          </article>
        </section>

        <section className="panel">
          <div className="panel-title">
            <h2>Checklist ca làm</h2>
            <span>{Math.round((doneCount / checklist.length) * 100)}%</span>
          </div>
          <div className="checklist">
            {checklist.map((item) => (
              <button
                key={item.id}
                className={item.done ? "done" : ""}
                onClick={() => toggleChecklist(item.id)}
                type="button"
              >
                <CheckCircle2 size={20} />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel-title">
            <h2>Task hiện tại</h2>
            <span>Realtime</span>
          </div>
          <div className="task-list">
            {tasks.map((task) => (
              <article key={task.title}>
                <div>
                  <strong>{task.title}</strong>
                  <p>{task.detail}</p>
                </div>
                <time>{task.time}</time>
              </article>
            ))}
          </div>
        </section>

        <section className="report-panel">
          <div>
            <AlertTriangle size={20} />
            <span>Báo sự cố / hao hụt nhanh</span>
          </div>
          <button type="button">
            <Send size={18} />
            Gửi báo cáo
          </button>
        </section>
      </section>
    </main>
  );
}
