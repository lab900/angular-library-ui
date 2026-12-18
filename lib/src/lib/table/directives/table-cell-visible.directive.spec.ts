import { Component, NgZone, signal, viewChildren } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Lab900TableCellVisibilityObserver, TableCellVisibleDirective } from './table-cell-visible.directive';

/** A fake IntersectionObserver: the test calls `report` instead of the browser */
class FakeIntersectionObserver {
  public static instances: FakeIntersectionObserver[] = [];
  public static createdInAngularZone: boolean[] = [];
  public readonly observed = new Set<Element>();

  public constructor(private readonly callback: IntersectionObserverCallback) {
    FakeIntersectionObserver.instances.push(this);
    FakeIntersectionObserver.createdInAngularZone.push(NgZone.isInAngularZone());
  }

  public observe(element: Element): void {
    this.observed.add(element);
  }

  public unobserve(element: Element): void {
    this.observed.delete(element);
  }

  public report(entries: { target: Element; isIntersecting: boolean }[]): void {
    this.callback(entries as IntersectionObserverEntry[], this as unknown as IntersectionObserver);
  }
}

@Component({
  imports: [TableCellVisibleDirective],
  template: `
    @for (cell of cells(); track cell) {
      <div lab900TableCellVisible #visibility="lab900TableCellVisible">{{ visibility.visible() }}</div>
    }
  `,
})
class HostComponent {
  public readonly cells = signal([1, 2, 3]);
  public readonly directives = viewChildren(TableCellVisibleDirective);
}

describe('Lab900TableCellVisibilityObserver', () => {
  beforeEach(() => {
    FakeIntersectionObserver.instances = [];
    FakeIntersectionObserver.createdInAngularZone = [];
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('observes all elements with one observer, created outside the Angular zone', () => {
    const service = TestBed.inject(Lab900TableCellVisibilityObserver);
    TestBed.inject(NgZone).run(() => {
      service.observeOnce(document.createElement('td'), vi.fn());
      service.observeOnce(document.createElement('td'), vi.fn());
    });
    expect(FakeIntersectionObserver.instances.length).toBe(1);
    expect(FakeIntersectionObserver.instances[0].observed.size).toBe(2);
    expect(FakeIntersectionObserver.createdInAngularZone).toEqual([false]);
  });

  it('calls the listener once, when the element comes into view, and then stops observing it', () => {
    const service = TestBed.inject(Lab900TableCellVisibilityObserver);
    const element = document.createElement('td');
    const listener = vi.fn();
    service.observeOnce(element, listener);
    const observer = FakeIntersectionObserver.instances[0];

    observer.report([{ target: element, isIntersecting: false }]);
    expect(listener).not.toHaveBeenCalled();

    observer.report([{ target: element, isIntersecting: true }]);
    observer.report([{ target: element, isIntersecting: true }]);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(observer.observed.has(element)).toBe(false);
  });

  it('stops observing when the returned function is called', () => {
    const service = TestBed.inject(Lab900TableCellVisibilityObserver);
    const element = document.createElement('td');
    const listener = vi.fn();
    const stop = service.observeOnce(element, listener);
    const observer = FakeIntersectionObserver.instances[0];

    stop();
    observer.report([{ target: element, isIntersecting: true }]);
    expect(listener).not.toHaveBeenCalled();
    expect(observer.observed.has(element)).toBe(false);
  });

  it('never calls the listener without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    const listener = vi.fn();
    const stop = TestBed.inject(Lab900TableCellVisibilityObserver).observeOnce(document.createElement('td'), listener);
    expect(() => stop()).not.toThrow();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('TableCellVisibleDirective', () => {
  beforeEach(() => {
    FakeIntersectionObserver.instances = [];
    vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('sets visible() for the cells that came into view, and stops observing destroyed cells', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const observer = FakeIntersectionObserver.instances[0];
    const elements = Array.from(fixture.nativeElement.querySelectorAll('div')) as Element[];
    expect(observer.observed.size).toBe(3);

    observer.report([
      { target: elements[0], isIntersecting: true },
      { target: elements[1], isIntersecting: true },
    ]);
    fixture.detectChanges();
    expect(fixture.componentInstance.directives().map(directive => directive.visible())).toEqual([true, true, false]);
    expect(elements.map(element => element.textContent)).toEqual(['true', 'true', 'false']);

    fixture.componentInstance.cells.set([]);
    fixture.detectChanges();
    expect(observer.observed.size).toBe(0);
  });
});
