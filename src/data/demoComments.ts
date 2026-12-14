// Примеры комментариев для прототипа (на странице помечены как примеры). Настоящие придут из базы.
export type SeedComment = { id: string; name: string; hue: number; sub: boolean; text: string; ago: number; parent?: string };

const H = 3600000;
const D = 24 * H;

export const demoComments: SeedComment[] = [
  { id: "s1", name: "Андрей К.", hue: 20, sub: true, ago: 2 * H, text: "Слушал в наушниках, как советуют, — мурашки на финале. Жду продолжения!" },
  { id: "s2", name: "Марина", hue: 300, sub: false, ago: 26 * H, text: "Голоса персонажей очень разные, сразу понятно, кто говорит. Спасибо за труд." },
  { id: "s3", name: "Олег", hue: 120, sub: true, ago: 25 * H, parent: "s2", text: "Согласен, особенно второй эпизод." },
  { id: "s4", name: "Читатель_42", hue: 210, sub: false, ago: 3 * D, text: "Подскажите, а бумажную версию можно заказать с доставкой?" },
];
