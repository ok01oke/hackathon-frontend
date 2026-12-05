import { useEffect, useRef, useState } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "./lib/firebase";
import SignupForm from "./SignupForm";
import ProfilePanel from "./ProfilePanel";
import { Inbox, Thread } from "./DirectMessages";
import Product from "./Product";
import Catalog from "./Catalog";
import ListingForm from "./ListingForm";
import "./market.css";
import "./shop.css";

function Marketplace({ user }: { user: User | null }) {
  const [profileId, setProfileId] = useState<string | null>(null);
  const [route, setRoute] = useState(location.hash.slice(1));
  const account = useRef<HTMLDialogElement>(null);
  function openAccount() { account.current?.showModal(); }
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
    <div className="market shop">
      <header className="shop-header">
        <div className="shop-bar">
          <a className="shop-brand" href="#items" aria-label="のきさきの商品一覧">
            <svg aria-hidden="true" width="32" height="38" viewBox="3 0 34 40" fill="none">
      <path d="M9 20v11h22V20M16 31v-7h8v7" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
      <path d="M10 10h20l5 8c0 4-5 5-7.5 2-2.5 3-5 3-7.5 0-2.5 3-5 3-7.5 0C10 23 5 22 5 18l5-8Z" fill="#eed2bc" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/>
      <path d="m16 10-3.5 10M24 10l3.5 10" stroke="currentColor" strokeWidth="1.5"/>
     </svg> のきさき
          </a>
          <nav aria-label="メインメニュー">
            <a href="#items">商品一覧</a><a href="#dm">DM一覧</a>
            <a href="#sell">出品</a><button onClick={openAccount}>アカウント</button>
          </nav>
        </div>
      </header>
      <dialog ref={account} className="shop-dialog" aria-label="アカウント">
        <form method="dialog" className="dialog-close"><button aria-label="閉じる">×</button></form>
        {user ? <ProfilePanel user={user} onProfile={setProfileId} /> : <SignupForm />}
        <details>
          <summary>接続テスト</summary>
          <button onClick={checkSample}>DBのデータを取得</button>
          <p role="status">{sample}</p>
        </details>
      </dialog>
      <main className="shop-main">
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
          <p>DMにはログインとプロフィール登録が必要です。 <button onClick={openAccount}>アカウントを開く</button></p>
        )
      ) : id ? (
        <Product key={id} id={id} user={user} profileId={profileId} openAccount={openAccount} />
      ) : route === "sell" ? (
        user && profileId ? (
          <ListingForm user={user} />
        ) : (
          <p>出品にはログインとプロフィール登録が必要です。 <button onClick={openAccount}>アカウントを開く</button></p>
        )
      ) : (
        <Catalog user={user} />
      )}
      </main>
    </div>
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
