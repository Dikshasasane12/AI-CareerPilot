function buildJsonPrompt(instruction, userText) {
  return [
    "Return a valid JSON object only. Do not use Markdown or code fences.",
    "If information is not present, use an empty array or an empty string rather than guessing.",
    instruction,
    "Input:",
    String(userText || "").trim(),
  ].join("\n\n");
}

module.exports = { buildJsonPrompt };