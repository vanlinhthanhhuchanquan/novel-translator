import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const novel = await prisma.novel.findUnique({
      where: { id },
      include: {
        chapters: { orderBy: { index: "asc" } },
        glossary: { orderBy: { createdAt: "desc" } },
      },
    });

    if (!novel) {
      return NextResponse.json({ error: "Không tìm thấy truyện." }, { status: 404 });
    }

    return NextResponse.json({ novel });
  } catch (error) {
    console.error("GET /api/novels/[id] error:", error);
    return NextResponse.json({ error: "Lỗi khi tải chi tiết truyện." }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await prisma.novel.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/novels/[id] error:", error);
    return NextResponse.json({ error: "Không thể xóa truyện." }, { status: 500 });
  }
}
