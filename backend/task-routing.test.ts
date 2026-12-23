import { describe, expect, it } from "bun:test";
import {
  getFallbackTaskKind,
  getTaskKeySlot,
  parseTaskPlan,
} from "./task-routing";

describe("task routing", () => {
  it("parses separate research and coding tasks", () => {
    expect(
      parseTaskPlan(
        JSON.stringify({
          tasks: [
            { query: "Explain Rust", kind: "simple" },
            { query: "Write asynchronous JavaScript", kind: "complex" },
          ],
        }),
      ),
    ).toEqual([
      { query: "Explain Rust", kind: "simple" },
      { query: "Write asynchronous JavaScript", kind: "complex" },
    ]);
  });

  it("rejects malformed or out-of-range task plans", () => {
    expect(parseTaskPlan("not JSON")).toBeUndefined();
    expect(
      parseTaskPlan(
        JSON.stringify({
          tasks: Array.from({ length: 5 }, (_, index) => ({
            query: `Task ${index}`,
            kind: "simple",
          })),
        }),
      ),
    ).toBeUndefined();
  });

  it("uses the primary Groq key for simple tasks and the secondary key for complex tasks", () => {
    expect(getTaskKeySlot("simple")).toBe("primary");
    expect(getTaskKeySlot("complex")).toBe("secondary");
    expect(getTaskKeySlot("default")).toBe("primary");
  });

  it("uses a local classification when the task planner is unavailable", () => {
    expect(getFallbackTaskKind("Explain Rust")).toBe("simple");
    expect(getFallbackTaskKind("Write asynchronous JavaScript")).toBe("complex");
    expect(getFallbackTaskKind("Tell me something interesting")).toBe("default");
  });
});
