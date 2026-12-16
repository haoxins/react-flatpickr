export default {
  testEnvironment: 'jsdom',
  // The Playwright tests in e2e/ run with `npm run test:e2e`.
  testPathIgnorePatterns: ['/node_modules/', '/e2e/'],
  transform: {
    '^.+\\.(ts|tsx)$': 'babel-jest'
  }
};
