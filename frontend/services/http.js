export async function request(path, method = "GET", body) {
  const response = await fetch("/api" + path, {
    method,
    cache: "no-store",
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: JSON.stringify(body),
  });
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && !path.startsWith("/auth/"))
      window.location.replace("/");
    if (response.status === 403 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("permissions-changed"));
    const fallback = {
      403: "Your role does not allow this action.",
      404: "Record not found.",
      429: "Too many requests. Please try again later.",
    };
    throw Object.assign(
      new Error(
        data?.message ||
          fallback[response.status] ||
          "Could not complete request. Check the server.",
      ),
      { status: response.status },
    );
  }
  return data;
}
