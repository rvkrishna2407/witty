import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";

const services = ["frontend", "backend"];
const children: ChildProcess[] = [];
let stopping = false;

function stopChildren(signal: NodeJS.Signals = "SIGTERM"): void {
  if (stopping) return;
  stopping = true;
  for (const child of children) {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill(signal);
    }
  }
}

for (const service of services) {
  const child = spawn(process.execPath, ["run", "dev"], {
    cwd: path.join(import.meta.dir, service),
    stdio: "inherit",
  });
  children.push(child);

  child.on("error", (error) => {
    console.error(`Failed to start ${service}:`, error);
    stopChildren();
    process.exitCode = 1;
  });

  child.on("exit", (code, signal) => {
    if (stopping) return;
    if (code !== 0) {
      console.error(
        `${service} exited ${signal ? `from ${signal}` : `with code ${code}`}.`,
      );
      process.exitCode = code ?? 1;
    }
    stopChildren();
  });
}

process.on("SIGINT", () => stopChildren("SIGINT"));
process.on("SIGTERM", () => stopChildren("SIGTERM"));
