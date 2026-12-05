import { useEffect, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "./lib/firebase";
import SignupForm from "./SignupForm";
import ProfilePanel from "./ProfilePanel";
import { Inbox, Thread } from "./DirectMessages";
import Product from "./Product";
import Catalog from "./Catalog";
import ListingForm from "./ListingForm";
import "./market.css";

function Marketplace({ user }: { user: User | null }) {
  const [profileId, setProfileId] = useState<string | null>(null);
  const [route, setRoute] = useState(location.hash.slice(1));
  const [sample, setSample] = useState("");
  useEffect(() => {
    const navigate = () => setRoute(location.hash.slice(1));
    window.addEventListener("hashchange", navigate);
    return () => window.removeEventListener("hashchange", navigate);
  }, []);
  const id = /^item\/(\d+)$/.exec(route)?.[1];
  const threadId = /^dm\/(\d+)$/.exec(route)?.[1];
  async function checkSample() {
    try {
      const base =
        import.meta.env.VITE_API_BASE_URL ??
        "https://hackathon-backend-837697756080.us-central1.run.app";
      const res = await fetch(base + "/sample");
      if (!res.ok) throw new Error();
      setSample((await res.json()).message);
    } catch {
      setSample("接続できませんでした");
    }
  }
  return (
    <main className="market">
      <header>
        <h1>フリマ</h1>
        <nav>
          <a href="#items">商品一覧</a>
          <a href="#sell">出品する</a>
          <a href="#dm">DM一覧</a>
        </nav>
      </header>
      {user ? (
        <ProfilePanel user={user} onProfile={setProfileId} />
      ) : (
        <SignupForm />
      )}
      {route === "dm" || threadId ? (
        user && profileId ? (
          threadId ? (
            <Thread
              key={threadId}
              user={user}
              viewer={profileId}
              target={{ conversation: threadId }}
            />
          ) : (
            <Inbox user={user} />
          )
        ) : (
          <p>DMにはログインとプロフィール登録が必要です。</p>
        )
      ) : id ? (
        <Product key={id} id={id} user={user} profileId={profileId} />
      ) : route === "sell" ? (
        user && profileId ? (
          <ListingForm user={user} />
        ) : (
          <p>出品にはログインとプロフィール登録が必要です。</p>
        )
      ) : (
        <Catalog user={user} />
      )}
      <details>
        <summary>接続テスト</summary>
        <button onClick={checkSample}>DBのデータを取得</button>
        <p role="status">{sample}</p>
      </details>
    </main>
  );
}
export default function App() {
  const [user, setUser] = useState<User | null>();
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return user === undefined ? (
    <p>ログイン状態を確認中…</p>
  ) : (
    <Marketplace key={user?.uid ?? "anonymous"} user={user} />
  );
}
