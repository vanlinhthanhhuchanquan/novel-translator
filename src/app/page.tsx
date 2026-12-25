"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, FileUp, Plus, Trash2, Loader2, Languages } from "lucide-react";
import { parseEpubBuffer, splitTextIntoChapters } from "@/lib/parser";

interface NovelSummary {
  id: string;
  title: string;
  sourceLang: "zh" | "en";
  style: string;
  totalChapters: number;
  translatedChapters: number;
  glossaryCount: number;
  updatedAt: string;
}

export default function HomePage() {
  const [novels, setNovels] = useState<NovelSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Form state
  const [title, setTitle] = useState("");
  const [sourceLang, setSourceLang] = useState<"zh" | "en">("zh");
  const [style, setStyle] = useState("hanviet");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);

  async function fetchNovels() {
    try {
      const res = await fetch("/api/novels");
      const data = await res.json();
      if (data.novels) setNovels(data.novels);
    } catch {
      setError("Không thể tải danh sách truyện.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchNovels();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!file && !text.trim()) {
      setError("Vui lòng chọn file (.txt/.epub) hoặc dán nội dung truyện.");
      return;
    }

    setSubmitting(true);
    try {
      const finalTitle = title.trim() || (file ? file.name.replace(/\.(txt|epub)$/i, "") : "Truyện mới");
      const finalStyle = sourceLang === "en" ? "english_novel" : style;

      let chapters = [];
      if (file && file.size > 0) {
        if (file.name.toLowerCase().endsWith(".epub")) {
          const buffer = await file.arrayBuffer();
          chapters = await parseEpubBuffer(buffer);
        } else {
          const fileText = await file.text();
          chapters = splitTextIntoChapters(fileText);
        }
      } else {
        chapters = splitTextIntoChapters(text);
      }

      if (chapters.length === 0) {
        throw new Error("Không tìm thấy nội dung chương hợp lệ từ văn bản hoặc file.");
      }

      const res = await fetch("/api/novels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: finalTitle,
          sourceLang,
          style: finalStyle,
          chapters,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Lỗi khi tạo truyện");

      setTitle("");
      setText("");
      setFile(null);
      await fetchNovels();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Đã xảy ra lỗi");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string, novelTitle: string) {
    if (!confirm(`Xóa truyện "${novelTitle}" khỏi kho chung?`)) return;
    await fetch(`/api/novels/${id}`, { method: "DELETE" });
    fetchNovels();
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Languages className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Trạm Dịch Truyện Nhóm</h1>
              <p className="text-xs text-slate-400">Hỗ trợ Tiếng Trung & Tiếng Anh • Tối đa 3 chương hoặc 10.000 từ/lần</p>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-4 py-8 lg:grid-cols-12">
        {/* Cột trái: Upload / Thêm truyện mới */}
        <section className="lg:col-span-5">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-xl">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold">
              <Plus className="h-4 w-4 text-indigo-400" />
              Thêm truyện mới vào kho chung
            </h2>

            {error && (
              <div className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-300">
                {error}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">Tên truyện</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Phàm Nhân Tu Tiên..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">Ngôn ngữ gốc</label>
                  <select
                    value={sourceLang}
                    onChange={(e) => setSourceLang(e.target.value as "zh" | "en")}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                  >
                    <option value="zh">Tiếng Trung (中文)</option>
                    <option value="en">Tiếng Anh (English)</option>
                  </select>
                </div>

                {sourceLang === "zh" && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-300">Văn phong</label>
                    <select
                      value={style}
                      onChange={(e) => setStyle(e.target.value)}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                    >
                      <option value="hanviet">Tiên hiệp / Hán Việt</option>
                      <option value="modern">Hiện đại / Đô thị</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Upload file (.txt hoặc .epub)
                </label>
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-700 bg-slate-950/60 px-4 py-4 text-sm text-slate-400 transition hover:border-indigo-500 hover:text-slate-200">
                  <FileUp className="h-4 w-4" />
                  <span>{file ? file.name : "Chọn file .txt hoặc .epub từ máy"}</span>
                  <input
                    type="file"
                    accept=".txt,.epub"
                    className="hidden"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  Hoặc dán trực tiếp văn bản (tự tách chương)
                </label>
                <textarea
                  rows={5}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Dán nội dung truyện vào đây (có thể dán nhiều chương cùng lúc)..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm outline-none focus:border-indigo-500"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {submitting ? "Đang xử lý & tách chương..." : "Lưu vào kho truyện"}
              </button>
            </form>
          </div>
        </section>

        {/* Cột phải: Kho truyện chung */}
        <section className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <BookOpen className="h-4 w-4 text-indigo-400" />
              Kho truyện chung ({novels.length})
            </h2>
          </div>

          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-800 bg-slate-900 py-16 text-slate-400">
              <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Đang tải kho truyện...
            </div>
          ) : novels.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 py-16 text-center text-sm text-slate-400">
              Chưa có truyện nào. Hãy upload file hoặc dán văn bản ở bên trái để bắt đầu!
            </div>
          ) : (
            <div className="space-y-3">
              {novels.map((novel) => (
                <div
                  key={novel.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900 p-4 transition hover:border-slate-700"
                >
                  <Link href={`/novels/${novel.id}`} className="flex-1 pr-4">
                    <h3 className="font-semibold text-slate-100 hover:text-indigo-400">{novel.title}</h3>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-slate-300">
                        {novel.sourceLang === "zh" ? "Tiếng Trung" : "Tiếng Anh"}
                      </span>
                      <span>
                        Đã dịch: <strong className="text-emerald-400">{novel.translatedChapters}</strong>/{novel.totalChapters} chương
                      </span>
                      <span>Từ điển: {novel.glossaryCount} từ</span>
                    </div>
                  </Link>
                  <button
                    onClick={() => handleDelete(novel.id, novel.title)}
                    className="rounded-lg p-2 text-slate-500 transition hover:bg-red-500/10 hover:text-red-400"
                    title="Xóa truyện"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
