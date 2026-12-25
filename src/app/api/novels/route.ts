import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ParsedChapter, parseEpubBuffer, splitTextIntoChapters } from "@/lib/parser";

export async function GET() {
  try {
    const novels = await prisma.novel.findMany({
      orderBy: { updatedAt: "desc" },
      include: {
        _count: {
          select: { chapters: true, glossary: true },
        },
        chapters: {
          where: { status: "translated" },
          select: { id: true },
        },
      },
    });

    const formatted = novels.map((n) => ({
      id: n.id,
      title: n.title,
      sourceLang: n.sourceLang,
      style: n.style,
      totalChapters: n._count.chapters,
      translatedChapters: n.chapters.length,
      glossaryCount: n._count.glossary,
      updatedAt: n.updatedAt,
    }));

    return NextResponse.json({ novels: formatted });
  } catch (error) {
    console.error("GET /api/novels error:", error);
    return NextResponse.json({ error: "Không thể tải danh sách truyện." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get("content-type") || "";
    let title = "Truyện chưa đặt tên";
    let sourceLang: "zh" | "en" = "zh";
    let style = "hanviet";
    let chapters: ParsedChapter[] = [];

    if (contentType.includes("application/json")) {
      const body = await req.json();
      title = body.title?.trim() || title;
      sourceLang = body.sourceLang || "zh";
      style = body.style || "hanviet";
      chapters = Array.isArray(body.chapters) ? body.chapters : [];
    } else {
      const formData = await req.formData();
      title = (formData.get("title") as string)?.trim() || title;
      sourceLang = ((formData.get("sourceLang") as string) || "zh") as "zh" | "en";
      style = ((formData.get("style") as string) || "hanviet") as string;
      const rawText = (formData.get("text") as string) || "";
      const file = formData.get("file") as File | null;

      if (file && file.size > 0) {
        const fileName = file.name.toLowerCase();
        if (fileName.endsWith(".epub")) {
          const buffer = await file.arrayBuffer();
          chapters = await parseEpubBuffer(buffer);
        } else {
          const text = await file.text();
          chapters = splitTextIntoChapters(text);
        }
      } else if (rawText.trim()) {
        chapters = splitTextIntoChapters(rawText);
      }
    }

    if (chapters.length === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy nội dung chương hợp lệ từ văn bản hoặc file." },
        { status: 400 }
      );
    }

    const novel = await prisma.novel.create({
      data: {
        title,
        sourceLang,
        style,
        chapters: {
          create: chapters.map((ch) => ({
            index: ch.index,
            title: ch.title,
            original: ch.original,
            wordCount: ch.wordCount,
            status: "pending",
          })),
        },
      },
      include: {
        chapters: { orderBy: { index: "asc" } },
      },
    });

    return NextResponse.json({ novel }, { status: 201 });
  } catch (error) {
    console.error("POST /api/novels error:", error);
    return NextResponse.json({ error: "Lỗi khi tạo truyện mới." }, { status: 500 });
  }
}
