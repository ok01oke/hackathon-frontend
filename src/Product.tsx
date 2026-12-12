import { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import ShopIcon from "./ShopIcon";
import { Inbox } from "./DirectMessages";
import { market, message, statusText, yen, type Detail } from "./lib/market";

export default function Product({
  id,
  user,
  profileId,
  openAccount,
  inquiry = false,
}: {
  id: string;
  user: User | null;
  profileId: string | null;
  openAccount: () => void;
  inquiry?: boolean;
}) {
  const [item, setItem] = useState<Detail>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const confirmation = useRef<HTMLDialogElement>(null);
  const confirmationHeading = useRef<HTMLHeadingElement>(null);
  function openPurchase() {
    confirmation.current?.showModal();
    confirmationHeading.current?.focus();
  }
  const [failedImage, setFailedImage] = useState("");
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
      confirmation.current?.close();
      setBusy(false);
      setAttempt((n) => n + 1);
    }
  }
  if (inquiry && item && user && profileId) {
    return item.seller.id === profileId
      ? <Inbox user={user} itemId={id} />
      : <Inbox user={user} mailbox={{ viewer: profileId, inquiry: item }} />;
  }
  return (
    <section className="item-detail">
      <nav className="crumb" aria-label="パンくずリスト"><a href="#items">商品一覧</a><span aria-hidden="true">›</span><span aria-current="page">{item?.title}</span></nav>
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
        <div className="item-layout">
          <figure className="item-photo">
            {item.image_url && failedImage !== item.image_url ? (
              <img src={item.image_url} alt={item.title} onError={() => setFailedImage(item.image_url!)} />
            ) : <span><ShopIcon name="photo" />写真なし</span>}
          </figure>
          <article className="item-info">
            <div className="item-heading"><h1>{item.title}</h1><span>{statusText[item.viewer_status]}</span></div>
            <strong className="item-price">¥{item.price_yen.toLocaleString("ja-JP")}</strong>
            <div className="item-actions">
              {item.viewer_status === "available" && (profileId === item.seller.id
                ? <p>あなたの出品です</p>
                : <button className="buy" onClick={profileId ? openPurchase : openAccount}>購入手続きへ</button>)}
              {profileId && user && profileId === item.seller.id ? (
                <Inbox user={user} itemId={id} />
              ) : (profileId || item.viewer_status === "available") && (
                <a className="ask" href={"#dm/item/" + id}><ShopIcon name="chat" />
                  {item.viewer_status === "available" ? "出品者にDMで質問する" : "出品者とのDMを確認"}
                </a>
              )}
            </div>
            <section className="item-block"><h2>商品説明</h2><p className="description">{item.description}</p></section>
            <section className="item-block"><h2>出品者</h2><div className="seller"><span><ShopIcon name="user" /></span>{item.seller.display_name}</div></section>
            <dialog className="shop-dialog" ref={confirmation} aria-label="購入確認" onCancel={e => { if (busy) e.preventDefault(); }}>
              <h2 tabIndex={-1} ref={confirmationHeading}>購入確認</h2><p>{item.title} · {yen(item.price_yen)}</p>
              <p>このデモでは決済は行いません</p>
              <button className="buy" disabled={busy} onClick={buy}>{busy ? "処理中…" : "購入を確定する"}</button>
              <button disabled={busy} onClick={() => confirmation.current?.close()}>キャンセル</button>
            </dialog>
          </article>
        </div>
      )}
    </section>
  );
}
