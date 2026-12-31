import 'fake-indexeddb/auto';

// The storage code listens for page events; there is no page here.
Object.assign(globalThis, { window: globalThis, addEventListener: () => {}, removeEventListener: () => {} });
