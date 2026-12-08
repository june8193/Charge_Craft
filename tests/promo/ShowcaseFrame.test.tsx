// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ShowcaseFrame } from '../../src/promo/ShowcaseFrame';
import { DEFAULT_SHOWCASE_TABS, type ShowcaseTabItem } from '../../src/promo/showcaseData';

describe('ShowcaseFrame 4-tab workbench showcase', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders all 4 showcase tabs, switches active tab and caption, and renders wireframe placeholder when imageSrc is omitted', () => {
    render(<ShowcaseFrame />);

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    expect(tabs.map((t) => t.textContent)).toEqual(
      expect.arrayContaining([
        expect.stringContaining('도킹 워크벤치'),
        expect.stringContaining('2D PCB 테스트베드'),
        expect.stringContaining('데이터시트 & 매뉴얼'),
        expect.stringContaining('타이틀 홈 & 세이브 관리'),
      ]),
    );

    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText(DEFAULT_SHOWCASE_TABS[0].captionTitle)).toBeInTheDocument();
    expect(screen.getByTestId('showcase-wireframe')).toHaveAttribute(
      'data-tab-id',
      'workbench',
    );

    fireEvent.click(tabs[1]);

    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(tabs[0]).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByText(DEFAULT_SHOWCASE_TABS[1].captionTitle)).toBeInTheDocument();
    expect(screen.getByText(DEFAULT_SHOWCASE_TABS[1].captionDescription)).toBeInTheDocument();
    expect(screen.getByTestId('showcase-wireframe')).toHaveAttribute(
      'data-tab-id',
      'testbed',
    );
  });

  it('renders the real screenshot image inside the 32px titlebar frame when imageSrc is provided', () => {
    const tabsWithImage: ShowcaseTabItem[] = DEFAULT_SHOWCASE_TABS.map((tab) =>
      tab.id === 'testbed'
        ? {
            ...tab,
            imageSrc: './screenshots/testbed.png',
            imageAlt: '2D PCB 테스트베드 실제 화면',
          }
        : tab,
    );

    render(<ShowcaseFrame tabs={tabsWithImage} />);

    // First tab still shows wireframe placeholder
    expect(screen.getByTestId('showcase-wireframe')).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();

    // Switching to testbed tab shows the image instead of wireframe
    fireEvent.click(screen.getByRole('tab', { name: /2D PCB 테스트베드/ }));

    expect(screen.queryByTestId('showcase-wireframe')).not.toBeInTheDocument();
    const img = screen.getByRole('img', { name: '2D PCB 테스트베드 실제 화면' });
    expect(img).toHaveAttribute('src', './screenshots/testbed.png');
  });
});
