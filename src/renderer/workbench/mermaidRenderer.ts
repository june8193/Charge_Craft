import DOMPurify from 'dompurify';

export interface MermaidDriver {
  initialize: (config: Record<string, unknown>) => void;
  render: (id: string, definition: string) => Promise<{ svg: string }>;
}

export interface MermaidRendererOptions {
  loadDriver?: () => Promise<MermaidDriver>;
  maxCacheSize?: number;
  sanitizeSvg?: (svg: string) => string;
}

export interface MermaidRenderer {
  render: (definition: string) => Promise<string>;
  clearCache: () => void;
}

interface CacheEntry {
  definition: string;
  svg: string;
}

const DEFAULT_MAX_CACHE_SIZE = 200;

const CHARGE_CRAFT_MERMAID_CONFIG = {
  startOnLoad: false,
  securityLevel: 'strict',
  theme: 'dark',
  themeVariables: {
    darkMode: true,
    background: '#18181b',
    primaryColor: '#242429',
    primaryTextColor: '#f4f4f5',
    primaryBorderColor: '#4e8bc9',
    lineColor: '#7db4eb',
    secondaryColor: '#1f1f23',
    tertiaryColor: '#27272a',
    fontFamily:
      "'Pretendard Variable', 'Pretendard', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  },
} as const;

/**
 * Computes a 32-bit FNV-1a hash hex string for fast cache key indexing.
 */
export function computeFnv1aHash(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/**
 * Sanitizes rendered Mermaid SVG markup using DOMPurify to prevent XSS injection.
 */
export function sanitizeMermaidSvg(rawSvg: string): string {
  return DOMPurify.sanitize(rawSvg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['foreignObject'],
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed'],
    FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus', 'onblur'],
  });
}

async function defaultLoadDriver(): Promise<MermaidDriver> {
  const mod = await import('mermaid');
  return mod.default as unknown as MermaidDriver;
}

/**
 * Creates a Mermaid SVG renderer with lazy driver loading, serial render queue,
 * FNV-1a LRU caching, in-flight request deduplication, and DOMPurify sanitization.
 */
export function createMermaidRenderer(options: MermaidRendererOptions = {}): MermaidRenderer {
  const loadDriver = options.loadDriver ?? defaultLoadDriver;
  const maxCacheSize = Math.max(1, options.maxCacheSize ?? DEFAULT_MAX_CACHE_SIZE);
  const sanitizeSvg = options.sanitizeSvg ?? sanitizeMermaidSvg;

  const cache = new Map<string, CacheEntry>();
  const inFlight = new Map<string, Promise<string>>();

  let driverPromise: Promise<MermaidDriver> | null = null;
  let renderQueue: Promise<void> = Promise.resolve();
  let renderSequence = 0;

  const getInitializedDriver = (): Promise<MermaidDriver> => {
    if (!driverPromise) {
      driverPromise = loadDriver()
        .then((driver) => {
          driver.initialize({ ...CHARGE_CRAFT_MERMAID_CONFIG });
          return driver;
        })
        .catch((error) => {
          driverPromise = null;
          throw error;
        });
    }
    return driverPromise;
  };

  const getCachedSvg = (cacheKey: string, normalized: string): string | null => {
    const entry = cache.get(cacheKey);
    if (!entry || entry.definition !== normalized) {
      return null;
    }
    cache.delete(cacheKey);
    cache.set(cacheKey, entry);
    return entry.svg;
  };

  const setCachedSvg = (cacheKey: string, normalized: string, svg: string): void => {
    if (cache.has(cacheKey)) {
      cache.delete(cacheKey);
    } else if (cache.size >= maxCacheSize) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) {
        cache.delete(oldestKey);
      }
    }
    cache.set(cacheKey, { definition: normalized, svg });
  };

  const enqueueSerial = <T>(task: () => Promise<T>): Promise<T> => {
    const run = renderQueue.then(task, task);
    renderQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  const render = (definition: string): Promise<string> => {
    const normalized = definition.trim();
    if (!normalized) {
      return Promise.reject(new Error('Mermaid 다이어그램 코드가 비어 있습니다.'));
    }

    const cacheKey = `${computeFnv1aHash(normalized)}:${normalized.length}`;
    const cached = getCachedSvg(cacheKey, normalized);
    if (cached !== null) {
      return Promise.resolve(cached);
    }

    const inFlightKey = `${cacheKey}\0${normalized}`;
    const existing = inFlight.get(inFlightKey);
    if (existing) {
      return existing;
    }

    const request = enqueueSerial(async () => {
      const rechecked = getCachedSvg(cacheKey, normalized);
      if (rechecked !== null) {
        return rechecked;
      }

      const driver = await getInitializedDriver();
      renderSequence += 1;
      const renderId = `cc-mermaid-${renderSequence}`;
      const result = await driver.render(renderId, normalized);
      const sanitized = sanitizeSvg(result.svg);
      if (!sanitized.trim()) {
        throw new Error('렌더링된 Mermaid SVG가 비어 있거나 안전하지 않습니다.');
      }
      setCachedSvg(cacheKey, normalized, sanitized);
      return sanitized;
    }).finally(() => {
      inFlight.delete(inFlightKey);
    });

    inFlight.set(inFlightKey, request);
    return request;
  };

  const clearCache = (): void => {
    cache.clear();
  };

  return { render, clearCache };
}

export const defaultMermaidRenderer = createMermaidRenderer();
