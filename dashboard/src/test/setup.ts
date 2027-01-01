import '@testing-library/jest-dom/vitest';
import { vi } from 'vitest';

// Mock canvas getContext in jsdom so Chart.js does not throw
HTMLCanvasElement.prototype.getContext = vi.fn(() => null) as unknown as typeof HTMLCanvasElement.prototype.getContext;
