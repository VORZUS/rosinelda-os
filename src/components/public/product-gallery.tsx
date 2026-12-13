import type { ReactNode } from "react";
import { AutoplayFilm } from "./autoplay-film";

export function ProductGallery({ children, title, video, poster, description }: {
  children: ReactNode;
  title: string;
  video?: string;
  poster?: string;
  description?: string | null;
}) {
  if (!video) return children;

  return (
    <AutoplayFilm presentation="product" title={title} source={video} poster={poster} description={description}>
      {children}
    </AutoplayFilm>
  );
}
