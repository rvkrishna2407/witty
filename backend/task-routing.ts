export type GroqKeySlot = "primary" | "secondary";
export type TaskKind = "simple" | "complex" | "default";

export type PlannedTask = {
  query: string;
  kind: TaskKind;
};

export const ROUTING_SYSTEM_PROMPT = `You are a task router for an AI assistant.
Split the current request into up to four independent tasks when it clearly asks for separate work. Keep related steps together when they are one task. Make each task self-contained using the conversation context when needed.
Classify research, factual questions, definitions, and straightforward explanations as "simple". Classify code writing or debugging, multi-step reasoning, complex planning, and substantial analysis as "complex". Use "default" only when neither category clearly fits.
Return only valid JSON with this shape: {"tasks":[{"query":"...","kind":"simple"}]}. Each kind must be exactly "simple", "complex", or "default".
For example, "Explain Rust and write JavaScript code for asynchronous programming" should become one simple Rust explanation task and one complex JavaScript coding task.`;

export function getFallbackTaskKind(query: string): TaskKind {
  if (
    /\b(write|implement|build|create|debug|fix|refactor|design|architect|optimize|optimise|code|program|algorithm|asynchronous|async|step[- ]by[- ]step)\b/i.test(
      query,
    )
  ) {
    return "complex";
  }
  if (
    /\b(explain|what is|define|summari[sz]e|describe|research|overview|meaning|why|how does)\b/i.test(
      query,
    )
  ) {
    return "simple";
  }
  return "default";
}

export function parseTaskPlan(text: string): PlannedTask[] | undefined {
  const jsonText =
    text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1] ?? text;
  const start = jsonText.indexOf("{");
  const end = jsonText.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;

  try {
    const parsed: unknown = JSON.parse(jsonText.slice(start, end + 1));
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      !("tasks" in parsed) ||
      !Array.isArray(parsed.tasks) ||
      parsed.tasks.length < 1 ||
      parsed.tasks.length > 4
    ) {
      return undefined;
    }

    const tasks: PlannedTask[] = [];
    for (const task of parsed.tasks) {
      if (
        typeof task !== "object" ||
        task === null ||
        !("query" in task) ||
        typeof task.query !== "string" ||
        !task.query.trim() ||
        !("kind" in task) ||
        (task.kind !== "simple" &&
          task.kind !== "complex" &&
          task.kind !== "default")
      ) {
        return undefined;
      }
      tasks.push({ query: task.query.trim(), kind: task.kind });
    }
    return tasks;
  } catch {
    return undefined;
  }
}

export function getTaskKeySlot(kind: TaskKind): GroqKeySlot {
  return kind === "complex" ? "secondary" : "primary";
}
