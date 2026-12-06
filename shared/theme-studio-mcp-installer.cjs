/**
 * @file Explicit user-triggered installer/uninstaller for Theme Studio MCP Server & Skill.
 * Never touches live mcp_config.json in background; only mutates when explicitly called from Hub UI.
 * Preserves all sibling MCP server entries and keeps a non-clobbered `.agy-bak` backup.
 */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const MCP_SERVER_KEY = 'antigravity-theme-studio';
const DEFAULT_MCP_CONFIG_PATH = path.join(os.homedir(), '.gemini', 'antigravity', 'mcp_config.json');
const DEFAULT_SKILL_TARGET_DIR = path.join(os.homedir(), '.gemini', 'antigravity', 'skills', MCP_SERVER_KEY);

function resolveSourceSkillPath(suiteRoot = path.resolve(__dirname, '..')) {
  return path.join(path.resolve(suiteRoot), 'Antigravity-Dream-Skin', 'assets', 'skills', 'theme-studio', 'SKILL.md');
}

function buildThemeStudioMcpEntry({
  suiteRoot = path.resolve(__dirname, '..'),
  dataDir = '',
} = {}) {
  const serverScript = path.join(path.resolve(suiteRoot), 'shared', 'theme-studio-mcp.cjs');
  const entry = {
    command: 'node',
    args: [serverScript],
  };
  if (dataDir && String(dataDir).trim()) {
    entry.env = { ANTIGRAVITY_TOOLS_DATA_DIR: path.resolve(String(dataDir).trim()) };
  }
  return entry;
}

function readJsonSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return {};
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeAtomicJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  try {
    fs.renameSync(tmpPath, filePath);
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY')) {
      fs.writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
      try { fs.rmSync(tmpPath, { force: true }); } catch {}
    } else {
      try { fs.rmSync(tmpPath, { force: true }); } catch {}
      throw err;
    }
  }
}

function getThemeStudioMcpStatus({
  mcpConfigPath = DEFAULT_MCP_CONFIG_PATH,
  skillTargetDir = DEFAULT_SKILL_TARGET_DIR,
  suiteRoot = path.resolve(__dirname, '..'),
  dataDir = '',
} = {}) {
  const resolvedConfigPath = path.resolve(mcpConfigPath);
  const resolvedSkillDir = path.resolve(skillTargetDir);
  const doc = readJsonSafe(resolvedConfigPath);
  const servers = doc.mcpServers && typeof doc.mcpServers === 'object' ? doc.mcpServers : {};
  const registered = Boolean(servers[MCP_SERVER_KEY]);
  const skillInstalled = fs.existsSync(path.join(resolvedSkillDir, 'SKILL.md'));
  const entry = buildThemeStudioMcpEntry({ suiteRoot, dataDir });
  return {
    serverKey: MCP_SERVER_KEY,
    mcpConfigPath: resolvedConfigPath,
    skillTargetDir: resolvedSkillDir,
    registered,
    skillInstalled,
    backupExists: fs.existsSync(`${resolvedConfigPath}.agy-bak`),
    configuredCommandMatches: Boolean(
      registered &&
      Array.isArray(servers[MCP_SERVER_KEY]?.args) &&
      servers[MCP_SERVER_KEY].args[0] === entry.args[0],
    ),
    siblingServersCount: Object.keys(servers).filter((k) => k !== MCP_SERVER_KEY).length,
    snippet: JSON.stringify({ mcpServers: { [MCP_SERVER_KEY]: entry } }, null, 2),
  };
}

function installThemeStudioMcp({
  mcpConfigPath = DEFAULT_MCP_CONFIG_PATH,
  skillTargetDir = DEFAULT_SKILL_TARGET_DIR,
  suiteRoot = path.resolve(__dirname, '..'),
  dataDir = '',
} = {}) {
  const resolvedConfigPath = path.resolve(mcpConfigPath);
  const resolvedSkillDir = path.resolve(skillTargetDir);
  const bakPath = `${resolvedConfigPath}.agy-bak`;
  const sourceSkill = resolveSourceSkillPath(suiteRoot);

  if (fs.existsSync(resolvedConfigPath) && !fs.existsSync(bakPath)) {
    fs.copyFileSync(resolvedConfigPath, bakPath);
  }

  const doc = readJsonSafe(resolvedConfigPath);
  const prevServers = doc.mcpServers && typeof doc.mcpServers === 'object' && !Array.isArray(doc.mcpServers)
    ? doc.mcpServers
    : {};
  const entry = buildThemeStudioMcpEntry({ suiteRoot, dataDir });
  const nextDoc = {
    ...doc,
    mcpServers: {
      ...prevServers,
      [MCP_SERVER_KEY]: entry,
    },
  };
  writeAtomicJson(resolvedConfigPath, nextDoc);

  let skillCopied = false;
  if (fs.existsSync(sourceSkill)) {
    fs.mkdirSync(resolvedSkillDir, { recursive: true });
    fs.copyFileSync(sourceSkill, path.join(resolvedSkillDir, 'SKILL.md'));
    skillCopied = true;
  }

  return {
    ok: true,
    action: 'installed',
    skillCopied,
    status: getThemeStudioMcpStatus({
      mcpConfigPath: resolvedConfigPath,
      skillTargetDir: resolvedSkillDir,
      suiteRoot,
      dataDir,
    }),
  };
}

function uninstallThemeStudioMcp({
  mcpConfigPath = DEFAULT_MCP_CONFIG_PATH,
  skillTargetDir = DEFAULT_SKILL_TARGET_DIR,
  suiteRoot = path.resolve(__dirname, '..'),
  dataDir = '',
} = {}) {
  const resolvedConfigPath = path.resolve(mcpConfigPath);
  const resolvedSkillDir = path.resolve(skillTargetDir);

  if (fs.existsSync(resolvedConfigPath)) {
    const doc = readJsonSafe(resolvedConfigPath);
    if (doc.mcpServers && typeof doc.mcpServers === 'object' && !Array.isArray(doc.mcpServers)) {
      const nextServers = { ...doc.mcpServers };
      delete nextServers[MCP_SERVER_KEY];
      writeAtomicJson(resolvedConfigPath, { ...doc, mcpServers: nextServers });
    }
  }

  if (fs.existsSync(resolvedSkillDir)) {
    fs.rmSync(resolvedSkillDir, { recursive: true, force: true });
  }

  return {
    ok: true,
    action: 'uninstalled',
    status: getThemeStudioMcpStatus({
      mcpConfigPath: resolvedConfigPath,
      skillTargetDir: resolvedSkillDir,
      suiteRoot,
      dataDir,
    }),
  };
}

module.exports = {
  MCP_SERVER_KEY,
  DEFAULT_MCP_CONFIG_PATH,
  DEFAULT_SKILL_TARGET_DIR,
  resolveSourceSkillPath,
  buildThemeStudioMcpEntry,
  getThemeStudioMcpStatus,
  installThemeStudioMcp,
  uninstallThemeStudioMcp,
};
