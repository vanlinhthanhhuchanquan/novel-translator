import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { Provider, translateChapterContent } from "@/lib/llm";

const MAX_CHAPTERS_PER_BATCH = 3;
const MAX_WORDS_PER_BATCH = 10000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      novelId,
      chapterIds,
      provider = "gemini",
      apiKey,
      model,
      sourceLang,
      style,
    } = body as {
      novelId: string;
      chapterIds: string[];
      provider: Provider;
      apiKey: string;
      model?: string;
      sourceLang?: "zh" | "en";
      style?: "hanviet" | "modern" | "english_novel";
    };

    if (!apiKey?.trim()) {
      return NextResponse.json({ error: "Vui lòng nhập API Key." }, { status: 400 });
    }
    if (!novelId || !Array.isArray(chapterIds) || chapterIds.length === 0) {
      return NextResponse.json({ error: "Vui lòng chọn ít nhất 1 chương để dịch." }, { status: 400 });
    }
    if (chapterIds.length > MAX_CHAPTERS_PER_BATCH) {
      return NextResponse.json(
        { error: `Chỉ được dịch tối đa ${MAX_CHAPTERS_PER_BATCH} chương một lần.` },
        { status: 400 }
      );
    }

    const novel = await prisma.novel.findUnique({
      where: { id: novelId },
      include: { glossary: true },
    });
    if (!novel) {
      return NextResponse.json({ error: "Không tìm thấy truyện." }, { status: 404 });
    }

    const chapters = await prisma.chapter.findMany({
      where: { id: { in: chapterIds }, novelId },
      orderBy: { index: "asc" },
    });

    const totalWords = chapters.reduce((sum, ch) => sum + ch.wordCount, 0);
    if (totalWords > MAX_WORDS_PER_BATCH) {
      return NextResponse.json(
        {
          error: `Tổng số từ (${totalWords.toLocaleString()} từ) vượt quá giới hạn tối đa ${MAX_WORDS_PER_BATCH.toLocaleString()} từ/lần.`,
        },
        { status: 400 }
      );
    }

    const results = [];
    for (const ch of chapters) {
      // Lấy ngữ cảnh từ chương liền trước (nếu đã dịch)
      const prevChapter = await prisma.chapter.findFirst({
        where: { novelId, index: ch.index - 1, status: "translated" },
        select: { translated: true },
      });
      const previousContext = prevChapter?.translated ? prevChapter.translated.slice(-300) : "";

      const translatedText = await translateChapterContent(ch.original, {
        provider,
        apiKey: apiKey.trim(),
        model: model?.trim() || undefined,
        sourceLang: (sourceLang || novel.sourceLang) as "zh" | "en",
        style: (style || novel.style) as "hanviet" | "modern" | "english_novel",
        glossary: novel.glossary,
        previousContext,
      });

      const updated = await prisma.chapter.update({
        where: { id: ch.id },
        data: {
          translated: translatedText,
          status: "translated",
        },
      });

      results.push(updated);
    }

    return NextResponse.json({ translatedChapters: results });
  } catch (error) {
    console.error("POST /api/translate error:", error);
    const message = error instanceof Error ? error.message : "Lỗi khi dịch truyện.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
