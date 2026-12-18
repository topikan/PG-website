// пункты списком: каждая строка — отдельный пункт
export default function Points({ text }: { text: string }) {
  const items = text.split("\n").map((x) => x.replace(/^[-•]\s*/, "").trim()).filter(Boolean);
  if (!items.length) return null;
  return (
    <ul className="paypoints">
      {items.map((x, i) => (
        <li key={i}>{x}</li>
      ))}
    </ul>
  );
}
