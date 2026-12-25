/**
 * File: components/chatbot/ChatWidget.tsx
 * Mục đích: nút tròn chat nổi ở góc phải dưới mọi trang. Bấm vào thì mở khung trợ lý AI nhỏ.
 */
"use client";

import Link from "next/link";
import { useState } from "react";
import { ChatBox } from "@/components/chatbot/ChatBox";

export function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="fixed bottom-4 right-4 z-40">
      {isOpen ? (
        <div className="mb-3 flex h-[480px] w-[min(92vw,380px)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between bg-ictu-dark px-4 py-3 text-white">
            <div>
              <div className="text-sm font-semibold">Trợ lý AI</div>
              <div className="text-[11px] text-white/70">Hỏi về lịch học, chuyên cần, học phí</div>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <Link href="/tro-ly-ai" className="underline">
                Mở rộng
              </Link>
              <button onClick={() => setIsOpen(false)} aria-label="Đóng">
                ✕
              </button>
            </div>
          </div>
          <ChatBox isCompact />
        </div>
      ) : null}

      <button
        onClick={() => setIsOpen(!isOpen)}
        className="ml-auto flex h-14 w-14 items-center justify-center rounded-full bg-ictu text-white shadow-lg hover:bg-ictu-dark"
        aria-label="Mở trợ lý AI"
      >
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
      </button>
    </div>
  );
}
