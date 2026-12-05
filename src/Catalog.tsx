import { useEffect, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { market, message, yen, statusText, type Item } from "./lib/market";

export default function Catalog({ user }: { user: User | null }) {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [next, setNext] = useState<number | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    market<{ items: Item[]; next_offset: number | null }>(
      user,
      "/items?" + query + "&offset=" + offset,
      { signal: controller.signal },
    )
      .then((data) => {
        if (!controller.signal.aborted) {
          setItems(data.items);
          setNext(data.next_offset);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(message(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [user, query, offset, attempt]);
  function prepareSearch() {
    setLoading(true);
    setError("");
  }
  function search(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(e.currentTarget))
      if (value) params.set(key, String(value));
    prepareSearch();
    setOffset(0);
    setQuery(params.toString());
    setAttempt((n) => n + 1);
  }
  return (
    <section>
      <h2>商品一覧</h2>
      <form onSubmit={search}>
        <label>
          キーワード
          <input name="q" maxLength={100} />
        </label>
        <label>
          上限価格（円）
          <input name="max_price_yen" type="number" min={1} max="4294967295" />
        </label>
        <label>
          <input type="checkbox" name="available_only" value="true" />
          販売中のみ
        </label>
        <button>検索</button>
      </form>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              prepareSearch();
              setAttempt((n) => n + 1);
            }}
          >
            再試行
          </button>
        </p>
      )}
      {loading && <p role="status">読み込み中…</p>}
      {!loading && !error && items.length === 0 && (
        <p>該当する商品がありません。</p>
      )}
      <ul className="catalog">
        {items.map((i) => (
          <li key={i.id}>
            <a href={"#item/" + i.id}>
              {i.image_url && <img src={i.image_url} alt="" loading="lazy" />}
              <strong>{i.title}</strong> {yen(i.price_yen)} ·{" "}
              {statusText[i.viewer_status]}
            </a>
          </li>
        ))}
      </ul>
      {offset > 0 && (
        <button
          onClick={() => {
            prepareSearch();
            setOffset(Math.max(0, offset - 20));
          }}
        >
          前のページ
        </button>
      )}
      {next !== null && (
        <button
          onClick={() => {
            prepareSearch();
            setOffset(next);
          }}
        >
          次のページ
        </button>
      )}
    </section>
  );
}
