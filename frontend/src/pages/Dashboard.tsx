import type { User } from "@supabase/supabase-js";
import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import css from "highlight.js/lib/languages/css";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import json from "highlight.js/lib/languages/json";
import python from "highlight.js/lib/languages/python";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import typescript from "highlight.js/lib/languages/typescript";
import xml from "highlight.js/lib/languages/xml";
import {
  Check,
  Copy,
  LogOut,
  Menu,
  Plus,
  X,
} from "lucide-react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { renderToString } from "katex";
import "katex/dist/katex.min.css";
import { BACKEND_URL } from "../lib/config";
import { createClient } from "../lib/client";

type ChatMessage = {
  id: string | number;
  role: "User" | "Assistant";
  content: string;
  followUps?: string[];
  usedMultiAgent?: boolean;
};

type ConversationSummary = {
  id: string;
  title: string | null;
  lastMessage: { content: string; createdAt: string } | null;
};

type ConversationDetail = {
  id: string;
  messages: Array<{
    id: number;
    role: "User" | "Assistant";
    content: string;
  }>;
};

type ApiAnswer = {
  conversationId: string;
  answer: string;
  followUps: string[];
  usedMultiAgent: boolean;
};

type AnswerStreamEvent =
  | { type: "chunk"; text: string }
  | ({ type: "complete" } & ApiAnswer);

function parseAnswerStreamEvent(value: unknown): AnswerStreamEvent | undefined {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return undefined;
  }
  const event = value as Record<string, unknown>;
  if (event.type === "chunk" && typeof event.text === "string") {
    return { type: "chunk", text: event.text };
  }
  if (
    event.type === "complete" &&
    typeof event.conversationId === "string" &&
    typeof event.answer === "string" &&
    typeof event.usedMultiAgent === "boolean" &&
    Array.isArray(event.followUps) &&
    event.followUps.every((followUp): followUp is string => typeof followUp === "string")
  ) {
    return {
      type: "complete",
      conversationId: event.conversationId,
      answer: event.answer,
      followUps: event.followUps,
      usedMultiAgent: event.usedMultiAgent,
    };
  }
  return undefined;
}

type DashboardProps = {
  user: User;
  accessToken: string;
};

const supabase = createClient();

hljs.registerLanguage("bash", bash);
hljs.registerLanguage("c", c);
hljs.registerLanguage("cpp", cpp);
hljs.registerLanguage("csharp", csharp);
hljs.registerLanguage("css", css);
hljs.registerLanguage("go", go);
hljs.registerLanguage("java", java);
hljs.registerLanguage("javascript", javascript);
hljs.registerLanguage("json", json);
hljs.registerLanguage("python", python);
hljs.registerLanguage("rust", rust);
hljs.registerLanguage("sql", sql);
hljs.registerLanguage("typescript", typescript);
hljs.registerLanguage("xml", xml);

