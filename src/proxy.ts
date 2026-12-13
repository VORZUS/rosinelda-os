export const config = { matcher: "/catalogo/copa-ficticia-qa-jurado-2026" };

export function proxy() {
  return new Response("Producto no encontrado", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex" },
  });
}
