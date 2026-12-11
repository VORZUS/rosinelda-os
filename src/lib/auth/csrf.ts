export async function fetchCsrfToken() {
  const response = await fetch("/api/v1/auth/csrf", {
    cache: "no-store",
    credentials: "same-origin",
  });
  const result: unknown = await response.json();
  if (
    !response.ok ||
    typeof result !== "object" ||
    result === null ||
    !("token" in result) ||
    typeof result.token !== "string"
  ) {
    throw new Error("No se pudo preparar la solicitud segura.");
  }
  return result.token;
}
