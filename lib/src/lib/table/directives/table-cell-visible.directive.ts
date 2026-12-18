import { DestroyRef, Directive, ElementRef, inject, Injectable, NgZone, signal } from '@angular/core';

/**
 * One IntersectionObserver for the cells of all lab900 tables. Its callback runs outside the Angular zone and only
 * sets signals, so all cells that come into view in one callback cost one change detection pass together.
 *
 * `@defer (on viewport)` calls `NgZone.run` once per deferred block instead. Without `runCoalescing` in the app,
 * each of these calls is a change detection pass over the whole app: a table of 100 rows x 30 columns ran up to
 * 3000 passes before all cells showed.
 */
@Injectable({ providedIn: 'root' })
export class Lab900TableCellVisibilityObserver {
  private readonly ngZone = inject(NgZone);
  private readonly listeners = new Map<Element, () => void>();
  private observer?: IntersectionObserver;

  /**
   * Calls `listener` once, the first time `element` comes into view. Returns a function that stops the observation.
   * Without IntersectionObserver (server side rendering, jsdom) the listener is never called, as with
   * `@defer (on viewport)`.
   */
  public observeOnce(element: Element, listener: () => void): () => void {
    if (typeof IntersectionObserver === 'undefined') {
      return () => undefined;
    }
    this.observer ??= this.ngZone.runOutsideAngular(
      () => new IntersectionObserver(entries => this.onIntersection(entries))
    );
    this.listeners.set(element, listener);
    this.observer.observe(element);
    return () => this.stop(element);
  }

  private onIntersection(entries: IntersectionObserverEntry[]): void {
    for (const entry of entries) {
      const listener = this.listeners.get(entry.target);
      if (entry.isIntersecting && listener) {
        this.stop(entry.target);
        listener();
      }
    }
  }

  private stop(element: Element): void {
    if (this.listeners.delete(element)) {
      this.observer?.unobserve(element);
    }
  }
}

/**
 * `visible()` becomes true the first time the host element comes into view, and stays true.
 * The table cell uses it as `@defer (when visible())`.
 */
@Directive({
  selector: '[lab900TableCellVisible]',
  exportAs: 'lab900TableCellVisible',
})
export class TableCellVisibleDirective {
  public readonly visible = signal(false);

  public constructor() {
    const element: Element = inject(ElementRef).nativeElement;
    const stop = inject(Lab900TableCellVisibilityObserver).observeOnce(element, () => this.visible.set(true));
    inject(DestroyRef).onDestroy(stop);
  }
}
