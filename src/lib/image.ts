// Картинка из файла → уменьшенная копия (data:image/webp). Подходят только JPG, PNG, WebP.
export async function resizeImage(
  file: File,
  w: number,
  h: number,
  crop = true,
  maxBytes = 10 * 1024 * 1024,
): Promise<string> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type))
    throw new Error("Подойдёт картинка JPG, PNG или WebP");
  if (file.size > maxBytes)
    throw new Error(`Файл больше ${Math.round(maxBytes / 1024 / 1024)} МБ`);
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => fail(new Error("Не удалось открыть картинку"));
      i.src = url;
    });
    const c = document.createElement("canvas");
    const ctx = c.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    if (crop) {
      // обрезаем по центру под нужные пропорции
      c.width = w;
      c.height = h;
      const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
      const sw = w / k,
        sh = h / k;
      ctx.drawImage(
        img,
        (img.naturalWidth - sw) / 2,
        (img.naturalHeight - sh) / 2,
        sw,
        sh,
        0,
        0,
        w,
        h,
      );
    } else {
      const k = Math.min(1, w / img.naturalWidth, h / img.naturalHeight);
      c.width = Math.round(img.naturalWidth * k);
      c.height = Math.round(img.naturalHeight * k);
      ctx.drawImage(img, 0, 0, c.width, c.height);
    }
    const out = c.toDataURL("image/webp", 0.82);
    return out.startsWith("data:image/webp")
      ? out
      : c.toDataURL("image/jpeg", 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// «Над уровнем моря» → «nad-urovnem-morya» — для адреса страницы
const map: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "zh",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "h",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sch",
  ъ: "",
  ы: "y",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
};
export function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .split("")
      .map((ch) => map[ch] ?? ch)
      .join("")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "kniga"
  );
}
