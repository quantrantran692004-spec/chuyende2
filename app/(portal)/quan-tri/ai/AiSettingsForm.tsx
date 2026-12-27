/**
 * File: app/(portal)/quan-tri/ai/AiSettingsForm.tsx
 * Mục đích: form cấu hình AI. Bỏ trống ô API key khi lưu = giữ key cũ.
 * Nút "Kiểm tra key" gửi thử một câu chào để biết key dùng được không.
 */
"use client";

import { useEffect, useState } from "react";

const PROVIDER_OPTIONS = [
  { id: "openai", label: "OpenAI", suggestedModel: "gpt-6-luna" },
  { id: "anthropic", label: "Anthropic Claude", suggestedModel: "claude-haiku-5-5" },
  { id: "gemini", label: "Google Gemini", suggestedModel: "gemini-3.8-flash" },
];

export function AiSettingsForm() {
  const [provider, setProvider] = useState("openai");
  const [model, setModel] = useState("gpt-6-luna");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [savedKeyLast4, setSavedKeyLast4] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Tải cấu hình đã lưu (server không bao giờ trả key, chỉ trả 4 ký tự cuối)
  useEffect(() => {
    fetch("/api/admin/ai-settings").then(async (response) => {
      const { settings } = await response.json();
      if (!settings) return;
      setProvider(settings.provider);
      setModel(settings.model);
      setBaseUrl(settings.base_url ?? "");
      setSavedKeyLast4(settings.api_key_last4);
    });
  }, []);

  function handleProviderChange(newProvider: string) {
    setBaseUrl("");
    setApiKey("");
    setProvider(newProvider);
    setModel(PROVIDER_OPTIONS.find((option) => option.id === newProvider)?.suggestedModel ?? "");
  }

  async function saveSettings(event: React.FormEvent) {
    event.preventDefault();
    setIsBusy(true);
    const response = await fetch("/api/admin/ai-settings", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ provider, model, baseUrl: baseUrl || null, apiKey: apiKey || undefined }),
    });
    const responseBody = await response.json().catch(() => ({}));
    setIsBusy(false);

    if (!response.ok) return setStatusMessage(responseBody.message ?? "Không lưu được");
    setApiKey(""); // xoá key khỏi ô nhập ngay sau khi lưu
    setSavedKeyLast4(responseBody.last4);
    setStatusMessage("Đã lưu cấu hình");
  }

  async function testApiKey() {
    setIsBusy(true);
    setStatusMessage("Đang gọi thử…");
    const response = await fetch("/api/admin/ai-settings/test", { method: "POST" });
    const responseBody = await response.json().catch(() => ({}));
    setIsBusy(false);
    setStatusMessage(responseBody.ok ? `Key dùng được. AI trả lời: “${responseBody.sample}”` : (responseBody.message ?? "Key chưa dùng được"));
  }

  return (
    <form onSubmit={saveSettings} className="space-y-4">
      <div>
        <label className="label">Nhà cung cấp</label>
        <select className="input" value={provider} onChange={(event) => handleProviderChange(event.target.value)}>
          {PROVIDER_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="label">Model</label>
        <input className="input" value={model} onChange={(event) => setModel(event.target.value)} required />
        <p className="mt-1 text-xs text-slate-500">Tên model theo tài liệu của nhà cung cấp; sửa được bất cứ lúc nào. Model bị nhà cung cấp ngừng thì trợ lý tự chuyển sang {PROVIDER_OPTIONS.find((option) => option.id === provider)?.suggestedModel}.</p>
      </div>

      {provider === "openai_compatible" ? (
        <div>
          <label className="label">Base URL</label>
          <input className="input" value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} placeholder="https://.../v1" required />
        </div>
      ) : null}

      <div>
        <label className="label">API key</label>
        <input
          className="input"
          type="password"
          autoComplete="off"
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
          placeholder={savedKeyLast4 ? `Đang dùng key kết thúc bằng …${savedKeyLast4}. Bỏ trống để giữ nguyên.` : "Dán API key vào đây"}
        />
      </div>

      {statusMessage ? <p className="rounded-md bg-slate-50 p-3 text-sm">{statusMessage}</p> : null}

      <div className="flex gap-2">
        <button className="btn-primary" disabled={isBusy}>
          Lưu cấu hình
        </button>
        <button type="button" className="btn-outline" disabled={isBusy || !savedKeyLast4} onClick={testApiKey}>
          Kiểm tra key
        </button>
      </div>
    </form>
  );
}
