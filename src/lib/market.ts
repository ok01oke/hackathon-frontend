import type { User } from "firebase/auth";

export type Item = {
  id: string;
  title: string;
  price_yen: number;
  image_url: string | null;
  viewer_status: "available" | "sold_out" | "purchased";
  created_at: string;
};
export type Detail = Item & {
  description: string;
  seller: { id: string; display_name: string };
};
export type Listing = {
  client_request_id: string;
  title: string;
  description: string;
  price_yen: number;
  image_url: string | null;
};

export class MarketError extends Error {
  status: number;
  code?: string;
  fields?: Record<string, string>;
  constructor(
    message: string,
    status: number,
    code?: string,
    fields?: Record<string, string>,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export async function market<T>(
  user: User | null,
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (user) headers.set("Authorization", "Bearer " + (await user.getIdToken()));
  if (options.body) headers.set("Content-Type", "application/json");
  const base =
    import.meta.env.VITE_API_BASE_URL ??
    "https://hackathon-backend-837697756080.us-central1.run.app";
  const res = await fetch(base + path, {
    ...options,
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    const error = (await res.json().catch(() => null))?.error;
    const message =
      Object.values(error?.field_errors ?? {}).join(" ") || error?.message;
    throw new MarketError(
      message || `通信に失敗しました（HTTP ${res.status}）`,
      res.status,
      error?.code,
      error?.field_errors,
    );
  }
  return res.json();
}

export const yen = (price: number) => price.toLocaleString("ja-JP") + " 円";
export const statusText = {
  available: "販売中",
  purchased: "購入済み",
  sold_out: "売り切れ",
};
export function message(err: unknown) {
  return err instanceof Error ? err.message : "通信に失敗しました";
}
