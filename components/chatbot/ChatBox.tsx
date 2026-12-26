/**
 * File: components/chatbot/ChatBox.tsx
 * Mục đích: khung trò chuyện với trợ lý AI (dùng ở nút chat nổi và trang Trợ lý AI).
 *
 * Luồng hoạt động:
 * 1. Mở ra thì tải lịch sử trò chuyện của chính người dùng (RLS chỉ cho đọc tin của mình).
 * 2. Gửi câu hỏi tới /api/chat, đọc câu trả lời dạng luồng và hiện chữ chạy dần.
 * 3. "Ẩn lịch sử" gọi DELETE /api/chat (server chỉ ẩn tin nhắn, không xoá hẳn).
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { createBrowserSupabaseClient } from "@/lib/supabase/browser-client";

type ChatLine = { role: "user" | "assistant"; content: string };

export function ChatBox({ isCompact = false }: { isCompact?: boolean }) {
  const [chatLines, setChatLines] = useState<ChatLine[]>([]);
  const [questionText, setQuestionText] = useState("");
  const [isWaitingForAnswer, setIsWaitingForAnswer] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const bottomOfListRef = useRef<HTMLDivElement>(null);

  // Tải lịch sử trò chuyện khi mở khung chat
  useEffect(() => {
    createBrowserSupabaseClient()
      .from("chat_messages")
      .select("role, content")
      .order("created_at", { ascending: false })
      .limit(isCompact ? 10 : 50)
      .then(({ data }) => setChatLines(((data ?? []) as ChatLine[]).reverse()));
  }, [isCompact]);

  // Có tin mới thì tự cuộn xuống cuối
  useEffect(() => bottomOfListRef.current?.scrollIntoView({ behavior: "instant", block: "nearest" }), [chatLines]);

  async function sendQuestion(event: React.FormEvent) {
    event.preventDefault();
    const question = questionText.trim();
    if (!question || isWaitingForAnswer) return;

    setQuestionText("");
    setErrorMessage(null);
    setIsWaitingForAnswer(true);
    // Thêm câu hỏi và một ô trả lời trống, ô này sẽ được điền dần
    setChatLines((lines) => [...lines, { role: "user", content: question }, { role: "assistant", content: "" }]);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: question }),
      });
      if (!response.ok || !response.body) {
        const errorBody = await response.json().catch(() => ({}));
        throw new Error(errorBody.message ?? "Trợ lý AI chưa trả lời được");
      }

      // Đọc từng mẩu chữ AI gửi về và nối vào ô trả lời cuối cùng
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const textPiece = decoder.decode(value, { stream: true });
        setChatLines((lines) => {
          const updatedLines = [...lines];
          const lastLine = updatedLines[updatedLines.length - 1];
          updatedLines[updatedLines.length - 1] = { role: "assistant", content: lastLine.content + textPiece };
          return updatedLines;
        });
      }
    } catch (error) {
      setErrorMessage((error as Error).message);
      setChatLines((lines) => lines.slice(0, -1)); // bỏ ô trả lời trống
    } finally {
      setIsWaitingForAnswer(false);
    }
  }

  async function clearHistory() {
    if (!confirm("Ẩn toàn bộ lịch sử trò chuyện của bạn?")) return;
    await fetch("/api/chat", { method: "DELETE" });
    setChatLines([]);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Danh sách tin nhắn */}
      <div className={`flex-1 space-y-3 overflow-y-auto p-4 ${isCompact ? "" : "min-h-52"}`}>
        {chatLines.length === 0 ? (
          <div className="rounded-lg bg-ictu/5 p-3 text-sm text-slate-600">
            Hỏi về cách tạo QR, gắn máy, lịch hôm nay, hạn nộp bài hoặc số buổi vắng.
          </div>
        ) : null}

        {chatLines.map((line, index) => {
          const isUser = line.role === "user";
          const isLastLine = index === chatLines.length - 1;
          return (
            <div key={index} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${isUser ? "bg-ictu text-white" : "bg-slate-100 text-slate-800"}`}>
                {line.content || (isWaitingForAnswer && isLastLine ? "Đang trả lời…" : "")}
              </div>
            </div>
          );
        })}
        <div ref={bottomOfListRef} />
      </div>

      {errorMessage ? <div className="mx-4 mb-2 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-700">{errorMessage}</div> : null}

      {/* Ô nhập câu hỏi */}
      <form onSubmit={sendQuestion} className="flex gap-2 border-t border-slate-200 p-3">
        <input aria-label="Câu hỏi" className="input" value={questionText} onChange={(event) => setQuestionText(event.target.value)} placeholder="Nhập câu hỏi…" maxLength={2000} />
        <button className="btn-primary" disabled={isWaitingForAnswer || !questionText.trim()}>
          Gửi
        </button>
      </form>

      <div className="flex items-center justify-between px-3 pb-2 text-xs text-slate-600">
        <span>Cần đối chiếu với dữ liệu gốc.</span>
        {!isCompact ? (
          <button disabled={isWaitingForAnswer} onClick={clearHistory} className="underline">
            Ẩn lịch sử
          </button>
        ) : null}
      </div>
    </div>
  );
}
