import { useEffect, useState } from "react";
import type { User } from "firebase/auth";
import { Inbox, Thread } from "./DirectMessages";
import { market, message, statusText, yen, type Detail } from "./lib/market";

export default function Product({
  id,
  user,
  profileId,
}: {
  id: string;
  user: User | null;
  profileId: string | null;
}) {
  const [item, setItem] = useState<Detail>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const path = "/items/" + encodeURIComponent(id);
  useEffect(() => {
    const controller = new AbortController();
    market<{ item: Detail }>(user, path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setItem(data.item);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(message(err));
      });
    return () => controller.abort();
  }, [user, path, attempt]);
  async function buy() {
    if (!user || busy) return;
    setBusy(true);
    setError("");
    try {
      await market(user, path + "/purchase", { method: "POST" });
      setItem((prev) => prev && { ...prev, viewer_status: "purchased" });
    } catch (err) {
      setError(message(err));
    } finally {
      setConfirm(false);
      setBusy(false);
      setAttempt((n) => n + 1);
    }
  }
  return (
    <section>
      <a href="#items">商品一覧に戻る</a>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              setError("");
              setAttempt((n) => n + 1);
            }}
          >
            商品を再取得
          </button>
        </p>
      )}
      {!item && !error && <p>読み込み中…</p>}
      {item && (
        <>
          <h2>{item.title}</h2>
          {item.image_url && (
            <img
              className="product-image"
              src={item.image_url}
              alt={item.title}
            />
          )}
          <p>
            {yen(item.price_yen)} · {statusText[item.viewer_status]}
          </p>
          <p className="description">{item.description}</p>
          <p>出品者：{item.seller.display_name}</p>
          {item.viewer_status === "available" &&
            (profileId === item.seller.id ? (
              <p>あなたの出品です</p>
            ) : !profileId ? (
              <p>購入にはログインとプロフィール登録が必要です。</p>
            ) : confirm ? (
              <>
                <p>このデモでは決済は行いません</p>
                <button disabled={busy} onClick={buy}>
                  購入を確定
                </button>
                <button disabled={busy} onClick={() => setConfirm(false)}>
                  キャンセル
                </button>
              </>
            ) : (
              <button onClick={() => setConfirm(true)}>購入確認へ</button>
            ))}
          {user &&
            profileId &&
            (profileId === item.seller.id ? (
              <Inbox user={user} itemId={id} />
            ) : (
              <Thread
                user={user}
                viewer={profileId}
                target={{
                  item: id,
                  available: item.viewer_status === "available",
                }}
              />
            ))}
        </>
      )}
    </section>
  );
}
