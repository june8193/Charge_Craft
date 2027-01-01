import { useId, useMemo, useState } from 'react';
import { WorkbenchIcon } from './WorkbenchIcons';
import {
  addSourceToBuildConfig,
  generateReadOnlyMakefile,
  isSoftFloatHelperSymbol,
  removeSourceFromBuildConfig,
  sourceToObjectPath,
  sourceToPreprocessedPath,
  type BuildConfiguration,
} from '../../core/build/BuildConfig';
import type { BuildSuccessResult } from '../../core/build/BuildEngine';
import { deriveBuildConfigFromMakefile } from '../../core/build/MakeSubsetRunner';

export type InspectedArtifact =
  | { kind: 'i'; sourcePath: string }
  | { kind: 'o'; objectPath: string }
  | { kind: 'elf' }
  | null;

interface BuildPipelineOverlayProps {
  availableSources: readonly string[];
  buildConfig: BuildConfiguration;
  lastBuild: BuildSuccessResult | null;
  isBuilding: boolean;
  o2Unlocked?: boolean;
  buildStage4Active?: boolean;
  makefileContent?: string;
  onChangeBuildConfig: (next: BuildConfiguration) => void;
  onBuild: () => void;
  onReturnToLab: () => void;
}

function toggleListItem(list: readonly string[], item: string): string[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

const OBJECT_SYMBOL_TABLE_COLUMNS = ['Kind', 'Symbol', 'Size'] as const;
const ELF_MEMORY_MAP_COLUMNS = ['Section', 'Region', 'Address', 'Size'] as const;

interface FlagTagEditorProps {
  label: string;
  flagPrefix: '-I' | '-D';
  items: readonly string[];
  placeholder: string;
  inputTestId: string;
  addBtnTestId: string;
  disabled?: boolean;
  onChangeItems: (next: string[]) => void;
}

function FlagTagEditor({
  label,
  flagPrefix,
  items,
  placeholder,
  inputTestId,
  addBtnTestId,
  disabled = false,
  onChangeItems,
}: FlagTagEditorProps) {
  const [draft, setDraft] = useState('');

  const handleAdd = () => {
    const stripRegex = flagPrefix === '-I' ? /^-I/ : /^-D/;
    const trimmed = draft.trim().replace(stripRegex, '');
    if (!trimmed || items.includes(trimmed)) {
      return;
    }
    onChangeItems([...items, trimmed]);
    setDraft('');
  };

  return (
    <div className="cc-pipeline-tag-group">
      <div className="cc-pipeline-tag-label">{label}</div>
      <div className="cc-pipeline-tags">
        {items.map((item) => (
          <span key={item} className="cc-pipeline-tag">
            {flagPrefix}
            {item}
            <button
              type="button"
              disabled={disabled}
              aria-label={`Remove ${flagPrefix}${item}`}
              onClick={() => onChangeItems(items.filter((entry) => entry !== item))}
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="cc-pipeline-inline-add">
        <input
          type="text"
          value={draft}
          disabled={disabled}
          placeholder={placeholder}
          data-testid={inputTestId}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="button" disabled={disabled} data-testid={addBtnTestId} onClick={handleAdd}>
          + {flagPrefix}
        </button>
      </div>
    </div>
  );
}

export function BuildPipelineOverlay({
  availableSources,
  buildConfig,
  lastBuild,
  isBuilding,
  o2Unlocked = true,
  buildStage4Active = false,
  makefileContent,
  onChangeBuildConfig,
  onBuild,
  onReturnToLab,
}: BuildPipelineOverlayProps) {
  const idPrefix = useId();
  const [inspected, setInspected] = useState<InspectedArtifact>(null);

  const displayedBuildConfig = useMemo(
    () =>
      buildStage4Active && makefileContent
        ? deriveBuildConfigFromMakefile(makefileContent, buildConfig, availableSources)
        : buildConfig,
    [availableSources, buildConfig, buildStage4Active, makefileContent],
  );

  const makefilePreview = useMemo(
    () =>
      buildStage4Active
        ? (makefileContent ?? lastBuild?.makefilePreview ?? '')
        : generateReadOnlyMakefile(buildConfig),
    [buildConfig, buildStage4Active, lastBuild?.makefilePreview, makefileContent],
  );

  const pipelineNodes = useMemo(() => {
    if (buildStage4Active && lastBuild?.makeGraph) {
      const nodes: { src: string; objPath: string; ppPath: string }[] = [];
      for (const node of Object.values(lastBuild.makeGraph.nodes)) {
        if (node.phony || !node.target.endsWith('.o')) continue;
        const src = node.prerequisites.find((p) => p.endsWith('.c'));
        if (!src) continue;
        nodes.push({
          src,
          objPath: node.target,
          ppPath: sourceToPreprocessedPath(src),
        });
      }
      if (nodes.length > 0) {
        return nodes;
      }
    }
    return buildConfig.compileSources.map((src) => ({
      src,
      objPath: sourceToObjectPath(src),
      ppPath: sourceToPreprocessedPath(src),
    }));
  }, [buildConfig.compileSources, buildStage4Active, lastBuild?.makeGraph]);

  const elfTargetPath = useMemo(() => {
    if (buildStage4Active && lastBuild?.makeGraph) {
      const elfNode = Object.values(lastBuild.makeGraph.nodes).find(
        (n) => !n.phony && n.target.endsWith('.elf'),
      );
      if (elfNode) return elfNode.target;
    }
    return 'build/firmware.elf';
  }, [buildStage4Active, lastBuild?.makeGraph]);

  const objectCandidates = useMemo(() => {
    const set = new Set<string>(buildConfig.compileSources.map(sourceToObjectPath));
    for (const obj of buildConfig.linkObjects) {
      set.add(obj);
    }
    return [...set];
  }, [buildConfig.compileSources, buildConfig.linkObjects]);

  const handleToggleSource = (sourcePath: string) => {
    const nextConfig = buildConfig.compileSources.includes(sourcePath)
      ? removeSourceFromBuildConfig(buildConfig, sourcePath)
      : addSourceToBuildConfig(buildConfig, sourcePath);
    onChangeBuildConfig(nextConfig);
  };

  return (
    <section
      className="cc-pipeline-overlay"
      data-testid="build-pipeline-overlay"
      aria-label="Build Pipeline & Artifact Inspector"
    >
      <header className="cc-pipeline-header">
        <div>
          <h2 className="cc-tech-title">
            {buildStage4Active
              ? '[2. Build Pipeline] — Makefile SSOT & 증분 빌드 인스펙터'
              : '[2. Build Pipeline] — 분할 컴파일 · 링킹 & 아티팩트 인스펙터'}
          </h2>
          {buildStage4Active && (
            <span className="cc-pipeline-ssot-badge" data-testid="pipeline-ssot-badge">
              Makefile SSOT · 읽기 전용 인스펙터
            </span>
          )}
          <p className="cc-tech-sub">
            {buildStage4Active
              ? 'Build 4단계에서는 워크스페이스 Makefile이 빌드의 단일 진실의 원천(SSOT)입니다. 이 뷰에서 타겟별 Rebuilt/Cached 상태와 .i/.o/.elf 아티팩트를 검사할 수 있습니다.'
              : '컴파일 대상(.c → .o), 플래그(-I/-D/-Wall/-O2), 링크 대상을 구성하고 생성된 Makefile과 .i/.o/.elf 아티팩트를 검사합니다.'}
          </p>
        </div>
        <div className="cc-pipeline-header-actions">
          <button
            type="button"
            className="cc-hud-btn is-active"
            disabled={isBuilding}
            data-testid="pipeline-build-btn"
            onClick={onBuild}
          >
            {isBuilding ? 'Building…' : 'Build Now'}
          </button>
          <button type="button" className="cc-hud-btn" onClick={onReturnToLab}>
            Lab &amp; Code로 돌아가기
          </button>
        </div>
      </header>

      <div className="cc-pipeline-grid">
        {/* Left: Configuration Controls */}
        <div className="cc-pipeline-column">
          <article className="cc-pipeline-card">
            <h3>1. Compile Targets (.c → .o)</h3>
            <div className="cc-pipeline-checklist">
              {availableSources.map((src) => {
                const checked = buildConfig.compileSources.includes(src);
                return (
                  <label key={src} className="cc-pipeline-check-item">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={buildStage4Active}
                      data-testid={`toggle-compile-${src}`}
                      onChange={() => handleToggleSource(src)}
                    />
                    <span>{src}</span>
                  </label>
                );
              })}
            </div>
          </article>

          <article className="cc-pipeline-card">
            <h3>2. Compiler Flags (-I / -D / -Wall / -O2 / FPU)</h3>
            <div className="cc-pipeline-flag-toggles">
              <label className="cc-pipeline-check-item">
                <input
                  type="checkbox"
                  checked={displayedBuildConfig.wall}
                  disabled={buildStage4Active}
                  data-testid="toggle-flag-wall"
                  onChange={() =>
                    onChangeBuildConfig({ ...buildConfig, wall: !buildConfig.wall })
                  }
                />
                <span>-Wall (경고 활성화)</span>
              </label>
              <label
                className="cc-pipeline-check-item"
                title={o2Unlocked ? '-O2 최적화 토글' : '보너스 B1 해금 시 활성화'}
              >
                <input
                  type="checkbox"
                  checked={displayedBuildConfig.optLevel === '-O2'}
                  disabled={buildStage4Active || !o2Unlocked}
                  data-testid="toggle-flag-o2"
                  onChange={() =>
                    onChangeBuildConfig({
                      ...buildConfig,
                      optLevel: buildConfig.optLevel === '-O2' ? '-O0' : '-O2',
                    })
                  }
                />
                <span className="cc-inline-icon-label">
                  {o2Unlocked ? (
                    '-O2 (최적화)'
                  ) : (
                    <>
                      <WorkbenchIcon name="lock" size={12} />
                      <span>-O2 (B1 해금 시 활성화)</span>
                    </>
                  )}
                </span>
              </label>
              <label className="cc-pipeline-check-item">
                <input
                  type="checkbox"
                  checked={Boolean(displayedBuildConfig.useHwFpu)}
                  disabled={buildStage4Active}
                  data-testid="toggle-flag-fpu"
                  onChange={() =>
                    onChangeBuildConfig({
                      ...buildConfig,
                      useHwFpu: !buildConfig.useHwFpu,
                    })
                  }
                />
                <span>-march=rv32imf (단정밀도 HW FPU)</span>
              </label>
              <label className="cc-pipeline-check-item">
                <input
                  type="checkbox"
                  checked={Boolean(displayedBuildConfig.wDoublePromotion)}
                  disabled={buildStage4Active}
                  data-testid="toggle-flag-double-promotion"
                  onChange={() =>
                    onChangeBuildConfig({
                      ...buildConfig,
                      wDoublePromotion: !buildConfig.wDoublePromotion,
                    })
                  }
                />
                <span>-Wdouble-promotion (double 암묵적 승격 경고)</span>
              </label>
            </div>

            <FlagTagEditor
              label="Include Paths (-I)"
              flagPrefix="-I"
              items={displayedBuildConfig.includeDirs}
              placeholder="include/hal"
              inputTestId="add-include-input"
              addBtnTestId="add-include-btn"
              disabled={buildStage4Active}
              onChangeItems={(includeDirs) =>
                onChangeBuildConfig({ ...buildConfig, includeDirs })
              }
            />

            <FlagTagEditor
              label="Macro Defines (-D)"
              flagPrefix="-D"
              items={displayedBuildConfig.defines}
              placeholder="USE_HAL=1"
              inputTestId="add-define-input"
              addBtnTestId="add-define-btn"
              disabled={buildStage4Active}
              onChangeItems={(defines) =>
                onChangeBuildConfig({ ...buildConfig, defines })
              }
            />
          </article>

          <article className="cc-pipeline-card">
            <h3>3. Link Targets (.o → .elf)</h3>
            <div className="cc-pipeline-checklist">
              {objectCandidates.map((objPath) => {
                const checked = buildConfig.linkObjects.includes(objPath);
                return (
                  <label key={objPath} className="cc-pipeline-check-item">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={buildStage4Active}
                      data-testid={`toggle-link-${objPath}`}
                      onChange={() =>
                        onChangeBuildConfig({
                          ...buildConfig,
                          linkObjects: toggleListItem(buildConfig.linkObjects, objPath),
                        })
                      }
                    />
                    <span>{objPath}</span>
                  </label>
                );
              })}
            </div>
          </article>
        </div>

        {/* Center/Right: Artifact Flow + Read-Only Makefile + Inspector */}
        <div className="cc-pipeline-column">
          <article className="cc-pipeline-card">
            <h3>4. Artifact Pipeline Nodes (.i / .o / .elf)</h3>
            <div className="cc-pipeline-nodes">
              {pipelineNodes.map(({ src, objPath, ppPath }) => {
                const isIActive = inspected?.kind === 'i' && inspected.sourcePath === src;
                const isOActive = inspected?.kind === 'o' && inspected.objectPath === objPath;
                const objStatus = lastBuild?.targetStatuses?.[objPath];
                return (
                  <div key={src} className="cc-pipeline-node-row">
                    <span className="cc-pipeline-node-src">{src}</span>
                    <span className="cc-pipeline-arrow">→</span>
                    <button
                      type="button"
                      className={`cc-pipeline-node-btn ${isIActive ? 'is-active' : ''}`}
                      data-testid={`artifact-node-i-${src}`}
                      onClick={() => setInspected({ kind: 'i', sourcePath: src })}
                    >
                      {ppPath} (.i)
                    </button>
                    <span className="cc-pipeline-arrow">→</span>
                    <button
                      type="button"
                      className={`cc-pipeline-node-btn ${isOActive ? 'is-active' : ''}`}
                      data-testid={`artifact-node-o-${objPath}`}
                      onClick={() => setInspected({ kind: 'o', objectPath: objPath })}
                    >
                      {objPath} (.o)
                    </button>
                    {objStatus && (
                      <span
                        className={`cc-build-status-badge is-${objStatus.toLowerCase()}`}
                        data-testid={`target-status-${objPath}`}
                      >
                        {objStatus}
                      </span>
                    )}
                  </div>
                );
              })}
              <div className="cc-pipeline-node-row is-elf-row">
                <button
                  type="button"
                  className={`cc-pipeline-node-btn is-elf ${inspected?.kind === 'elf' ? 'is-active' : ''}`}
                  data-testid="artifact-node-elf"
                  onClick={() => setInspected({ kind: 'elf' })}
                >
                  {elfTargetPath} (.elf Memory Map)
                </button>
                {lastBuild?.targetStatuses?.[elfTargetPath] && (
                  <span
                    className={`cc-build-status-badge is-${lastBuild.targetStatuses[elfTargetPath].toLowerCase()}`}
                    data-testid="target-status-elf"
                  >
                    {lastBuild.targetStatuses[elfTargetPath]}
                  </span>
                )}
              </div>
            </div>
          </article>

          {inspected && (
            <article className="cc-pipeline-card" data-testid="artifact-inspector-panel">
              {inspected.kind === 'i' && (
                <div data-testid="artifact-inspector-i">
                  <h3>.i Preprocessed Inspector — {inspected.sourcePath}</h3>
                  <pre className="cc-pipeline-pre">
                    {lastBuild?.preprocessedByFile[inspected.sourcePath] ??
                      '빌드를 실행하면 전처리(.i) 결과를 확인할 수 있습니다.'}
                  </pre>
                </div>
              )}

              {inspected.kind === 'o' && (
                <div data-testid="artifact-inspector-o">
                  <h3>.o Symbol Table — {inspected.objectPath}</h3>
                  {lastBuild?.objectSymbolsByPath[inspected.objectPath] ? (
                    <div
                      className="cc-table-wrap"
                      tabIndex={0}
                      role="region"
                      aria-labelledby={`${idPrefix}-obj-sym-caption`}
                    >
                      <table className="cc-pipeline-table cc-responsive-table">
                        <caption id={`${idPrefix}-obj-sym-caption`} className="cc-sr-only">
                          {inspected.objectPath} 심볼 테이블
                        </caption>
                        <thead>
                          <tr>
                            {OBJECT_SYMBOL_TABLE_COLUMNS.map((label) => (
                              <th key={label} scope="col">
                                {label}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {lastBuild.objectSymbolsByPath[inspected.objectPath].map((sym, idx) => (
                            <tr key={`${sym.name}-${sym.kind}-${idx}`}>
                              <td data-label={OBJECT_SYMBOL_TABLE_COLUMNS[0]}>
                                <span className={`cc-sym-badge is-${sym.kind}`}>{sym.kind}</span>
                              </td>
                              <td data-label={OBJECT_SYMBOL_TABLE_COLUMNS[1]}>
                                <span>{sym.name}</span>
                                {isSoftFloatHelperSymbol(sym.name) && (
                                  <span
                                    className="cc-sym-badge is-soft-float"
                                    data-testid={`soft-float-badge-${sym.name}`}
                                  >
                                    Soft-Float
                                  </span>
                                )}
                              </td>
                              <td data-label={OBJECT_SYMBOL_TABLE_COLUMNS[2]}>{sym.size} B</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="cc-pipeline-empty">
                      빌드를 실행하면 .o 심볼 테이블(T/U/t)을 확인할 수 있습니다.
                    </p>
                  )}
                </div>
              )}

              {inspected.kind === 'elf' && (
                <div data-testid="artifact-inspector-elf">
                  <h3>.elf Memory Map — Flash &amp; SRAM</h3>
                  {lastBuild?.memoryMap ? (
                    <>
                      <div className="cc-pipeline-mem-summary">
                        <span>
                          Flash: {lastBuild.memoryMap.flashUsedBytes} /{' '}
                          {lastBuild.memoryMap.flashTotalBytes} B
                        </span>
                        <span>
                          SRAM: {lastBuild.memoryMap.sramUsedBytes} /{' '}
                          {lastBuild.memoryMap.sramTotalBytes} B
                        </span>
                      </div>
                      <div
                        className="cc-table-wrap"
                        tabIndex={0}
                        role="region"
                        aria-labelledby={`${idPrefix}-elf-map-caption`}
                      >
                        <table className="cc-pipeline-table cc-responsive-table">
                          <caption id={`${idPrefix}-elf-map-caption`} className="cc-sr-only">
                            .elf 섹션 메모리 맵
                          </caption>
                          <thead>
                            <tr>
                              {ELF_MEMORY_MAP_COLUMNS.map((label) => (
                                <th key={label} scope="col">
                                  {label}
                                </th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {lastBuild.memoryMap.sections.map((sec) => (
                              <tr key={sec.name}>
                                <td data-label={ELF_MEMORY_MAP_COLUMNS[0]}>{sec.name}</td>
                                <td data-label={ELF_MEMORY_MAP_COLUMNS[1]}>{sec.region.toUpperCase()}</td>
                                <td data-label={ELF_MEMORY_MAP_COLUMNS[2]}>
                                  0x{sec.addr.toString(16).padStart(8, '0')}
                                </td>
                                <td data-label={ELF_MEMORY_MAP_COLUMNS[3]}>{sec.size} B</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : (
                    <p className="cc-pipeline-empty">
                      빌드를 실행하면 .elf 섹션 메모리 맵을 확인할 수 있습니다.
                    </p>
                  )}
                </div>
              )}
            </article>
          )}

          <article className="cc-pipeline-card">
            <h3>{buildStage4Active ? '5. Active Makefile (SSOT)' : '5. Read-Only Makefile Preview'}</h3>
            <pre className="cc-pipeline-pre" data-testid="build-makefile-preview">
              {makefilePreview}
            </pre>
          </article>
        </div>
      </div>
    </section>
  );
}
