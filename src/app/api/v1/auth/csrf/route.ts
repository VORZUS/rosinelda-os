import { csrfCookie, jsonResponse, newCsrfToken } from "@/server/auth/http";

export async function GET() {
  const token = newCsrfToken();
  const secure = process.env.NODE_ENV === "production";
  return jsonResponse(
    { token },
    200,
    { "set-cookie": csrfCookie(token, secure) },
  );
}
