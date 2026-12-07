import { buildFlagOptionsFromExtraFlags, type BuildConfiguration } from './BuildConfig';
import type { BuildDiagnostic } from './DiagnosticsParser';

export type VariableFlavor = 'simple' | 'recursive';

export interface MakeVariable {
  name: string;
  value: string;
  flavor: VariableFlavor;
}

export interface MakeRule {
  targets: string[];
  prerequisites: string[];
  recipes: string[];
  line: number;
}

export interface MakePatternRule {
  targetPattern: string;
  prereqPatterns: string[];
  recipes: string[];
  line: number;
}

export interface MakefileAst {
  variables: Record<string, MakeVariable>;
  explicitRules: MakeRule[];
  patternRules: MakePatternRule[];
  phonyTargets: string[];
  defaultGoal: string | null;
}

export type ParseMakefileResult =
  | { ok: true; ast: MakefileAst }
  | { ok: false; rawLog: string; diagnostics: BuildDiagnostic[] };

export interface MakePlanStep {
  target: string;
  prerequisites: string[];
  commands: string[];
  phony: boolean;
}

export interface MakeDependencyGraph {
  defaultGoal: string;
  nodes: Record<
    string,
    {
      target: string;
      prerequisites: string[];
      phony: boolean;
    }
  >;
}

export interface ResolveMakePlanOptions {
  target?: string;
  availableFiles?: readonly string[];
}

export type ResolveMakePlanResult =
  | {
      ok: true;
      defaultGoal: string;
      steps: MakePlanStep[];
      graph: MakeDependencyGraph;
    }
  | {
      ok: false;
      rawLog: string;
      diagnostics: BuildDiagnostic[];
    };

export type TargetBuildStatus = 'Rebuilt' | 'Cached';

export interface CachedTargetArtifact {
  bytes: Uint8Array;
  preprocessedSource?: string;
  inputMtimeSeqs: Record<string, number>;
  commands: string[];
}

export interface IncrementalBuildCache {
  targets: Record<string, CachedTargetArtifact>;
}

export interface IncrementalPlanEvaluation {
  statuses: Record<string, TargetBuildStatus>;
}

/**
 * Evaluates each non-phony target in topological order as Rebuilt or Cached
 * by comparing VFS mtimeSeq snapshots and upstream rebuild status.
 */
export function evaluateIncrementalPlan(
  steps: readonly MakePlanStep[],
  vfsMtimeSeqs: Readonly<Record<string, number>>,
  cache: IncrementalBuildCache,
): IncrementalPlanEvaluation {
  const statuses: Record<string, TargetBuildStatus> = {};

  for (const step of steps) {
    if (step.phony || step.commands.length === 0) {
      continue;
    }

    const cached = cache.targets[step.target];
    let needsRebuild = !cached || cached.commands.join('\n') !== step.commands.join('\n');

    if (!needsRebuild && cached) {
      for (const prereq of step.prerequisites) {
        if (statuses[prereq] === 'Rebuilt') {
          needsRebuild = true;
          break;
        }
        if (statuses[prereq] === 'Cached') {
          continue;
        }
        const currentSeq = vfsMtimeSeqs[prereq];
        const cachedSeq = cached.inputMtimeSeqs[prereq];
        if (currentSeq === undefined || cachedSeq === undefined || currentSeq > cachedSeq) {
          needsRebuild = true;
          break;
        }
      }
    }

    statuses[step.target] = needsRebuild ? 'Rebuilt' : 'Cached';
  }

  return { statuses };
}

const BASE_COMPILER_FLAGS = new Set([
  '--target=riscv32-unknown-elf',
  '-mabi=ilp32',
  '-ffreestanding',
  '-nostdlib',
  '-nostdinc',
  '-g',
]);

export interface ExtractedCompileFlags {
  includeDirs: string[];
  defines: string[];
  extraFlags: string[];
}

/**
 * Extracts -I, -D, and extra compiler flags (e.g. -O0, -O2, -Wall) from an expanded Make recipe.
 */
export function extractCompileFlagsFromCommand(command: string): ExtractedCompileFlags {
  const tokens = splitTokens(command);
  const includeDirs: string[] = [];
  const defines: string[] = [];
  const extraFlags: string[] = [];

  for (let i = 1; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '-c' || tok === '-o' || tok === '-isystem') {
      i += 1;
      continue;
    }
    if (tok === '-I' && i + 1 < tokens.length) {
      includeDirs.push(tokens[++i]);
      continue;
    }
    if (tok.startsWith('-I') && tok.length > 2) {
      includeDirs.push(tok.slice(2));
      continue;
    }
    if (tok === '-D' && i + 1 < tokens.length) {
      defines.push(tokens[++i]);
      continue;
    }
    if (tok.startsWith('-D') && tok.length > 2) {
      defines.push(tok.slice(2));
      continue;
    }
    if (tok.startsWith('-') && !BASE_COMPILER_FLAGS.has(tok)) {
      extraFlags.push(tok);
    }
  }

  return { includeDirs, defines, extraFlags };
}

