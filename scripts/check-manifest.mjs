// Offline structural check for manifest.yml + referenced files.
// Forge CLI lint needs an Atlassian login, so this script catches the
// cross-reference mistakes (missing functions, resources, actions, skills)
// that lint would otherwise flag, without any account.
// Run: npm run check
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import YAML from 'yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = join(root, 'manifest.yml');

let failures = 0;
const fail = (msg) => { failures += 1; console.error(`✖ ${msg}`); };
const ok = (msg) => console.log(`✔ ${msg}`);

const manifest = YAML.parse(readFileSync(manifestPath, 'utf8'));
ok('manifest.yml parses as YAML');

// Forge manifests list modules as arrays of { key, ... } entries, not maps.
const asMap = (entries) => {
  const map = new Map();
  for (const entry of entries ?? []) map.set(entry.key, entry);
  return map;
};
const modules = manifest.modules ?? {};
const functions = asMap(modules.function);
const actions = asMap(modules.action);
const resources = asMap(manifest.resources);
const functionKeys = new Set(functions.keys());
const actionKeys = new Set(actions.keys());
const resourceKeys = new Set(resources.keys());

for (const [modType, entries] of Object.entries(modules)) {
  for (const mod of entries ?? []) {
    if (mod.function && !functionKeys.has(mod.function)) {
      fail(`${modType}:${mod.key} references missing function "${mod.function}"`);
    }
    if (mod.resource && !resourceKeys.has(mod.resource)) {
      fail(`${modType}:${mod.key} references missing resource "${mod.resource}"`);
    }
  }
}
ok(`all module function/resource references resolve (${functionKeys.size} functions, ${actionKeys.size} actions, ${resourceKeys.size} resources)`);

// --- function handlers must be "<file>.<export>" with the file present -----
for (const [key, fn] of functions) {
  const [file, exportName] = fn.handler.split('.');
  // Forge handlers are relative to src/ (index.handler -> src/index.js).
  const filePath = join(root, 'src', `${file}.js`);
  if (!existsSync(filePath)) {
    fail(`function ${key}: handler file ${file}.js missing`);
    continue;
  }
  const source = readFileSync(filePath, 'utf8');
  if (!source.includes(exportName)) fail(`function ${key}: export "${exportName}" not found in ${file}.js`);
}
ok('all function handlers point at existing files/exports');

// --- resources: path directories must exist ---------------------------------
for (const [key, res] of resources) {
  if (!existsSync(join(root, res.path))) fail(`resource ${key}: path "${res.path}" missing`);
}
ok('all resource paths exist');

// --- rovo:agent: prompt + icon resources, actions, skills -------------------
for (const [key, agent] of asMap(modules['rovo:agent'])) {
  if (agent.name?.length > 30) fail(`rovo:agent ${key}: name exceeds 30 chars`);
  for (const action of agent.actions ?? []) {
    if (!actionKeys.has(action)) fail(`rovo:agent ${key}: action "${action}" not defined`);
  }
  for (const skill of agent.skills ?? []) {
    const dir = join(root, 'skills', skill);
    const skillFile = join(dir, 'SKILL.md');
    if (!existsSync(skillFile)) { fail(`rovo:agent ${key}: skill "${skill}" has no skills/${skill}/SKILL.md`); continue; }
    const text = readFileSync(skillFile, 'utf8');
    const fm = text.match(/^---\n([\s\S]*?)\n---/);
    if (!fm) { fail(`skill ${skill}: no YAML frontmatter`); continue; }
    const front = YAML.parse(fm[1]);
    if (front.name !== skill) fail(`skill ${skill}: frontmatter name "${front.name}" must equal directory name`);
    if (typeof front.description !== 'string' || front.description.length < 50) {
      fail(`skill ${skill}: description must be ≥50 chars (got ${front.description?.length ?? 0})`);
    }
    const allowed = new Set((front['allowed-tools'] ?? '').split(/\s+/).filter(Boolean));
    for (const dep of asMap(modules['rovo:skill']).get(skill)?.dependencies?.tools ?? []) {
      if (!allowed.has(dep)) fail(`skill ${skill}: allowed-tools missing dependency "${dep}"`);
      if (!actionKeys.has(dep)) fail(`skill ${skill}: dependency "${dep}" is not a defined action`);
    }
  }
}
ok('rovo:agent actions/skills resolve');

// --- rovo:mcp: tools must exist, at most one module -------------------------
const mcpModules = [...asMap(modules['rovo:mcp'])];
if (mcpModules.length > 1) fail(`more than one rovo:mcp module (max 1 allowed)`);
for (const [key, mcp] of mcpModules) {
  if (mcp.name?.length > 30) fail(`rovo:mcp ${key}: name exceeds 30 chars`);
  if ((mcp.tools ?? []).length > 50) fail(`rovo:mcp ${key}: more than 50 tools`);
  for (const tool of mcp.tools ?? []) {
    if (!actionKeys.has(tool)) fail(`rovo:mcp ${key}: tool "${tool}" not defined`);
  }
}
ok('rovo:mcp tools resolve');

// --- action modules: function + verb + inputs -------------------------------
const VALID_VERBS = new Set(['GET', 'UPDATE', 'CREATE', 'DELETE', 'TRIGGER']);
for (const [key, action] of actions) {
  if (!VALID_VERBS.has(action.actionVerb)) fail(`action ${key}: invalid actionVerb "${action.actionVerb}"`);
  if (action.function && !functionKeys.has(action.function)) fail(`action ${key}: missing function "${action.function}"`);
  for (const [inputName, input] of Object.entries(action.inputs ?? {})) {
    if (!input.title || !input.type) fail(`action ${key}: input "${inputName}" missing title/type`);
  }
}
ok('action modules valid');

// --- scopes: graph scopes are the only ones that need admin grant -----------
const scopes = manifest.permissions?.scopes ?? [];
const graphScopes = scopes.filter((s) => s.startsWith('read:graph:'));
console.log(`ℹ scopes: ${scopes.join(', ')}`);
if (graphScopes.length) console.log(`ℹ graph scopes (${graphScopes.length}) need org-admin grant at install; app degrades gracefully without them`);

if (failures > 0) {
  console.error(`\n${failures} check(s) FAILED`);
  process.exit(1);
}
console.log('\nAll manifest checks passed.');
