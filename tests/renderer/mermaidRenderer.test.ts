// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import {
  computeFnv1aHash,
  createMermaidRenderer,
  type MermaidDriver,
} from '../../src/renderer/workbench/mermaidRenderer';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('createMermaidRenderer', () => {
  it('lazily loads driver once, initializes with securityLevel strict and dark theme, and renders SVG', async () => {
    const driver: MermaidDriver = {
      initialize: vi.fn(),
      render: vi.fn(async (_id, def) => ({
        svg: `<svg data-src="${def.length}"><g><rect width="10" height="10" /></g></svg>`,
      })),
    };
    const loadDriver = vi.fn(async () => driver);
    const renderer = createMermaidRenderer({ loadDriver });

    expect(loadDriver).not.toHaveBeenCalled();

    const svg = await renderer.render('flowchart TD\n  A --> B');
    expect(loadDriver).toHaveBeenCalledTimes(1);
    expect(driver.initialize).toHaveBeenCalledTimes(1);
    expect(driver.initialize).toHaveBeenCalledWith(
      expect.objectContaining({
        startOnLoad: false,
        securityLevel: 'strict',
        theme: 'dark',
      }),
    );
    expect(svg).toContain('<svg');
    expect(svg).toContain('<rect');
  });

  it('caches rendered SVG with FNV-1a key and evicts least-recently-used entries beyond maxCacheSize', async () => {
    const driver: MermaidDriver = {
      initialize: vi.fn(),
      render: vi.fn(async (_id, def) => ({
        svg: `<svg><text>${def}</text></svg>`,
      })),
    };
    const renderer = createMermaidRenderer({
      loadDriver: async () => driver,
      maxCacheSize: 2,
    });

    await renderer.render('graph TD\n  A-->B');
    await renderer.render('graph TD\n  B-->C');
    // Touch first entry so it becomes most-recently-used
    await renderer.render('graph TD\n  A-->B');
    expect(driver.render).toHaveBeenCalledTimes(2);

    // Insert 3rd entry -> should evict 'B-->C' (LRU)
    await renderer.render('graph TD\n  C-->D');
    expect(driver.render).toHaveBeenCalledTimes(3);

    // 'A-->B' is still cached
    await renderer.render('graph TD\n  A-->B');
    expect(driver.render).toHaveBeenCalledTimes(3);

    // 'B-->C' was evicted, so it must re-render
    await renderer.render('graph TD\n  B-->C');
    expect(driver.render).toHaveBeenCalledTimes(4);

    expect(computeFnv1aHash('graph TD\n  A-->B')).not.toBe(
      computeFnv1aHash('graph TD\n  B-->C'),
    );
  });

  it('deduplicates concurrent in-flight requests for the same diagram', async () => {
    const deferred = createDeferred<{ svg: string }>();
    const driver: MermaidDriver = {
      initialize: vi.fn(),
      render: vi.fn(() => deferred.promise),
    };
    const renderer = createMermaidRenderer({
      loadDriver: async () => driver,
    });

    const p1 = renderer.render('flowchart TD\n  X --> Y');
    const p2 = renderer.render('flowchart TD\n  X --> Y');

    await vi.waitFor(() => expect(driver.render).toHaveBeenCalledTimes(1));

    deferred.resolve({ svg: '<svg><g>ok</g></svg>' });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe(r2);
    expect(r1).toContain('ok');
  });

  it('executes distinct render requests serially through the render queue and isolates errors', async () => {
    const events: string[] = [];
    const first = createDeferred<{ svg: string }>();
    const second = createDeferred<{ svg: string }>();
    let callIndex = 0;

    const driver: MermaidDriver = {
      initialize: vi.fn(),
      render: vi.fn((_id, def) => {
        callIndex += 1;
        events.push(`start:${callIndex}:${def}`);
        if (callIndex === 1) {
          return first.promise;
        }
        return second.promise;
      }),
    };
    const renderer = createMermaidRenderer({
      loadDriver: async () => driver,
    });

    const p1 = renderer.render('invalid syntax');
    const p2 = renderer.render('flowchart TD\n  A --> B');

    await vi.waitFor(() => expect(events).toEqual(['start:1:invalid syntax']));
    // Second render must NOT start while first is still pending

    first.reject(new Error('Parse error'));
    await expect(p1).rejects.toThrow('Parse error');

    await vi.waitFor(() =>
      expect(events).toEqual(['start:1:invalid syntax', 'start:2:flowchart TD\n  A --> B']),
    );

    second.resolve({ svg: '<svg><g>recovered</g></svg>' });
    const svg2 = await p2;
    expect(svg2).toContain('recovered');
  });

  it('sanitizes XSS payloads (<script>, event handlers, javascript: URLs) with DOMPurify', async () => {
    const driver: MermaidDriver = {
      initialize: vi.fn(),
      render: vi.fn(async () => ({
        svg: [
          '<svg xmlns="http://www.w3.org/2000/svg">',
          '<script>window.__xss = true;</script>',
          '<g onclick="alert(1)" onload="alert(2)">',
          '<a href="javascript:alert(3)"><rect width="20" height="20" /></a>',
          '</g>',
          '</svg>',
        ].join(''),
      })),
    };
    const renderer = createMermaidRenderer({
      loadDriver: async () => driver,
    });

    const sanitized = await renderer.render('flowchart TD\n  A --> B');
    expect(sanitized).toContain('<svg');
    expect(sanitized).toContain('<rect');
    expect(sanitized).not.toContain('<script');
    expect(sanitized).not.toContain('onclick');
    expect(sanitized).not.toContain('onload');
    expect(sanitized).not.toContain('javascript:');
  });

  it('rejects empty or whitespace-only definitions without calling driver.render', async () => {
    const driver: MermaidDriver = {
      initialize: vi.fn(),
      render: vi.fn(),
    };
    const renderer = createMermaidRenderer({
      loadDriver: async () => driver,
    });

    await expect(renderer.render('   \n\t  ')).rejects.toThrow();
    expect(driver.render).not.toHaveBeenCalled();
  });
});
