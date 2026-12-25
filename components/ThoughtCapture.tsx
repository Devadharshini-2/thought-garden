"use client";

import React from "react";
import { GardenCategory } from "../types/garden";

function FolderVineIcon() {
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
      <path d="M5 12 C5 9.5 7 8 9.5 8 L16 8 L19 11 L32.5 11 C34.5 11 36 12.5 36 14.5 L36 30 C36 32 34.5 33.5 32.5 33.5 L8.5 33.5 C6.5 33.5 5 32 5 30 Z" fill="#9A3829" stroke="#000" strokeWidth="2.2" strokeLinejoin="round" />
      <rect x="5" y="13.5" width="31" height="20" rx="4" fill="#C86D51" stroke="#000" strokeWidth="2.2" />
      <path d="M21 9 C27 11, 24 18, 28 21 C33 25, 31 32, 25 35" fill="none" stroke="#4E6E49" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M4 21 C9 20, 11 25, 15 24" fill="none" stroke="#4E6E49" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="25.5" cy="14" r="2" fill="#5E8358" />
      <circle cx="29.5" cy="24" r="2" fill="#5E8358" />
      <circle cx="10" cy="22.5" r="2" fill="#5E8358" />
      <g transform="translate(10, 12)">
        <circle cx="0" cy="0" r="3.2" fill="#FFFDF7" stroke="#000" strokeWidth="1" />
        <circle cx="0" cy="0" r="1.3" fill="#F6C344" />
      </g>
      <g transform="translate(32, 21)">
        <circle cx="0" cy="0" r="3.2" fill="#FFFDF7" stroke="#000" strokeWidth="1" />
        <circle cx="0" cy="0" r="1.3" fill="#F6C344" />
      </g>
      <g transform="translate(17, 29)">
        <circle cx="0" cy="0" r="3" fill="#FFFDF7" stroke="#000" strokeWidth="1" />
        <circle cx="0" cy="0" r="1.2" fill="#F6C344" />
      </g>
    </svg>
  );
}

function LotusMicIcon() {
  return (
    <svg viewBox="0 0 40 40" className="w-8 h-8 overflow-visible">
      <ellipse cx="12" cy="30" rx="6" ry="3" transform="rotate(-15 12 30)" fill="#76A85E" stroke="#000" strokeWidth="1.8" />
      <ellipse cx="28" cy="30" rx="6" ry="3" transform="rotate(15 28 30)" fill="#76A85E" stroke="#000" strokeWidth="1.8" />
      <path d="M20 29 C11 29, 5 24, 6 19 C11 19, 16 23, 20 29 Z" fill="#F2799B" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M20 29 C29 29, 35 24, 34 19 C29 19, 24 23, 20 29 Z" fill="#F2799B" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M20 29 C12 27, 9 19, 12 13 C16 15, 19 21, 20 29 Z" fill="#F89CB6" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M20 29 C28 27, 31 19, 28 13 C24 15, 21 21, 20 29 Z" fill="#F89CB6" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <rect x="15.5" y="7" width="9" height="15" rx="4.5" fill="#C98E55" stroke="#000" strokeWidth="1.9" />
      <line x1="16.5" y1="12" x2="23.5" y2="12" stroke="#5C3A21" strokeWidth="1.2" />
      <line x1="16.5" y1="15.5" x2="23.5" y2="15.5" stroke="#5C3A21" strokeWidth="1.2" />
      <path d="M20 31 C16 28, 16 22, 20 19 C24 22, 24 28, 20 31 Z" fill="#F484A4" stroke="#000" strokeWidth="1.8" strokeLinejoin="round" />
      <line x1="20" y1="31" x2="20" y2="36" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

interface ThoughtCaptureProps {
  thoughtText: string;
  onChangeThoughtText: (value: string) => void;
  manualCategory: string;
  onChangeManualCategory: (value: string) => void;
  allCategories: GardenCategory[];
  routingNotice: string | null;
  isSaving: boolean;
  isExtracting: boolean;
  isListening: boolean;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onSubmit: (e: React.FormEvent) => void;
  onImageUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onVoiceInput: () => void;
}

export function ThoughtCapture({
  thoughtText,
  onChangeThoughtText,
  manualCategory,
  onChangeManualCategory,
  allCategories,
  routingNotice,
  isSaving,
  isExtracting,
  isListening,
  fileInputRef,
  onSubmit,
  onImageUpload,
  onVoiceInput,
}: ThoughtCaptureProps) {
  return (
    <form
      onSubmit={onSubmit}
      className="px-4 sm:px-8 pb-4 pt-2 border-t-2 border-black/10 bg-[#FAF6EC] flex flex-col items-center gap-2 shrink-0"
    >
      <div className="w-full max-w-xl flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[11px] font-bold text-[#5C534E]">category:</span>
          <select
            value={manualCategory}
            onChange={(e) => onChangeManualCategory(e.target.value)}
            className="bg-white border border-black rounded-full px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#1F1A17] focus:outline-none cursor-pointer"
          >
            <option value="auto">auto</option>
            {allCategories.map((c) => (
              <option key={c.name} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        {routingNotice && (
          <span className="font-mono text-[11px] font-bold text-[#1F1A17] bg-[#F6C344] border border-black rounded-full px-2.5 py-0.5">
            {routingNotice}
          </span>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={onImageUpload}
        className="hidden"
      />

      <div className="w-full max-w-xl bg-white border-2 border-black rounded-full px-3 py-2 shadow-[3px_3px_0px_#000] flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={isExtracting || isSaving}
          title="Upload image & extract text"
          className="w-11 h-11 rounded-full border-2 border-black bg-[#EFE6D8] hover:bg-[#E5D7C3] flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer disabled:opacity-50"
        >
          <FolderVineIcon />
        </button>

        <input
          type="text"
          value={thoughtText}
          onChange={(e) => onChangeThoughtText(e.target.value)}
          disabled={isSaving}
          placeholder={
            isSaving
              ? "routing & connecting roots..."
              : isListening
              ? "listening to your voice..."
              : "plant a thought & press Enter..."
          }
          className="min-w-0 flex-1 bg-transparent text-sm sm:text-base text-[#1F1A17] placeholder-[#625852] focus:outline-none px-1"
        />

        <button
          type="button"
          onClick={onVoiceInput}
          disabled={isSaving}
          title="Speak a thought"
          className={`w-11 h-11 rounded-full border-2 border-black flex items-center justify-center shrink-0 transition-transform active:scale-95 cursor-pointer ${
            isListening ? "bg-[#FFB6C1] animate-pulse" : "bg-[#FFF7F9] hover:bg-[#FFE8EF]"
          }`}
        >
          <LotusMicIcon />
        </button>
      </div>
    </form>
  );
}