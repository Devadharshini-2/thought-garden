"use client";

import React from "react";

interface NavigationProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
}

const NAV_ITEMS = [
  { id: "home.", label: "home", icon: "🌻" },
  { id: "garden.", label: "garden", icon: "🌱" },
  { id: "images.", label: "images", icon: "🖼️" },
  { id: "favourites.", label: "favourites", icon: "⭐" },
  { id: "explore.", label: "explore", icon: "✨" },
];

export function Navigation({ activeTab, onSelectTab }: NavigationProps) {
  return (
    <nav className="grid grid-cols-5 w-full md:w-auto md:flex md:flex-col justify-center gap-1 md:gap-4 md:pt-4">
      {NAV_ITEMS.map((item) => {
        const isSelected = activeTab === item.id;
        return (
          <button
            key={item.id}
            onClick={() => onSelectTab(item.id)}
            className="group flex flex-col items-center gap-1 cursor-pointer focus:outline-none"
          >
            <div
              className={`w-10 h-10 sm:w-12 sm:h-12 rounded-2xl border-2 border-black flex items-center justify-center text-xl transition-transform group-hover:-translate-y-1 ${
                isSelected
                  ? "bg-[#F6C344] shadow-[3px_3px_0px_#000]"
                  : "bg-[#FFFDF7] shadow-[3px_3px_0px_#000] hover:bg-[#FFF5D6]"
              }`}
            >
              {item.icon}
            </div>
            <span className="font-mono text-[10px] sm:text-[11px] font-bold tracking-tight text-[#1F1A17] bg-white/85 px-1 sm:px-2.5 py-0.5 rounded-full border border-black/30">
              {item.label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}