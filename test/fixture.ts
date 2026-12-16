import { GitHubCompassSource } from "../src/source.js";

export const revision = "a".repeat(40);

export function skillText(name: string, description: string, extra = ""): string {
  return `---\nname: ${name}\ndescription: ${description}\n${extra}---\n\n# ${name}\n`;
}

/** A Compass repository made of the given files. A number stands for an HTTP error at that path. */
export function fixtureSource(files: Record<string, string | number>, calls: string[] = []): GitHubCompassSource {
  return new GitHubCompassSource(async input => {
    const url = String(input);
    calls.push(url);
    if (url.includes(".git/info/refs?service=git-upload-pack")) {
      return new Response(`001e# service=git-upload-pack\n0000${revision} refs/heads/main\n`);
    }
    const path = decodeURIComponent(url.split(`/${revision}/`)[1] ?? "");
    const file = files[path];
    return typeof file === "string" ? new Response(file) : new Response("", { status: file ?? 404 });
  }, 60_000);
}
