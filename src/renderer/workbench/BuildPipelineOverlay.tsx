import { useMemo, useState } from 'react';
import {
  addSourceToBuildConfig,
  generateReadOnlyMakefile,
  removeSourceFromBuildConfig,
  sourceToObjectPath,
  sourceToPreprocessedPath,
  type BuildConfiguration,
} from '../../core/build/BuildConfig';
import type { BuildSuccessResult } from '../../core/build/BuildEngine';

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
  onChangeBuildConfig: (next: BuildConfiguration) => void;
  onBuild: () => void;
  onReturnToLab: () => void;
}

function toggleListItem(list: readonly string[], item: string): string[] {
  return list.includes(item) ? list.filter((entry) => entry !== item) : [...list, item];
}

interface FlagTagEditorProps {
  label: string;
  flagPrefix: '-I' | '-D';
  items: readonly string[];
  placeholder: string;
  inputTestId: string;
  addBtnTestId: string;
  onChangeItems: (next: string[]) => void;
}

function FlagTagEditor({
  label,
  flagPrefix,
  items,
  placeholder,
  inputTestId,
  addBtnTestId,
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
          placeholder={placeholder}
          data-testid={inputTestId}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button type="button" data-testid={addBtnTestId} onClick={handleAdd}>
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
  onChangeBuildConfig,
  onBuild,
  onReturnToLab,
}: BuildPipelineOverlayProps) {
  const [inspected, setInspected] = useState<InspectedArtifact>(null);

  const makefilePreview = useMemo(
    () => generateReadOnlyMakefile(buildConfig),
    [buildConfig],
  );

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
          <h2 className="cc-tech-title">[2. Build Pipeline] — 분할 컴파일 · 링킹 &amp; 아티팩트 인스펙터</h2>
          <p className="cc-tech-sub">
            컴파일 대상(.c → .o), 플래그(-I/-D/-Wall/-O2), 링크 대상을 구성하고 생성된 Makefile과 .i/.o/.elf 아티팩트를 검사합니다.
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
            <h3>2. Compiler Flags (-I / -D / -Wall / -O2)</h3>
            <div className="cc-pipeline-flag-toggles">
              <label className="cc-pipeline-check-item">
                <input
                  type="checkbox"
                  checked={buildConfig.wall}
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
                  checked={buildConfig.optLevel === '-O2'}
                  disabled={!o2Unlocked}
                  data-testid="toggle-flag-o2"
                  onChange={() =>
                    onChangeBuildConfig({
                      ...buildConfig,
                      optLevel: buildConfig.optLevel === '-O2' ? '-O0' : '-O2',
                    })
                  }
                />
                <span>{o2Unlocked ? '-O2 (최적화)' : '🔒 -O2 (B1 해금 시 활성화)'}</span>
              </label>
            </div>

            <FlagTagEditor
              label="Include Paths (-I)"
              flagPrefix="-I"
              items={buildConfig.includeDirs}
              placeholder="include/hal"
              inputTestId="add-include-input"
              addBtnTestId="add-include-btn"
              onChangeItems={(includeDirs) =>
                onChangeBuildConfig({ ...buildConfig, includeDirs })
              }
            />

            <FlagTagEditor
              label="Macro Defines (-D)"
              flagPrefix="-D"
              items={buildConfig.defines}
              placeholder="USE_HAL=1"
              inputTestId="add-define-input"
              addBtnTestId="add-define-btn"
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
              {buildConfig.compileSources.map((src) => {
                const objPath = sourceToObjectPath(src);
                const ppPath = sourceToPreprocessedPath(src);
                const isIActive = inspected?.kind === 'i' && inspected.sourcePath === src;
                const isOActive = inspected?.kind === 'o' && inspected.objectPath === objPath;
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
                  build/firmware.elf (.elf Memory Map)
                </button>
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
                    <table className="cc-pipeline-table">
                      <thead>
                        <tr>
                          <th>Kind</th>
                          <th>Symbol</th>
                          <th>Size</th>
                        </tr>
                      </thead>
                      <tbody>
                        {lastBuild.objectSymbolsByPath[inspected.objectPath].map((sym, idx) => (
                          <tr key={`${sym.name}-${sym.kind}-${idx}`}>
                            <td>
                              <span className={`cc-sym-badge is-${sym.kind}`}>{sym.kind}</span>
                            </td>
                            <td>{sym.name}</td>
                            <td>{sym.size} B</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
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
                      <table className="cc-pipeline-table">
                        <thead>
                          <tr>
                            <th>Section</th>
                            <th>Region</th>
                            <th>Address</th>
                            <th>Size</th>
                          </tr>
                        </thead>
                        <tbody>
                          {lastBuild.memoryMap.sections.map((sec) => (
                            <tr key={sec.name}>
                              <td>{sec.name}</td>
                              <td>{sec.region.toUpperCase()}</td>
                              <td>0x{sec.addr.toString(16).padStart(8, '0')}</td>
                              <td>{sec.size} B</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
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
            <h3>5. Read-Only Makefile Preview</h3>
            <pre className="cc-pipeline-pre" data-testid="build-makefile-preview">
              {makefilePreview}
            </pre>
          </article>
        </div>
      </div>
    </section>
  );
}
