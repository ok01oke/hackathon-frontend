import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from "react";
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

// Run at most one refresh at a time, and only while the tab is visible.
function usePolling(enabled: boolean, refresh: (signal: AbortSignal) => Promise<void>, version = 0) {
  const run = useEffectEvent(refresh);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let running = false;
    async function tick() {
      if (running || document.hidden || controller.signal.aborted) return;
      running = true;
      try {
        await run(controller.signal);
      } finally {
        running = false;
      }
    }
    void tick();
    const timer = window.setInterval(tick, 5000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [enabled, version]);
}

export function Inbox({ user, itemId, mailbox }: { user: User; itemId?: string; mailbox?: { viewer: string; activeId?: string } }) {
  const [rows, setRows] = useState<Conversation[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [version, setVersion] = useState(0);
  const wanted = useRef(1);
  function refreshList() { setVersion((v) => v + 1); }
  usePolling(true, async (signal) => {
    try {
      const conversations: Conversation[] = [];
      let offset: number | null = 0;
      do {
        const page: InboxPage = await inbox(user, itemId, offset, signal);
        conversations.push(...page.conversations);
        offset = page.next_offset;
      } while (offset !== null && conversations.length < wanted.current && !signal.aborted);
      if (signal.aborted) return;
      setRows([...new Map(conversations.map((c) => [c.id, c])).values()]);
      setNext(offset);
      setError("");
    } catch (err) {
      if (!signal.aborted) setError(message(err));
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, version);
  const selected = rows.find((row) => row.id === mailbox?.activeId);
  const list = (
    <section className="inbox-page">
      <div className="page-actions"><h2>{itemId ? "この商品への問い合わせ" : "DM一覧"}</h2>
      </div>
      {error && <p role="alert">{error} <button onClick={refreshList}>再試行</button></p>}
      {loading && <p>読み込み中…</p>}
      {!loading && !error && !rows.length && <p className="empty-inbox">会話はまだありません。</p>}
      <ul className="conversation-list">
        {rows.map((c) => (
          <li key={c.id}>
            <a href={"#dm/" + c.id} aria-current={c.id === mailbox?.activeId ? "page" : undefined}>
              <span className="person-icon"><ShopIcon name="user" /></span>
              <div className="conversation-summary">
                <strong>{c.counterpart.display_name}</strong>
                <span>{c.item.title}</span>
                <p>{c.latest_message.body}</p>
              </div>
              <span className="conversation-arrow" aria-hidden="true">›</span>
            </a>
          </li>
        ))}
      </ul>
      {next !== null && (
        <button disabled={loading} onClick={() => { wanted.current = next + 1; setLoading(true); refreshList(); }}>
          続きを表示
        </button>
      )}
    </section>
  );
  if (!mailbox) return list;
  return (
    <div className="mailbox">
      {list}
      {mailbox.activeId ? (
        <Thread key={mailbox.activeId} user={user} viewer={mailbox.viewer}
          target={{ conversation: mailbox.activeId }} context={selected}
          onSent={refreshList} />
      ) : (
        <div className="mailbox-prompt"><ShopIcon name="chat" />
          <p>{!loading && !rows.length && !error ? "商品詳細から出品者に質問できます" : "会話を選んでください"}</p>
        </div>
      )}
    </div>
  );
}

type Target = { conversation: string } | { item: string; available: boolean };
export function Thread({
  user,
  viewer,
  target,
  context,
  onSent,
}: {
  user: User;
  viewer: string;
  target: Target;
  context?: Conversation;
  onSent?: () => void;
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
  const history = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const [pollError, setPollError] = useState("");
  const [pollVersion, setPollVersion] = useState(0);
  const latest = rows[rows.length - 1]?.id;
  useEffect(() => {
    const pane = history.current;
    if (pane && followLatest.current) pane.scrollTop = pane.scrollHeight;
  }, [latest, expanded]);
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
  usePolling(ready && !busy && (!itemId || expanded), async (signal) => {
    try {
      const actual = id ?? (await inbox(user, itemId, 0, signal)).conversations[0]?.id;
      if (actual) {
        const path = "/conversations/" + actual + "/messages";
        let page = await market<HistoryPage>(user, path, { signal });
        let updates = page.messages;
        // Bridge multiple pages if the tab was away for a long time.
        while (latest && page.next_before && !updates.some((m) => m.id === latest)) {
          page = await market<HistoryPage>(user, path + "?before=" + encodeURIComponent(page.next_before), { signal });
          updates = [...page.messages, ...updates];
        }
        if (signal.aborted) return;
        setId(actual);
        if (!latest) setBefore(page.next_before);
        setRows((prev) => {
          const seen = new Set(prev.map((m) => m.id));
          const additions = updates.slice(latest ? updates.findIndex((m) => m.id === latest) + 1 : 0)
            .filter((m) => !seen.has(m.id));
          return additions.length ? [...prev, ...additions] : prev;
        });
      }
      if (!signal.aborted) setPollError("");
    } catch (err) {
      if (!signal.aborted) setPollError(message(err));
    }
  }, pollVersion);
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
      followLatest.current = true;
      setDraft("");
      setUncertain(false);
      setRows((prev) => [...prev, result.message]);
      onSent?.();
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
  const sendLabel = busy ? "処理中…" : uncertain ? "再送する" : "メッセージを送信";
  if (itemId && !available && !id && ready && !draft && !error)
    return <p>販売終了のため、新しい質問は送れません</p>;
  return (
    <>
      {itemId && <button className="ask" aria-expanded={expanded} aria-controls="item-chat" onClick={() => setExpanded(!expanded)}>
        <ShopIcon name="chat" />{id ? "会話を開く" : available ? "出品者に質問する" : "問い合わせ履歴を確認"}
      </button>}
      <section className="thread" id={itemId ? "item-chat" : undefined} hidden={!!itemId && !expanded && !error}>
      {itemId && <div className="thread-nav"><a href="#dm">‹ DM一覧へ</a></div>}
      <div className="page-actions">
        <div><h2>{itemId ? "出品者への問い合わせ" : context?.counterpart.display_name ?? "会話"}</h2>
          {context && <a className="chat-item" href={"#item/" + context.item.id}><ShopIcon name="box" />{context.item.title}</a>}</div>

      </div>
      {uncertain && (
        <p role="alert">
          送信結果を確認できません。最新の履歴を確認してください。
        </p>
      )}
      {error && <p role="alert">{error} {!ready && <button onClick={reload}>再試行</button>}</p>}
      {pollError && <p role="alert">{pollError} <button onClick={() => setPollVersion((v) => v + 1)}>再試行</button></p>}

      <div className="history-pane" ref={history} onScroll={(event) => {
        const pane = event.currentTarget;
        followLatest.current = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 32;
      }}>
      {before && (
        <button disabled={busy || !ready} onClick={earlier}>
          以前のメッセージ
        </button>
      )}
      {!ready && !error && <p>履歴を読み込み中…</p>}
      {ready && !rows.length && <p>会話はまだありません。</p>}
      <ol className="chat-log">
        {rows.map((m) => (
          <li key={m.id} className={m.sender_id === viewer ? "outgoing" : "incoming"}>
            <strong>{m.sender_id === viewer ? "自分" : "相手"}</strong>{" "}
            <time dateTime={m.created_at}>
              {new Date(m.created_at).toLocaleString("ja-JP", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </time>
            <p className="description">{m.body}</p>
          </li>
        ))}
      </ol>
      </div>
      {(ready || draft) && (id || available || draft) && (
        <form className="message-composer" onSubmit={send}>
          <label>
            メッセージ
            <textarea
              value={draft}
              disabled={busy || blocked}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="メッセージを入力…"
              rows={2}
              required
            />
          </label>
          <button className="primary-action dm-icon" aria-label={sendLabel} title={sendLabel}
            disabled={!ready || busy || blocked || !draft.trim()}>
            {uncertain || busy ? sendLabel : <ShopIcon name="send" />}
          </button>
        </form>
      )}
    </section>
    </>
  );
}
