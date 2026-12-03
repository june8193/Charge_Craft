import type { MemoryUsageSummary } from '../../core/build/ElfParser';
import type { SimulationStatus } from '../../core/simulation/SimulationSession';

interface StatusBarProps {
  stageId: string;
  simStatus: SimulationStatus;
  diagnosticCount: number;
  memoryUsage: MemoryUsageSummary | null;
  onClickDiagnostics: () => void;
}

export function formatMemoryUsageBadge(memoryUsage: MemoryUsageSummary): string {
  return `Flash ${memoryUsage.flashUsedBytes} B / 256 KB · SRAM ${memoryUsage.sramUsedBytes} B / 64 KB`;
}

export function StatusBar({
  stageId,
  simStatus,
  diagnosticCount,
  memoryUsage,
  onClickDiagnostics,
}: StatusBarProps) {
  const diagLabel =
    diagnosticCount === 1 ? '1 error' : `${diagnosticCount} errors`;

  const memoryLabel = memoryUsage
    ? formatMemoryUsageBadge(memoryUsage)
    : 'Flash -- · SRAM --';

  return (
    <footer className="cc-status-bar" data-testid="workbench-status-bar">
      <div className="cc-status-bar-left">
        <span className="cc-status-item is-stage" data-testid="status-bar-stage">
          Stage {stageId}
        </span>
        <span className={`cc-status-item is-mcu is-${simStatus}`} data-testid="status-bar-mcu">
          MCU: {simStatus.toUpperCase()}
        </span>
        <button
          type="button"
          className={`cc-status-item is-diag-btn ${diagnosticCount > 0 ? 'has-errors' : ''}`}
          data-testid="status-bar-diag"
          onClick={onClickDiagnostics}
          title="진단 패널 열기"
        >
          {diagLabel}
        </button>
      </div>
      <div className="cc-status-bar-right">
        <span className="cc-status-item is-memory" data-testid="status-bar-memory">
          {memoryLabel}
        </span>
      </div>
    </footer>
  );
}
