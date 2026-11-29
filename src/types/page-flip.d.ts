// page-flip ships no type declarations; this covers the subset we use.
declare module 'page-flip' {
  export type FlipState = 'user_fold' | 'fold_corner' | 'flipping' | 'read';
  export type FlipOrientation = 'portrait' | 'landscape';
  export type FlipCorner = 'top' | 'bottom';

  export interface FlipSettings {
    startPage: number;
    size: 'fixed' | 'stretch';
    width: number;
    height: number;
    minWidth: number;
    maxWidth: number;
    minHeight: number;
    maxHeight: number;
    drawShadow: boolean;
    flippingTime: number;
    usePortrait: boolean;
    startZIndex: number;
    autoSize: boolean;
    maxShadowOpacity: number;
    showCover: boolean;
    mobileScrollSupport: boolean;
    swipeDistance: number;
    clickEventForward: boolean;
    useMouseEvents: boolean;
    showPageCorners: boolean;
    disableFlipByClick: boolean;
  }

  export interface FlipEvent<T> {
    data: T;
    object: PageFlip;
  }

  export class PageFlip {
    constructor(element: HTMLElement, settings: Partial<FlipSettings>);
    loadFromHTML(items: HTMLElement[]): void;
    updateFromHtml(items: HTMLElement[]): void;
    destroy(): void;
    update(): void;
    flipNext(corner?: FlipCorner): void;
    flipPrev(corner?: FlipCorner): void;
    flip(page: number, corner?: FlipCorner): void;
    turnToPage(page: number): void;
    getCurrentPageIndex(): number;
    getPageCount(): number;
    getState(): FlipState;
    getOrientation(): FlipOrientation;
    /** Returns the live settings object; mutations take effect immediately. */
    getSettings(): FlipSettings;
    on(event: 'flip', callback: (e: FlipEvent<number>) => void): PageFlip;
    on(event: 'changeState', callback: (e: FlipEvent<FlipState>) => void): PageFlip;
    on(event: 'changeOrientation', callback: (e: FlipEvent<FlipOrientation>) => void): PageFlip;
    off(event: string): void;
  }
}
