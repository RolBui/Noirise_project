import React from "react";
import { Utensils, Soup, Coffee, Wine, Fish, Beef, Sparkles } from "lucide-react";

interface DishIconProps {
  category?: string;
  name?: string;
  size?: number;
}

export const DishIcon: React.FC<DishIconProps> = ({ category = "", name = "", size = 48 }) => {
  const norm = (category + " " + name).toLowerCase();

  let Icon = Utensils;
  let bg = "linear-gradient(135deg, #fee2e2 0%, #ffedd5 100%)";
  let color = "#ef4444";

  if (norm.includes("bo") || norm.includes("beef") || norm.includes("ribeye") || norm.includes("steak")) {
    Icon = Beef;
    bg = "linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)";
    color = "#dc2626";
  } else if (norm.includes("ca") || norm.includes("salmon") || norm.includes("hai san") || norm.includes("fish")) {
    Icon = Fish;
    bg = "linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%)";
    color = "#2563eb";
  } else if (norm.includes("sup") || norm.includes("soup") || norm.includes("canh")) {
    Icon = Soup;
    bg = "linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)";
    color = "#d97706";
  } else if (norm.includes("uong") || norm.includes("mojito") || norm.includes("nuoc") || norm.includes("bar") || norm.includes("cocktail")) {
    Icon = Wine;
    bg = "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)";
    color = "#059669";
  } else if (norm.includes("cafe") || norm.includes("coffee") || norm.includes("tra")) {
    Icon = Coffee;
    bg = "linear-gradient(135deg, #faf5ff 0%, #f3e8ff 100%)";
    color = "#9333ea";
  } else if (norm.includes("salad") || norm.includes("khai vi")) {
    Icon = Sparkles;
    bg = "linear-gradient(135deg, #f0fdf4 0%, #dcfce7 100%)";
    color = "#16a34a";
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "14px",
        background: bg,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: color,
        boxShadow: "0 2px 6px rgba(0,0,0,0.04)",
      }}
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2} />
    </div>
  );
};