interface LogicalLine {
  text: string;
  startLine: number;
}

function joinContinuedLines(source: string): LogicalLine[] {
  const rawLines = source.split(/\r?\n/);
  const result: LogicalLine[] = [];

  let i = 0;
  while (i < rawLines.length) {
    const startLine = i + 1;
    let current = rawLines[i];

    // Recipe lines starting with Tab keep backslash continuations or simple lines;
    // top-level lines join trailing '\' with a single space.
    while (current.endsWith('\\') && i + 1 < rawLines.length && !current.startsWith('\t')) {
      i += 1;
      const next = rawLines[i].trimStart();
      current = `${current.slice(0, -1).trimEnd()} ${next}`;
    }

    result.push({ text: current, startLine });
    i += 1;
  }

  return result;
}

function stripComment(line: string): string {
  const idx = line.indexOf('#');
  return idx === -1 ? line : line.slice(0, idx);
}

function expandVariables(
  input: string,
  variables: Record<string, MakeVariable>,
  seen: Set<string> = new Set(),
): string {
  return input.replace(/\$\(([^)\s]+)\)|\$\{([^}\s]+)\}/g, (_match, p1, p2) => {
    const name = (p1 ?? p2) as string;
    if (seen.has(name)) {
      return '';
    }
    const variable = variables[name];
    if (!variable) {
      return '';
    }
    if (variable.flavor === 'simple') {
      return variable.value;
    }
    const nextSeen = new Set(seen);
    nextSeen.add(name);
    return expandVariables(variable.value, variables, nextSeen);
  });
}

function expandAutomaticVariables(
  command: string,
  target: string,
  prerequisites: readonly string[],
): string {
  const firstPrereq = prerequisites[0] ?? '';
  const allPrereqs = [...new Set(prerequisites)].join(' ');

  return command
    .replace(/\$@/g, target)
    .replace(/\$</g, firstPrereq)
    .replace(/\$\^/g, allPrereqs);
}

function appendUnique(target: string[], items: readonly string[]): void {
  for (const item of items) {
    if (!target.includes(item)) {
      target.push(item);
    }
  }
}

function splitTokens(text: string): string[] {
  return text
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);
}

export function createMakefileFailure(
  fileName: string,
  line: number,
  message: string,
  explanation: string,
  quickFix?: BuildDiagnostic['quickFix'],
): { ok: false; rawLog: string; diagnostics: BuildDiagnostic[] } {
  const rawLog = `${fileName}:${line}: *** ${message}. Stop.`;
  return {
    ok: false,
    rawLog,
    diagnostics: [
      {
        stage: 'makefile',
        stageLabel: 'Makefile',
        severity: 'error',
        message: `*** ${message}. Stop.`,
        explanation,
        file: fileName,
        line,
        column: 1,
        manualSectionId: 'makefile-syntax',
        ...(quickFix ? { quickFix } : {}),
      },
    ],
  };
}

/**
 * Parses a Makefile into variables, explicit rules, pattern rules, and .PHONY targets.
 */
