import { useEffect, useState } from "react";
import SignupForm from "./SignupForm";

import { onAuthStateChanged, type User } from "firebase/auth";
import { auth } from "./lib/firebase";
import ProfilePanel from "./ProfilePanel";

function App() {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);

  async function checkHealth() {
    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        "https://hackathon-backend-837697756080.us-central1.run.app/sample",
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      setMessage(data.message);
    } catch {
      setMessage("接続できませんでした");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main>
      <h1>ハッカソン接続テスト</h1>
      {user === undefined ? <p>ログイン状態を確認中…</p> :
        user ? <ProfilePanel key={user.uid} user={user} /> : <SignupForm />}
      <button onClick={checkHealth} disabled={loading}>
        {loading ? "取得中…" : "DBのデータを取得"}
      </button>
      <p role="status">{message}</p>
    </main>
  );
}

export default App;
