"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  BookText,
  CheckCircle2,
  Download,
  KeyRound,
  Languages,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";

interface Chapter {
  id: string;
  index: number;
  title: string;
  original: string;
  translated: string | null;
  wordCount: number;
  status: string;
}

interface GlossaryTerm {
  id: string;
  original: string;
  translated: string;
  note: string | null;
}

interface Novel {
  id: string;
  title: string;
  sourceLang: "zh" | "en";
  style: "hanviet" | "modern" | "english_novel";
  chapters: Chapter[];
  glossary: GlossaryTerm[];
}

function NovelDetailContent() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [novel, setNovel] = useState<Novel | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeChapterId, setActiveChapterId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [tab, setTab] = useState<"read" | "glossary">("read");
  const [viewMode, setViewMode] = useState<"split" | "translated">("split");

  // API Settings (lưu localStorage)
  const [provider, setProvider] = useState<"gemini" | "deepseek" | "openai">("gemini");
  const [apiKey, setApiKey] = useState("");
  const [translating, setTranslating] = useState(false);
  const [error, setError] = useState("");

  // Glossary form
  const [gOriginal, setGOriginal] = useState("");
  const [gTranslated, setGTranslated] = useState("");
  const [gNote, setGNote] = useState("");

  useEffect(() => {
    const savedKey = localStorage.getItem(`api_key_${provider}`) || "";
    setApiKey(savedKey);
  }, [provider]);

  function handleApiKeyChange(val: string) {
    setApiKey(val);
    localStorage.setItem(`api_key_${provider}`, val);
  }

  async function loadNovel() {
    try {
      const res = await fetch(`/api/novels/${id}`);
      const data = await res.json();
      if (data.novel) {
        setNovel(data.novel);
        if (!activeChapterId && data.novel.chapters.length > 0) {
          setActiveChapterId(data.novel.chapters[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNovel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  function toggleSelectChapter(chId: string) {
    setError("");
    setSelectedIds((prev) => {
      if (prev.includes(chId)) return prev.filter((x) => x !== chId);
      if (prev.length >= 3) {
        setError("Chỉ được chọn tối đa 3 chương một lần dịch.");
        return prev;
      }
      return [...prev, chId];
    });
  }

  const selectedWords =
    novel?.chapters
      .filter((c) => selectedIds.includes(c.id))
      .reduce((sum, c) => sum + c.wordCount, 0) || 0;

  async function handleTranslateBatch() {
    if (!novel) return;
    setError("");
    if (!apiKey.trim()) {
      setError("Vui lòng nhập API Key ở thanh cấu hình phía trên.");
      return;
    }
    if (selectedIds.length === 0) {
      setError("Hãy tick chọn ít nhất 1 chương (tối đa 3 chương).");
      return;
    }
    if (selectedWords > 10000) {
      setError(`Tổng số từ (${selectedWords.toLocaleString()}) vượt quá giới hạn 10.000 từ/lần.`);
      return;
    }

    setTranslating(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          novelId: novel.id,
          chapterIds: selectedIds,
          provider,
          apiKey,
          sourceLang: novel.sourceLang,
          style: novel.style,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Dịch thất bại");

      setSelectedIds([]);
      await loadNovel();
      if (data.translatedChapters?.length > 0) {
        setActiveChapterId(data.translatedChapters[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi khi dịch");
    } finally {
      setTranslating(false);
    }
  }

  async function handleAddGlossary(e: React.FormEvent) {
    e.preventDefault();
    if (!novel || !gOriginal.trim() || !gTranslated.trim()) return;
    await fetch("/api/glossary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        novelId: novel.id,
        original: gOriginal,
        translated: gTranslated,
        note: gNote,
      }),
    });
    setGOriginal("");
    setGTranslated("");
    setGNote("");
    loadNovel();
  }

  async function handleDeleteGlossary(termId: string) {
    await fetch(`/api/glossary?id=${termId}`, { method: "DELETE" });
    loadNovel();
  }

  function handleDownloadTxt() {
    if (!novel) return;
    const translated = novel.chapters.filter((c) => c.translated);
    if (translated.length === 0) return;
    const content = translated.map((c) => `${c.title}\n\n${c.translated}`).join("\n\n---\n\n");
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${novel.title}-vi.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang tải truyện...
      </div>
    );
  }

  if (!novel) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-950 text-slate-300">
        <p className="mb-4">Không tìm thấy truyện.</p>
        <Link href="/" className="text-indigo-400 hover:underline">
          Quay lại trang chủ
        </Link>
      </div>
    );
  }

  const activeChapter = novel.chapters.find((c) => c.id === activeChapterId) || novel.chapters[0];

  return (
    <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
      {/* Top Bar */}
      <header className="border-b border-slate-800 bg-slate-900 px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/" className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="font-bold">{novel.title}</h1>
              <p className="text-xs text-slate-400">
                {novel.sourceLang === "zh" ? "Tiếng Trung" : "Tiếng Anh"} • {novel.chapters.length} chương
              </p>
            </div>
          </div>

          {/* API Key Bar */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={provider}
              onChange={(e) => setProvider(e.target.value as "gemini" | "deepseek" | "openai")}
              className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs outline-none focus:border-indigo-500"
            >
              <option value="gemini">Gemini 2.5 Flash</option>
              <option value="deepseek">DeepSeek V3</option>
              <option value="openai">OpenAI GPT-4o-mini</option>
            </select>

            <div className="relative flex items-center">
              <KeyRound className="absolute left-2.5 h-3.5 w-3.5 text-slate-500" />
              <input
                type="password"
                value={apiKey}
                onChange={(e) => handleApiKeyChange(e.target.value)}
                placeholder={`Nhập ${provider.toUpperCase()} API Key...`}
                className="w-56 rounded-lg border border-slate-700 bg-slate-950 py-1.5 pl-8 pr-3 text-xs outline-none focus:border-indigo-500"
              />
            </div>

            <button
              onClick={handleDownloadTxt}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" /> Tải .TXT
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="border-b border-red-500/40 bg-red-500/10 px-4 py-2 text-center text-sm text-red-300">
          {error}
        </div>
      )}

      {/* Main Workspace */}
      <div className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Sidebar: Danh sách chương */}
        <aside className="flex flex-col border-r border-slate-800 bg-slate-900/40 lg:col-span-3">
          <div className="border-b border-slate-800 p-3">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
              <span>Đã chọn: {selectedIds.length}/3 chương</span>
              <span className={selectedWords > 10000 ? "font-bold text-red-400" : ""}>
                {selectedWords.toLocaleString()}/10.000 từ
              </span>
            </div>
            <button
              onClick={handleTranslateBatch}
              disabled={translating || selectedIds.length === 0}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
            >
              {translating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
              {translating ? "Đang dịch..." : "Dịch các chương đã chọn"}
            </button>
          </div>

          <div className="max-h-[70vh] flex-1 overflow-y-auto p-2 space-y-1">
            {novel.chapters.map((ch) => {
              const isSelected = selectedIds.includes(ch.id);
              const isActive = activeChapter?.id === ch.id;
              return (
                <div
                  key={ch.id}
                  className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs transition ${
                    isActive ? "bg-indigo-600/20 text-indigo-300" : "hover:bg-slate-800/70 text-slate-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelectChapter(ch.id)}
                    className="h-3.5 w-3.5 rounded border-slate-600 accent-indigo-500"
                  />
                  <button
                    onClick={() => {
                      setActiveChapterId(ch.id);
                      setTab("read");
                    }}
                    className="flex flex-1 items-center justify-between text-left"
                  >
                    <span className="truncate font-medium">{ch.title}</span>
                    <span className="ml-2 flex items-center gap-1 text-[11px] text-slate-500">
                      {ch.wordCount}t
                      {ch.status === "translated" && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Content Area */}
        <section className="flex flex-col lg:col-span-9">
          <div className="flex items-center justify-between border-b border-slate-800 px-4 py-2">
            <div className="flex gap-2">
              <button
                onClick={() => setTab("read")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  tab === "read" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                <BookText className="mr-1.5 inline h-3.5 w-3.5" />
                Đọc & So sánh
              </button>
              <button
                onClick={() => setTab("glossary")}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                  tab === "glossary" ? "bg-slate-800 text-white" : "text-slate-400 hover:text-white"
                }`}
              >
                Từ điển chung ({novel.glossary.length})
              </button>
            </div>

            {tab === "read" && (
              <div className="flex gap-1 rounded-lg bg-slate-900 p-1 text-xs">
                <button
                  onClick={() => setViewMode("split")}
                  className={`rounded px-2.5 py-1 ${viewMode === "split" ? "bg-slate-700 text-white" : "text-slate-400"}`}
                >
                  Song ngữ
                </button>
                <button
                  onClick={() => setViewMode("translated")}
                  className={`rounded px-2.5 py-1 ${viewMode === "translated" ? "bg-slate-700 text-white" : "text-slate-400"}`}
                >
                  Chỉ bản dịch
                </button>
              </div>
            )}
          </div>

          {tab === "read" && activeChapter ? (
            <div className="flex-1 overflow-y-auto p-6">
              <h2 className="mb-4 text-xl font-bold text-indigo-300">{activeChapter.title}</h2>
              <div className={`grid gap-6 ${viewMode === "split" ? "md:grid-cols-2" : "grid-cols-1 max-w-3xl mx-auto"}`}>
                {viewMode === "split" && (
                  <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Bản gốc ({activeChapter.wordCount} từ)
                    </div>
                    <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-300">
                      {activeChapter.original}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-emerald-400">
                    Bản dịch Tiếng Việt
                  </div>
                  {activeChapter.translated ? (
                    <div className="whitespace-pre-wrap text-base leading-relaxed text-slate-100">
                      {activeChapter.translated}
                    </div>
                  ) : (
                    <div className="py-12 text-center text-sm text-slate-500">
                      Chương này chưa được dịch. Hãy tick chọn ở cột bên trái và bấm &ldquo;Dịch các chương đã chọn&rdquo;.
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="p-6">
              <form onSubmit={handleAddGlossary} className="mb-6 grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4 md:grid-cols-4">
                <input
                  type="text"
                  value={gOriginal}
                  onChange={(e) => setGOriginal(e.target.value)}
                  placeholder="Từ gốc (VD: 韩立)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={gTranslated}
                  onChange={(e) => setGTranslated(e.target.value)}
                  placeholder="Dịch là (VD: Hàn Lập)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
                <input
                  type="text"
                  value={gNote}
                  onChange={(e) => setGNote(e.target.value)}
                  placeholder="Ghi chú (tùy chọn)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
                >
                  <Plus className="h-4 w-4" /> Thêm từ
                </button>
              </form>

              <div className="space-y-2">
                {novel.glossary.map((term) => (
                  <div
                    key={term.id}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm"
                  >
                    <div>
                      <span className="font-semibold text-indigo-300">{term.original}</span>
                      <span className="mx-2 text-slate-500">→</span>
                      <span className="font-semibold text-emerald-300">{term.translated}</span>
                      {term.note && <span className="ml-2 text-xs text-slate-400">({term.note})</span>}
                    </div>
                    <button
                      onClick={() => handleDeleteGlossary(term.id)}
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function NovelDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-950 text-slate-300">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang tải...
        </div>
      }
    >
      <NovelDetailContent />
    </Suspense>
  );
}
