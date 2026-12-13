# 06 — M7 전체 골든 회귀, ui-glossary.md 동기화 및 블라인드 플레이테스트

**Spec:** [spec.md](../spec.md)

**What to build:** `0-1 ~ ch7-cert`(+ `B1~B5`) 전체 누적 골든 펌웨어 회귀 수트(`CP 10~96%` AC 완속과 `CP 5%` PLC 공존 포함)를 검증하고, **PLC / V2G 패킷 분석기 탭** 및 크로스톡 주입 UI를 `docs/ui-glossary.md`에 동기화한 뒤 `playtest-charge-craft` 블라인드 AI 플레이테스트를 완료한다.

**Blocked by:** `05-plc0-tcp-socket-v2g-exi-stage-7-2-and-ch7-cert`

**Status:** ready-for-agent

- [ ] `npm run typecheck` 및 `npm run test:all`이 `0-1 ~ ch7-cert`(+ `B1~B5`) 전체 골든 회귀를 포함해 0 failures로 통과한다
- [ ] `docs/ui-glossary.md`에 **PLC / V2G 패킷 분석기 탭** 및 크로스톡/지연 결함 주입 UI를 최신화한다
- [ ] `npm run playtest -- start --seed-stage <id>` 진입 및 `playtest-charge-craft` 6축 평가·인게임 자족성 검증을 완료한다
