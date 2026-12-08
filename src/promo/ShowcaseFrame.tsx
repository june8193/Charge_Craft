import { useState } from 'react';
import {
  DEFAULT_SHOWCASE_TABS,
  type ShowcaseTabId,
  type ShowcaseTabItem,
} from './showcaseData';

export interface ShowcaseFrameProps {
  tabs?: ShowcaseTabItem[];
}

function WireframePlaceholder({ tab }: { tab: ShowcaseTabItem }) {
  return (
    <div
      className="promo-wireframe"
      data-testid="showcase-wireframe"
      data-tab-id={tab.id}
    >
      <div className="promo-wireframe-badge">
        <span className="promo-wireframe-dot" aria-hidden="true" />
        <span>스크린샷 슬롯 · {tab.tabLabel}</span>
      </div>
      <WireframeSilhouette id={tab.id} />
    </div>
  );
}

function WireframeSilhouette({ id }: { id: ShowcaseTabId }) {
  if (id === 'testbed') {
    return (
      <div className="promo-wf-grid promo-wf-testbed" aria-hidden="true">
        <div className="promo-wf-block promo-wf-board">
          <span className="promo-wf-label">2D PCB TESTBED · EVSE ↔ EV</span>
          <div className="promo-wf-pcb-nodes">
            <span className="promo-wf-chip">RV32IM MCU</span>
            <span className="promo-wf-chip promo-wf-chip-accent">CP PWM</span>
            <span className="promo-wf-chip promo-wf-chip-green">RELAY</span>
          </div>
        </div>
        <div className="promo-wf-block promo-wf-side">
          <span className="promo-wf-label">SANDBOX / VERIFY</span>
          <div className="promo-wf-lines">
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    );
  }

  if (id === 'manual') {
    return (
      <div className="promo-wf-grid promo-wf-manual" aria-hidden="true">
        <div className="promo-wf-block promo-wf-nav">
          <span className="promo-wf-label">DOCS &amp; MANUAL</span>
          <div className="promo-wf-lines">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
        <div className="promo-wf-block promo-wf-doc">
          <span className="promo-wf-label">REGISTER BIT MAP · IEC 61851-1</span>
          <div className="promo-wf-table">
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    );
  }

  if (id === 'home') {
    return (
      <div className="promo-wf-grid promo-wf-home" aria-hidden="true">
        <div className="promo-wf-block promo-wf-hero-card">
          <span className="promo-wf-label">TITLE HOME · CONTINUE / PROFILES</span>
          <div className="promo-wf-lines">
            <span />
            <span />
          </div>
        </div>
        <div className="promo-wf-block promo-wf-saves">
          <span className="promo-wf-label">SAVE MANAGER · ZIP BACKUP</span>
          <div className="promo-wf-lines">
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="promo-wf-grid promo-wf-workbench" aria-hidden="true">
      <div className="promo-wf-block promo-wf-sidebar">
        <span className="promo-wf-label">EXPLORER</span>
        <div className="promo-wf-lines">
          <span />
          <span />
          <span />
        </div>
      </div>
      <div className="promo-wf-block promo-wf-editor">
        <span className="promo-wf-label">C / MAKEFILE · 2-PANE EDITOR</span>
        <div className="promo-wf-lines">
          <span />
          <span />
          <span />
          <span />
        </div>
      </div>
      <div className="promo-wf-block promo-wf-drawer">
        <span className="promo-wf-label">OSCILLOSCOPE · WATCH &amp; MMIO</span>
        <div className="promo-wf-wave" />
      </div>
    </div>
  );
}

export function ShowcaseFrame({ tabs = DEFAULT_SHOWCASE_TABS }: ShowcaseFrameProps) {
  const safeTabs = tabs.length > 0 ? tabs : DEFAULT_SHOWCASE_TABS;
  const [activeId, setActiveId] = useState<ShowcaseTabId>(safeTabs[0].id);
  const activeTab = safeTabs.find((tab) => tab.id === activeId) ?? safeTabs[0];

  return (
    <div className="promo-showcase">
      <div className="promo-showcase-tabs" role="tablist" aria-label="워크벤치 화면 쇼케이스">
        {safeTabs.map((tab) => {
          const isSelected = tab.id === activeTab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`promo-showcase-tab${isSelected ? ' is-active' : ''}`}
              onClick={() => setActiveId(tab.id)}
            >
              <span className="promo-showcase-tab-title">{tab.tabLabel}</span>
              <span className="promo-showcase-tab-sub">{tab.tabSubLabel}</span>
            </button>
          );
        })}
      </div>

      <div className="promo-showcase-window" data-testid="showcase-frame">
        <div className="promo-window-titlebar">
          <div className="promo-window-brand">
            <span className="promo-window-dot" aria-hidden="true" />
            <span>Charge Craft — {activeTab.tabLabel}</span>
          </div>
          <div className="promo-window-controls" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        </div>

        <div className="promo-window-viewport">
          {activeTab.imageSrc ? (
            <img
              src={activeTab.imageSrc}
              alt={activeTab.imageAlt ?? activeTab.captionTitle}
              className="promo-showcase-image"
            />
          ) : (
            <WireframePlaceholder tab={activeTab} />
          )}
        </div>
      </div>

      <div className="promo-showcase-caption">
        <h3>{activeTab.captionTitle}</h3>
        <p>{activeTab.captionDescription}</p>
      </div>
    </div>
  );
}
