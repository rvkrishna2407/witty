import { describe, expect, it } from "bun:test";
import { isWittyIdentityQuestion, WITTY_IDENTITY_RESPONSE } from "./prompt";

describe("Witty identity responses", () => {
  it("recognizes direct identity and introduction questions", () => {
    for (const query of [
      "Who are you?",
      "What are you",
      "What's your name?",
      "What is your purpose?",
      "Tell me about yourself",
      "Tell me about your self",
      "Introduce yourself.",
      "What can you do?",
    ]) {
      expect(isWittyIdentityQuestion(query)).toBe(true);
    }
  });

  it("does not mistake implementation questions for identity questions", () => {
    expect(isWittyIdentityQuestion("What is your API endpoint?")).toBe(false);
    expect(isWittyIdentityQuestion("How is Witty built?")).toBe(false);
  });

  it("introduces Witty as the user's AI assistant", () => {
    expect(WITTY_IDENTITY_RESPONSE.answer).toContain("I'm Witty, your AI assistant.");
  });
});
