/** Typed same-origin API client used by authenticated admin features. */
export async function adminApi<T = unknown>(url: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
  });
  const data: unknown = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data
        ? errorText((data as { error?: unknown }).error) || `Request failed (${response.status})`
        : `Request failed (${response.status})`;
    throw new Error(message);
  }
  return data as T;
}

/** Read a server-provided error message without stringifying arbitrary objects. */
function errorText(value: unknown): string {
  return typeof value === "string" ? value : "";
}
