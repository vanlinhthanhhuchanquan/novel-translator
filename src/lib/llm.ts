import { countWords } from "./parser";

export type Provider = "gemini" | "deepseek" | "openai";

export interface TranslateOptions {
  provider: Provider;
  apiKey: string;
  model?: string;
  sourceLang: "zh" | "en";
  style: "hanviet" | "modern" | "english_novel";
  glossary: { original: string; translated: string; note?: string | null }[];
  previousContext?: string;
}

const DEFAULT_MODELS: Record<Provider, string> = {
  gemini: "gemini-2.5-flash",
  deepseek: "deepseek-chat",
  openai: "gpt-4o-mini",
};

function buildSystemPrompt(opts: TranslateOptions): string {
  const langLabel = opts.sourceLang === "zh" ? "tiếng Trung" : "tiếng Anh";
  let styleGuide = "";

  if (opts.sourceLang === "zh") {
    styleGuide =
      opts.style === "hanviet"
        ? "Dịch theo văn phong Tiên hiệp / Kiếm hiệp / Huyền huyễn: giữ âm Hán Việt cho tên nhân vật, địa danh, cảnh giới, chiêu thức; câu văn hào sảng, cổ phong, mượt mà."
        : "Dịch theo văn phong Hiện đại / Đô thị / Ngôn tình: tự nhiên, thuần Việt, giữ tên nhân vật theo âm Hán Việt quen thuộc nhưng lời thoại và miêu tả gần gũi, dễ đọc.";
  } else {
    styleGuide =
      "Dịch tiểu thuyết tiếng Anh sang tiếng Việt tự nhiên, giàu cảm xúc, thoát ý, tránh dịch word-by-word, giữ đúng xưng hô và nhịp điệu truyện.";
  }

  const glossaryText =
    opts.glossary.length > 0
      ? "\n\nBẢNG THUẬT NGỮ BẮT BUỘC (phải dùng đúng tên đã quy định):\n" +
        opts.glossary
          .map((g) => `- "${g.original}" => "${g.translated}"${g.note ? ` (${g.note})` : ""}`)
          .join("\n")
      : "";

  const contextText = opts.previousContext
    ? `\n\nNGỮ CẢNH ĐOẠN TRƯỚC (chỉ để tham khảo giữ mạch văn và xưng hô, KHÔNG dịch lại phần này):\n"""\n${opts.previousContext}\n"""`
    : "";

  return `Bạn là một dịch giả tiểu thuyết chuyên nghiệp. Hãy dịch đoạn truyện ${langLabel} sau sang tiếng Việt.
${styleGuide}
Quy tắc bắt buộc:
1. Chỉ trả về bản dịch tiếng Việt, KHÔNG thêm lời bình luận, giải thích hay mở bài/kết bài.
2. Giữ nguyên cấu trúc xuống dòng giữa các đoạn văn.
3. Chuẩn hóa dấu ngoặc kép và dấu câu theo chuẩn tiếng Việt.${glossaryText}${contextText}`;
}

/**
 * Chia văn bản dài thành các chunk ~2200 từ theo ranh giới đoạn văn
 */
export function chunkText(text: string, maxWordsPerChunk = 2200): string[] {
  const paragraphs = text.split(/\n+/);
  const chunks: string[] = [];
  let current: string[] = [];
  let currentWords = 0;

  for (const p of paragraphs) {
    const pWords = countWords(p);
    if (currentWords + pWords > maxWordsPerChunk && current.length > 0) {
      chunks.push(current.join("\n\n"));
      current = [p];
      currentWords = pWords;
    } else {
      current.push(p);
      currentWords += pWords;
    }
  }

  if (current.length > 0) {
    chunks.push(current.join("\n\n"));
  }

  return chunks;
}

async function callLLM(systemPrompt: string, userText: string, opts: TranslateOptions): Promise<string> {
  const model = opts.model || DEFAULT_MODELS[opts.provider];

  if (opts.provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(
      opts.apiKey
    )}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userText }] }],
        generationConfig: { temperature: 0.4 },
      }),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Gemini API lỗi (${res.status}): ${err}`);
    }
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error("Gemini không trả về nội dung dịch.");
    return text.trim();
  }

  // DeepSeek & OpenAI dùng chung chuẩn OpenAI Chat Completions
  const endpoint =
    opts.provider === "deepseek"
      ? "https://api.deepseek.com/chat/completions"
      : "https://api.openai.com/v1/chat/completions";

  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${opts.apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userText },
      ],
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`${opts.provider.toUpperCase()} API lỗi (${res.status}): ${err}`);
  }
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error(`${opts.provider.toUpperCase()} không trả về nội dung dịch.`);
  return text.trim();
}

export async function translateChapterContent(
  originalText: string,
  opts: TranslateOptions
): Promise<string> {
  const chunks = chunkText(originalText, 2200);
  const translatedChunks: string[] = [];
  let rollingContext = opts.previousContext || "";

  for (const chunk of chunks) {
    // Chỉ lọc các thuật ngữ xuất hiện trong chunk để tiết kiệm token
    const relevantGlossary = opts.glossary.filter((g) => chunk.includes(g.original));
    const systemPrompt = buildSystemPrompt({
      ...opts,
      glossary: relevantGlossary,
      previousContext: rollingContext,
    });

    const translated = await callLLM(systemPrompt, chunk, opts);
    translatedChunks.push(translated);

    // Lấy ~300 ký tự cuối của bản dịch vừa rồi làm ngữ cảnh cho chunk tiếp theo
    rollingContext = translated.slice(-300);
  }

  return translatedChunks.join("\n\n");
}