export function parseMakefile(source: string, fileName = 'Makefile'): ParseMakefileResult {
  const logicalLines = joinContinuedLines(source);
  const variables: Record<string, MakeVariable> = {};
  const explicitRules: MakeRule[] = [];
  const patternRules: MakePatternRule[] = [];
  const phonySet = new Set<string>();
  let defaultGoal: string | null = null;

  let activeRule: { targets: string[]; prerequisites: string[]; recipes: string[]; line: number } | null =
    null;

  const flushActiveRule = () => {
    if (!activeRule) return;
    const isPattern = activeRule.targets.some((t) => t.includes('%'));
    if (isPattern) {
      for (const targetPattern of activeRule.targets) {
        patternRules.push({
          targetPattern,
          prereqPatterns: activeRule.prerequisites,
          recipes: activeRule.recipes,
          line: activeRule.line,
        });
      }
    } else {
      explicitRules.push(activeRule);
      if (!defaultGoal) {
        const firstReal = activeRule.targets.find((t) => !t.startsWith('.'));
        if (firstReal) {
          defaultGoal = firstReal;
        }
      }
    }
    activeRule = null;
  };

  for (const { text: rawLine, startLine } of logicalLines) {
    if (rawLine.startsWith('\t')) {
      const recipeBody = rawLine.slice(1).trim();
      if (!activeRule) {
        return createMakefileFailure(
          fileName,
          startLine,
          'recipe commences before first target',
          '레시피(Tab 들여쓰기 명령)는 반드시 타겟 규칙(`target: prereqs`) 아래에 위치해야 합니다.',
        );
      }
      if (recipeBody.length > 0) {
        activeRule.recipes.push(recipeBody);
      }
      continue;
    }

    const stripped = stripComment(rawLine);
    if (stripped.trim().length === 0) {
      continue;
    }

    if (/^ +/.test(rawLine) && activeRule) {
      const fixedLine = `\t${rawLine.replace(/^ +/, '')}`;
      return createMakefileFailure(
        fileName,
        startLine,
        'missing separator',
        'Makefile의 레시피 줄은 공백(Space)이 아니라 반드시 Tab(\\t) 문자로 시작해야 합니다.',
        {
          label: '공백을 Tab(\\t)으로 교체',
          file: fileName,
          line: startLine,
          replacementLine: fixedLine,
        },
      );
    }

    flushActiveRule();

    const assignMatch = /^([A-Za-z_][A-Za-z0-9_]*)\s*(:=|\+=|=)\s*(.*)$/.exec(stripped.trim());
    if (assignMatch) {
      const [, name, op, rawValue] = assignMatch;
      const value = rawValue.trim();
      if (op === ':=') {
        variables[name] = {
          name,
          value: expandVariables(value, variables),
          flavor: 'simple',
        };
      } else if (op === '=') {
        variables[name] = {
          name,
          value,
          flavor: 'recursive',
        };
      } else {
        const prev = variables[name];
        if (!prev) {
          variables[name] = { name, value, flavor: 'recursive' };
        } else if (prev.flavor === 'simple') {
          const expandedAdd = expandVariables(value, variables);
          variables[name] = {
            name,
            value: prev.value ? `${prev.value} ${expandedAdd}`.trim() : expandedAdd,
            flavor: 'simple',
          };
        } else {
          variables[name] = {
            name,
            value: prev.value ? `${prev.value} ${value}`.trim() : value,
            flavor: 'recursive',
          };
        }
      }
      continue;
    }

    const colonIdx = stripped.indexOf(':');
    if (colonIdx === -1) {
      return createMakefileFailure(
        fileName,
        startLine,
        'missing separator',
        'Makefile 구문이 올바르지 않습니다. 변수 할당(`:=`, `=`) 또는 규칙(`target: prereqs`) 형식인지 확인하세요.',
      );
    }

    const lhsRaw = stripped.slice(0, colonIdx);
    const rhsRaw = stripped.slice(colonIdx + 1);
    const targets = splitTokens(expandVariables(lhsRaw, variables));
    const prerequisites = splitTokens(expandVariables(rhsRaw, variables));

    if (targets.length === 1 && targets[0] === '.PHONY') {
      for (const p of prerequisites) {
        phonySet.add(p);
      }
      continue;
    }

    activeRule = {
      targets,
      prerequisites,
      recipes: [],
      line: startLine,
    };
  }

  flushActiveRule();

  return {
    ok: true,
    ast: {
      variables,
      explicitRules,
      patternRules,
      phonyTargets: [...phonySet],
      defaultGoal,
    },
  };
}

function matchPattern(pattern: string, target: string): string | null {
  const percentIdx = pattern.indexOf('%');
  if (percentIdx === -1) {
    return pattern === target ? '' : null;
  }
  const prefix = pattern.slice(0, percentIdx);
  const suffix = pattern.slice(percentIdx + 1);
  if (!target.startsWith(prefix) || !target.endsWith(suffix)) {
    return null;
  }
  if (target.length < prefix.length + suffix.length) {
    return null;
  }
  return target.slice(prefix.length, target.length - suffix.length);
}

function applyStem(pattern: string, stem: string): string {
  return pattern.replace('%', stem);
}

/**
 * Resolves the dependency graph and ordered build steps for a target goal.
 */