async function apiRequest<T>(
  path: string,
  accessToken: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Authorization", `Bearer ${accessToken}`);
  if (options.body) headers.set("Content-Type", "application/json");

  const response = await fetch(`${BACKEND_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    throw new Error(body?.error || `Request failed (${response.status}).`);
  }

  return (await response.json()) as T;
}

function getConversationLabel(conversation: ConversationSummary): string {
  const title = (
    conversation.title ||
    conversation.lastMessage?.content ||
    "New conversation"
  )
    .replace(/\s+/g, " ")
    .trim();
  return title.split(" ").slice(0, 5).join(" ") || "New conversation";
}

function renderMath(
  expression: string,
  displayMode = false,
  key?: string,
): ReactNode {
  const html = renderToString(expression, {
    displayMode,
    output: "htmlAndMathml",
    throwOnError: false,
    trust: false,
  });
  const className = displayMode ? "math-display" : "math-inline";

  return displayMode ? (
    <div
      key={key}
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  ) : (
    <span
      key={key}
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function formatInline(content: string): ReactNode[] {
  const pattern =
    /(`[^`]+`|\\\([\s\S]+?\\\)|\[[^\]]+\]\(https?:\/\/[^\s)]+\)|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g;
  const cleanContent = content
    .split(/(`[^`]*`|\\\([\s\S]*?\\\))/g)
    .map((part) =>
      part.startsWith("`") ||
      (part.startsWith("\\(") && part.endsWith("\\)"))
        ? part
        : part.replace(/【\s*\d+\s*】|\[\d+\](?:\(https?:\/\/[^)\s]+\))?/g, ""),
    )
    .join("");

  return cleanContent.split(pattern).map((part, index) => {
    const key = `inline-${index}`;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);
    if (link) {
      return (
        <a href={link[2]} key={key} target="_blank" rel="noreferrer">
          {link[1]}
        </a>
      );
    }
    if (
      (part.startsWith("**") && part.endsWith("**")) ||
      (part.startsWith("__") && part.endsWith("__"))
    ) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`")) {
      return <code key={key}>{part.slice(1, -1)}</code>;
    }
    const math = part.match(/^\\\(([\s\S]+)\\\)$/);
    if (math) {
      return renderMath(math[1] ?? "", false, key);
    }
    if (
      (part.startsWith("*") && part.endsWith("*")) ||
      (part.startsWith("_") && part.endsWith("_"))
    ) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

function getTableCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isTableDivider(line: string): boolean {
  const cells = getTableCells(line);
  return cells.length > 1 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function isHorizontalRule(line: string): boolean {
  return /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line);
}

function isBlockStart(lines: string[], index: number): boolean {
  const line = lines[index] ?? "";
  const nextLine = lines[index + 1];
  return (
    /^```/.test(line.trim()) ||
    /^\\\[[\s\S]*$/.test(line.trim()) ||
    isHorizontalRule(line) ||
    /^#{1,6}\s/.test(line) ||
    /^\s*[-*+]\s/.test(line) ||
    /^\s*\d+[.)]\s/.test(line) ||
    Boolean(nextLine && isTableDivider(nextLine))
  );
}

function getLanguageName(language: string): string {
  const normalized = language.toLowerCase().replace(/^language-/, "");
  const names: Record<string, string> = {
    bash: "Bash",
    c: "C",
    cpp: "cpp",
    "c++": "cpp",
    csharp: "C#",
    css: "CSS",
    go: "Go",
    html: "HTML",
    java: "Java",
    javascript: "JavaScript",
    json: "JSON",
    js: "JavaScript",
    jsx: "JSX",
    py: "Python",
    python: "Python",
    rust: "Rust",
    sh: "Shell",
    shell: "Shell",
    sql: "SQL",
    ts: "TypeScript",
    tsx: "TSX",
    typescript: "TypeScript",
  };
  return names[normalized] ?? (normalized ? normalized[0]?.toUpperCase() + normalized.slice(1) : "Code");
}

function getHighlightLanguage(language: string): string {
  const normalized = language.trim().toLowerCase().replace(/^language-/, "");
  const aliases: Record<string, string> = {
    "c#": "csharp",
    "c++": "cpp",
    html: "xml",
    js: "javascript",
    jsx: "javascript",
    py: "python",
    sh: "bash",
    shell: "bash",
    ts: "typescript",
    tsx: "typescript",
  };
  return aliases[normalized] ?? normalized;
}

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const highlightLanguage = getHighlightLanguage(language);
  const highlightedCode = hljs.getLanguage(highlightLanguage)
    ? hljs.highlight(code, { language: highlightLanguage }).value
    : null;

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setCopyError(null);
    } catch (error) {
      setCopied(false);
      setCopyError(
        error instanceof Error ? error.message : "Clipboard access is unavailable.",
      );
    }
  }

  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{getLanguageName(language)}</span>
        <button
          className="copy-code-button"
          type="button"
          aria-label={copied ? "Code copied" : "Copy code"}
          title={copied ? "Copied" : "Copy code"}
          onClick={() => void copyCode()}
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </div>
      <pre>
        {highlightedCode === null ? (
          <code>{code}</code>
        ) : (
          <code
            className="hljs"
            dangerouslySetInnerHTML={{ __html: highlightedCode }}
          />
        )}
      </pre>
      {copyError && (
        <p className="copy-code-error" role="alert">
          Could not copy code: {copyError}
        </p>
      )}
    </div>
  );
}

