import { useEffect, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import { market, message, statusText, type Item } from "./lib/market";

import ShopIcon from "./ShopIcon";

function ProductCard({ item }: { item: Item }) {
  const [failed, setFailed] = useState("");
  return (
    <li>
      <a className="card-link" href={"#item/" + item.id}>
        <div className="card-photo">
          {item.image_url && item.image_url !== failed ? (
            <img src={item.image_url} alt="" loading="lazy" onError={() => setFailed(item.image_url!)} />
          ) : <span><ShopIcon name="photo" />写真なし</span>}
          {item.viewer_status !== "available" && <small>{statusText[item.viewer_status]}</small>}
        </div>
        <strong className="card-price">¥{item.price_yen.toLocaleString("ja-JP")}</strong>
        <span>{item.title}</span>
      </a>
    </li>
  );
}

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
    <section className="browse">
      <h1>商品一覧</h1>
      <form className="search-tools" onSubmit={search}>
        <div className="keyword">
          <input type="search" name="q" maxLength={100} aria-label="キーワード" placeholder="商品名・キーワードで探す" />
          <button>検索</button>
        </div>
        <label className="price-filter">上限価格
          <input name="max_price_yen" type="number" min={1} max="4294967295" aria-label="上限価格（円）" />円
        </label>
        <label className="stock-filter"><input type="checkbox" name="available_only" value="true" />販売中のみ</label>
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
        {items.map((item) => <ProductCard key={item.id} item={item} />)}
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
