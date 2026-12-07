import { useEffect, useState, type FormEvent } from "react";
import { signOut, type User } from "firebase/auth";
import ShopIcon from "./ShopIcon";
import { auth } from "./lib/firebase";

type Profile = { id: string; display_name: string; created_at: string };
const apiBase =
  import.meta.env.VITE_API_BASE_URL ??
  "https://hackathon-backend-837697756080.us-central1.run.app";

async function requestProfile(
  user: User,
  signal?: AbortSignal,
  name?: string,
): Promise<Profile | null> {
  const token = await user.getIdToken();
  const creating = name !== undefined;
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  if (creating) headers.set("Content-Type", "application/json");
  const response = await fetch(apiBase + (creating ? "/me/profile" : "/me"), {
    method: creating ? "POST" : "GET",
    headers,
    body: creating ? JSON.stringify({ display_name: name }) : undefined,
    signal,
    cache: "no-store",
  });
  if (!response.ok) {
    const error = (await response.json().catch(() => null))?.error;
    if (response.status === 401 && error?.code === "UNAUTHENTICATED") {
      throw new Error(
        "認証できませんでした。ログアウトして再度ログインしてください。",
      );
    }
    throw new Error(
      error?.message ||
        `プロフィールの通信に失敗しました（HTTP ${response.status}）`,
    );
  }
  const data = await response.json();
  return data.profile;
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "通信に失敗しました";
}

export default function ProfilePanel({
  user,
  onProfile,
}: {
  user: User;
  onProfile: (id: string | null) => void;
}) {
  const [profile, setProfile] = useState<Profile | null>();
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    requestProfile(user, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setProfile(value);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorText(err));
      });
    return () => controller.abort();
  }, [user, attempt]);

  useEffect(() => {
    onProfile(profile?.id ?? null);
  }, [profile, onProfile]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setError("");
    setSaving(true);
    try {
      setProfile(await requestProfile(user, undefined, name.trim()));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="profile-view">
      <h2>アカウント</h2>
      <div className="profile-identity">
        <span className="person-icon"><ShopIcon name="user" /></span>
        <div>{profile && <strong>{profile.display_name}</strong>}<p>{user.email}</p></div>
      </div>
      {profile === undefined &&
        (error ? (
          <button
            onClick={() => {
              setError("");
              setAttempt(attempt + 1);
            }}
          >
            再読み込み
          </button>
        ) : (
          <p>プロフィールを確認中…</p>
        ))}
      {profile === null && (
        <form onSubmit={save}>
          <label>
            表示名{" "}
            <input
              maxLength={50}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button className="primary-action" disabled={saving}>
            {saving ? "登録中…" : "プロフィールを登録"}
          </button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      <button className="text-action"
        onClick={() => signOut(auth).catch((err) => setError(errorText(err)))}
      >
        ログアウト
      </button>
    </section>
  );
}
