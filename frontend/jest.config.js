/** @type {import('jest').Config} */
export default {
  testEnvironment: 'jsdom',
  clearMocks: true,
  setupFilesAfterEnv: ['<rootDir>/test/setup.ts'],
  moduleNameMapper: {
    '\\.css$': 'identity-obj-proxy',
    // import.meta.env only exists in Vite: tests use a fixed config.
    '^(\\.{1,2}/)+runtimeConfig$': '<rootDir>/test/runtimeConfig.ts',
  },
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/main.tsx',
    '!src/runtimeConfig.ts',
    '!src/**/*.d.ts',
  ],
  coverageThreshold: {
    global: { branches: 80, functions: 80, lines: 80, statements: 80 },
  },
};
