const OpenAI = require("openai");

const apiKey = process.env.OPENAI_API_KEY;

// Null when no key is configured so routes can return a clear, friendly error
// instead of crashing at startup.
const openai = apiKey ? new OpenAI({ apiKey }) : null;

module.exports = openai;
