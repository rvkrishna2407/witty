import cors from "cors";
import express, { type NextFunction, type Request, type Response } from "express";
import { generateText } from "ai";
import { createGroq } from "@ai-sdk/groq";
import { tavily } from "@tavily/core";
import { prisma } from "./db";
import { middleware } from "./middleware";
import {
  isWittyIdentityQuestion,
  PROMPT_TEMPLATE,
  SYSTEM_PROMPT,
  WITTY_IDENTITY_RESPONSE,
} from "./prompt";
import {
  getFallbackTaskKind,
  getTaskKeySlot,
  parseTaskPlan,
  ROUTING_SYSTEM_PROMPT,
  type GroqKeySlot,
  type PlannedTask,
} from "./task-routing";

type Source = {
  title: string;
  url: string;
};

type AnswerResult = {
  title: string | undefined;
  answer: string;
  followUps: string[];
  sources: Source[];
  usedMultiAgent: boolean;
};

type TaskAnswerResult = Omit<AnswerResult, "usedMultiAgent">;

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

function getUpstreamStatus(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "statusCode" in error &&
    typeof error.statusCode === "number"
  ) {
    return error.statusCode;
  }
  return undefined;
}

const app = express();
const allowedOrigins = [
  "http://localhost:3000",
  "https://witty-frontend-delta.vercel.app",
  ...(process.env.FRONTEND_ORIGIN ?? "").split(","),
]
  .map((origin) => origin.trim())
  .filter(Boolean);

app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "32kb" }));

function getUserId(req: Request): string {
  if (!req.userId) {
    throw new HttpError(401, "Authentication is required.");
  }
  return req.userId;
}

function getQuery(req: Request): string {
  const query = typeof req.body?.query === "string" ? req.body.query.trim() : "";
  if (!query) {
    throw new HttpError(400, "A query is required.");
  }
  if (query.length > 4_000) {
    throw new HttpError(400, "Queries must be 4,000 characters or fewer.");
  }
  return query;
}

function removeCitationMarkers(text: string): string {
  return text
    .split(/(```[\s\S]*?```|`[^`]*`)/g)
    .map((part) => {
      if (part.startsWith("```") || part.startsWith("`")) return part;
      return part
        .replace(/【\s*\d+\s*】|\[\d+\](?:\(https?:\/\/[^)\s]+\))?/g, "")
        .replace(/[ \t]{2,}/g, " ")
        .replace(/[ \t]+([,.;!?])/g, "$1");
    })
    .join("")
    .trim();
}

function parseAssistantResponse(text: string) {
  const title = text.match(/<TITLE>([\s\S]*?)<\/TITLE>/i)?.[1]?.trim();
  const answer = text.match(/<ANSWER>([\s\S]*?)<\/ANSWER>/i)?.[1]?.trim();
  const responseText =
    answer ||
    text
      .replace(/<TITLE>[\s\S]*?<\/TITLE>/i, "")
      .replace(/<FOLLOW_UPS>[\s\S]*$/i, "")
      .trim();
  const followUps = [...text.matchAll(/<question>\s*([\s\S]*?)\s*<\/question>/gi)]
    .map((match) => match[1]?.trim() ?? "")
    .filter(Boolean)
    .slice(0, 3);

  return {
    title,
    answer: removeCitationMarkers(responseText),
    followUps: followUps.map(removeCitationMarkers).filter(Boolean),
  };
}

function getConversationTitle(title: string | undefined, firstQuestion: string): string {
  const words = (title || firstQuestion)
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .slice(0, 5);
  return words.join(" ") || "New conversation";
}

async function planTasks(
  query: string,
  history: string[],
): Promise<PlannedTask[]> {
  try {
    const result = await generateGroqText(
      "primary",
      [
        history.length > 0
          ? `## Conversation history\n${history.join("\n\n")}`
          : "",
        `## Current request\n${query}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      ROUTING_SYSTEM_PROMPT,
    );
    const tasks = parseTaskPlan(result);
    if (tasks) return tasks;
    console.error("Task router returned an invalid plan; using local routing.");
  } catch (error) {
    console.error("Task router failed; using local routing.", {
      status: getUpstreamStatus(error),
    });
  }

  return [{ query, kind: getFallbackTaskKind(query) }];
}

async function generateGroqText(
  keySlot: GroqKeySlot,
  prompt: string,
  system = SYSTEM_PROMPT,
): Promise<string> {
  const apiKey =
    keySlot === "secondary"
      ? process.env.GROQ_SECOND_API_KEY
      : process.env.GROQ_API_KEY;
  const apiKeyName =
    keySlot === "secondary" ? "GROQ_SECOND_API_KEY" : "GROQ_API_KEY";
  if (!apiKey) {
    throw new HttpError(503, `${apiKeyName} is not configured on the server.`);
  }

  try {
    const model = createGroq({ apiKey })(
      process.env.GROQ_MODEL ?? "openai/gpt-oss-120b",
    );
    const result = await generateText({ model, system, prompt });
    const responseText = result.text.trim();
    if (!responseText) {
      throw new HttpError(502, "The AI assistant returned an empty response.");
    }
    return responseText;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    const status = getUpstreamStatus(error);
    console.error("Groq request failed.", { status, keySlot });
    if (status === 401 || status === 403) {
      throw new HttpError(
        502,
        `Groq rejected the request. Verify ${apiKeyName} and the account's API access.`,
      );
    }
    throw new HttpError(502, "Groq is temporarily unavailable.");
  }
}

