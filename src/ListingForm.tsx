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
    <section>
      <h2>出品する</h2>
      <form onSubmit={submit}>
        <label>
          商品名
          <input
            name="title"
            required
            maxLength={100}
            readOnly={!!pending}
            defaultValue={pending?.title}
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
            defaultValue={pending?.description}
          />
        </label>
        {fieldErrors.description && (
          <p role="alert">{fieldErrors.description}</p>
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
        <label>
          写真URL（任意・HTTPS）
          <input
            name="photo"
            type="url"
            pattern="https://.+"
            readOnly={!!pending}
            defaultValue={pending?.image_url ?? ""}
          />
        </label>
        {fieldErrors.image_url && <p role="alert">{fieldErrors.image_url}</p>}
        {error && <p role="alert">{error}</p>}
        <button disabled={busy}>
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
      </form>
    </section>
  );
}
