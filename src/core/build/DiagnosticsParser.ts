import { isSoftFloatHelperSymbol } from './BuildConfig';

export type BuildStage = 'makefile' | 'preprocess' | 'compile' | 'link' | 'runtime';
export type DiagnosticSeverity = 'error' | 'warning';

export interface DiagnosticQuickFix {
  label: string;
  file: string;
  line: number;
  replacementLine: string;
}

export interface BuildDiagnostic {
  stage: BuildStage;
  stageLabel: string;
  severity: DiagnosticSeverity;
  message: string;
  explanation: string;
  file: string | null;
  line: number | null;
  column: number | null;
  manualSectionId: string;
  quickFix?: DiagnosticQuickFix;
}

const STAGE_LABELS: Record<BuildStage, string> = {
  makefile: 'Makefile',
  preprocess: '전처리',
  compile: '컴파일',
  link: '링크',
  runtime: 'HardFault',
};

function normalizeDiagnosticFile(rawPath: string): string {
  const forward = rawPath.replace(/\\/g, '/');
  const srcIdx = forward.lastIndexOf('/src/');
  if (srcIdx !== -1) {
    return forward.slice(srcIdx + 1);
  }
  const incIdx = forward.lastIndexOf('/include/');
  if (incIdx !== -1) {
    return forward.slice(incIdx + 1);
  }
  const sysIdx = forward.lastIndexOf('/system/');
  if (sysIdx !== -1) {
    return forward.slice(sysIdx + 1);
  }
  return forward.replace(/^\.\//, '');
}

function explainClangMessage(
  stage: BuildStage,
  message: string,
): { explanation: string; manualSectionId: string } {
  if (/['"]mcu\.h['"]\s+file not found/i.test(message)) {
    return {
      explanation:
        'mcu.h 헤더는 스테이지 1-4에서 해금됩니다. 1-2~1-3에서는 Datasheet의 레지스터 주소를 volatile uint32_t * 포인터로 직접 참조하세요.',
      manualSectionId: 'mcu-gpio',
    };
  }
  if (/file not found/i.test(message)) {
    return {
      explanation:
        '포함(#include)하려는 헤더 파일을 찾을 수 없습니다. 철자와 사용 가능한 표준 헤더(<stdint.h>, <stdbool.h>, <stddef.h>, <limits.h>)를 확인하세요.',
      manualSectionId: 'c-preprocess',
    };
  }
  if (/redefinition of|typedef redefinition|macro redefined/i.test(message)) {
    return {
      explanation:
        '헤더가 중복 포함되어 타입이나 매크로가 재정의되었습니다. 헤더 가드(#ifndef/#define/#endif 또는 #pragma once)와 매크로 이름 충돌을 확인하세요.',
      manualSectionId: 'c-header-guards',
    };
  }
  if (/expected ';'/i.test(message)) {
    return {
      explanation: '문장 끝에 세미콜론(;)이 빠졌습니다. 오류 줄 또는 바로 윗줄 끝을 확인하세요.',
      manualSectionId: 'c-syntax',
    };
  }
  if (/expected '\}'|expected '\)'|expected expression/i.test(message)) {
    return {
      explanation: '괄호 또는 중괄호 짝이 맞지 않거나 문법 표현식이 올바르지 않습니다.',
      manualSectionId: 'c-syntax',
    };
  }
  if (/undeclared identifier|undeclared function|implicit declaration/i.test(message)) {
    return {
      explanation:
        '선언되지 않은 변수·함수 또는 매크로를 사용했습니다. 오타가 없는지, 필요한 헤더(#include <stdint.h> 등)를 포함했는지 확인하세요.',
      manualSectionId: 'c-syntax',
    };
  }
  if (/-Wdouble-promotion|implicit conversion increases floating-point precision/i.test(message)) {
    return {
      explanation:
        '단정밀도 FPU(-march=rv32imf) 환경에서 f 접미사가 없는 실수 리터럴(예: 0.85)은 double로 처리되어 float 값이 double로 암묵적 승격되고 느린 Soft-Float 루틴으로 폴백됩니다. 리터럴 끝에 f 접미사(예: 0.85f)를 붙이거나 float 캐스팅을 사용하세요.',
      manualSectionId: 'c-fpu-guide',
    };
  }
  if (/incompatible|passing .* to parameter/i.test(message)) {
    return {
      explanation: '변수 또는 포인터의 자료형(타입)이 일치하지 않습니다. 캐스팅이나 포인터 타입(volatile uint32_t *)을 확인하세요.',
      manualSectionId: 'c-types',
    };
  }
  if (stage === 'preprocess') {
    return {
      explanation: '전처리(#include, #define 등) 단계에서 오류가 발생했습니다.',
      manualSectionId: 'c-preprocess',
    };
  }
  return {
    explanation: 'C 문법 또는 타입 오류로 컴파일에 실패했습니다. 해당 줄의 구문을 확인하세요.',
    manualSectionId: 'c-syntax',
  };
}

function explainLinkerMessage(message: string): { explanation: string; manualSectionId: string } {
  const undefMatch = /undefined symbol:\s*(.+)$/i.exec(message);
  if (undefMatch) {
    const symName = undefMatch[1].trim();
    if (isSoftFloatHelperSymbol(symName)) {
      return {
        explanation: `심볼 '${symName}'은(는) 컴파일러가 생성한 Soft-Float 실수 연산 런타임 헬퍼 심볼입니다. libclang_rt.builtins.a 링크 상태나 단정밀도 FPU(-march=rv32imf) 및 f 접미사(0.85f) 사용 여부를 확인하세요.`,
        manualSectionId: 'linker-symbols',
      };
    }
    return {
      explanation: `심볼 '${symName}'의 정의를 찾을 수 없습니다. 함수 이름 오타나 본문 구현 누락이 없는지 확인하세요.`,
      manualSectionId: 'linker-symbols',
    };
  }

  const dupMatch = /duplicate symbol:\s*(.+)$/i.exec(message);
  if (dupMatch) {
    return {
      explanation: `심볼 '${dupMatch[1].trim()}'이(가) 두 번 이상 정의되었습니다. 중복된 전역 변수나 함수 정의를 하나만 남기세요.`,
      manualSectionId: 'linker-symbols',
    };
  }

  if (/will not fit in region ['"]FLASH['"]|region ['"]FLASH['"] overflowed/i.test(message)) {
    return {
      explanation: '코드와 상수 크기가 Virtual MCU의 Flash 용량(256 KB)을 초과했습니다.',
      manualSectionId: 'memory-map',
    };
  }

  if (/will not fit in region ['"]RAM['"]|region ['"]RAM['"] overflowed/i.test(message)) {
    return {
      explanation: '전역/정적 변수(.data/.bss) 크기가 Virtual MCU의 SRAM 용량(64 KB)을 초과했습니다.',
      manualSectionId: 'memory-map',
    };
  }

  return {
    explanation: '링커(ld.lld)가 오브젝트 파일을 실행 이미지(.elf)로 결합하는 중 오류가 발생했습니다.',
    manualSectionId: 'build-link',
  };
}

const CLANG_LINE_RE = /^(.+?):(\d+):(\d+):\s+(fatal error|error|warning):\s+(.+)$/;
const LLD_ERROR_RE = /^(?:ld\.lld(?:\.exe)?|lld):\s*(error|warning):\s+(.+)$/i;
const LLD_REF_RE = /^>>>\s+(?:referenced by|defined at)\s+(?:.*?\()?([^\s():]+):(\d+)\)?/;

export function parseBuildDiagnostics(stage: BuildStage, rawLog: string): BuildDiagnostic[] {
  const diagnostics: BuildDiagnostic[] = [];
  const lines = rawLog.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];

    const clangMatch = CLANG_LINE_RE.exec(lineText);
    if (clangMatch) {
      const [, rawFile, lineStr, colStr, rawSeverity, msg] = clangMatch;
      const severity: DiagnosticSeverity = rawSeverity === 'warning' ? 'warning' : 'error';
      const effectiveStage: BuildStage =
        stage === 'preprocess' || /file not found|#error/i.test(msg) ? 'preprocess' : stage;
      const { explanation, manualSectionId } = explainClangMessage(effectiveStage, msg);

      diagnostics.push({
        stage: effectiveStage,
        stageLabel: STAGE_LABELS[effectiveStage],
        severity,
        message: msg.trim(),
        explanation,
        file: normalizeDiagnosticFile(rawFile),
        line: Number.parseInt(lineStr, 10),
        column: Number.parseInt(colStr, 10),
        manualSectionId,
      });
      continue;
    }

    const lldMatch = LLD_ERROR_RE.exec(lineText);
    if (lldMatch) {
      const [, rawSeverity, msg] = lldMatch;
      const severity: DiagnosticSeverity = rawSeverity.toLowerCase() === 'warning' ? 'warning' : 'error';
      let file: string | null = null;
      let lineNum: number | null = null;

      for (let j = i + 1; j < Math.min(i + 4, lines.length); j++) {
        const refMatch = LLD_REF_RE.exec(lines[j]);
        if (refMatch) {
          file = normalizeDiagnosticFile(refMatch[1]);
          lineNum = Number.parseInt(refMatch[2], 10);
          break;
        }
      }

      const { explanation, manualSectionId } = explainLinkerMessage(msg);
      diagnostics.push({
        stage: 'link',
        stageLabel: STAGE_LABELS.link,
        severity,
        message: msg.trim(),
        explanation,
        file,
        line: lineNum,
        column: null,
        manualSectionId,
      });
    }
  }

  if (diagnostics.length === 0 && rawLog.trim().length > 0) {
    const firstLine = rawLog.trim().split(/\r?\n/)[0] ?? 'Build failed';
    const { explanation, manualSectionId } =
      stage === 'link' ? explainLinkerMessage(firstLine) : explainClangMessage(stage, firstLine);

    diagnostics.push({
      stage,
      stageLabel: STAGE_LABELS[stage],
      severity: 'error',
      message: firstLine,
      explanation,
      file: null,
      line: null,
      column: null,
      manualSectionId,
    });
  }

  return diagnostics;
}
