type Listener = (event: { key?: string | null; newValue?: string | null }) => void;

const backing = new Map<string, string>();

export const storageStub = {
  getItem(key: string): string | null {
    return backing.has(key) ? (backing.get(key) as string) : null;
  },
  setItem(key: string, value: string): void {
    backing.set(key, String(value));
  },
  removeItem(key: string): void {
    backing.delete(key);
  },
  clear(): void {
    backing.clear();
  },
  key(index: number): string | null {
    return Array.from(backing.keys())[index] ?? null;
  },
  get length(): number {
    return backing.size;
  },
};

export const windowStub = {
  listeners: new Map<string, Set<Listener>>(),
  addEventListener(type: string, handler: Listener): void {
    if (!windowStub.listeners.has(type)) windowStub.listeners.set(type, new Set());
    (windowStub.listeners.get(type) as Set<Listener>).add(handler);
  },
  removeEventListener(type: string, handler: Listener): void {
    windowStub.listeners.get(type)?.delete(handler);
  },
  dispatch(type: string, event: { key?: string | null; newValue?: string | null }): void {
    for (const handler of windowStub.listeners.get(type) ?? []) handler(event);
  },
};

Object.defineProperty(globalThis, 'localStorage', { value: storageStub, configurable: true });
Object.defineProperty(globalThis, 'window', { value: windowStub, configurable: true });

export {};
