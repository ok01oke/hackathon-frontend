import ShopIcon from "./ShopIcon";
import { auth } from "./lib/firebase";
import { getDownloadURL, getStorage, ref, uploadBytes } from "firebase/storage";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import {
  market,
  MarketError,
  message,
  type Item,
  type Listing,
} from "./lib/market";

async function draftPhoto(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const scale = Math.min(1, 1024 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("写真を変換できませんでした");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
}

type ListingDraft = { title?: string; description: string };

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
  const [draft, setDraft] = useState<ListingDraft | null>(null);
  const [draftError, setDraftError] = useState("");
  const [generating, setGenerating] = useState(false);

  const [photo, setPhoto] = useState(pending?.image_url ?? "");
  const [preview, setPreview] = useState(pending?.image_url ?? "");
  const [failedPhoto, setFailedPhoto] = useState("");

  const draftTools = useRef<HTMLDetailsElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<{ file: File; path: string; url: string } | null>(null);
  const [photoError, setPhotoError] = useState("");
  const [uploading, setUploading] = useState(false);
  const uploadAttempt = useRef("");
  const locked = busy || !!pending;
  const image = selected ? selected.url : preview.startsWith("https://") ? preview : "";

  useEffect(() => {
    if (!selected) return;
    return () => URL.revokeObjectURL(selected.url);
  }, [selected]);

  function choose(files: FileList | null) {
    if (locked || generating || !files?.length) return;
    const file = files[0];
    if (files.length !== 1 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)
        || !file.size || file.size > 5 * 1024 * 1024) {
      setPhotoError("JPEG・PNG・WebPの写真を1枚選んでください（5 MiBまで）。");
      return;
    }
    setDraft(null);
    setDraftError("");
    if (draftTools.current) draftTools.current.open = true;
    setSelected({ file, url: URL.createObjectURL(file), path: "item-images/" + user.uid + "/" + crypto.randomUUID() });
    setPhoto("");
    setPreview("");
    setPhotoError("");
    setFailedPhoto("");
  }

  async function uploadPhoto(selection: NonNullable<typeof selected>) {
    const object = ref(getStorage(auth.app), selection.path);
    // A previous upload may have succeeded before its response was lost.
    if (uploadAttempt.current === selection.path) {
      try {
        return await getDownloadURL(object);
      } catch (err) {
        if (!(err && typeof err === "object" && "code" in err && err.code === "storage/object-not-found")) throw err;
      }
    }
    uploadAttempt.current = selection.path;
    await uploadBytes(object, selection.file, { contentType: selection.file.type });
    return getDownloadURL(object);
  }

  async function generateDraft() {
    setGenerating(true);
    setDraftError("");
    setDraft(null);
    try {
      const image = selected ? await draftPhoto(selected.url) : undefined;
      const result = await market<ListingDraft>(user, "/items/description-draft", {
        method: "POST",
        body: JSON.stringify({ title, details, image }),
        signal: AbortSignal.timeout(35000),
      });
      setDraft(result);
    } catch (err) {
      setDraftError(err instanceof MarketError ? message(err) : "生成に失敗しました。再試行するか、説明を手入力してください。");
    } finally {
      setGenerating(false);
    }
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fields = new FormData(e.currentTarget);
    const listing = pending ? { ...pending } : {
      client_request_id: crypto.randomUUID(),
      title: String(fields.get("title")).trim(),
      description: String(fields.get("description")).trim(),
      price_yen: Number(fields.get("price")),
      image_url: photo.trim() || null,
    };
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      if (selected && !pending) {
        setUploading(true);
        try {
          listing.image_url = await uploadPhoto(selected);
        } catch {
          setPhotoError("写真を保存できませんでした。通信を確認して、もう一度出品してください。");
          return;
        } finally {
          setUploading(false);
        }
        setPhotoError("");
      }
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
          <input ref={picker} type="file" hidden accept="image/jpeg,image/png,image/webp"
            onChange={(e) => { choose(e.target.files); e.target.value = ""; }} />
          <button type="button" className="sell-preview photo-picker" disabled={locked || generating}
            aria-label={image ? "商品写真を変更" : "商品写真を選択"}
            onClick={() => picker.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); choose(e.dataTransfer.files); }}>
            {image && image !== failedPhoto
              ? <img src={image} alt="出品写真のプレビュー" onError={() => setFailedPhoto(image)} />
              : <span><ShopIcon name="photo" />{failedPhoto ? "写真を読み込めません" : "写真を選ぶ／ここにドロップ"}</span>}
          </button>
          <small>商品写真は任意です。JPEG・PNG・WebP、1枚5 MiBまで。</small>
          {(selected || photo) && !locked && <button type="button" disabled={generating} onClick={() => {
            setDraft(null); setDraftError("");
            setSelected(null); setPhoto(""); setPreview(""); setFailedPhoto(""); setPhotoError("");
          }}>写真を外す</button>}
          {!selected && <details><summary>画像URLを使う</summary>
            <label>写真URL（HTTPS）
              <input name="photo" type="url" pattern="https://.+" readOnly={locked} value={photo}
                onChange={(e) => { setPhoto(e.target.value); setPreview(""); setFailedPhoto(""); setPhotoError(""); }}
                onBlur={() => setPreview(photo.trim())} />
            </label>
          </details>}
          {photoError && <p role="alert">{photoError}</p>}
        {fieldErrors.image_url && <p role="alert">{fieldErrors.image_url}</p>}
        </div>
        <div className="sell-fields">
        <label>
          商品名
          <input
            name="title"
            required
            maxLength={100}
            readOnly={locked || generating}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              setDraft(null);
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
            readOnly={locked}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </label>
        {fieldErrors.description && (
          <p role="alert">{fieldErrors.description}</p>
        )}
        {!pending && (
          <details ref={draftTools} className="draft-tools">
            <summary>AIで商品名と説明文を作る</summary>
            <label>
              特徴メモ{selected ? "（任意）" : ""}
              <textarea rows={2} maxLength={1000} value={details} readOnly={generating}
                onChange={(e) => {
                  setDetails(e.target.value);
                  setDraft(null);
                  setDraftError("");
                }}
              />
            </label>
            <button type="button" disabled={generating || busy || (!selected && (!title.trim() || !details.trim()))} onClick={generateDraft}>
              {generating ? "生成中…" : selected ? "写真から商品名と説明文を作る" : "下書きを生成"}
            </button>
            {draftError && <p role="alert">{draftError}</p>}
            {draft && (
              <div>
                {draft.title && <>
                  <strong>商品名の候補</strong>
                  <p>{draft.title}</p>
                  <button type="button" disabled={busy || title === draft.title} onClick={() => setTitle(draft.title ?? "")}>商品名に反映</button>
                </>}
                <p><strong>説明文の候補</strong></p>
                <p>{draft.description}</p>
                <button type="button" disabled={busy || description === draft.description} onClick={() => setDescription(draft.description)}>説明欄に反映</button>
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
            readOnly={locked}
            defaultValue={pending?.price_yen}
          />
        </label>
        {fieldErrors.price_yen && <p role="alert">{fieldErrors.price_yen}</p>}
        {error && <p role="alert">{error}</p>}
        <button className="primary-action" disabled={busy}>
          {uploading ? "写真を保存中…" : busy ? "送信中…" : pending ? "同じ内容で再送する" : "出品する"}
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
