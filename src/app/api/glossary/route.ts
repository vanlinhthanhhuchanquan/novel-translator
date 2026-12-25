import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  try {
    const { novelId, original, translated, note } = await req.json();
    if (!novelId || !original?.trim() || !translated?.trim()) {
      return NextResponse.json({ error: "Thiếu thông tin thuật ngữ." }, { status: 400 });
    }

    const term = await prisma.glossaryTerm.upsert({
      where: {
        novelId_original: {
          novelId,
          original: original.trim(),
        },
      },
      update: {
        translated: translated.trim(),
        note: note?.trim() || null,
      },
      create: {
        novelId,
        original: original.trim(),
        translated: translated.trim(),
        note: note?.trim() || null,
      },
    });

    return NextResponse.json({ term });
  } catch (error) {
    console.error("POST /api/glossary error:", error);
    return NextResponse.json({ error: "Lỗi khi lưu thuật ngữ." }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "Thiếu id thuật ngữ." }, { status: 400 });
    }
    await prisma.glossaryTerm.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/glossary error:", error);
    return NextResponse.json({ error: "Lỗi khi xóa thuật ngữ." }, { status: 500 });
  }
}
