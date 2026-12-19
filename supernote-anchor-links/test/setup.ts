// The plugin logs every step for logcat; keep test output readable.
// Warnings and errors stay visible.
jest.spyOn(console, 'log').mockImplementation(() => {});
