import React from "react";
import { PHOTOS, SCHEME_PHOTO, type PhotoId } from "@/lib/photos";

/**
 * Decorative: the photo sets the scene and adds no information, so alt is empty.
 * Both sizes are ready-made files, so no server has to resize images per visit.
 */
export function PersonPhoto({ photo, scheme = "", className = "", sizes, priority = false }: {
  photo?: PhotoId;
  scheme?: string;
  className?: string;
  sizes: string;
  priority?: boolean;
}) {
  const id = photo ?? SCHEME_PHOTO[scheme] ?? "harvest";
  return (
    <div className={`relative overflow-hidden bg-brand-soft ${className}`}>
      <img
        srcSet={`/people/${id}-480.webp 480w, /people/${id}-960.webp 960w`}
        sizes={sizes}
        src={`/people/${id}-960.webp`}
        alt=""
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className="photo absolute inset-0 h-full w-full object-cover"
        style={{ objectPosition: PHOTOS[id].focus }}
      />
      <span className="absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-ink/10" />
    </div>
  );
}
