// Ensure automated unit/integration tests run deterministically offline
// even when .env contains a live AI_API_KEY.
process.env.AI_API_KEY = "local";
