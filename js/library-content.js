// Library-only URL and content helpers. Do not treat a catalogue URL as an entitlement.
export function libraryWebUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";
  try {
    const url = new URL(value.trim());
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}
export function libraryCoverUrl(value) {
  if (typeof value !== "string") return "";
  const raw = value.trim();
  // Author submission covers are compressed raster images, never SVG or HTML.
  if (raw.length <= 500000 && /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(raw)) return raw;
  if (!raw.includes("..") && /^(?:\.\/)?(?:images|assets)\/[a-z0-9/_\-.]+$/i.test(raw)) return raw;
  const url = libraryWebUrl(raw);
  return url.startsWith("https:") ? url : "";
}
export function libraryReadingUrl(book = {}) {
  return [book.downloadUrl, book.bookUrl, book.fileUrl, book.readUrl].map(libraryWebUrl).find(Boolean) || "";
}
export function libraryChapterSlides(book = {}) {
  const chapters = Array.isArray(book.chapters) ? book.chapters : [];
  if (!chapters.length || !chapters.every(chapter => typeof chapter?.title === "string" && chapter.title.trim() && [chapter.body, chapter.content, chapter.contentHtml].some(body => typeof body === "string" && body.trim()))) return [];
  return chapters.map((chapter, index) => ({
    id: "chapter-" + (index + 1),
    title: chapter.title,
    body: [chapter.body, chapter.content, chapter.contentHtml].find(body => typeof body === "string" && body.trim()),
    imageUrl: libraryCoverUrl(chapter.imageUrl || book.coverUrl || book.coverImage)
  }));
}
export function hasLibraryReaderContent(book = {}) {
  return [book.readerHtml, book.contentHtml, book.content].some(body => typeof body === "string" && body.trim()) ||
    [book.bookSlides, book.slides].some(slides => Array.isArray(slides) && slides.length) || libraryChapterSlides(book).length > 0;
}
