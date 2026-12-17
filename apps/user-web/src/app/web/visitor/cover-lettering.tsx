"use client";

import { useState, type ReactNode } from "react";

const lettering = {
  motto: { src: "/assets/tongxin/garden-motto.png", width: 880, height: 327 },
  introduction: { src: "/assets/tongxin/garden-introduction.svg", width: 322, height: 110 },
  together: { src: "/assets/tongxin/garden-together.svg", width: 590, height: 82 },
};

export function CoverLettering({ art, children }: {
  art: keyof typeof lettering;
  children: ReactNode;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={`cover-lettering cover-${art}`} data-loaded={loaded}>
      {children}
      <img aria-hidden="true" alt="" {...lettering[art]}
        ref={image => {
          // A cached title may finish loading before React hydrates the page.
          if (image?.complete && image.naturalWidth > 0) setLoaded(true);
        }}
        onLoad={() => setLoaded(true)} onError={() => setLoaded(false)} />
    </div>
  );
}