function formatAnswer(content: string): ReactNode[] {
  const lines = content.replace(/\r\n?/g, "\n").trim().split("\n");
  const blocks: ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      index += 1;
      continue;
    }

    if (isHorizontalRule(line)) {
      index += 1;
      continue;
    }

    const codeFence = trimmed.match(/^```([^\s`]*)/);
    if (codeFence) {
      const language = codeFence[1] ?? "";
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index]?.trim().startsWith("```")) {
        codeLines.push(lines[index] ?? "");
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(
        <CodeBlock
          key={`code-${blocks.length}`}
          code={codeLines.join("\n")}
          language={language}
        />,
      );
      continue;
    }

    if (trimmed.startsWith("\\[")) {
      const mathParts = [trimmed.slice(2)];
      let closingIndex = mathParts[0]?.indexOf("\\]") ?? -1;
      if (closingIndex >= 0) {
        mathParts[0] = mathParts[0]?.slice(0, closingIndex) ?? "";
        index += 1;
      } else {
        index += 1;
        while (index < lines.length) {
          const mathLine = lines[index] ?? "";
          closingIndex = mathLine.indexOf("\\]");
          if (closingIndex >= 0) {
            mathParts.push(mathLine.slice(0, closingIndex));
            index += 1;
            break;
          }
          mathParts.push(mathLine);
          index += 1;
        }
      }
      blocks.push(
        renderMath(mathParts.join("\n").trim(), true, `math-${blocks.length}`),
      );
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const Heading = (heading[1]?.length ?? 1) <= 2 ? "h2" : "h3";
      blocks.push(
        <Heading key={`heading-${blocks.length}`}>
          {formatInline(heading[2] ?? "")}
        </Heading>,
      );
      index += 1;
      continue;
    }

    const nextLine = lines[index + 1];
    if (nextLine && isTableDivider(nextLine)) {
      const headers = getTableCells(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lines[index]?.includes("|")) {
        rows.push(getTableCells(lines[index] ?? ""));
        index += 1;
      }
      blocks.push(
        <div className="answer-table-wrap" key={`table-${blocks.length}`}>
          <table>
            <thead>
              <tr>
                {headers.map((header, cellIndex) => (
                  <th key={`header-${cellIndex}`}>{formatInline(header)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={`row-${rowIndex}`}>
                  {headers.map((_, cellIndex) => (
                    <td key={`cell-${cellIndex}`}>
                      {formatInline(row[cellIndex] ?? "")}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const listMatch = line.match(/^\s*([-*+])\s+(.+)|^\s*(\d+)[.)]\s+(.+)/);
    if (listMatch) {
      const ordered = Boolean(listMatch[3]);
      const items: string[] = [];
      while (index < lines.length) {
        const item = lines[index]?.match(
          /^\s*([-*+])\s+(.+)|^\s*(\d+)[.)]\s+(.+)/,
        );
        if (!item || Boolean(item[3]) !== ordered) break;
        items.push(item[2] ?? item[4] ?? "");
        index += 1;
      }
      const List = ordered ? "ol" : "ul";
      blocks.push(
        <List key={`list-${blocks.length}`}>
          {items.map((item, itemIndex) => (
            <li key={`item-${itemIndex}`}>{formatInline(item)}</li>
          ))}
        </List>,
      );
      continue;
    }

    const paragraph = [trimmed];
    index += 1;
    while (
      index < lines.length &&
      lines[index]?.trim() &&
      !isBlockStart(lines, index)
    ) {
      paragraph.push(lines[index]?.trim() ?? "");
      index += 1;
    }
    blocks.push(
      <p key={`paragraph-${blocks.length}`}>
        {formatInline(paragraph.join(" "))}
      </p>,
    );
  }

  return blocks;
}

export default function Dashboard({ user, accessToken }: DashboardProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isLoadingHistory, setIsLoadingHistory] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  async function refreshConversations() {
    try {
      const data = await apiRequest<{ conversations: ConversationSummary[] }>(
        "/conversations",
        accessToken,
      );
      setConversations(data.conversations);
      setError(null);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not load your conversations.",
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }

  useEffect(() => {
    void refreshConversations();
  }, [accessToken]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, isSending]);

  useLayoutEffect(() => {
    const textarea = inputRef.current;
    if (!textarea) return;

    textarea.style.height = "auto";
    const height = Math.min(textarea.scrollHeight, 220);
    textarea.style.height = `${Math.max(height, 32)}px`;
    textarea.style.overflowY = textarea.scrollHeight > 220 ? "auto" : "hidden";
  }, [draft]);

  async function openConversation(id: string) {
    setError(null);
    try {
      const data = await apiRequest<{ conversation: ConversationDetail }>(
        `/conversations/${encodeURIComponent(id)}`,
        accessToken,
      );
      setConversationId(data.conversation.id);
      setMessages(
        data.conversation.messages.map((message) => ({
          id: message.id,
          role: message.role,
          content: message.content,
        })),
      );
      setSidebarOpen(false);
    } catch (requestError) {
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Could not open this conversation.",
      );
    }
  }

  function startNewChat() {
    setConversationId(null);
    setMessages([]);
    setDraft("");
    setError(null);
    setSidebarOpen(false);
    inputRef.current?.focus();
  }

  async function sendMessage(value = draft) {
    const query = value.trim();
    if (!query || isSending) return;

    const optimisticId = crypto.randomUUID();
    const assistantId = `assistant-${crypto.randomUUID()}`;
    setDraft("");
    setError(null);
    setMessages((current) => [
      ...current,
      { id: optimisticId, role: "User", content: query },
      { id: assistantId, role: "Assistant", content: "" },
    ]);
    setIsSending(true);

    try {
      const response = await fetch(
        `${BACKEND_URL}${conversationId ? "/witty_ask/followup" : "/witty_ask"}`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
            Accept: "text/event-stream",
          },
          body: JSON.stringify(
            conversationId
              ? { conversationId, query }
              : { query },
          ),
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(body?.error || `Request failed (${response.status}).`);
      }
      if (!response.body) {
        throw new Error("The response stream is unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const completion: { current?: ApiAnswer } = {};
      let buffer = "";
      let streamedAnswer = "";

      const processEventBlock = (block: string) => {
        const data = block
          .split(/\r?\n/)
          .find((line) => line.startsWith("data:"))
          ?.slice(5)
          .trim();
        if (!data) return;

        const event = parseAnswerStreamEvent(JSON.parse(data));
        if (!event) {
          throw new Error("The response stream contained an invalid event.");
        }
        if (event.type === "chunk") {
          streamedAnswer += event.text;
          setMessages((current) =>
            current.map((message) =>
              message.id === assistantId
                ? { ...message, content: streamedAnswer }
                : message,
            ),
          );
          return;
        }
        completion.current = event;
      };

      while (true) {
        const { done, value } = await reader.read();
        if (value) buffer += decoder.decode(value, { stream: true });
        if (done) buffer += decoder.decode();

        let boundary = /\r?\n\r?\n/.exec(buffer);
        while (boundary) {
          processEventBlock(buffer.slice(0, boundary.index));
          buffer = buffer.slice(boundary.index + boundary[0].length);
          boundary = /\r?\n\r?\n/.exec(buffer);
        }

        if (done) {
          if (buffer.trim()) processEventBlock(buffer);
          break;
        }
      }

      const answer = completion.current;
      if (!answer) {
        throw new Error("The response stream ended before the answer completed.");
      }
      setConversationId(answer.conversationId);
      setMessages((current) =>
        current.map((message) =>
          message.id === assistantId
            ? {
                ...message,
                content: answer.answer,
                followUps: answer.followUps,
                usedMultiAgent: answer.usedMultiAgent,
              }
            : message,
        ),
      );
      void refreshConversations();
    } catch (requestError) {
      setMessages((current) =>
        current.filter(
          (message) =>
            message.id !== optimisticId && message.id !== assistantId,
        ),
      );
      setDraft(query);
      setError(
        requestError instanceof Error
          ? requestError.message
          : "Witty could not answer right now. Please try again.",
      );
    } finally {
      setIsSending(false);
      inputRef.current?.focus();
    }
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendMessage();
    }
  }

  async function signOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
  }

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendMessage();
  }

  const displayName =
    user.user_metadata["full_name"] ??
    user.user_metadata["name"] ??
    user.email ??
    "Your account";
  const initials = String(displayName)
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={`dashboard-shell${sidebarOpen ? " sidebar-is-open" : ""}`}>
      {sidebarOpen && (
        <button
          className="sidebar-scrim"
          type="button"
          aria-label="Close conversation sidebar"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className="sidebar" aria-label="Conversation navigation">
        <div className="sidebar-brand-row">
          <div className="sidebar-brand" aria-label="Witty">
            <span className="brand-mark">&lt;/&gt;</span>
            <span>Witty</span>
          </div>
        </div>

        <button className="new-chat-button" type="button" onClick={startNewChat}>
          <Plus size={17} />
          <span>New conversation</span>
        </button>

        <div className="history-heading">
          <span className="sidebar-section-label">CONVERSATIONS</span>
        </div>
        <div className="conversation-list">
          {isLoadingHistory ? (
            <p className="sidebar-empty">Loading your threads…</p>
          ) : conversations.length === 0 ? (
            <p className="sidebar-empty">Your conversations will appear here.</p>
          ) : (
            conversations.map((conversation) => {
              const label = getConversationLabel(conversation);
              return (
                <button
                  className={`conversation-link${conversation.id === conversationId ? " conversation-link-active" : ""}`}
                  key={conversation.id}
                  type="button"
                  onClick={() => void openConversation(conversation.id)}
                  title={label}
                >
                  <span>{label}</span>
                </button>
              );
            })
          )}
        </div>

        <div className="sidebar-bottom">
          <div className="account-card">
            <span className="avatar">{initials || "W"}</span>
            <span className="account-copy">
              <strong>{String(displayName)}</strong>
              <small>{user.email ?? "Account"}</small>
            </span>
            <button
              className="icon-button signout-button"
              type="button"
              aria-label="Sign out"
              title="Sign out"
              onClick={() => void signOut()}
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="main-panel">
        <button
          className="icon-button mobile-menu-button"
          type="button"
          aria-label="Open conversation sidebar"
          onClick={() => setSidebarOpen(true)}
        >
          <Menu size={19} />
        </button>
        <section className={`chat-area${messages.length === 0 ? " chat-area-empty" : ""}`}>
          {messages.length === 0 ? (
            <div className="welcome-panel">
              <span className="welcome-code-mark" aria-hidden="true">&lt;/&gt;</span>
              <h1>What should we explore?</h1>
            </div>
          ) : (
            <div className="message-list" aria-live="polite">
              {messages.map((message) => (
                <article
                  className={`chat-message chat-message-${message.role.toLowerCase()}`}
                  key={message.id}
                >
                  <div className="message-content">
                    <div className="message-text">
                      {message.role === "Assistant"
                        ? formatAnswer(message.content)
                        : message.content}
                    </div>
                    {((message.followUps?.length ?? 0) > 0 ||
                      message.usedMultiAgent) && (
                      <div className="followup-section">
                        {message.followUps &&
                          message.followUps.length > 0 && (
                            <div className="followup-list">
                              {message.followUps.map((followUp) => (
                                <button
                                  type="button"
                                  key={followUp}
                                  disabled={isSending}
                                  onClick={() => void sendMessage(followUp)}
                                >
                                  <svg
                                    className="followup-arrow"
                                    viewBox="0 0 16 16"
                                    fill="none"
                                    aria-hidden="true"
                                  >
                                    <path
                                      d="M2.5 2.5V9 M2.5 9H13.5 M10.5 6L13.5 9L10.5 12"
                                      stroke="currentColor"
                                      strokeWidth="1.25"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                  <span>{followUp}</span>
                                </button>
                              ))}
                            </div>
                          )}
                        {message.usedMultiAgent && (
                          <span className="multi-agent-note">
                            Multi-agent response
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </article>
              ))}
              {isSending && (
                <div className="assistant-thinking" role="status">
                  <span className="thinking-dots">
                    <i />
                    <i />
                    <i />
                  </span>
                  <span>Searching and thinking</span>
                </div>
              )}
              <div ref={bottomRef} />
            </div>
          )}
        </section>

        <footer className="composer-wrap">
          {error && (
            <div className="inline-error" role="alert">
              <span>{error}</span>
              <button
                type="button"
                className="icon-button"
                aria-label="Dismiss message"
                onClick={() => setError(null)}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <form className="composer" onSubmit={submitQuestion}>
            <span className="composer-plus" aria-hidden="true">
              <Plus size={16} />
            </span>
            <textarea
              ref={inputRef}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onComposerKeyDown}
              placeholder="Ask anything..."
              aria-label="Ask Witty a question"
              rows={1}
              maxLength={4_000}
              disabled={isSending}
            />
            <button
              className="send-button"
              type="submit"
              aria-label="Ask"
              disabled={!draft.trim() || isSending}
            >
              {isSending ? <Check size={15} /> : "Ask"}
            </button>
          </form>
        </footer>
      </main>
    </div>
  );
}
