import JSZip from "jszip";

export interface ParsedChapter {
  index: number;
  title: string;
  original: string;
  wordCount: number;
}

/**
 * Đếm số từ (tiếng Anh tách theo khoảng trắng, tiếng Trung đếm theo ký tự Hán/chữ)
 */
export function countWords(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 0;

  // Đếm ký tự CJK (tiếng Trung/Nhật/Hàn)
  const cjkMatches = cleaned.match(/[\u4e00-\u9fff]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;

  // Loại bỏ CJK rồi đếm từ Latin
  const nonCjk = cleaned.replace(/[\u4e00-\u9fff]/g, " ").trim();
  const latinCount = nonCjk ? nonCjk.split(/\s+/).filter(Boolean).length : 0;

  return cjkCount + latinCount;
}

/**
 * Tự động tách văn bản thô thành các chương
 */
export function splitTextIntoChapters(rawText: string): ParsedChapter[] {
  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const chapterRegex =
    /^(?:Chương\s+\d+[^\n]*|Chapter\s+\d+[^\n]*|第[零一二三四五六七八九十百千万\d]+[章节回][^\n]*)$/gim;

  const matches = [...normalized.matchAll(chapterRegex)];

  if (matches.length === 0) {
    return [
      {
        index: 1,
        title: "Chương 1",
        original: normalized,
        wordCount: countWords(normalized),
      },
    ];
  }

  const chapters: ParsedChapter[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index ?? 0;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? normalized.length) : normalized.length;
    const block = normalized.slice(start, end).trim();
    const firstNewline = block.indexOf("\n");
    const title = firstNewline === -1 ? block : block.slice(0, firstNewline).trim();
    const content = firstNewline === -1 ? "" : block.slice(firstNewline + 1).trim();

    if (content || title) {
      chapters.push({
        index: chapters.length + 1,
        title: title || `Chương ${chapters.length + 1}`,
        original: content || title,
        wordCount: countWords(content || title),
      });
    }
  }

  return chapters;
}

/**
 * Đọc file .epub và trích xuất văn bản thành các chương
 */
export async function parseEpubBuffer(buffer: ArrayBuffer): Promise<ParsedChapter[]> {
  const zip = await JSZip.loadAsync(buffer);
  const htmlFiles = Object.keys(zip.files)
    .filter((name) => /\.(xhtml|html|htm)$/i.test(name) && !name.includes("toc") && !name.includes("nav"))
    .sort();

  const chapters: ParsedChapter[] = [];

  for (const fileName of htmlFiles) {
    const rawHtml = await zip.files[fileName].async("string");
    // Trích xuất tiêu đề nếu có h1/h2/title
    const titleMatch = rawHtml.match(/<(?:h1|h2|title)[^>]*>([\s\S]*?)<\/(?:h1|h2|title)>/i);
    const rawTitle = titleMatch ? titleMatch[1].replace(/<[^>]+>/g, "").trim() : "";

    // Chuyển thẻ p/br/div thành xuống dòng, bỏ các thẻ HTML còn lại
    const text = rawHtml
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<\/(p|div|h1|h2|h3|li|tr)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, "")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    if (countWords(text) < 30) continue; // Bỏ qua trang bìa/mục lục ngắn

    chapters.push({
      index: chapters.length + 1,
      title: rawTitle || `Chương ${chapters.length + 1}`,
      original: text,
      wordCount: countWords(text),
    });
  }

  return chapters;
}
