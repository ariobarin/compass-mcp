import { readFile } from "node:fs/promises";
import path from "node:path";

/** Answers the Worker's GitHub requests from a local Compass folder, so unpublished changes can be tested. */
export function serveLocalCompass(directory: string): void {
  const revision = "0".repeat(40);
  globalThis.fetch = async input => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname === "github.com") return new Response(`0000${revision} refs/heads/main\n`);
    const prefix = `/ariobarin/compass/${revision}/`;
    if (url.hostname !== "raw.githubusercontent.com" || !url.pathname.startsWith(prefix)) {
      throw new Error(`Unexpected request to ${url}`);
    }
    try {
      return new Response(await readFile(path.join(directory, decodeURIComponent(url.pathname.slice(prefix.length)))));
    } catch {
      return new Response("", { status: 404 });
    }
  };
}
