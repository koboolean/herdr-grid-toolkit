# herdr-koboolean-toolkit

Herdr의 `git-tools` 레이아웃에 Cross-Space Terminal Grid와 AI Usage Bar를 추가하는 로컬 Toolkit입니다. 기존 Shell과 에이전트를 Herdr의 네이티브 터미널 블록으로 표시합니다.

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
| Grid 통합 제거 | `./install.sh uninstall git-tools` | `.\install.ps1 uninstall git-tools` |
| Claude Code 사용량 연동 | `./install.sh install claude-statusline` | `.\install.ps1 install claude-statusline` |
| Claude Code 연동 해제 | `./install.sh uninstall claude-statusline` | `.\install.ps1 uninstall claude-statusline` |

`all`은 git-tools 통합, Terminal Grid Mod, Usage Bar를 설치합니다. 기능 이름으로 `git-tools`, `terminal-grid`, `usage-bar`를 지정할 수 있습니다. Grid를 사용하려면 `git-tools` 통합을 설치하세요. 전체 제거는 `uninstall all`입니다. Usage Bar를 이미 쓰던 레이아웃은 같은 Mod ID를 참조하며, `uninstall usage-bar`에서 교체 전 진입 파일을 복원합니다.

Herdr 설정 경로를 지정하려면 `--home` 또는 `HERDR_APP_HOME`을 사용합니다. 설치기는 변경 전 백업 경로를 출력합니다. 설정 복원으로 레이아웃과 키 설정을 되돌릴 수 있습니다.

백업은 설정 폴더의 `herdr-koboolean-toolkit/backups/` 아래에 생깁니다. 기존 `herdr-toolkit` 매니페스트 및 백업도 읽습니다. `restore BACKUP_NAME`는 키·설정·사용자 레이아웃을 복원합니다. Mod 파일과 공유 상태 스냅샷은 백업에 함께 보관되며, Usage Bar의 이전 진입 파일 복원은 기능 제거 명령에서 처리합니다. 앱 연결과 현재 레이아웃은 `status`에서 확인하세요.

## Terminal Grid

1. `git-tools` 탭 막대의 그리드 아이콘을 누릅니다. 마우스로 1–10행과 1–10열을 선택하고 클릭해 적용합니다. Grid 모드 툴바에서도 구성을 변경할 수 있습니다.
2. 빈 셀의 추가 버튼에서 Space, 탭, Shell 이름으로 검색합니다. 좁은 셀에서는 말줄임 버튼에서 셀의 조작 메뉴를 엽니다.
3. 셀 경계를 드래그해 행 높이와 같은 행 안의 열 너비를 변경합니다. 균등 분할 버튼으로 복원합니다.
4. 폰트는 터미널 영역과 분할 비율에 맞춰 자동 조절됩니다. `−`와 `+`로 7–32px 범위에서 바꾸고 `↺`로 자동 크기를 복원합니다.
5. 일반 터미널 아이콘으로 탭 목록을 복원합니다. 대상 키가 비어 있으면 macOS의 `Cmd+Alt+G` 또는 Windows의 `Ctrl+Shift+G`로 전환할 수 있습니다.

Grid를 줄이면 보이지 않는 슬롯은 기억되고 다시 확장할 때 복원됩니다. 행·열 배치, 크기 비율, 수동 폰트는 구성별로 관리합니다. 정상적인 모드 전환으로 Shell의 소속이나 PID가 바뀌지 않습니다.

### 셀 이동 및 비정형 배치

헤더의 이름 영역을 잡아 다른 터미널 헤더나 빈 셀에 놓습니다. 할당된 대상과는 서로 교환하고, 빈 셀로 옮기면 출발 셀이 비워집니다. 빈 셀의 가운데 `+`는 기존 Shell 선택을 엽니다. 할당된 셀의 `×`로 배치를 해제하고 한 번 더 눌러 빈 셀을 제거합니다. 마지막 빈 셀은 유지됩니다. 같은 행의 남은 셀이 넓어지며, 빈 행이 되면 나머지 행이 높이를 활용합니다. 툴바의 셀 추가 버튼으로 제거 슬롯을 하나씩 복원하거나 행·열 선택기로 직사각형을 다시 구성합니다.

제거가 있는 구성은 툴바에 셀 개수를 표시합니다. 셀 ID는 본래 행·열 구성의 슬롯을 사용하고, 같은 구성 안에서 제거하거나 이동해도 바뀌지 않습니다. 배치, 제거 슬롯, 분할 크기, 수동 글자 크기는 Herdr의 로컬 공유 상태에 저장합니다. 배치가 가리키는 Shell은 현재 Space·탭·pane·머신 정보와 대조합니다.

## AI Usage Bar

| 서비스 | 표시 범위 | 인증 및 출처 |
|---|---|---|
| Claude Code | 계정의 5시간·7일 한도, 초기화 시각, 마지막 수신 시각 | 기존 `claude auth status`와 Claude Code가 statusLine에 전달하는 `rate_limits` (claude.ai Pro·Max 구독). 연동 전 `연동 필요`, 연동 후 첫 응답 전 `데이터 수신 대기` |
| OpenAI Codex | 서비스가 반환한 실제 제한 구간, 사용률, 초기화 시각 | 기존 ChatGPT 인증과 App Server의 `account/rateLimits/read`. API 키로만 연결된 경우 계정 구독 제한은 N/A |
| Google Gemini CLI | CLI 설치 상태, 사용량은 N/A | `gemini --version`. 모델·세션별 정보는 활성 Gemini CLI에서 `/stats model`로 확인 |

