import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";
const python = join(root, "back-end", ".venv", windows ? "Scripts/python.exe" : "bin/python");
const next = join(root, "front-end", "node_modules", "next", "dist", "bin", "next");
const children = new Set();
let stopping = false;

function signalChild(child, signal) {
  if (!child.pid) return;
  try {
    if (windows) {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      process.kill(-child.pid, signal);
    }
  } catch (error) {
    if (error.code !== "ESRCH") console.error("Could not stop a development server cleanly.");
  }
}

function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  process.exitCode = code;
  for (const child of children) signalChild(child, "SIGTERM");
  setTimeout(() => {
    for (const child of children) signalChild(child, "SIGKILL");
  }, 4000).unref();
}

function start(name, executable, args, cwd) {
  const child = spawn(executable, args, { cwd, stdio: "inherit", detached: !windows });
  children.add(child);
  child.on("error", () => {
    children.delete(child);
    console.error(`${name} could not start. Check the setup instructions in README.md.`);
    shutdown(1);
  });
  child.on("exit", (code) => {
    children.delete(child);
    if (!stopping) {
      console.error(`${name} stopped (exit ${code ?? "signal"}); stopping both servers.`);
      shutdown(code || 1);
    }
  });
}

function checkPort(port) {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", () => reject(new Error(`Port ${port} is unavailable. Stop the process using it and retry.`)));
    server.listen(port, "127.0.0.1", () => server.close(resolvePort));
  });
}

process.on("SIGINT", () => shutdown());
process.on("SIGTERM", () => shutdown());

try {
  if (!existsSync(python)) throw new Error("Create back-end/.venv with Python 3.12 or 3.13 first. See README.md.");
  if (!existsSync(next)) throw new Error("Install frontend dependencies with npm --prefix front-end ci first.");
  await Promise.all([checkPort(8000), checkPort(3000)]);
  start("Backend", python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload"], join(root, "back-end"));
  start("Frontend", process.execPath, [next, "dev", "--hostname", "127.0.0.1", "--port", "3000"], join(root, "front-end"));
  console.log("Starting SEVA SATHI: http://127.0.0.1:3000 (API: http://127.0.0.1:8000). Ctrl+C stops both servers.");
} catch (error) {
  console.error(error.message);
  shutdown(1);
}