async function answerTask(
  query: string,
  history: string[],
  keySlot: GroqKeySlot,
): Promise<TaskAnswerResult> {
  const tavilyApiKey = process.env.TAVILY_API_KEY;
  if (!tavilyApiKey) {
    throw new HttpError(503, "Web search is not configured on the server.");
  }

  let results: Awaited<ReturnType<ReturnType<typeof tavily>["search"]>>;
  try {
    results = await tavily({ apiKey: tavilyApiKey }).search(query, {
      searchDepth: "advanced",
    });
  } catch (error) {
    console.error("Tavily search failed.", { status: getUpstreamStatus(error) });
    throw new HttpError(502, "Web search is temporarily unavailable.");
  }

  const searchResults = results.results.slice(0, 8);
  const sources: Source[] = searchResults.map((result) => ({
    title: result.title || result.url,
    url: result.url,
  }));
  const prompt = [
    history.length > 0 ? `## Conversation history\n${history.join("\n\n")}` : "",
    PROMPT_TEMPLATE
      .replace("{{WEB_SEARCH_RESULTS}}", JSON.stringify(searchResults))
      .replace("{{USER_QUERY}}", query),
  ]
    .filter(Boolean)
    .join("\n\n");

  const responseText = await generateGroqText(keySlot, prompt);
  return { ...parseAssistantResponse(responseText), sources };
}

async function answerQuery(
  query: string,
  history: string[],
): Promise<AnswerResult> {
  if (isWittyIdentityQuestion(query)) {
    return {
      ...WITTY_IDENTITY_RESPONSE,
      sources: [],
      usedMultiAgent: false,
    };
  }

  const tasks = await planTasks(query, history);
  const results = await Promise.all(
    tasks.map(async (task) => ({
      task,
      result: await answerTask(
        task.query,
        history,
        getTaskKeySlot(task.kind),
      ),
    })),
  );
  const answer =
    results.length === 1
      ? results[0]?.result.answer ?? ""
      : results
          .map(({ task, result }) => {
            const heading = getConversationTitle(result.title, task.query);
            return `## ${heading}\n\n${result.answer}`;
          })
          .join("\n\n");
  const followUpLists = results.map(({ result }) => result.followUps);
  const followUpCandidates: string[] = [];
  for (let index = 0; index < 3; index += 1) {
    for (const followUps of followUpLists) {
      const followUp = followUps[index];
      if (followUp) followUpCandidates.push(followUp);
    }
  }

  return {
    title: results[0]?.result.title,
    answer,
    usedMultiAgent: results.length > 1,
    followUps: [
      ...new Map(
        followUpCandidates.map((followUp) => [
          followUp.toLowerCase(),
          followUp,
        ] as const),
      ).values(),
    ].slice(0, 3),
    sources: [
      ...new Map(
        results
          .flatMap(({ result }) => result.sources)
          .map((source) => [source.url, source] as const),
      ).values(),
    ],
  };
}

