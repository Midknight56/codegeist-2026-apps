// One default for every test run from the repository root. Many tests do real work (files, pictures, whole servers), and
// at vitest's 5 second default a busy PC turned good runs red.
import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { testTimeout: 60_000, hookTimeout: 60_000 } });