바 왼쪽 `‹`/`›`로 사용량 영역을 접고 펼칩니다. 접힌 동안과 창이 숨겨진 동안 자동 확인을 멈추고, 펼칠 때 기한이 지난 서비스만 다시 확인합니다. 오른쪽 새로고침은 Codex·Gemini를 다시 조회하고 Claude Code는 마지막으로 받은 값을 다시 읽습니다. 조회 중에는 아이콘이 회전하며, 서비스마다 실행 중인 조회는 하나뿐입니다. 서비스 칩을 누르면 서비스별 막대, 초기화까지 남은 시간, 마지막 성공·수신 시각, 서비스별 새로고침, 표시 여부, 막대의 남은 시간 표시 옵션이 있는 팝업이 열립니다. 바가 좁아지면 남은 시간 → 막대 → 서비스 이름과 구간 이름 순으로 줄이며, 줄인 정보는 Tooltip과 팝업에 남습니다. 시각은 로컬 시간대의 24시간제로 표시합니다. 실패한 조회는 서비스별로 재시도 간격을 늘리고 마지막 정상 값을 `*`로 표시합니다. Toolkit은 조회를 위한 모델 요청을 시작하지 않습니다.

### Claude Code 연동

Claude Code가 개인 플랜 한도를 외부 프로그램에 공식적으로 전달하는 경로는 statusLine 명령의 표준 입력뿐입니다. 별도 조회 명령이나 공개 API는 문서화되어 있지 않습니다. 그래서 Claude Code의 `settings.json`에 statusLine 한 항목이 필요하며, 설치기는 이름을 지정해 실행할 때만 이를 변경합니다 (`install all`은 Claude 설정을 건드리지 않고 안내만 출력).

- 변경 전 `herdr-koboolean-toolkit/backups/claude/settings-<시각>.json`에 고유한 이름으로 백업합니다. 다른 설정 키, 파일 권한은 유지하고 임시 파일로 저장한 뒤 교체합니다.
- 기존 statusLine이 있으면 지우지 않고 감쌉니다. 원래 명령은 같은 입력으로 그대로 실행되어 상태 줄을 그리고, Toolkit은 같은 입력에서 한도만 저장합니다. 원래 명령은 `herdr-koboolean-toolkit/claude-statusline.json`에 보관됩니다. command 형식이 아닌 statusLine이나 손상된 JSON은 수정하지 않고 중단합니다.
- 기존 statusLine이 없으면 Toolkit 명령은 아무것도 출력하지 않으므로 Claude Code 상태 줄은 이전처럼 비어 있습니다.
- `uninstall claude-statusline`(또는 `uninstall usage-bar`, `uninstall all`)은 현재 statusLine이 Toolkit 것일 때만 원래 값으로 되돌립니다. 그 사이 사용자가 statusLine을 바꿨다면 그대로 둡니다.
- 명령은 PATH의 `node` 절대 경로와 `collect.mjs` 경로를 따옴표로 감싸고 슬래시로 기록합니다 (Windows에서 Claude Code는 Git Bash 또는 PowerShell로 실행). `status`에 연동 상태가 표시됩니다.

값은 Claude Code가 응답을 마칠 때 들어옵니다. 여러 세션이 동시에 실행되면 가장 늦게 받은 값을 유지하며, 오래된 입력이 새 값을 덮어쓰지 않습니다. Claude Code를 쓰지 않는 동안에는 마지막 수신 값을 표시하고 15분이 지나면 `이전 데이터`로 표시합니다. 새로고침은 계정 사용량을 새로 조회하지 않습니다. [Claude Code 상태 줄](https://code.claude.com/docs/en/statusline) · [Codex App Server](https://developers.openai.com/codex/app-server/) · [Gemini CLI 명령](https://geminicli.com/docs/reference/commands/)

## 검증 범위와 제한

- macOS Herdr 0.1.18에서 4×5, 3+2 비정형 배치, Shell 교환·이동·복원, 축소·확장, 기존 탭 복귀를 명령으로 검증했습니다. 별도 Space 두 곳의 테스트 Shell에서 PTY 입력·출력, PID 유지 및 확대에 따른 PTY 변경을 확인했습니다.
- 10×10은 기존 Herdr 0.1.18 macOS 검증 범위에서 이어받은 상한입니다. 가독성은 창 크기에 따라 달라집니다. 폰트 API는 레이아웃 루트에 적용되므로 Grid 폰트가 열린 Files·Changes 미리보기에도 영향을 줄 수 있습니다. 일반 모드로 돌아가면 이전 레이아웃 폰트가 적용됩니다.
- macOS에서 실제 마우스·키보드 이벤트로 Grid 버튼, 선택기 Hover, Drag & Drop, 텍스트 복사·붙여넣기, Usage Bar 버튼과 Light·Dark·System 테마를 검증했습니다. 앱 재실행 후 복원, SSH, Windows 실환경은 미확인입니다. Windows PowerShell 래퍼는 동일한 Node.js 설치기를 사용합니다.
- 전환 버튼이 보이지 않으면 `./install.sh status`로 설치 여부와 현재 레이아웃을 확인하고, `herdr-app status`의 `errors`를 확인하세요. Usage Bar에서 N/A가 계속 표시되면 서비스 Tooltip을 확인하세요.

테스트는 `npm test`로 실행합니다. 설치·업데이트·복원 테스트는 임시 설정 폴더와 합성 데이터를 사용합니다.

[MIT 라이선스](LICENSE) · [제3자 라이선스 및 배포 범위](THIRD_PARTY.md)
