import { useEffect, useRef, useState, type FormEvent } from "react";
import type { User } from "firebase/auth";
import ShopIcon from "./ShopIcon";
import { market, MarketError, message } from "./lib/market";

type ChatMessage = {
  id: string;
  sender_id: string;
  body: string;
  created_at: string;
};
type Conversation = {
  id: string;
  item: { id: string; title: string };
  counterpart: { display_name: string };
  latest_message: Omit<ChatMessage, "sender_id">;
};
type InboxPage = { conversations: Conversation[]; next_offset: number | null };
type HistoryPage = { messages: ChatMessage[]; next_before: string | null };
function inbox(user: User, itemId?: string, offset = 0, signal?: AbortSignal) {
  const params = new URLSearchParams({ offset: String(offset) });
  if (itemId) params.set("item_id", itemId);
  return market<InboxPage>(user, "/conversations?" + params, { signal });
}

export function Inbox({ user, itemId }: { user: User; itemId?: string }) {
  const [rows, setRows] = useState<Conversation[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState({ offset: 0 });
  useEffect(() => {
    const controller = new AbortController();
    inbox(user, itemId, request.offset, controller.signal)
      .then((page) => {
        if (controller.signal.aborted) return;
        setRows((prev) =>
          request.offset === 0
            ? page.conversations
            : [
                ...prev,
                ...page.conversations.filter(
                  (c) => !prev.some((old) => old.id === c.id),
                ),
              ],
        );
        setNext(page.next_offset);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(message(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [request, user, itemId]);
  function load(offset: number) {
    if (offset === 0) {
      setRows([]);
      setNext(null);
    }
    setError("");
    setLoading(true);
    setRequest({ offset });
  }
  return (
    <section>
      <h2>{itemId ? "この商品への問い合わせ" : "DM一覧"}</h2>
      <button onClick={() => load(0)}>一覧を更新</button>
      {error && <p role="alert">{error}</p>}
      {loading && <p>読み込み中…</p>}
      {!loading && !error && !rows.length && <p>会話はまだありません。</p>}
      <ul>
        {rows.map((c) => (
          <li key={c.id}>
            <a href={"#dm/" + c.id}>
              {c.item.title} · {c.counterpart.display_name}
            </a>
            <p>{c.latest_message.body}</p>
          </li>
        ))}
      </ul>
      {next !== null && (
        <button disabled={loading} onClick={() => load(next)}>
          続きを表示
        </button>
      )}
    </section>
  );
}

type Target = { conversation: string } | { item: string; available: boolean };
export function Thread({
  user,
  viewer,
  target,
}: {
  user: User;
  viewer: string;
  target: Target;
}) {
  const [expanded, setExpanded] = useState(false);
  const initialId = "conversation" in target ? target.conversation : null;
  const itemId = "item" in target ? target.item : undefined;
  const available = "item" in target && target.available;
  const [id, setId] = useState<string | null>(initialId);
  const [rows, setRows] = useState<ChatMessage[]>([]);
  const [before, setBefore] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const lifetime = useRef<AbortSignal | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    lifetime.current = signal;
    async function load() {
      const actual =
        initialId ??
        (await inbox(user, itemId, 0, signal)).conversations[0]?.id ??
        null;
      const page = actual
        ? await market<HistoryPage>(
            user,
            "/conversations/" + actual + "/messages",
            { signal },
          )
        : { messages: [], next_before: null };
      if (!signal.aborted) {
        setId(actual);
        setRows(page.messages);
        setBefore(page.next_before);
        setReady(true);
      }
    }
    load().catch((err) => {
      if (!signal.aborted) setError(message(err));
    });
    return () => {
      controller.abort();
    };
  }, [user, itemId, initialId, refresh]);
  function reload() {
    setReady(false);
    setError("");
    setRefresh((n) => n + 1);
  }
  async function earlier() {
    if (!id || !before || busy) return;
    const signal = lifetime.current;
    if (!signal || signal.aborted) return;
    setBusy(true);
    setError("");
    try {
      const page = await market<HistoryPage>(
        user,
        "/conversations/" +
          id +
          "/messages?before=" +
          encodeURIComponent(before),
      );
      if (!signal.aborted) {
        setRows((prev) => [...page.messages, ...prev]);
        setBefore(page.next_before);
      }
    } catch (err) {
      if (!signal.aborted) setError(message(err));
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  async function send(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy || blocked || !draft.trim()) return;
    const signal = lifetime.current;
    if (!signal || signal.aborted) return;
    setBusy(true);
    setError("");
    try {
      const result = await market<{
        conversation_id: string;
        message: ChatMessage;
      }>(
        user,
        id
          ? "/conversations/" + id + "/messages"
          : "/items/" + itemId + "/messages",
        { method: "POST", body: JSON.stringify({ body: draft }) },
      );
      if (signal.aborted) return;
      setId(result.conversation_id);
      setDraft("");
      setUncertain(false);
      setRows((prev) => [...prev, result.message]);
    } catch (err) {
      if (signal.aborted) return;
      if (!(err instanceof MarketError) || err.status >= 500) {
        setUncertain(true);
        reload();
      } else {
        setError(message(err));
        if (
          [
            "OWN_ITEM",
            "ITEM_NOT_FOUND",
            "CONVERSATION_NOT_FOUND",
            "ITEM_SOLD_OUT",
          ].includes(err.code ?? "")
        )
          setBlocked(true);
      }
    } finally {
      if (!signal.aborted) setBusy(false);
    }
  }
  if (itemId && !available && !id && ready && !draft && !error)
    return <p>販売終了のため、新しい質問は送れません</p>;
  return (
    <>
      {itemId && <button className="ask" aria-expanded={expanded} aria-controls="item-chat" onClick={() => setExpanded(!expanded)}>
        <ShopIcon name="chat" />{id ? "会話を開く" : available ? "出品者に質問する" : "問い合わせ履歴を確認"}
      </button>}
      <section className="thread" id={itemId ? "item-chat" : undefined} hidden={!!itemId && !expanded && !error}>
      <h2>{itemId ? "出品者への問い合わせ" : "会話"}</h2>
      <a href="#dm">DM一覧へ</a>
      {uncertain && (
        <p role="alert">
          送信結果を確認できません。最新の履歴を確認してください。
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} onClick={reload}>
        履歴を更新
      </button>
      {before && (
        <button disabled={busy || !ready} onClick={earlier}>
          以前のメッセージ
        </button>
      )}
      {!ready && !error && <p>履歴を読み込み中…</p>}
      {ready && !rows.length && <p>会話はまだありません。</p>}
      <ol>
        {rows.map((m) => (
          <li key={m.id}>
            <strong>{m.sender_id === viewer ? "自分" : "相手"}</strong>{" "}
            <time dateTime={m.created_at}>
              {new Date(m.created_at).toLocaleString("ja-JP")}
            </time>
            <p className="description">{m.body}</p>
          </li>
        ))}
      </ol>
      {(ready || draft) && (id || available || draft) && (
        <form onSubmit={send}>
          <label>
            メッセージ
            <textarea
              value={draft}
              disabled={busy || blocked}
              onChange={(e) => setDraft(e.target.value)}
              rows={3}
              required
            />
          </label>
          <button disabled={!ready || busy || blocked || !draft.trim()}>
            {busy
              ? "処理中…"
              : uncertain
                ? "再送する"
                : id
                  ? "返信する"
                  : "質問を送る"}
          </button>
        </form>
      )}
    </section>
    </>
  );
}