export function resolveMakePlan(
  ast: MakefileAst,
  options: ResolveMakePlanOptions = {},
): ResolveMakePlanResult {
  const goal = options.target ?? ast.defaultGoal;
  if (!goal) {
    return createMakefileFailure(
      'Makefile',
      1,
      'No targets',
      'Makefile에 빌드할 타겟 규칙이 정의되어 있지 않습니다.',
    );
  }

  const phonySet = new Set(ast.phonyTargets);
  const availableFiles = new Set(options.availableFiles ?? []);
  const explicitByTarget = new Map<
    string,
    { prerequisites: string[]; recipes: string[] }
  >();

  for (const rule of ast.explicitRules) {
    for (const t of rule.targets) {
      const existing = explicitByTarget.get(t);
      if (!existing) {
        explicitByTarget.set(t, {
          prerequisites: [...rule.prerequisites],
          recipes: [...rule.recipes],
        });
      } else {
        appendUnique(existing.prerequisites, rule.prerequisites);
        if (rule.recipes.length > 0) {
          existing.recipes = [...rule.recipes];
        }
      }
    }
  }

  const steps: MakePlanStep[] = [];
  const nodes: MakeDependencyGraph['nodes'] = {};
  const visited = new Set<string>();
  const visiting = new Set<string>();

  const resolveTarget = (target: string): ResolveMakePlanResult | null => {
    if (visited.has(target)) {
      return null;
    }
    if (visiting.has(target)) {
      return createMakefileFailure(
        'Makefile',
        1,
        `Circular dependency detected involving '${target}'`,
        `타겟 '${target}'에 순환 의존성이 있습니다.`,
      );
    }

    const explicit = explicitByTarget.get(target);
    let prerequisites: string[] = [];
    let recipes: string[] = [];

    if (explicit && explicit.recipes.length > 0) {
      prerequisites = [...explicit.prerequisites];
      recipes = [...explicit.recipes];
    } else {
      let matchedPattern: { prereqs: string[]; recipes: string[] } | null = null;
      for (const pat of ast.patternRules) {
        const stem = matchPattern(pat.targetPattern, target);
        if (stem !== null) {
          const patPrereqs = pat.prereqPatterns.map((p) => applyStem(p, stem));
          matchedPattern = { prereqs: patPrereqs, recipes: pat.recipes };
          break;
        }
      }

      if (matchedPattern) {
        prerequisites = [...matchedPattern.prereqs];
        if (explicit) {
          appendUnique(prerequisites, explicit.prerequisites);
        }
        recipes = [...matchedPattern.recipes];
      } else if (explicit) {
        prerequisites = [...explicit.prerequisites];
        recipes = [...explicit.recipes];
      } else if (availableFiles.has(target)) {
        visited.add(target);
        return null;
      } else {
        return createMakefileFailure(
          'Makefile',
          1,
          `No rule to make target '${target}'`,
          `타겟 '${target}'을(를) 빌드하는 규칙이나 소스 파일이 없습니다.`,
        );
      }
    }

    visiting.add(target);
    for (const prereq of prerequisites) {
      const err = resolveTarget(prereq);
      if (err) return err;
    }
    visiting.delete(target);
    visited.add(target);

    const commands = recipes.map((cmd) => {
      const expandedVars = expandVariables(cmd, ast.variables);
      return expandAutomaticVariables(expandedVars, target, prerequisites);
    });

    const phony = phonySet.has(target);
    nodes[target] = { target, prerequisites, phony };
    steps.push({ target, prerequisites, commands, phony });
    return null;
  };

  const err = resolveTarget(goal);
  if (err) return err;

  return {
    ok: true,
    defaultGoal: goal,
    steps,
    graph: {
      defaultGoal: goal,
      nodes,
    },
  };
}

/**
 * Derives a read-only BuildConfiguration snapshot from Makefile contents for UI inspection.
 */
export function deriveBuildConfigFromMakefile(
  makefileContent: string,
  fallback: BuildConfiguration,
  availableSources: readonly string[],
): BuildConfiguration {
  const parsed = parseMakefile(makefileContent);
  if (!parsed.ok) {
    return fallback;
  }
  const plan = resolveMakePlan(parsed.ast, { availableFiles: availableSources });
  const compileCommands: string[] = [];
  if (plan.ok) {
    for (const step of plan.steps) {
      if (!step.phony && step.target.endsWith('.o')) {
        compileCommands.push(...step.commands);
      }
    }
  }
  if (compileCommands.length === 0 && parsed.ast.variables.CFLAGS) {
    compileCommands.push(`clang ${parsed.ast.variables.CFLAGS.value}`);
  }
  if (compileCommands.length === 0) {
    return fallback;
  }

  const includeDirs = new Set<string>();
  const defines = new Set<string>();
  const extraFlags: string[] = [];
  for (const cmd of compileCommands) {
    const extracted = extractCompileFlagsFromCommand(cmd);
    extracted.includeDirs.forEach((d) => includeDirs.add(d));
    extracted.defines.forEach((def) => defines.add(def));
    extraFlags.push(...extracted.extraFlags);
  }
  return {
    ...fallback,
    includeDirs: includeDirs.size > 0 ? [...includeDirs] : fallback.includeDirs,
    defines: [...defines],
    ...buildFlagOptionsFromExtraFlags(extraFlags),
  };
}
