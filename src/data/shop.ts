// Товары магазина по умолчанию: бумажные книги из каталога + примеры мерча (автор заменит в админке)
import { works } from "./works";

export type Kind = "book" | "merch";
export type Stock = "in" | "preorder" | "out";

export type Product = {
  slug: string; // для книг — совпадает с адресом книги
  title: string;
  kind: Kind;
  price: number; // ₽
  text: string;
  images: string[]; // загруженные картинки (data:) или /covers/… для книг
  work?: string; // связанная книга
  stock: Stock;
  off?: boolean; // скрыт с витрины
};

export function defaultProducts(): Product[] {
  const books: Product[] = works
    .filter((w) => w.paper)
    .map((w) => ({
      slug: w.slug,
      title: `${w.title}${w.part ? `. ${w.part}` : ""}`,
      kind: "book",
      price: 990,
      text: `Бумажное издание: твёрдая обложка, автограф автора по желанию. ${w.short}.`,
      images: w.cover ? [w.cover] : [],
      work: w.slug,
      stock: "preorder",
    }));
  const merch: Product[] = [
    { slug: "mug-pg", title: "Кружка «ПГ»", kind: "merch", price: 690, text: "Чёрная керамическая кружка с логотипом ПГ, 330 мл. Пример товара — фото и цену автор добавит сам.", images: [], stock: "in" },
    { slug: "tshirt-pg", title: "Футболка «Последние времена»", kind: "merch", price: 1490, text: "Хлопковая футболка с принтом по мотивам книги. Размеры S–XXL — укажите в комментарии. Пример товара.", images: [], stock: "preorder" },
    { slug: "bookmark-pg", title: "Набор закладок", kind: "merch", price: 290, text: "Пять закладок с обложками книг. Пример товара.", images: [], stock: "in" },
  ];
  return [...books, ...merch];
}

