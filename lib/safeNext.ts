// Only allow same-site relative paths for a post-login "next" redirect --
// reject absolute/protocol-relative URLs so it can't become an open redirect.
export function safeNext(raw: string | string[] | null | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value && value.startsWith("/") && !value.startsWith("//")) {
    return value;
  }
  return "/";
}
