import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseChangelog,
  tokenizeInlineMarkdown,
} from '../../src/promo/changelogParser';

describe('changelogParser', () => {
  it('extracts versions, dates, categories, and sanitized items from Keep a Changelog markdown', () => {
    const sample = [
      '# Changelog',
      '',
      '## [2.5.0] - 2026-12-08',
      '',
      '### Added',
      '- **다중 세이브 프로필**: 세이브별 독립 디렉토리 추가 ([상세 스펙](.backlog/done/multi-save-migration-system/spec.md))',
      '',
      '### Changed',
      '- **크롬 정리**: UI 변경 반영 ([타이틀바 스펙](.backlog/done/titlebar-menu-and-update-ux/spec.md), [에디터 탭 스펙](.backlog/done/editor-tab-dnd-and-bar-cleanup/spec.md))',
      '',
      '## [2.4.1] - 2026-12-07',
      '',
      '### Fixed',
      '- **테스트 수정**: 경합 수정 [내부 문서](.backlog/done/fix/spec.md) 완료',
      '',
      '### Removed',
      '- **레거시 제거**: 플로팅 창 제거',
      '',
    ].join('\r\n');

    const releases = parseChangelog(sample);

    expect(releases).toHaveLength(2);
    expect(releases[0]).toEqual({
      version: '2.5.0',
      date: '2026-12-08',
      sections: [
        {
          category: 'Added',
          items: ['**다중 세이브 프로필**: 세이브별 독립 디렉토리 추가'],
        },
        {
          category: 'Changed',
          items: ['**크롬 정리**: UI 변경 반영'],
        },
      ],
    });
    expect(releases[1]).toEqual({
      version: '2.4.1',
      date: '2026-12-07',
      sections: [
        {
          category: 'Fixed',
          items: ['**테스트 수정**: 경합 수정 완료'],
        },
        {
          category: 'Removed',
          items: ['**레거시 제거**: 플로팅 창 제거'],
        },
      ],
    });
  });

  it('tokenizes strong with nested inline code, standalone inline code, and external https links safely', () => {
    const tokens = tokenizeInlineMarkdown(
      '**게임 타이틀 홈 화면(`HomeScreen`) & 복귀**: `StatusBar`와 [문서](https://example.com/docs) 및 [위험](javascript:alert(1)) 확인',
    );

    expect(tokens).toEqual([
      {
        type: 'strong',
        children: [
          { type: 'text', value: '게임 타이틀 홈 화면(' },
          { type: 'code', value: 'HomeScreen' },
          { type: 'text', value: ') & 복귀' },
        ],
      },
      { type: 'text', value: ': ' },
      { type: 'code', value: 'StatusBar' },
      { type: 'text', value: '와 ' },
      { type: 'link', label: '문서', href: 'https://example.com/docs' },
      { type: 'text', value: ' 및 [위험](javascript:alert(1)) 확인' },
    ]);
  });

  it('parses the actual repository root CHANGELOG.md with all versions and zero .backlog remnants', () => {
    const rootChangelog = readFileSync(
      resolve(__dirname, '../../CHANGELOG.md'),
      'utf-8',
    );
    const expectedVersions = [...rootChangelog.matchAll(/^## \[([^\]]+)\]/gm)].map(
      (match) => match[1],
    );

    const releases = parseChangelog(rootChangelog);

    expect(releases.map((release) => release.version)).toEqual(expectedVersions);
    expect(releases.length).toBeGreaterThanOrEqual(7);

    for (const release of releases) {
      expect(release.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(release.sections.length).toBeGreaterThan(0);
      for (const section of release.sections) {
        for (const item of section.items) {
          expect(item).not.toContain('.backlog');
          expect(item).not.toMatch(/\(\s*\)/);
        }
      }
    }
  });
});
