// The application, or the counter: its document needs a policy the rest of the example does without.
export const started: Promise<unknown> = location.pathname === '/counter' ? import('./counter.ts') : import('./app.ts')
