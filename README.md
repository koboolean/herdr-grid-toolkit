# herdr-koboolean-toolkit

Herdr의 `git-tools` 레이아웃에 Cross-Space Terminal Grid를 추가하는 로컬 Toolkit입니다. 기존 Shell과 에이전트를 Herdr의 네이티브 터미널 블록으로 표시합니다.

[GitHub 저장소](https://github.com/koboolean/herdr-koboolean-toolkit)

## 요구 사항

- Herdr 0.1.18 이상과 Node.js 18 이상
- 별도로 설치한 [git-tools](https://github.com/ukkiee/herdr-git) 레이아웃
- 설치 전 확인 명령은 `herdr-app --version`, `hc --version`, `herdr-app status`입니다.

## 설치와 업데이트

| 작업 | macOS | Windows PowerShell |
|---|---|---|
| 설치 | `./install.sh install all` | `.\install.ps1 install all` |
| 업데이트 | `./install.sh update all` | `.\install.ps1 update all` |
| 상태 | `./install.sh status` | `.\install.ps1 status` |
| 백업 | `./install.sh backup` | `.\install.ps1 backup` |
| 설정 복원 | `./install.sh restore BACKUP_NAME` | `.\install.ps1 restore BACKUP_NAME` |
| Grid 통합 삭제 | `./install.sh uninstall git-tools` | `.\install.ps1 uninstall git-tools` |

Herdr 설정 경로를 지정하려면 `--home` 또는 `HERDR_APP_HOME`을 사용합니다. 설치기는 변경 전 백업 경로를 출력합니다. 설정 복원으로 레이아웃과 키 설정을 되돌릴 수 있습니다.

공개 체크아웃에서 `all`은 Terminal Grid와 git-tools 통합을 설치합니다. 기존 로컬 Usage Bar는 그대로 사용할 수 있습니다. Usage Bar 소스는 재배포 권한 확인이 보류되어 이 저장소에 포함되지 않습니다.

## Terminal Grid

1. `git-tools` 탭 막대의 그리드 아이콘을 누릅니다. 마우스로 1–10행과 1–10열을 선택하고 클릭해 적용합니다. Grid 모드 툴바에서도 구성을 변경할 수 있습니다.
2. 빈 셀의 추가 버튼에서 Space, 탭, Shell 이름으로 검색합니다. 좁은 셀에서는 말줄임 버튼에서 셀의 조작 메뉴를 엽니다.
3. 셀 경계를 드래그해 행 높이와 같은 행 안의 열 너비를 변경합니다. 균등 분할 버튼으로 복원합니다.
4. 폰트는 터미널 영역과 분할 비율에 맞춰 자동 조절됩니다. `−`와 `+`로 7–32px 범위에서 바꾸고 `↺`로 자동 크기를 복원합니다.
5. 일반 터미널 아이콘으로 탭 목록을 복원합니다. 대상 키가 비어 있으면 macOS의 `Cmd+Alt+G` 또는 Windows의 `Ctrl+Shift+G`로 전환할 수 있습니다.

Grid를 줄이면 보이지 않는 슬롯은 기억되고 다시 확장할 때 복원됩니다. 행·열 배치, 크기 비율, 수동 폰트는 구성별로 관리합니다. 정상적인 모드 전환으로 Shell의 소속이나 PID가 바뀌지 않습니다.

## 검증 범위와 제한

- Herdr 0.1.18의 macOS 창에서 10×10까지 렌더링하고, 로컬·원격 Shell 배치와 입력, PTY 크기 조절, 일반 모드 복귀를 검증했습니다.
- Herdr 0.1.18의 폰트는 레이아웃 루트에서 적용됩니다. Grid의 폰트 조정 중 같은 루트 값을 사용하는 미리보기도 영향을 받을 수 있습니다. 일반 모드에서는 이전 폰트로 복원됩니다.
- Windows 실환경, 앱 재실행 후 복원, Files 패널의 Space별 열림 상태가 두 모드에서 공유되는지는 미검증입니다.
- 셀 Drag & Drop, 미할당 셀 제거, 비정형 Grid는 후속 작업입니다.

테스트는 `npm test`로 실행합니다. 설치·업데이트·복원 테스트는 임시 설정 폴더와 합성 데이터를 사용합니다.

[MIT 라이선스](LICENSE) · [제3자 라이선스 및 배포 범위](THIRD_PARTY.md)
