import { useState, type FormEvent } from "react";
import { FirebaseError } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { auth } from "./lib/firebase";

export default function SignupForm() {
  const [isLogin, setIsLogin] = useState(true);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const action = isLogin ? "ログイン" : "登録";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    setSubmitting(true);
    setMessage("");

    try {
      const authenticate = isLogin
        ? signInWithEmailAndPassword
        : createUserWithEmailAndPassword;
      const { user } = await authenticate(auth, email, password);
      form.reset();
      setMessage(`${action}しました：${user.email}`);
    } catch (error) {
      const code = error instanceof FirebaseError ? error.code : "unknown";
      setMessage(`${action}できませんでした（${code}）`);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <h2>{isLogin ? "ログイン" : "アカウント登録"}</h2>

      <label>
        メールアドレス
        <input name="email" type="email" autoComplete="email" required />
      </label>
      <label>
        パスワード
        <input
          name="password"
          type="password"
          autoComplete={isLogin ? "current-password" : "new-password"}
          minLength={6}
          required
        />
      </label>

      <button className="primary-action" type="submit" disabled={submitting}>
        {submitting ? `${action}中…` : `${action}する`}
      </button>
      <button
        className="text-action"
        type="button"
        disabled={submitting}
        onClick={() => {
          setIsLogin(!isLogin);
          setMessage("");
        }}
      >
        {isLogin ? "新規登録に切り替える" : "ログインに切り替える"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