async function sendAnswerStream(
  res: Response,
  answer: AnswerResult & { conversationId: string },
  status: number,
): Promise<void> {
  res
    .status(status)
    .set({
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
  res.flushHeaders();

  const characters = Array.from(answer.answer);
  for (let offset = 0; offset < characters.length; offset += 80) {
    if (res.destroyed) return;
    const text = characters.slice(offset, offset + 80).join("");
    const canContinue = res.write(
      `data: ${JSON.stringify({ type: "chunk", text })}\n\n`,
    );
    if (!canContinue) {
      await new Promise<void>((resolve) => {
        const resume = () => {
          res.off("drain", resume);
          res.off("close", resume);
          resolve();
        };
        res.once("drain", resume);
        res.once("close", resume);
      });
    }
    if (res.destroyed) return;
    if (offset + 80 < characters.length) {
      await new Promise<void>((resolve) => setTimeout(resolve, 8));
    }
  }

  if (!res.destroyed) {
    res.write(`data: ${JSON.stringify({ type: "complete", ...answer })}\n\n`);
    res.end();
  }
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/conversations", middleware, async (req, res) => {
  const userId = getUserId(req);
  const conversations = await prisma.conversation.findMany({
    where: { userId },
    include: {
      messages: {
        select: { content: true, createdAt: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 1,
      },
    },
  });

  const items = conversations
    .map(({ messages, ...conversation }) => ({
      ...conversation,
      lastMessage: messages[0] ?? null,
    }))
    .sort(
      (a, b) =>
        (b.lastMessage?.createdAt.getTime() ?? 0) -
        (a.lastMessage?.createdAt.getTime() ?? 0),
    );

  res.json({ conversations: items });
});

app.get("/conversations/:conversationId", middleware, async (req, res) => {
  const userId = getUserId(req);
  const conversationId =
    typeof req.params.conversationId === "string"
      ? req.params.conversationId
      : "";
  if (!conversationId) {
    throw new HttpError(400, "A conversationId is required.");
  }

  const conversation = await prisma.conversation.findFirst({
    where: {
      id: conversationId,
      userId,
    },
    include: {
      messages: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });

  if (!conversation) {
    throw new HttpError(404, "Conversation not found.");
  }

  res.json({ conversation });
});

app.post("/witty_ask", middleware, async (req, res) => {
  const userId = getUserId(req);
  const query = getQuery(req);
  const result = await answerQuery(query, []);
  const slugBase =
    query
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "chat";
  const conversation = await prisma.conversation.create({
    data: {
      userId,
      title: getConversationTitle(result.title, query),
      slug: `${slugBase}-${crypto.randomUUID().slice(0, 8)}`,
      messages: {
        create: [
          { content: query, role: "User" },
          { content: result.answer, role: "Assistant" },
        ],
      },
    },
    select: { id: true },
  });

  await sendAnswerStream(res, { conversationId: conversation.id, ...result }, 201);
});

app.post("/witty_ask/followup", middleware, async (req, res) => {
  const userId = getUserId(req);
  const query = getQuery(req);
  const conversationId =
    typeof req.body?.conversationId === "string"
      ? req.body.conversationId.trim()
      : "";

  if (!conversationId) {
    throw new HttpError(400, "A conversationId is required.");
  }

  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, userId },
    include: {
      messages: {
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!conversation) {
    throw new HttpError(404, "Conversation not found.");
  }

  const history = conversation.messages.slice(-12).map((message) => {
    const role = message.role === "User" ? "User" : "Assistant";
    return `${role}: ${message.content}`;
  });
  const result = await answerQuery(query, history);

  await prisma.message.createMany({
    data: [
      { conversationId, content: query, role: "User" },
      { conversationId, content: result.answer, role: "Assistant" },
    ],
  });

  await sendAnswerStream(res, { conversationId, ...result }, 200);
});

app.use(
  (error: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const status = error instanceof HttpError ? error.status : 500;
    if (status === 500) {
      console.error("Unhandled API error:", error);
    }

    res.status(status).json({
      error:
        error instanceof HttpError
          ? error.message
          : "An unexpected server error occurred.",
    });
  },
);

const port = Number(process.env.PORT ?? "3001");
if (!Number.isInteger(port) || port < 1 || port > 65_535) {
  throw new Error("PORT must be a valid TCP port.");
}

app.listen(port, () => {
  console.log(`Witty API listening on http://localhost:${port}`);
});
