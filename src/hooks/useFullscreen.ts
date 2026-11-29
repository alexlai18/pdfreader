import { useCallback, useEffect, useState, type RefObject } from 'react';

// iPadOS Safari still only exposes the prefixed API; iPhone Safari has neither.
type WebkitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
};
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const doc = document as WebkitDocument;

function currentFullscreenElement() {
  return doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
}

export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const supported = Boolean(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
  const [isFullscreen, setIsFullscreen] = useState(() => currentFullscreenElement() !== null);

  useEffect(() => {
    const onChange = () => setIsFullscreen(currentFullscreenElement() !== null);
    document.addEventListener('fullscreenchange', onChange);
    document.addEventListener('webkitfullscreenchange', onChange);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      document.removeEventListener('webkitfullscreenchange', onChange);
    };
  }, []);

  const toggle = useCallback(() => {
    if (currentFullscreenElement()) {
      void (doc.exitFullscreen?.() ?? doc.webkitExitFullscreen?.());
      return;
    }
    const element = ref.current as WebkitElement | null;
    if (!element) return;
    void (element.requestFullscreen?.() ?? element.webkitRequestFullscreen?.());
  }, [ref]);

  return { supported, isFullscreen, toggle };
}
