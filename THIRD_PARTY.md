# 제3자 라이선스

자체 구현 코드에는 [MIT 라이선스](LICENSE)가 적용됩니다.

- **herdr-git**은 사용자가 별도로 설치하는 의존성입니다. Toolkit은 설치된 레이아웃을 수정하며 원본 Mod와 리소스를 배포하지 않습니다. 로컬에서 대조한 커밋은 `140b9bb08c7ba0751ae582632322373ae1842364`입니다. 기존 `Copyright (c) 2026 ukkiee` 고지와 [MIT 전문](licenses/herdr-git-MIT.txt)을 보존합니다. [원본 라이선스](https://github.com/ukkiee/herdr-git/blob/140b9bb08c7ba0751ae582632322373ae1842364/LICENSE)
- **Herdr App** 0.1.18의 탭 Mod를 참고해 Grid 도구막대의 Files·Changes 버튼을 적용했습니다. 해당 버튼 동작을 바탕으로 수정한 부분에는 [Apache 2.0 라이선스](licenses/herdr-app-Apache-2.0.txt)가 적용됩니다. Herdr 실행 파일과 번들 아이콘은 사용자의 설치본을 참조합니다. [원본 탭 Mod](https://github.com/herdrdev/herdr-app/blob/v0.1.18/defaults/mods/tabs/main.js) · [원본 라이선스](https://github.com/herdrdev/herdr-app/blob/v0.1.18/LICENSE)
- **AI Usage Bar**는 Toolkit의 MIT 코드입니다. Herdr Mod API, Claude Code 상태 줄·인증 명령, Codex App Server JSON-RPC, Gemini CLI 버전 명령을 사용합니다. 서비스 아이콘과 외부 Usage Bar의 화면·수집 코드·테스트·이미지 자산은 사용하지 않습니다. [Herdr 0.1.18 Mod API](https://github.com/herdrdev/herdr-app/blob/v0.1.18/defaults/AGENTS.md)

## 이전 Usage Bar 검토

2026년 12월 3일에 원본 저장소의 루트 파일과 라이선스 메타데이터를 확인했습니다. 명시적 재배포 허가를 확인하지 못했습니다. Toolkit의 공개 `main` 착수 커밋 `24953972427ac5bcdd0f57be5443626b40b1dadb`에는 Usage Bar 통합용 슬롯 및 설치 지원은 있으나, 해당 모드의 구현 파일이나 자산은 없습니다. 확인한 브랜치에서 이력 조치가 필요한 원본 파일은 발견되지 않았습니다. [기존 Usage Bar](https://github.com/berkeatac/herdr-usage-bar) · [Toolkit 최초 공개 커밋](https://github.com/koboolean/herdr-koboolean-toolkit/tree/24953972427ac5bcdd0f57be5443626b40b1dadb)

로컬에서는 기존 `usage-bar` 레이아웃 연결을 유지하기 위해 동일 Mod ID를 사용합니다. 교체 전 파일은 사용자 설정 폴더의 백업에 보존됩니다. 기존 Mod의 기타 로컬 파일은 설치 소유권에 따라 보존되며, 자체 Usage Bar는 새 진입 파일에서 `collect.mjs`만 실행합니다.
