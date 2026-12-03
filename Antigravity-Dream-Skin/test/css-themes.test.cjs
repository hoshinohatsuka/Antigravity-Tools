const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  CssThemeManager,
  parseThemeMetadata,
  bundleStylesheet,
  bundleThemeFolder,
  MAX_CSS_FILE_BYTES,
  MAX_THEME_FOLDER_BYTES,
} = require("../src/domain/css-themes.cjs");

const SAMPLE_PNG = Buffer.from(
  "89504e470d0a1a0a0000000d4948445200000001000000010802000000907753de0000000c49444154789c63f8cfc000000301010018dd8d2b0000000049454e44ae426082",
  "hex"
);

test("parseThemeMetadata extracts @name, @description, @author, @version, @source safely", () => {
  const css = `
  /**
   * @name        Dream Violet
   * @description Calm obsidian violet theme.
   * @author      hoshi
   * @version     1.2.3
   * @source      https://github.com/example/theme
   */
  :root { --primary: #b99bea !important; }
  `;
  const meta = parseThemeMetadata(css);
  assert.deepEqual(meta, {
    name: "Dream Violet",
    description: "Calm obsidian violet theme.",
    author: "hoshi",
    version: "1.2.3",
    source: "https://github.com/example/theme",
  });
  assert.deepEqual(parseThemeMetadata(":root { --a: 1; }"), {});
});

test("bundleThemeFolder inlines local @import & url() as data URIs, strips remote URLs, and blocks traversal & cycles", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "css-folder-"));
  const outsideFile = path.join(path.dirname(root), "secret-outside.css");
  fs.writeFileSync(outsideFile, "body { color: red; }");

  const folder = path.join(root, "pack");
  fs.mkdirSync(path.join(folder, "parts"), { recursive: true });
  fs.mkdirSync(path.join(folder, "assets"), { recursive: true });

  fs.writeFileSync(path.join(folder, "assets", "bg.png"), SAMPLE_PNG);
  fs.writeFileSync(
    path.join(folder, "parts", "cycle-a.css"),
    '@import "cycle-b.css";\n.a { color: #111; }'
  );
  fs.writeFileSync(
    path.join(folder, "parts", "cycle-b.css"),
    '@import "cycle-a.css";\n.b { color: #222; }'
  );
  fs.writeFileSync(
    path.join(folder, "parts", "ui.css"),
    '/* @import "ignored-in-comment.css"; */\nbody { background-image: url("../assets/bg.png"); }\n.leak { background: url("https://evil.example/pixel.png"); }'
  );
  fs.writeFileSync(
    path.join(folder, "theme.css"),
    [
      "/**",
      " * @name Pack Theme",
      " * @author Tester",
      " */",
      '@import url("https://evil.example/remote.css");',
      '@import "../../secret-outside.css";',
      '@import "parts/ui.css" (min-width: 800px);',
      '@import "parts/cycle-a.css";',
      ".root { color: #fff; }",
    ].join("\n")
  );

  const bundled = bundleThemeFolder(folder);
  assert.ok(!bundled.css.includes("https://evil.example/remote.css"), "remote @import must be stripped");
  assert.ok(!bundled.css.includes("https://evil.example/pixel.png"), "remote url() must be stripped");
  assert.ok(!bundled.css.includes("color: red"), "parent traversal @import must be blocked");
  assert.ok(bundled.css.includes('url("data:image/png;base64,'), "local asset must become data URI");
  assert.ok(bundled.css.includes("@media (min-width: 800px)"), "media query import preserved");
  assert.ok(bundled.css.includes(".a { color: #111; }") && bundled.css.includes(".b { color: #222; }"));
  assert.ok(bundled.warnings.some((w) => w.includes("外部") || w.includes("越界") || w.includes("循环")));

  // Cleanup outside file
  fs.rmSync(outsideFile, { force: true });
});

test("CssThemeManager loads built-in Catppuccin Turbo & Midnight, imports/compiles/removes user themes cleanly", () => {
  const builtinDir = path.resolve(__dirname, "../assets/css-themes");
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), "css-user-"));
  const mgr = new CssThemeManager({ builtinDir, userDir });

  const initial = mgr.listThemes();
  const ids = initial.map((t) => t.id);
  assert.ok(ids.includes("builtin:midnight"), "built-in Midnight theme must load");
  assert.ok(ids.includes("builtin:catppuccin-turbo"), "built-in Catppuccin Turbo theme must load");
  assert.equal(initial.find((t) => t.id === "builtin:midnight").valid, true);
  assert.equal(initial.find((t) => t.id === "builtin:catppuccin-turbo").valid, true);

  // Import standalone .css theme
  const srcDir = fs.mkdtempSync(path.join(os.tmpdir(), "css-src-"));
  const customFile = path.join(srcDir, "Starlit Neon.css");
  fs.writeFileSync(customFile, "/** @name Starlit Neon */\n:root { --primary: #38bdf8 !important; }");

  const imported = mgr.importThemeFile(customFile);
  assert.equal(imported.ok, true);
  assert.equal(imported.theme.name, "Starlit Neon");
  assert.ok(imported.theme.id.startsWith("user:"));

  const compiled = mgr.compileActiveThemes(["builtin:midnight", imported.theme.id]);
  assert.equal(compiled.activeCount, 2);
  assert.ok(compiled.key !== "none" && compiled.key.length === 16);
  assert.ok(compiled.css.includes("--bettergravity-accent"));
  assert.ok(compiled.css.includes("--primary: #38bdf8 !important;"));

  assert.equal(mgr.removeUserTheme("builtin:midnight").ok, false, "must refuse removing built-in theme");
  assert.equal(mgr.removeUserTheme("user:../escape").ok, false, "must reject traversal removal");
  assert.equal(mgr.removeUserTheme(imported.theme.id).ok, true);
  assert.equal(mgr.listThemes().some((t) => t.id === imported.theme.id), false);
});

test("bundleStylesheet & bundleThemeFolder reject oversized assets safely", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "css-size-"));
  const bigFolder = path.join(tmp, "too-big");
  fs.mkdirSync(bigFolder);
  fs.writeFileSync(path.join(bigFolder, "theme.css"), ":root {}");
  fs.writeFileSync(path.join(bigFolder, "huge.bin"), Buffer.alloc(MAX_THEME_FOLDER_BYTES + 16));
  assert.throws(() => bundleThemeFolder(bigFolder), /超过/);

  const bigFile = path.join(tmp, "huge.css");
  fs.writeFileSync(bigFile, Buffer.alloc(MAX_CSS_FILE_BYTES + 16, 0x20));
  const mgr = new CssThemeManager({ userDir: tmp });
  assert.equal(mgr.importThemeFile(bigFile).ok, false);
});
