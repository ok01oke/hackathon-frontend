import ShopIcon from "./ShopIcon";
import { auth } from "./lib/firebase";
import { useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import {
  market,
  MarketError,
  message,
  type Item,
  type Listing,
} from "./lib/market";

export default function ListingForm({ user }: { user: User }) {
  const key = "pending-listing:" + user.uid;
  const [pending, setPending] = useState<Listing | null>(() =>
    JSON.parse(localStorage.getItem(key) ?? "null"),
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState(pending?.title ?? "");
  const [description, setDescription] = useState(pending?.description ?? "");
  const [details, setDetails] = useState("");
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [generating, setGenerating] = useState(false);

  const [photo, setPhoto] = useState(pending?.image_url ?? "");
  const [preview, setPreview] = useState(pending?.image_url ?? "");
  const [failedPhoto, setFailedPhoto] = useState("");

  async function generateDraft() {
    setGenerating(true);
    setDraftError("");
    setDraft("");
    try {
      const result = await market<{ description: string }>(user, "/items/description-draft", {
        method: "POST",
        body: JSON.stringify({ title, details }),
        signal: AbortSignal.timeout(35000),
      });
      setDraft(result.description);
    } catch (err) {
      setDraftError(err instanceof MarketError ? message(err) : "生成に失敗しました。再試行するか、説明を手入力してください。");
    } finally {
      setGenerating(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const listing = pending ?? {
      client_request_id: crypto.randomUUID(),
      title: String(fields.get("title")).trim(),
      description: String(fields.get("description")).trim(),
      price_yen: Number(fields.get("price")),
      image_url: String(fields.get("photo") ?? "").trim() || null,
    };
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      localStorage.setItem(key, JSON.stringify(listing));
      setPending(listing);
      const { item } = await market<{ item: Item }>(user, "/items", {
        method: "POST",
        body: JSON.stringify(listing),
      });
      localStorage.removeItem(key);
      if (auth.currentUser?.uid === user.uid) location.hash = "item/" + item.id;
    } catch (err) {
      if (err instanceof MarketError && err.status === 400) {
        localStorage.removeItem(key);
        setPending(null);
        setFieldErrors(err.fields ?? {});
      }
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="listing-page">
      <h1>出品する</h1>
      <form className="sell-layout" onSubmit={submit}>
        <div className="sell-photo">
          <div className="sell-preview">
            {preview.startsWith("https://") && preview !== failedPhoto
              ? <img src={preview} alt="出品写真のプレビュー" onError={() => setFailedPhoto(preview)} />
              : <span><ShopIcon name="photo" />{failedPhoto ? "写真を読み込めません" : "商品写真"}</span>}
          </div>
        <label>
          写真URL（任意・HTTPS）
          <input
            name="photo"
            type="url"
            pattern="https://.+"
            readOnly={!!pending}
            value={photo}
            onChange={(event) => {
              setPhoto(event.target.value);
              setPreview("");
              setFailedPhoto("");
            }}
            onBlur={() => setPreview(photo.trim())}
          />
        </label>
        {fieldErrors.image_url && <p role="alert">{fieldErrors.image_url}</p>}
        </div>
        <div className="sell-fields">
        <label>
          商品名
          <input
            name="title"
            required
            maxLength={100}
            readOnly={!!pending || generating}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDraft("");
              setDraftError("");
            }}
          />
        </label>
        {fieldErrors.title && <p role="alert">{fieldErrors.title}</p>}
        <label>
          説明
          <textarea
            name="description"
            required
            rows={4}
            readOnly={!!pending}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {fieldErrors.description && (
          <p role="alert">{fieldErrors.description}</p>
        )}
        {!pending && (
          <details className="draft-tools">
            <summary>AIで説明文の下書きを作る</summary>
            <label>
              特徴メモ
              <textarea rows={2} maxLength={1000} value={details} readOnly={generating}
                onChange={(e) => {
                  setDetails(e.target.value);
                  setDraft("");
                  setDraftError("");
                }}
              />
            </label>
            <button type="button" disabled={generating || busy || !title.trim() || !details.trim()} onClick={generateDraft}>
              {generating ? "生成中…" : "下書きを生成"}
            </button>
            {draftError && <p role="alert">{draftError}</p>}
            {draft && (
              <div>
                <p>下書き</p>
                <p>{draft}</p>
                <button type="button" onClick={() => { setDescription(draft); setDraft(""); }}>説明欄に反映</button>
              </div>
            )}
          </details>
        )}
        <label>
          価格（円）
          <input
            name="price"
            type="number"
            required
            min="1"
            max="4294967295"
            readOnly={!!pending}
            defaultValue={pending?.price_yen}
          />
        </label>
        {fieldErrors.price_yen && <p role="alert">{fieldErrors.price_yen}</p>}
        {error && <p role="alert">{error}</p>}
        <button className="primary-action" disabled={busy}>
          {busy ? "送信中…" : pending ? "同じ内容で再送する" : "出品する"}
        </button>
        {pending && !busy && (
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem(key);
              setPending(null);
              setError("");
            }}
          >
            別の出品として編集する
          </button>
        )}
        </div>
      </form>
    </section>
  );
}
