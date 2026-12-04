[English](README.md) | [한국어](README.ko.md)

# herdr-koboolean-toolkit

Herdr에 Cross-Space Terminal Grid와 Machine Login 버튼을 추가하고, herdr-git이 설치되어 있으면 그 패널과 브랜치 선택기를 함께 배치하는 로컬 Toolkit입니다. 자체 레이아웃 **Koboolean Toolkit**을 제공하며, herdr-git의 `git-tools` 레이아웃에도 통합할 수 있습니다. 기존 Shell과 에이전트를 Herdr의 네이티브 터미널 블록으로 표시합니다. Toolkit은 AI 사용량을 측정하지 않습니다(D22 이후). 사용량은 별도의 Usage Mod를 설치해 확인하세요([사용량(제거됨)](#사용량제거됨) 참고).

[GitHub 저장소](https://github.com/koboolean/herdr-koboolean-toolkit)

## 요구 사항

- Herdr 0.1.18 이상과 Node.js 18 이상. 설치 전에 Herdr를 한 번 실행해 `layouts/main.json`이 생성되어 있어야 합니다.
- [herdr-git](https://github.com/ukkiee/herdr-git)은 **선택 사항**입니다. 그 `git-tools` 레이아웃에도 Toolkit을 넣고 싶을 때만 설치하세요.
- 설치 전 확인 명령은 `herdr-app --version`, `hc --version`, `herdr-app status`입니다.
- Windows: Node.js(예: `winget install OpenJS.NodeJS.LTS`). Git for Windows는 herdr-git에 필요합니다. [Windows](#windows)를 참고하세요.

## 설치와 업데이트

| 작업 | macOS | Windows PowerShell |
|---|---|---|
| 설치 | `./install.sh install all` | `.\install.ps1 install all` |
| 업데이트 | `./install.sh update all` | `.\install.ps1 update all` |
| 상태 | `./install.sh status` | `.\install.ps1 status` |
| 백업 | `./install.sh backup` | `.\install.ps1 backup` |
| 설정 복원 | `./install.sh restore BACKUP_NAME` | `.\install.ps1 restore BACKUP_NAME` |
| 기존 환경에 Toolkit 레이아웃 추가 | `./install.sh install toolkit-layout` | `.\install.ps1 install toolkit-layout` |
| Toolkit 디자인으로 레이아웃 다시 만들기(아래 참고) | `./install.sh install toolkit-layout --rebuild` | `.\install.ps1 install toolkit-layout --rebuild` |
| 기능 하나 설치·업데이트 | `./install.sh install machine-login` | `.\install.ps1 install machine-login` |
| 기능 하나 제거 | `./install.sh uninstall machine-login` | `.\install.ps1 uninstall machine-login` |
| Toolkit이 설치한 것 모두 제거 | `./install.sh uninstall all` | `.\install.ps1 uninstall all` |
| herdr-git git-tools에 통합(선택) | `./install.sh install git-tools` | `.\install.ps1 install git-tools` |
| git-tools의 Grid 통합 제거 | `./install.sh uninstall git-tools` | `.\install.ps1 uninstall git-tools` |

`install all`은 Toolkit 레이아웃(`toolkit-layout`), Terminal Grid Mod, Machine Login을 설치하며 herdr-git이 필요하지 않습니다. `git-tools` 통합은 이미 설치되어 있을 때만 포함합니다. `update all`은 **이미 설치된 기능만** 업데이트하고 새 기능을 추가하지 않습니다. 그래서 기존 `git-tools` 환경은 그대로 유지되며, `install toolkit-layout`을 실행하기 전까지 새 레이아웃이 생기지 않습니다. 아직 아무것도 설치하지 않았다면 `update all`은 `install all`과 같습니다. 기능 이름으로 `toolkit-layout`, `terminal-grid`, `machine-login`, `git-tools`를 지정할 수 있습니다. `uninstall all`은 Toolkit이 설치한 것을 모두 제거합니다(herdr-git 자체는 제거하지 않음). 설치나 업데이트를 실행하면 이전 버전의 Usage Bar도 한 번 정리합니다([사용량(제거됨)](#사용량제거됨) 참고).

**`update all`과 `--rebuild`.** `update all`은 사용 중인 Toolkit 레이아웃을 유지합니다. 없는 Toolkit 구성 요소만 추가하고 Toolkit 자체 컨트롤의 순서만 맞추므로 크기, 패널, Grid, 다른 Mod가 추가한 블록이 그대로입니다. `install toolkit-layout --rebuild`는 레이아웃을 Toolkit 디자인으로 새로 씁니다. 이전 파일은 먼저 백업되고, 화면에 표시 중일 때는 거부되며, 다른 Mod가 추가한 블록(예: 외부 Usage Bar)은 새 파일에 없으므로 다시 배치해야 합니다. `--force`는 직접 수정한 레이아웃을 `uninstall toolkit-layout`으로 제거할 때(백업 후)와 `herdr-app` 없이 설치를 진행할 때만 쓰이며, 다른 보호는 바뀌지 않습니다.

단축키: 레이아웃 전환은 macOS Cmd+Shift+L, Windows Ctrl+Shift+L. Grid 전환은 macOS Cmd+Option+G, Windows Ctrl+Shift+G(키가 비어 있을 때).

Herdr 설정 경로를 지정하려면 `--home` 또는 `HERDR_APP_HOME`을 사용합니다. 설치기는 변경 전 백업 경로를 출력합니다. 설정 복원으로 레이아웃과 키 설정을 되돌릴 수 있습니다.

백업은 설정 폴더의 `herdr-koboolean-toolkit/backups/` 아래에 생깁니다. 기존 `herdr-toolkit` 매니페스트 및 백업도 읽습니다. `restore BACKUP_NAME`는 키·설정·사용자 레이아웃을 복원합니다. Mod 파일과 공유 상태 스냅샷은 백업에 함께 보관됩니다. 앱 연결과 현재 레이아웃은 `status`에서 확인하세요.

이름 없이 `restore`를 실행하면 디스크에 남아 있는 가장 오래된 백업, 즉 Toolkit이 처음 무언가를 바꾸기 전 상태로 되돌립니다. 백업은 변경이 있을 때만 생기고 `restore`도 현재 상태를 먼저 백업하므로, 반복 실행해도 같은 상태로 돌아갑니다. 한계: 가장 오래된 백업 폴더를 지우면 그다음 백업이 쓰이며 더 이상 "Toolkit 설치 전"을 뜻하지 않습니다. 복원 대상은 `keys.json`, `settings.json`, 현재 남아 있는 사용자 레이아웃뿐입니다(Mod 파일, `shared.json`, Claude Code 설정은 복원하지 않고, 이후 새로 만든 레이아웃은 지우지 않습니다). 설치된 기능은 제거하지 않으므로 기능 제거는 `uninstall`을 사용하세요.

## Toolkit 레이아웃과 herdr-git

`install all`(또는 `install toolkit-layout`)은 Toolkit 자체 디자인(D18)으로 `layouts/koboolean-toolkit.json`(**Koboolean Toolkit**)을 만듭니다. macOS `git-tools`와 같은 모습을 Herdr 기본 Mod만으로 구성하며(검색·사이드바 접기가 있는 상단 브랜드 행, Spaces, Agents, 사이드바 하단의 Settings와 Add machine, Herdr 탭 바, Pane 헤더, Files와 Changes, Herdr 상태 정보), macOS와 Windows에서 같습니다. Herdr `main`의 복사본이 아니며 herdr-git도 필요 없습니다. 새 레이아웃으로 자동 전환하지 않으니 macOS Cmd+Shift+L, Windows Ctrl+Shift+L(또는 `herdr-app do layout.switch '{"name":"koboolean-toolkit"}'`)로 선택하세요.

- **상단 행:** Herdr 탭 바와 그 옆의 Toolkit 버튼입니다. Changes, herdr-git 브랜치 선택기, Git(herdr-git 설치 시, 그 사이에 다른 버튼 없음, D26), 그다음 터미널·Grid 모드 버튼 순서입니다. macOS에서는 `git-tools`처럼 탭 오른쪽에, Windows(와 Linux)에서는 탭 왼쪽에 있습니다. Herdr 0.1.20 탭 바가 최소화·최대화·닫기를 자기 오른쪽 끝에 직접 그리고 그 뒤에 다른 버튼을 받지 않기 때문입니다. 창 제어 자체를 빼면 이것이 OS 간 유일한 차이이며, 설치기가 실행되는 컴퓨터에 맞춰 정합니다. Files와 Changes는 설정을 따르고 Herdr 탭 바가(Grid 모드에서는 Grid 툴바가) 그립니다. 버튼 위치는 일반 모드와 Grid 모드에서 같고, Grid 모드에서는 Grid 툴바가 탭 바 자리를 대신합니다.
- **하단 행:** 전체 너비에 Herdr 자체 상태 정보(Machine, 브랜치, Agent)만 표시합니다. Toolkit은 이 행에 아무것도 넣지 않으며, 다른 Mod는 자체 블록을 추가할 수 있습니다(`mod.json`의 `place` 또는 그 Mod의 설치기).
- **좁은 창(D19):** 창 버튼보다 Toolkit이 먼저 자리를 내줍니다. Git 버튼 이름이 먼저 빠지고(아이콘은 남고 이름은 툴팁에), 그다음 herdr-git 브랜치 선택기가 좁아졌다가(240 → 140 px) 빠지고, 그다음 Git 버튼, 그다음 모드 버튼이 빠지며, 창이 넓어지면 돌아옵니다. Herdr는 최소 창 너비를 두지 않고, 탭 바도 아주 좁은 창에서 자기 창 버튼을 온전히 지키지 못합니다. Windows 1.5배 배율, 확대 120 %에서 사이드바를 펼친 경우 Toolkit 버튼이 모두 빠져도 창 너비 약 730 px 아래에서는 닫기 버튼이 잘립니다. 사이드바를 접으면 공간이 돌아옵니다.
- **Pane gaps:** 이 디자인에는 Pane gaps 옵션이 없습니다(Herdr sheet 레이아웃의 기능). Pane은 이전 Herdr `main`의 고정 간격을 씁니다. Grid 자체의 간격·크기 조절은 그대로 동작하고, 설정값도 그대로 둡니다.
- **기존 설치:** `update all`은 이전 디자인(Herdr sheet `main` 복사본)의 Toolkit 레이아웃을 백업한 뒤 한 번만 새 디자인으로 옮기며, Grid(셀, 크기, 모드), 사이드바와 패널 크기, Git 패널 상태, 단축키, 표시 중인 레이아웃을 유지합니다. 직접 수정한 레이아웃은 그대로 두고 안내합니다(`install toolkit-layout --rebuild`로 백업 후 새 디자인을 받을 수 있음). 옮긴 뒤 Herdr가 오류를 보고하면 모든 파일을 되돌립니다. 다시 실행해도 바뀌는 것이 없습니다. 이 일회성 이전은 이번 디자인 변경에 한하며, 그 밖의 업데이트는 레이아웃을 다시 만들지 않습니다.

- 업데이트는 이 레이아웃을 그대로 두며, Herdr가 `main`을 업데이트해도 마찬가지입니다. `install toolkit-layout --rebuild`는 다시 만듭니다. 기존 파일을 먼저 백업하므로 직접 수정한 내용은 백업에 남습니다. 화면에 표시 중인 레이아웃은 다시 만들거나 제거하지 않습니다.
- `uninstall toolkit-layout`은 파일과 그 단축키를 제거합니다. 구조를 직접 수정했다면(블록 추가·삭제) 파일을 그대로 두며, `--force`를 주면 백업 후 제거합니다. 크기, 접기, Grid 자체 상태는 수정으로 보지 않습니다.
- Toolkit은 OS가 아니라 노드 구조로 두 가지 레이아웃을 구분합니다. 하나는 Herdr 0.1.20의 **sheet** 레이아웃(`sheet-tabs`, `sheet-side`, `sheet`, `work-bottom`. macOS와 Windows의 `main`이 같음)이고, 다른 하나는 Herdr 0.1.18로 만든 herdr-git의 `git-tools`(`git-tabs`, `work-body/main`, `status-row`)입니다. sheet 레이아웃에서는 Grid 버튼이 `work-bottom` 위의 28px 행에 있습니다. 두 레이아웃 모두 일반 탭과 Grid 툴바를 동시에 표시하지 않습니다. Grid 모드에서는 Grid 툴바가 탭 바 자리에 표시되고(Herdr 탭 바 블록 자체는 그대로 두며 Grid를 나가면 다시 표시됨), Files/Changes와, 시스템이 그리지 않는 경우 창 최소화·최대화·닫기 버튼을 포함하며, 탭 바처럼 창을 끌 수 있습니다. Grid 모드에서도 탭 바를 유지하던 이전 결정(D-U3)은 두 툴바가 동시에 보여 이 정책으로 바뀌었습니다. 활성 탭 블록이 둘 이상이거나, 탭 바가 없거나, Spaces 목록이 하나가 아닌 레이아웃은 아무것도 쓰기 전에 거부합니다.
- herdr-git이 있으면 Toolkit 레이아웃에 herdr-git의 브랜치 위젯도 표시됩니다.
  - 내용: 현재 브랜치, 앞/뒤 커밋 수, 브랜치 메뉴(새로고침, 업데이트, 커밋, 푸시, 새 브랜치·워크트리, 체크아웃, 로컬·원격 브랜치).
  - 위치: 두 모드 모두 Changes와 Git 버튼 사이(D26: 이전에는 Changes 왼쪽에 있어 Git 그룹이 나뉘었습니다). 업데이트는 이전 레이아웃의 Git 컨트롤을 이 순서로 정리하며(Git 버튼은 별도 블록), 그 밖의 것은 그대로 둡니다.
  - herdr-git 자체의 뷰이므로 herdr-git 패널처럼 포커스된 터미널이나 Grid 셀을 따르며, herdr-git이 설치되지 않은 동안에는 숨겨집니다.
  - herdr-git이 표시하는 내용에 맞춰 위젯 너비를 정하며(저장소가 아닌 폴더에서는 비어 있음, D27) Toolkit은 그 너비를 유지합니다. 창이 좁아지면 Git 이름 → 위젯 너비(최대 140 px) → 위젯 → Git 버튼 → 모드 버튼 순으로 줄어들고, 공간이 생기면 위젯 원래 너비가 돌아옵니다.
  - Herdr 탭 바가 Files와 Changes를 한 블록으로 그리므로 위젯을 그 사이에 둘 수 없습니다.
  - 이미 herdr-git 패널이 있는 Toolkit 레이아웃은 업데이트할 때 위젯만 추가됩니다.
  - 세로 위치(D28): herdr-git은 시트 레이아웃 지원 이후(`bac5e44`) 위젯을 자기 블록의 아래쪽 35 px에 그립니다(자체 46 px 행 기준). Toolkit의 42 px 상단 행에서는 다른 버튼보다 약 4 px 아래에 보였으므로, Toolkit이 위젯 블록을 만들 때 위아래 4 px 여백(`padding`)과 행 색(`background`)을 줍니다. herdr-git 파일은 바꾸지 않습니다. 이미 위젯이 있는 레이아웃은 업데이트가 건드리지 않으므로, herdr-git을 올린 뒤 위젯이 내려와 보이면 `install toolkit-layout --rebuild`로 다시 만드세요(다른 Mod가 추가한 블록은 백업에 남으니 다시 넣어야 합니다).
- herdr-git은 선택 사항입니다. `install git-tools`를 실행하면 그 레이아웃(두 구조 모두)에 Grid를 통합하고, Machine Login도 그곳에 추가합니다. herdr-git의 Git 패널(`git-work`, `git-log`, 패널 뷰)은 건드리지 않습니다. `install git-tools` 없이는 Toolkit이 `git-tools`를 수정하지 않습니다. herdr-git 패널은 Koboolean Toolkit 레이아웃에도 추가됩니다: [herdr-git (선택 사항)](#herdr-git-선택-사항) 참고.

## Windows

Windows 11, Herdr 0.1.20, hc 0.1.23에서 확인했습니다(자세한 내용은 [검증 범위와 제한](#검증-범위와-제한)). `.\install.ps1 install all`은 herdr-git 없이 Koboolean Toolkit 레이아웃을 만들며 그 레이아웃으로 전환하지 않습니다. Grid와 Machine Login이 이 레이아웃에서 동작하고, 기존 herdr-git `git-tools`는 그대로 둡니다. 이전 버전이 `git-tools`에 dock한(`--dock`) Usage Bar 행은 다음 `update all`에서 제거되어 dock 전 파일로 돌아갑니다.

## 언어

Toolkit의 기본 언어는 English이며 한국어를 지원합니다. 설정이 없거나 지원하지 않는 값이면 English를 사용합니다.

- **Toolkit UI:** Grid 크기 선택 팝업(그리드 아이콘) 하단의 `English | 한국어`에서 선택합니다. Terminal Grid와 Machine Login이 하나의 설정(Herdr 공유 상태 `koboolean-toolkit.language`)을 사용하며, Herdr를 재시작하지 않고 바로 바뀝니다. Grid 배치, 비율, 글자 크기는 바뀌지 않습니다.
- **설치기:** 메시지 언어는 `--lang en|ko`로 지정합니다 (`./install.sh install all --lang ko`, `.\install.ps1 status --lang ko`). 기본값은 English이며, 이 옵션은 Toolkit UI 언어를 바꾸지 않습니다.
- 이전 버전에서 업데이트해도 언어 설정이 없으면 English로 표시됩니다. Terminal Grid의 이전 언어 값(`terminal-grid.lang`)을 직접 지정한 적이 있으면 그 값을 계속 사용합니다. 반복 설치·업데이트는 언어 설정을 덮어쓰지 않습니다.
- Space·탭·Shell 이름, 명령어와 설정 키는 번역하지 않습니다.

Herdr 0.1.18에는 Mod용 언어 설정이나 번역 API가 없어 Toolkit이 자체 설정을 사용합니다. 향후 Herdr가 공식 언어 설정을 제공하면 System 옵션과 공식 언어 연동을 검토합니다.

## Terminal Grid

1. 그리드 아이콘(Toolkit 레이아웃은 상단 행, herdr-git은 `git-tabs` 행)을 누릅니다. 처음에는 마우스로 1–10행과 1–10열을 선택하고 클릭해 적용합니다. 그다음부터는 아이콘, `Cmd+Alt+G` / `Ctrl+Shift+G`, `terminal-grid.toggle`이 저장된 Grid(행·열, 셀, 크기, 제거한 셀)를 크기 선택 없이 바로 복원하고, Grid에서는 탭 화면으로 돌아갑니다. 행·열은 Grid 툴바의 크기 버튼(`2×3 ▾` 또는 `4셀 ▾`)에서 바꿉니다(D23).
2. 빈 셀의 추가 버튼에서 Space, 탭, 터미널 이름으로 검색합니다. 좁은 셀에서는 말줄임 버튼에서 셀의 조작 메뉴를 엽니다.
3. 셀 경계를 드래그해 행 높이와 같은 행 안의 열 너비를 변경합니다. 균등 분할 버튼으로 복원합니다.
4. 폰트는 터미널 영역과 분할 비율에 맞춰 자동 조절됩니다. `−`와 `+`로 7–32px 범위에서 바꾸고 `↺`로 자동 크기를 복원합니다.
5. 일반 터미널 아이콘으로 탭 목록을 복원합니다. 대상 키가 비어 있으면 macOS의 `Cmd+Alt+G` 또는 Windows의 `Ctrl+Shift+G`로 전환할 수 있습니다. Grid에서는 Pane 사이 이동(`pane.go`)에 쓰는 모든 키가 셀 사이를 이동합니다. Herdr macOS 키맵은 `Cmd+Alt+방향키`, Windows 키맵은 `Alt+방향키`와 `Alt+H/J/K/L`입니다.
6. Grid 모드에서 사이드바나 탭 바의 Space, Agent, 탭을 선택하면 Grid를 종료하고 선택한 대상을 표시합니다. Grid 셀 구성은 다음을 위해 그대로 유지됩니다. Grid가 표시된 동안의 변화만 반영합니다. 진입 직전에 화면 갱신 없이(화면 잠금, 명령) 선택한 Space 때문에 Grid가 표시되자마자 종료되는 일은 더 이상 없습니다(D23). Herdr는 이런 클릭을 Mod에 이벤트로 알려 주지 않으므로, Grid는 선택된 Space나 탭이 바뀌는 것을 신호로 사용합니다. 선택된 Space나 탭이 바뀌거나, 키보드 포커스가 Grid 셀에서 현재 표시된 Agent의 Pane으로 옮겨 가면(그 Agent를 다시 선택한 경우) Grid를 종료합니다. 현재 표시된 Space를 다시 선택하는 것은 Herdr가 알려 주는 변화가 없어 Grid가 유지되므로, Grid 버튼이나 단축키를 사용하세요. 키보드 포커스가 한 번도 Grid 셀에 간 적이 없는 경우(빈 Grid)에 현재 Agent를 다시 선택해도 포커스 변화가 없어 같습니다. Grid 셀 포커스, 사이드바 접기·크기 조절, 메뉴, 상태 변경, 터미널이 끝난 셀, 외부 Usage Bar 조작으로는 Grid가 종료되지 않습니다.

Grid를 줄이면 보이지 않는 슬롯은 기억되고 다시 확장할 때 복원됩니다. 행·열 배치, 크기 비율, 수동 폰트는 구성별로 관리합니다. 정상적인 모드 전환으로 Shell의 소속이나 PID가 바뀌지 않습니다.

### 셀 이동 및 비정형 배치

헤더의 이름 영역을 잡아 다른 셀에 놓습니다. 대상 셀의 헤더뿐 아니라 터미널 영역이나 빈 셀 어디에 놓아도 됩니다. 할당된 대상과는 서로 교환하고, 빈 셀로 옮기면 출발 셀이 비워집니다. Drag는 헤더에서만 시작되므로 터미널의 텍스트 선택·스크롤·마우스 입력은 그대로입니다. Drag 중 빈 대상 셀은 전체가 강조되고 `여기로 이동`을, 할당된 대상 셀은 헤더가 강조되고 `터미널 교환`을 표시합니다. Grid 밖에 놓거나 ESC를 누르면 취소됩니다. Herdr API는 터미널 블록 위에 Mod가 그리는 것을 지원하지 않아 할당된 셀의 강조는 헤더에 표시됩니다.

빈 셀의 가운데 `+`는 기존 터미널 선택을 엽니다. Grid 툴바의 지우개 버튼(셀 도구 옆, Grid 모드에서만 표시)은 모든 셀 초기화입니다. 확인하면 숨겨진 슬롯을 포함해 모든 셀의 터미널 할당을 해제하므로, Grid를 다시 키워도 이전 터미널이 돌아오지 않습니다. 행·열, 제거한 셀, 크기, 글자 크기, Grid 모드는 유지되고 터미널과 Agent는 계속 실행되며, 취소하면 아무것도 바뀌지 않습니다. 할당된 셀이 없으면 비활성화됩니다. 비운 Grid도 저장된 Grid이므로 Grid 버튼으로 빈 상태 그대로 바로 돌아옵니다(D24). 할당된 셀의 `×`(셀 초기화. 좁은 셀의 메뉴와 터미널 선택의 해제도 같음)로 할당을 해제하고 한 번 더 눌러 빈 셀을 제거합니다. 마지막 빈 셀은 유지됩니다. 같은 행의 남은 셀이 넓어지며, 빈 행이 되면 나머지 행이 높이를 활용합니다. 툴바의 셀 추가 버튼으로 제거 슬롯을 하나씩 복원하거나 행·열 선택기로 직사각형을 다시 구성합니다.

제거가 있는 구성은 툴바에 셀 개수를 표시합니다. 셀 ID는 본래 행·열 구성의 슬롯을 사용하고, 같은 구성 안에서 제거하거나 이동해도 바뀌지 않습니다. 배치, 제거 슬롯, 분할 크기, 수동 글자 크기는 Herdr의 로컬 공유 상태에 저장합니다. 배치가 가리키는 Shell은 현재 Space·탭·pane·머신 정보와 대조합니다.

## 사용량(제거됨)

Toolkit에는 더 이상 Usage Bar가 없고 AI 사용량을 측정하지 않습니다(D22). 사용량을 정확하게 유지하려면 캐시, 세션별 최신성, 계정 분리, 컴퓨터 간 공유, 프로세스 간 잠금이 필요했고, 이는 그 목적의 Mod가 맡을 일입니다. 필요하면 별도의 Usage Mod를 설치하세요. Toolkit은 어떤 Usage Mod에도 의존하지 않으며, 설치하거나 그 Mod가 수집한 값을 읽거나 바꾸거나 갱신하지 않습니다.

- **이전 설치:** 다음 `install`이나 `update`(`update all`)가 이전 버전이 넣은 것만 정리합니다.
  1. `install claude-statusline`이 설정한 Claude Code statusLine을 먼저 되돌립니다. Claude Code는 설정을 바로 다시 읽으므로 이후 어떤 세션도 이전 수집기를 실행하지 않습니다. 함께 실행하던 기존 statusLine은 복원되고, 설정 파일은 `herdr-koboolean-toolkit/backups/claude/`에 백업됩니다.
  2. Toolkit이 추가한 Usage Bar 블록(`tg-toolkit-usage`, `--dock` 행)을 제거해 레이아웃을 원래대로 돌립니다.
  3. Toolkit의 Usage Bar 파일을 제거합니다. Toolkit이 대체했던 이전 Usage Mod 파일은 복원됩니다.
  4. 수집기가 만든 캐시를 제거합니다.
  - 모든 변경 전에 백업하고, 실패하면 전부 되돌립니다. 반복 실행해도 바뀌는 것이 없습니다. 레이아웃, Grid, 단축키, 설정, 터미널, Machine 연결은 그대로입니다.
- **그대로 두는 것:** 사용자가 직접 바꾼 statusLine, 다른 Usage Mod의 블록과 파일(이름이 `usage-bar`여도 같음), Toolkit이 쓴 뒤 변경된 파일. Usage Bar가 Herdr 공유 상태에 남긴 값(`koboolean-usage.*`)도 그대로 두며, 더 이상 읽는 곳은 없습니다.
- **끝까지 정리하지 못할 때:** Claude Code의 `settings.json`이 올바른 JSON이 아니거나 쓸 수 없을 때, 또는 직접 작성한 명령이 이전 수집기를 계속 호출할 때는 그 명령이 실행하는 파일(`collect.mjs`, `protocol.mjs`)과 캐시를 남겨 Claude Code가 계속 동작하게 하고, 설치기가 고칠 내용을 알려 줍니다. 다음 `update all`에서 마저 정리합니다. 그 순간 기록 중인 캐시(잠금이 5초보다 최근)도 다음 실행으로 미룹니다. 업데이트 중에 이미 실행되던 수집기가 업데이트 이후 캐시를 다시 쓰는 경우(이전 Usage Mod가 폴더를 유지할 때 발생 가능)에는 다음 설치나 업데이트가 정리하며, 이를 위해 매니페스트에 이전 시각(`usageRetired`)이 남습니다. 파일 이름도 기록 시각도 Toolkit 소유를 증명하지 못하므로, `mods/usage-bar`에 캐시 파일 외에 아무것도 없을 때(소유할 수 있는 다른 Mod가 없을 때)만 그런 캐시를 정리합니다. 그 폴더에 다른 Mod의 파일이 있으면(이전 직후 몇 분 안에 설치한 Mod나 폴더에 남은 이전 Usage Mod 포함) 모든 파일을 그대로 두고 표시를 지웁니다. 다른 Mod의 데이터를 정리보다 우선합니다(Windows에서 수정: 이전에는 업데이트마다, 이후에는 10분 안에 그런 파일을 지웠습니다).
- `install usage-bar`, `install claude-statusline`, `--dock`은 이제 Usage 지원이 제거되었다는 안내만 출력합니다. `uninstall usage-bar`와 `uninstall claude-statusline`은 이전 설치를 정리하는 이름으로만 남아 있으며 다른 일은 하지 않습니다.
- Usage Mod는 별개입니다. Koboolean Toolkit 레이아웃에 배치하는 방법은 다른 레이아웃과 같으며(그 Mod의 `mod.json` `place` 또는 자체 설치기), Toolkit의 `update`와 `uninstall`은 그 Mod를 건드리지 않습니다.

## 선택적 외부 Mod

[herdr-git](https://github.com/ukkiee/herdr-git)과 [berkeatac/herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar)의 Usage Bar는 별도 프로젝트이며 각자의 안내에 따라 설치합니다. 둘 다 필수가 아니고, Toolkit은 그 뷰를 배치할 뿐 변경·업데이트·제거하지 않습니다. 권장 설치 순서:

1. Herdr(한 번 실행).
2. Koboolean Toolkit: `install all`.
3. herdr-git(선택). 설치 후 `update all`을 한 번 실행하면 Toolkit이 그 뷰를 Toolkit 레이아웃에 넣습니다.
4. 외부 Usage Bar(선택).

**외부 Usage Bar(`usage-bar`).** 그 `install.py`는 표시 중인 레이아웃을 `<레이아웃>-usage`로 복제해 전환합니다. 복제본에는 Toolkit 단축키(`layout:koboolean-toolkit` 섹션의 Grid 전환, 셀 이동, 안전한 닫기)가 적용되지 않습니다. 대신 그 README의 수동 절차로 Mod 폴더를 배치한 뒤, `layouts/koboolean-toolkit.json`의 하단 행 `status-row`에서 `status` 왼쪽에 블록 하나를 추가합니다: `{ "id": "usage-bar", "type": "block", "content": { "mod": "usage-bar" }, "size": { "weight": 1.35 }, "min": 300 }`. 그러면 두 모드에서 표시되며, Toolkit의 `update all`과 `uninstall`은 그 파일과 블록을 건드리지 않고, `--rebuild`는 블록을 유지하지 않습니다. Claude 값은 macOS Keychain 접근이 필요하며 그 Mod의 팝업에서 직접 승인합니다. Windows는 지원하지 않습니다(BLOCKED_UPSTREAM).

**플랫폼.** macOS(Apple Silicon)와 Windows 11: 실제 환경에서 확인. Linux: NOT_VERIFIED. Windows의 외부 Usage Bar와 이 컴퓨터 폴더에서의 herdr-git(`env`): BLOCKED_UPSTREAM.

**herdr-git 버전과 브랜치 위젯.** `bac5e44` 이후의 herdr-git은 브랜치 위젯을 블록 아래쪽에 그립니다. `05ef5c9` 이후 만든 Toolkit 레이아웃은 위젯 블록 위아래에 4px 여백을 두어 어느 버전에서든 다른 버튼과 높이가 맞습니다. 그 전에 만든 레이아웃은 블록을 그대로 유지합니다(`update all`은 이미 배치된 블록을 다시 쓰지 않음). 이전 herdr-git에서는 그대로 맞고, herdr-git을 `bac5e44` 이후로 업데이트하면 위젯이 약 4px 아래에 놓일 수 있습니다. 이때는 `git-vcs-widget` 블록에 `"padding": [4, 0], "background": "chrome"`(새 설치가 쓰는 값)을 추가하거나, `--rebuild` 후 다른 Mod의 블록을 다시 배치합니다. 최신 herdr-git에서 위젯 아래 구분선이 빠지는 것은 herdr-git 자체 렌더링입니다(BLOCKED_UPSTREAM).

## Machine Login

`hc machine add`로 추가한 Machine에 로그인이 필요하면 Herdr는 `needs a login: run hc machine login <name>`과 Copy 버튼을 표시합니다. Machine Login은 사이드바(Toolkit 레이아웃, 그리고 통합한 경우 `git-tools`)의 Spaces 아래에 해당 Machine마다 한 줄을 추가하고, 그 명령을 대신 실행하는 **로그인** 버튼을 제공합니다.

- 명령은 이 컴퓨터에 있는 Space의 새 탭에서 실행됩니다. 현재 표시된 Space가 원격 Machine에 있어도 마찬가지이며, 로컬 Space가 없으면 새로 만듭니다. 실행된 터미널로 포커스가 이동합니다. 비밀번호나 코드는 그 터미널의 `hc`에 직접 입력하며, Toolkit은 이를 읽거나 저장하거나 전달하지 않습니다.
- Machine 이름은 `hc machine ls`에서 가져와 인자로 전달하며, Shell 명령 문자열에 넣지 않습니다. `hc` 규칙(`a-z 0-9 . _ -`)에 맞지 않는 이름은 실행하지 않습니다.
- 성공하면 터미널이 자동으로 닫힙니다. 실패하거나 Ctrl+C를 누르면 메시지와 `hc`의 종료 코드가 Enter를 누를 때까지 남습니다. 실행 중에는 `로그인 중…`으로 표시되고 버튼이 **열기**로 바뀌어 같은 터미널을 보여 주므로, 한 Machine에 로그인 터미널이 둘 생기지 않습니다.
- `needs_login` 상태인 Machine만 표시합니다. 연결된 Machine, 이 컴퓨터, 연결할 수 없는 Machine(로그인으로 해결되지 않는 네트워크 문제)은 표시하지 않습니다. `hc machine ls`가 응답하지 않으면 추측하지 않고 `상태 확인 불가`로 표시합니다. 표시할 줄이 없으면 블록 높이는 0 px입니다.
- 상태는 15초마다(Spaces 사이드바와 같은 간격), 로그인 중과 클릭 후 2분 동안은 3초마다, 로그인 터미널이 닫히면 즉시 확인합니다. Herdr에는 Mod용 Machine 상태 이벤트가 없습니다. 가장 최근 조회의 응답만 반영하며, 30초 동안 응답이 없으면 `상태 확인 불가`로 표시합니다. Mod는 `hc` 실행을 취소할 수 없으므로 응답 없는 조회는 최대 두 개까지만 남깁니다.
- Grid 모드에서는 먼저 탭 화면으로 전환하고(Grid의 "원본으로 이동"과 같은 방식), 전환이 끝난 뒤 터미널을 엽니다. 셀과 Grid 설정은 유지되며, 로그인 후 Grid로 자동 복귀하지는 않습니다.
- Windows에는 `/bin/sh`가 없어 `hc machine login <name>`을 직접 실행합니다. Windows의 Herdr 0.1.20은 탭 명령을 `powershell.exe -NoExit -Command "& 'hc' 'machine' 'login' '<name>'"`로 실행합니다. `hc`가 앞에서 실행되는 동안 이 형식에서 로그인을 인식하며, 끝나면 메시지가 PowerShell 프롬프트 위에 남고 탭은 직접 닫을 때까지 열려 있습니다.

`uninstall machine-login`은 사이드바 블록과 Mod 파일만 제거합니다.

## herdr-git (선택 사항)

[herdr-git](https://github.com/ukkiee/herdr-git)은 별도의 Mod입니다. Toolkit은 그 공개 뷰(Changes, Log, 브랜치 선택기)를 레이아웃에 배치하고 표시 중인 Space나 Grid 셀에 연결할 뿐입니다. Git 기능 자체(커밋, 푸시, 풀, 체크아웃, 브랜치, 워크트리, 태그, 팝업 메뉴, 데이터)는 herdr-git의 책임이며 Toolkit이 재구현하거나 보증하지 않습니다. herdr-git은 필수가 아닙니다. 설치되어 있으면 `install`과 `update`가 herdr-git 자체 패널을 Koboolean Toolkit 레이아웃에 넣어, 한 레이아웃에서 Grid, Machine Login, Git을 함께 씁니다.

- **설치로 인정하는 기준:** `mods/git-tools`의 Mod(`main.js`, `mod.json`)가 있고 로드되며(`herdr-app check`), herdr-git의 `git-tools` 레이아웃에 패널(`git-log`, panel-body의 `changes`·`files` 뷰)이 있어야 합니다. 저장소만 받은 상태, 레이아웃 없는 Mod, 로드되지 않는 Mod는 사용하지 않습니다.
- **추가되는 것:** herdr-git의 `git-tools` 레이아웃에서 가져온 herdr-git 자체 노드를 같은 ID로 넣으므로, Mod가 `git-tools`에서와 똑같이 동작합니다. 옆 패널의 Commit 패널(Changes)과 Files, 작업 영역 아래의 Git 패널(Log·Console 탭)입니다. 처음에는 닫혀 있고, `git-tools` 레이아웃은 쓰지 않습니다.
- **버튼:** **Changes**(Commit 패널)와 **Git**(Log 패널)이 상단 행의 터미널·Grid 버튼 옆에 있으며([상단 행](#toolkit-레이아웃과-herdr-git) 참고) 일반 모드와 Grid 모드에서 같습니다. herdr-git이 없으면 이 두 버튼만 빠집니다. 각각 해당 패널을 표시하거나 숨기며, herdr-git 자체 동작(Changes 버튼의 `layout.select` + `layout.show`, `cmd-shift-g`와 같은 `layout.toggle git-log`)을 실행합니다. Herdr 탭 바에 Changes 버튼이 보이는 동안(설정의 작업 공간 패널)에는 같은 패널을 열므로 Changes 버튼을 표시하지 않습니다. Herdr의 Files·Changes 설정은 바꾸지 않습니다. (D18 이전에는 하단 행에 있었으며 `update all`이 옮깁니다.)
- **대상 저장소:** herdr-git 자체 기준을 따릅니다. 포커스된 Pane의 폴더, Grid 모드에서는 포커스된 셀의 터미널(그 Machine), 그 외에는 Space 폴더입니다.
- **설치 순서:** herdr-git을 먼저 설치했다면 `install all`이 패널을 추가합니다. 나중에 설치했다면 `.\install.ps1 update all`(`./install.sh update all`)을 한 번 실행하세요(자동 감시 없음). herdr-git을 제거하면 패널은 저절로 숨고(Mod가 없는 숨김 블록은 Herdr가 숨긴 채 유지) 버튼은 1분 안에 사라지며, 다음 `update`가 레이아웃에서 패널을 뺍니다. 다시 설치한 뒤 `update`하면 닫힌 상태로 다시 추가됩니다. `status`에 현재 상태가 표시됩니다. Toolkit을 제거해도 herdr-git은 그대로입니다.
- **Windows (BLOCKED_UPSTREAM):** herdr-git은 환경 변수를 넘길 때(저장소를 찾는 단계부터) `env`로 `git`을 실행하며, Herdr의 `exec`에는 환경 변수를 직접 넘기는 방법이 없습니다. Git for Windows의 `env.exe`는 PATH에 없는 `Git\usr\bin`에 있어(PATH에는 `Git\cmd`만 있음) 이 컴퓨터의 폴더에서는 패널에 `herdr.exec: cannot run env: program not found`가 표시됩니다(herdr-git 자체 `git-tools` 레이아웃에서도 동일). 다른 Machine의 폴더(원격 Space나 Grid 셀)는 동작합니다. Toolkit은 이를 우회하지 않습니다(PATH 변경, `env.exe` 복사, WSL 전환 없음). Toolkit의 나머지 기능(Grid, Machine Login, 레이아웃, 창 제어)은 영향을 받지 않습니다.
- **브랜치 위젯 하단 구분선(D28, BLOCKED_UPSTREAM, 릴리스 차단 아님):** herdr-git `3c891cf84c66bee71c5f03dae98f6b57673b47ba`(macOS M1에서 확인)에서는 상단 행의 하단 구분선이 브랜치 위젯 아래에서 끊깁니다. 이 행의 선은 각 블록이 직접 그리는데(Herdr 탭 바, Toolkit 버튼), herdr-git 위젯은 `140b9bb`에서는 그렸고 지금은 그리지 않습니다. Herdr 레이아웃 속성으로는 밖에서 같은 선을 이어 그릴 수 없습니다(`border`는 네 변 모두, `padding`은 위아래 같은 값, 그라데이션 `background`는 두 색만 받아 띠가 되고, herdr-git이 블록 id로 너비를 조절하므로 블록을 감쌀 수도 없음). 기능에는 영향이 없습니다. 위젯은 동작하고 다른 버튼과 높이도 맞습니다. Toolkit은 우회하지 않습니다(자기 선 유지, 선 전용 블록·위치 계산·herdr-git 버전 고정 없음). herdr-git 위젯이 선을 다시 그려야 해결됩니다.

## 문제 해결

- 전환 버튼이 보이지 않으면 `./install.sh status`로 설치 여부와 현재 레이아웃을 확인하고, `herdr-app status`의 `errors`를 확인하세요. `git-tools` 항목의 `status`는 `layouts/git-tools.json`이 없는 경우, 레이아웃은 있으나 Grid가 통합되지 않은 경우, 통합된 경우를 구분해 표시합니다.
- 실패한 설치는 아무것도 바꾸지 않습니다. 설치 중 쓴 파일은 원래대로 되돌리거나 지우며, 복사한 `i18n/` 파일과 새로 만든 폴더도 포함됩니다. 실패 전에 만든 백업은 남습니다(실행 전 상태를 담고 있음). `layouts/git-tools.json` 없이 `git-tools`를 설치하면 아무것도 쓰기 전에 중단하며, 이 레이아웃이 필요 없는 기능은 그대로 설치됩니다.
- `herdr-app check`는 설치된 Mod 폴더(`<HERDR_HOME>/mods/terminal-grid`, `.../machine-login`)에서 실행하세요. 번역 파일(`i18n/`)은 설치 시 저장소의 `shared/i18n`에서 복사됩니다.

## 검증 범위와 제한

- macOS Herdr 0.1.18에서 4×5, 3+2 비정형 배치, Shell 교환·이동·복원, 축소·확장, 기존 탭 복귀를 명령으로 검증했습니다. 별도 Space 두 곳의 테스트 Shell에서 PTY 입력·출력, PID 유지 및 확대에 따른 PTY 변경을 확인했습니다.
- 10×10은 기존 Herdr 0.1.18 macOS 검증 범위에서 이어받은 상한입니다. 가독성은 창 크기에 따라 달라집니다. 폰트 API는 레이아웃 루트에 적용되므로 Grid 폰트가 열린 Files·Changes 미리보기에도 영향을 줄 수 있습니다. 일반 모드로 돌아가면 이전 레이아웃 폰트가 적용됩니다.
- macOS에서 실제 마우스·키보드 이벤트로 Grid 버튼, 선택기 Hover, 셀 전체 Drag & Drop, 텍스트 복사·붙여넣기, Usage Bar 버튼(D22 이전), English·한국어 전환, Light·Dark·System 테마, 두 모드에서 상단 더블클릭으로 창 최대화·복원을 검증했습니다.
- Machine Login(macOS, Herdr 0.1.20): 사이드바 버튼으로 하는 실제 로그인은 사용자가 확인했습니다(Tailscale 연결을 중지했다가 복구해 로그인이 필요해진 Machine). 설치된 Mod에서는 0 px 블록에서도 동작해 15초마다 상태를 확인하는 것과, `terminals()`가 각 터미널의 `argv`를 정확히 제공해 로그인 터미널을 다시 찾을 수 있는 것을 확인했습니다. 종료 코드, Ctrl+C, 이름 처리, 중복 클릭, Grid 모드, 원격 Space 표시 중 실행, 늦거나 없는 `hc` 응답은 가상 Machine·터미널과 가짜 `hc`로 테스트했으며, 앱에서 하나하나 시도하지는 않았습니다. Linux와 Windows는 확인하지 않았습니다.
- 앱 재실행 후 복원과 SSH는 미확인입니다.
- Windows 11, Herdr 0.1.20, hc 0.1.23, Node.js 26, Git for Windows: `npm test`가 통과합니다(`/bin/sh` 전용 Machine Login 래퍼 테스트는 건너뜀). 앱에서는 `git-tools`에 dock한 Usage Bar가 statusLine으로 받은 Claude Code 5시간·7일 값을 표시하고, Codex와 Gemini CLI를 `미설치`로 표시했습니다(`PATH` × `PATHEXT`로 확인). 실제 Claude Code 세션이 연동된 statusLine을 Git Bash(bash 5.2, `MSYSTEM=MINGW64`)로 실행했습니다. 실패한 `install all`은 설정 폴더를 바꾸지 않았습니다. 이는 Toolkit 레이아웃이 생기기 전의 결과입니다. 아직 Windows에서 확인하지 않은 항목: Toolkit 레이아웃, sheet 레이아웃의 Grid와 Machine Login, herdr-git 없는 `install all`(모두 `test/fixtures/windows/`의 실제 Windows 레이아웃 파일로만 테스트), 다른 Machine의 Claude 사용량 읽기, Git Bash가 없는 Windows의 실제 Claude Code 세션(PowerShell 형식은 같은 명령줄 실행으로만 테스트), 테마, 한국어 UI, 화면 배율.
- Windows 11, Herdr 0.1.20, hc 0.1.23(독립 설치 전환 후): `npm test`가 통과합니다(`/bin/sh` 전용 테스트는 건너뜀). Usage Bar를 dock한 기존 herdr-git 환경에서 `update all`은 설치된 Usage Bar만 업데이트하고 레이아웃·키·설정은 바꾸지 않았습니다. `install all`은 Windows `main`으로 `koboolean-toolkit.json`을 만들되 전환하지 않았고, 자체 키 구역만 추가했으며, `main`, `git-tools`와 그 dock, 설정, Claude statusLine은 그대로였습니다. 반복 실행은 아무것도 바꾸지 않았고 백업도 만들지 않았습니다. Herdr 명령과 창 캡처로 확인: 레이아웃에 sheet 사이드바, 창 버튼이 있는 탭 막대, Usage Bar와 Grid 버튼이 있는 하단 행이 표시되고, Grid는 탭 막대를 유지한 채 들어가고 나옵니다(`terminal-grid.toggle`, `Ctrl+Shift+G`의 동작). 다른 Space나 다른 탭을 선택하면 Grid를 나가고, 사이드바 숨기기·표시와 `pane.go`는 유지합니다. 표시 중인 레이아웃에서 `uninstall toolkit-layout`은 거부되고, 그 외에는 해당 레이아웃과 키 구역만 제거합니다. `install toolkit-layout`과 `--rebuild`(백업 포함)는 레이아웃을 전환하지 않았습니다. `app.restart` 후 레이아웃, 실행 중인 Claude Code 세션을 포함한 모든 터미널, Machine 연결, 설정, Mod가 그대로였고 Grid도 전환됐습니다. Machine이 연결된 동안 Machine Login은 숨겨졌고, Windows의 로그인 터미널 형식은 실제 탭(`hc get`)에서 확인해 테스트로 인식합니다. Claude 사용량: 이 컴퓨터의 값이 표시되고, 다른 Machine의 캐시(같은 계정)는 읽었으나 더 오래되어 표시하지 않는 것이 맞았습니다. Windows 미확인: Grid의 실제 마우스·키보드 입력(셀, 드래그, 방향키), Pane gaps, Usage Bar Tooltip과 반복 새로고침 클릭, 실제 로그인과 레일 형식(로그인이 필요한 Machine이 없었음), 테마, 화면 배율.
- macOS, Herdr 0.1.20(독립 설치 전환 후): `npm test`가 통과합니다(PowerShell 전용 테스트는 건너뜀). 기존 herdr-git 환경에서 `update all`은 레이아웃, 단축키, 설정을 바꾸지 않았고 레이아웃도 추가하지 않았으며, `git-tools`의 Grid 전환은 양방향 모두 정상이었습니다. `install toolkit-layout`은 `koboolean-toolkit.json`을 만들었지만 전환하지 않았고, 자체 단축키 섹션만 추가했으며, `main`, `git-tools`, 설정은 바꾸지 않았습니다. Koboolean Toolkit 레이아웃에서 실제 클릭과 키 입력으로 확인한 항목:
- macOS, Herdr 0.1.20(Windows 수정 `c62fc9f` 이후 재확인): `npm test`가 통과합니다(96건, PowerShell 전용 1건 건너뜀). 기존 환경에서 `update all`을 실행해도 단축키, 설정, 모든 레이아웃, Claude 설정이 바뀌지 않았습니다. Mod 세 개가 `herdr-app check`를 통과했고, Grid 양방향 전환, Usage Bar 갱신, Machine Login 표시가 정상입니다. 이 Mac의 Toolkit 레이아웃도 Herdr가 f32 숫자로 다시 저장해 둔 상태였는데, 이제 수정되지 않은 것으로 판단되어 제거할 수 있습니다. 별도 폴더에서 확인한 결과, Herdr의 재저장, 크기 클릭, f32 수준의 숫자 차이는 제거를 막지 않고, pane gap·모양 값·prop 변경이나 블록 추가는 파일을 유지합니다. 수정 이전의 매니페스트도 마찬가지입니다. macOS 로그인 래퍼는 Windows PowerShell 형식과 함께 계속 인식됩니다(테스트). 상세 팝업의 새로고침으로 받은 값은 이제 하단 바에도 바로 반영되어 두 곳의 숫자가 같습니다(이전에는 하단 바의 다음 1분 갱신 전까지 다를 수 있었음).
- macOS 27.2, Herdr 0.1.20, M3 Max(D18/D19, `d8ae1ce` 이후):
  - 테스트: `npm test` 109건 중 108건 통과(`/bin/sh` 래퍼 테스트는 실행, PowerShell 전용 1건은 건너뜀).
  - 업데이트: `update all`이 기존 Toolkit 레이아웃을 백업한 뒤 D18 디자인으로 한 번 이전했습니다. Grid, 패널, 사이드바 크기는 유지됐습니다(복사본으로 먼저 확인했고, 반복 실행 시 변경과 새 백업 없음). 단축키, 설정, `main`, `git-tools`, Claude 설정은 바뀌지 않았고 모든 터미널이 계속 실행 중입니다.
  - 화면 구성(실제 클릭·키 입력으로 확인): 사이드바(Herdr, 검색, 접기, Spaces, Machine Login, Agents, Settings, Add machine), 하단 행(왼쪽 Usage Bar, 오른쪽 Machine·Agent 상태), 상단 행(신호등 버튼 → 탭 또는 Grid 툴바 → 오른쪽 Files·Changes·Git·Terminal·Grid). 두 모드에서 같은 배치이며 신호등 버튼과 겹치지 않습니다.
  - D19: 1400–500pt에서 Git 라벨 → 아이콘 → Git과 모드 버튼 순으로 줄어들고, 넓히면 복원됩니다. 크기가 같은 동안에는 다시 쓰지 않습니다. 상단 행 더블클릭은 최대화와 복원이 한 번씩 동작합니다.
  - D9/D9-1: 다른 Space·Agent 선택, Grid 셀에서 표시 중인 Agent 선택은 Grid를 종료합니다. 셀·포커스 이동, 사이드바 접기·스크롤, Usage Bar, Git 패널, 다른 앱 전환은 종료하지 않습니다. Grid 구성은 그대로 복원됩니다.
  - Git 로그는 포커스된 Grid 셀의 저장소를 따릅니다.
  - 하단 바와 상세 팝업은 새로고침 버튼과 다시 열기 후에도 같은 값을 표시합니다.
  - 표시 중인 Space 재선택은 BLOCKED_UPSTREAM입니다.
  - 미확인: Git 패널의 원격 저장소, 연결 가능한 원격 Machine에 대한 Machine Login(유일한 Machine이 사람의 로그인 입력이 필요한 상태).
- Windows 11, Herdr 0.1.20(하단바·팝업 수정 `acfa282` 이후): `npm test`가 통과합니다(97건, `/bin/sh` 전용 1건 건너뜀). `update all`은 Usage Bar Mod만 바꿨고 레이아웃, 단축키, 설정, dock한 Usage Bar, Claude statusLine, Machine 연결은 그대로였습니다. 사용자가 상세 팝업 열기, 전체 새로고침, Claude Code 개별 새로고침, 하단바 새로고침, 팝업 다시 열기를 하는 동안 2초마다 캡처한 결과, 하단바와 팝업이 같은 Claude Code 값(5시간 15 %, 7일 78 %, 수신 13:41)을 표시했고, 새로고침할 때마다 표시된 확인 시각이 바뀌었으며, Codex와 Gemini CLI는 양쪽 모두 `미설치`로 끝났습니다. Claude Code 응답으로 5시간 값이 16 %가 되자 팝업이 닫힌 상태에서 하단바가 다음 확인 때 이를 표시했습니다. 팝업이 열린 동안의 값 변화는 보지 못했습니다. 다른 Machine의 값은 표시되지 않았습니다(이 컴퓨터 값이 더 최신). 팝업을 처음 열었을 때 Codex와 Gemini CLI가 팝업 새로고침 전까지 `조회 전`으로 표시됐는데, 직전 하단바는 `미설치`였습니다. 원인은 확인하지 못했습니다.
- Windows 11, Herdr 0.1.20, Koboolean Toolkit 레이아웃 사용 중 실제 마우스·키보드 입력으로 확인(Windows 기본 입력 함수, 캡처와 `herdr-app status`로 결과 확인): Grid 버튼과 크기 선택, `Ctrl+Shift+G` 진입·종료, 셀에 터미널 추가, 셀 제거, 셀 경계 드래그, 나갔다 다시 들어왔을 때 셀·제거한 셀·크기 유지. `Alt+방향키`와 `Alt+H/L`이 셀 사이를 이동합니다(방향키가 모든 `pane.go` 단축키를 따르기 전에는 이동하지 않았음). 다른 Space, 다른 탭, Agent를 선택하면 Grid를 나가고, 셀 클릭, 사이드바 접기·펼치기·스크롤, Usage Bar 새로고침, `Alt+Tab`으로 나갔다 돌아오기에서는 유지됩니다. Pane gaps 8에서 sheet와 Grid가 정상 표시됐고 Off로 되돌렸습니다. 상세 팝업은 하단바와 별도의 모듈 상태와 저장소로 실행됐습니다. 수정 전에는 팝업을 열면 모든 서비스(Claude Code 포함)가 `조회 전`이거나 몇 시간 전 값이었고 하단바는 최신 값이었습니다. 이제 팝업은 열자마자 하단바의 상태를 보여 주고, 하단바는 팝업 새로고침 결과를 보여 줍니다. Grid 버튼은 Grid가 있는 레이아웃에만 있습니다. Windows의 herdr-git `git-tools`에는 없으므로(통합되지 않음) `git-tools`가 표시될 때는 버튼이 없었습니다. Windows 미확인: 로그인이 필요한 상태, 원격 값의 실제 표시, 테마, 화면 배율.
- Windows 11, Herdr 0.1.20, Grid 모드 정책(D9-1, D9-2)을 실제 입력으로 확인: Grid에 들어가면 Grid 툴바가 탭 바 자리에 표시되고(툴바 행 중복 없음) 나오면 탭이 다시 표시됩니다(버튼, `Ctrl+Shift+G`, 빠른 4회 입력, 다른 Space 선택). 툴바의 최소화, 최대화·복원, 빈 부분 더블클릭이 동작했습니다. 현재 표시된 Agent를 다시 선택하면 Grid를 나가고, 현재 표시된 Space를 다시 선택하면 나가지 않습니다(신호 없음). 셀 클릭, 사이드바 접기·펼치기, Usage Bar 새로고침, `Alt+Tab`으로 나갔다 돌아오기에서는 유지되며, 다시 들어가면 같은 셀이 표시됐습니다. 툴바가 Grid 안에 있던 기존 sheet 레이아웃은 업데이트 후 Grid가 재구성 없이 새 형태로 옮겼습니다. 이전 실행에서 입력 없이 Grid가 종료된 1회(13:58)와 설명되지 않은 Grid 변경(셀 복원·채우기) 1회는 재현되지 않았습니다. 코드상 Grid 구성은 명시적인 컨트롤과 명령으로만 바뀌며, 포커스가 없는 순간은 더 이상 선택으로 읽지 않습니다. 이 변경 후 macOS에서는 다시 실행하지 않았습니다.
- Windows 11, Herdr 0.1.20, herdr-git `7c299b7` 설치 상태(D17), 실제 입력으로 확인: `update all`이 Koboolean Toolkit 레이아웃에 패널을 닫힌 상태로 추가하고 하단 행에 Changes와 Git 버튼을 넣었으며, 반복 실행은 아무것도 바꾸지 않았습니다. Herdr Files·Changes는 꺼진 그대로였고 `git-tools.json`도 변하지 않았습니다. 각 버튼이 일반 모드와 Grid 모드에서 패널을 열고 닫으며, 모드를 바꿔도 패널 상태가 유지되고, Git Log 안의 클릭·스크롤과 버튼 조작에서 Grid와 셀 구성이 유지됐습니다. 원격 셀에 포커스가 있는 Grid 모드에서 Log는 그 저장소의 커밋을, Commit 패널은 변경 사항을 표시했습니다. 이 컴퓨터의 폴더에서는 herdr-git이 `env` 단계에서 실패합니다(herdr-git 자체 `git-tools` 레이아웃에서도 동일). 설치 순서, 제거, 재설치, 불완전 설치는 임시 설정 폴더의 테스트로 확인했으며 이 컴퓨터에서 직접 해 보지는 않았습니다.
- Windows 11, Herdr 0.1.20, herdr-git 설치 상태, D18·D19를 실제 마우스·키보드 입력으로 확인: `update all`이 (그때 표시 중이던) D17 Toolkit 레이아웃을 재구성이나 레이아웃 전환 없이 새 디자인으로 옮겼고, Herdr 오류는 없었습니다. Grid(2×3, 셀과 모드), 터미널, Machine 연결, 단축키, 설정, `git-tools.json`, Herdr Files/Changes(꺼짐)가 유지됐고 반복 실행은 아무것도 바꾸지 않았습니다. 확인한 화면: 검색(Herdr Go to… 창이 열림)과 사이드바 접기(접기·펼치기)가 있는 브랜드 행, 하단의 Settings와 Add machine, 상단 행 `Changes · Git · >_ · ⊞ | 탭 | + – □ ×`, 탭 자리에 표시되는 Grid 툴바와 같은 자리의 버튼, 두 모드에서 Git Log와 Commit 패널 열기·닫기(Grid 유지), 하단 행 왼쪽 Usage Bar와 오른쪽 상태 정보, 두 모드의 Light 테마(설정은 되돌림), 상단 행으로 창 끌기, 가장자리로 크기 조절, 탭 바 버튼으로 최대화·복원. 좁은 창: D19 이전에는 약 1040 px 아래에서 닫기 버튼이 잘렸고, 이제 Toolkit 버튼이 자리를 내줘 사이드바를 펼친 상태에서 약 730 px까지(Grid 모드는 700 px 이하까지), 접은 상태에서 700 px 이하까지 최소화·최대화·닫기가 온전히 보입니다. Herdr 자체 `main`은 700 px 이하까지 유지합니다. 이 컴퓨터에서 해 보지 않은 것: macOS(우측 배치는 테스트로만 확인), 많은 탭, herdr-git 제거(테스트), 1.5배 외 배율.
  - 표시: Herdr sheet 사이드바, 탭 바, Files/Changes, 하단 행이 모두 표시됩니다.
  - Grid 진입·종료: 버튼, `Cmd+Alt+G`, 방향키 모두 동작하며 탭 바는 유지됩니다.
  - Grid 종료 조건: 다른 Space·탭·Agent를 선택하면 Grid를 종료합니다. 셀 포커스, 사이드바 접기·펼치기·스크롤, Usage Bar 조작, 다른 앱으로 포커스 이동, 백그라운드 Agent 활동으로는 종료되지 않습니다.
  - Grid 셀 구성은 다시 진입해도 그대로 복원됩니다.
  - Pane gaps가 이 레이아웃에도 적용됩니다(확인 후 원복).
  - `app.restart` 후 두 레이아웃, 실행 중인 Claude Code 세션을 포함한 모든 터미널, Grid, 설정, Mod 세 개가 그대로였습니다.
  - Machine Login은 sheet 사이드바에서 로그인이 필요한 Machine과 접힌(rail) 상태의 표시를 확인했으며, 실제 로그인은 사용자가 확인했습니다.
  - 다른 Machine의 Claude 사용량 표시는 그 Machine에서 사용자가 확인했습니다.
  - 제한: 이미 선택된 항목을 다시 누르면 Grid가 종료되지 않습니다(해당 이벤트 없음). Linux는 확인하지 않았습니다.
- macOS 27.2, Herdr 0.1.20, M3 Max, D21·D22(Usage 제거):
  - `npm test` 81건 모두 통과.
  - 복사본: 이전 버전으로 설치한 환경(그 아래 이전 서드파티 Usage Mod 파일, 함께 실행되는 statusLine, 캐시)을 `update all`로 이전했습니다. statusLine이 복원됐고, 이전 Mod의 `main.js`·`mod.json`이 바이트 단위로 돌아왔으며(`herdr-app check` 통과), 슬롯과 캐시는 제거됐습니다. 반복 실행 시 변경이 없었고, 일부러 실패시킨 실행은 Claude Code 설정을 포함해 모든 파일을 되돌렸습니다.
  - 이 컴퓨터: Claude Code(2.x)는 `settings.json`을 바로 다시 읽습니다(실행 중인 세션 4개가 1초 안에 바뀐 statusLine을 실행. 무해한 인수로 확인 후 바이트 단위로 원복). `update all` 후 이전 수집기를 실행한 세션은 없었습니다.
  - `update all`은 Toolkit 레이아웃(슬롯)과 statusLine 키만 바꿨고, statusLine은 Toolkit이 연동하기 전처럼 없음으로 돌아갔습니다. 단축키, 설정, `git-tools`, 터미널, Machine 연결은 그대로였고 Herdr 오류는 없었으며, 반복 실행 시 변경이 없었습니다.
  - 브랜치 선택기는 표시 중인 Space의 브랜치를 보여 줬고(`dev`, Space 전환 시 `main`, herdr-git Changes도 같은 저장소), Grid 모드에서도 유지됐습니다.
  - 미검증(화면 잠금): 팝업(검색, 목록, 하위 메뉴, 스크롤, 새로고침, Git 동작), 이를 포함한 좁은 창, Light 테마(같은 이름의 프리셋 없음).
- macOS 27.2, Herdr 0.1.20, M3 Max, D21–D24 최종 확인(화면 잠금 해제, 실제 마우스·키보드):
  - `npm test` 84건 모두 통과.
  - Grid 버튼과 `Cmd+Alt+G`: 저장된 Grid가 크기 선택 없이 바로 돌아오고 다시 누르면 탭으로 돌아갑니다(반복 확인). 방향키로 셀 사이를 이동합니다. 다른 Space 선택(D9)과 표시 중인 Agent 재선택(D9-1)은 Grid를 종료하고, Grid 버튼으로 그대로 돌아옵니다. 툴바 크기 버튼은 10×10 선택표를 엽니다.
  - D24: 지우개는 먼저 확인을 묻고, 취소하면 바뀌는 것이 없었습니다. 초기화는 셀만 비우고 Grid 모드, 구성, 모든 터미널을 유지했습니다(키보드가 셀에 있을 때도). 빈 Grid가 바로 돌아왔고, 터미널 선택으로 다시 할당했으며, 사용자의 Grid는 마지막에 정확히 복원했습니다.
  - herdr-git 연동(Toolkit 책임 범위만): 브랜치 선택기·Changes·Log가 표시 중인 Space와 Grid 셀을 따랐고, 선택기 팝업은 두 모드에서 Grid를 종료하지 않고 열리고 닫혔으며 잘리지 않았습니다. 좁은 창에서 Grid 도구, 선택기, Git 이름이 Files/Changes와 모드 버튼보다 먼저 빠지고 원래 크기에서 모두 돌아왔습니다. 상단 행으로 창을 드래그할 수 있었습니다.
  - 범위가 정해지기 전 임시 저장소에서 팝업의 Git 동작(체크아웃, 커밋, 푸시)을 한 번 실행했습니다. 이는 herdr-git의 기능으로 이제 OUT_OF_SCOPE입니다.
  - 두 번 관찰했으나 네 번의 시도에서 재현되지 않음: 일반 모드에서 브랜치 선택기를 누르자 Grid가 표시된 경우(그 시점 사용자 입력 가능성 배제 못 함).
  - 미검증: Herdr 재시작(승인 필요), Light 테마(정확한 원복 방법 없음).
- macOS 27.2, Herdr 0.1.20, M3 Max, `b9b845b` 릴리스 회귀(Windows 최종 변경 반영 후, 실제 마우스·키보드):
  - `npm test` 85건 모두 통과(`/bin/sh` 래퍼 테스트도 실행, 건너뜀 없음).
  - 사용 중인 환경에서 `update all`은 Toolkit 레이아웃의 상단 행만 바꿨습니다(D26: 두 모드 모두 Changes, 브랜치 위젯, Git, 터미널, Grid 순서, 버튼 중복 없음). 반복 실행 시 변경과 백업이 없었고, 단축키·설정·`window.json`·`main`·`git-tools`·Claude 설정(statusLine 재생성 없음)·외부 Usage Bar 파일과 하단 블록은 그대로였습니다.
  - D27: 위젯이 짧은 브랜치 이름에 맞고, Git 저장소가 없는 Space·Grid 셀에서는 빈 공간 없이 접히며, 저장소로 돌아가면 다시 표시됩니다. 좁은 창에서 자리를 내주고 원래 크기에서 돌아옵니다.
  - Grid: 버튼과 `Cmd+Option+G` 진입·종료, 저장된 Grid 즉시 복귀, 방향키, 크기 선택표, D9·D9-1 종료, 셀 초기화, 모든 셀 초기화(취소·초기화, Grid 모드 유지, 터미널 9개 유지), 빈 Grid 즉시 복귀. 확인 후 Grid를 정확히 복원했습니다.
  - herdr-git 연동: Grid 모드에서 팝업·Changes·Log가 Grid를 종료하지 않고 열리고 닫혔으며 셀의 저장소를 따랐습니다. 외부 Usage Bar는 두 모드와 좁은 창에서 Herdr 상태와 함께 표시됐습니다. Machine Login은 로그인이 필요한 Machine을 표시했습니다(로그인은 하지 않음).
  - 미검증: Herdr 재시작(승인 필요), Light 테마, 최대화(창이 이미 화면을 채움), Usage Bar의 Claude 표시(Keychain 접근은 사용자가 승인할 사항).
- Windows 11 (26300), Herdr 0.1.20, hc 0.1.23, Node.js 26, D21–D24·D26 최종 확인(`7cf7880`과 수정 사항, 실제 마우스·키보드):
  - `npm test` 84건 중 83건 통과, 1건 건너뜀(`/bin/sh` 전용 Machine Login 래퍼 테스트).
  - D22: `update all`이 Toolkit Usage Bar를 정리했습니다. Claude Code statusLine(Toolkit 연동 전에도 없었고 지금도 없음, 나머지 설정은 그대로, 실행 중인 세션은 계속 동작), Toolkit 레이아웃의 슬롯, `git-tools`의 dock 행(dock 전 파일과 내용이 같음: 노드와 값이 같고 키 순서만 Herdr 방식), Mod 파일 9개와 캐시 2개입니다. 이 컴퓨터에는 이전 Usage Mod가 없었습니다. 반복 실행은 아무것도 바꾸지 않았고 백업도 만들지 않았습니다(한 번 매니페스트의 백업 목록만 갱신). 임시 폴더에서 `usageRetired`가 업데이트마다 다른 Usage Mod의 `.claude-quota.json`을 Toolkit 것으로 보고 지우는 것을 재현해 수정했습니다(`7c59304`).
  - D23: 저장된 Grid가 Grid 버튼과 `Ctrl+Shift+G`로 바로 돌아왔고, `Alt+방향키`와 `Alt+L`로 셀 사이를 이동했습니다. 셀 클릭은 Grid를 유지했고, 다른 Space 선택과 셀에서 현재 Agent 재선택은 Grid를 종료했습니다.
  - D24: 지우개는 Grid 셀 도구 다음에 있고 툴팁은 `모든 셀 초기화` / `Clear All Cells`, 확인 팝업은 그 아래에 열립니다. 취소는 아무것도 바꾸지 않았고, 초기화는 1×2 Grid의 숨겨진 슬롯까지 비웠으며(2×3으로 늘려도 돌아오지 않음) Grid 모드·모양·크기·터미널을 유지하고 지우개를 비활성화했습니다. 헤더 ×는 셀 하나만 비웠습니다. 빈 Grid가 버튼과 단축키로 바로 돌아왔고, 선택 창으로 터미널을 다시 할당한 뒤 Grid 상태가 이전과 바이트 단위로 같았습니다.
  - D21/D26: 브랜치 선택기가 두 모드에서 Changes와 Git 사이에 있습니다(`Changes · main · Git · >_ · ⊞`). 이 컴퓨터의 `tools` 폴더(저장소 아님)에서는 비어 있고, 팝업은 두 모드에서 잘림 없이 열리고 닫혔으며 Grid를 종료하지 않았습니다. 포커스된 Grid 셀의 저장소를 따랐습니다.
  - D19: 1600 px에서 800 px까지 Git 이름 → 브랜치 선택기 → Git 버튼 → 모드 버튼 순으로 자리를 내줬고, Files/Changes와 최소화·최대화·닫기는 온전했으며 넓히면 모두 돌아왔습니다.
  - 재현되지 않음: 브랜치 선택기 클릭 후 Grid 표시(D25 후보). 한 번 관찰, 같은 단계를 한 번 재실행해 재현되지 않음: Grid 키·클릭 확인 후 herdr-git Log 패널이 열려 있던 경우.
  - 외부 Usage Bar(`berkeatac/herdr-usage-bar`, M3 Max에서 사용하는 Mod)는 Windows를 지원하지 않는다고 명시해 설치하지 않았습니다(BLOCKED_UPSTREAM).
  - 이 확인 이후: 다른 Mod의 파일이 있는 폴더에서는 늦게 기록된 캐시도 보존합니다(임시 폴더에서 S1–S5, `f873885`). 브랜치 위젯은 저장소가 아닌 Space에서 빈 240 px 블록을, 짧은 브랜치 이름 뒤에 빈 공간을 남기지 않으며, 창 크기 변경·최대화·복원, Grid 모드, 좁은 창에서도 마찬가지입니다(`78386f2`).
  - 미검증: Herdr 재시작, Light 테마, 로그인이 필요한 Machine의 Machine Login.
- macOS 27.0, Herdr 0.1.20, hc 0.1.23, Node.js 24, M1, `fa2ac3c` Clean Install(`herdr-app do`·`status`·`shot`과 레이아웃 파일로 확인. 이 Mac에서는 실제 마우스·키보드 입력 없음):
  - 초기화: 기존 환경(Usage Bar가 있던 Toolkit 0.3.0, herdr-git, 외부 Usage Bar, 이전 `terminal-grid` 레이아웃)을 이전 설치기의 `uninstall all`로 제거하고, 남은 것은 설정 폴더 밖 백업으로 옮겼으며, 창을 닫은 상태에서 Toolkit 공유 상태·단축키 섹션·레이아웃 설정을 지웠습니다. 결과: Herdr `main`, 기본 Mod만, 매니페스트와 Claude statusLine 없음.
  - Toolkit 단독(새 Clone, README 절차): `install all`이 레이아웃을 만들되 전환하지 않았고 자기 단축키 섹션만 추가했으며 `status`와 `herdr-app check`를 통과했습니다. `npm test` 85건 모두 통과. 일반·Grid 모드, 저장된 Grid가 없을 때 첫 Grid 버튼에서 크기 선택표 열림, 이 Mac과 연결된 Machine의 셀, 저장된 Grid 즉시 복귀, 방향 이동(`cmd-alt-방향키` 경로 포함), 셀 초기화와 모든 셀 초기화(터미널 유지). 로그인할 Machine이 없어 Machine Login은 0 px. Git 버튼과 Usage Bar 없음, 하단 행은 Herdr 상태 정보.
  - herdr-git을 나중에 설치(`3c891cf`, `node install.mjs`)한 뒤 `update all`: 패널과 Changes·브랜치 위젯·Git이 두 모드에서 그 순서로 추가됐고 Grid는 유지됐으며 `git-tools`에는 Toolkit 노드가 없습니다. 저장소가 아닌 셀에서는 위젯이 빈 공간 없이 접혔습니다. 여기서 발견: 이 herdr-git에서 브랜치 위젯이 약 4 px 아래에 보임(D28, 수정함. `install toolkit-layout --rebuild`로 확인). 함께 수정: 설치기 안내가 macOS에서도 `Ctrl+Shift+L`이라고 했음(실제 키는 `Cmd+Shift+L`).
  - 외부 Usage Bar(`berkeatac/herdr-usage-bar`, `422ae65`): 그 `install.py`는 표시 중인 레이아웃을 `<레이아웃>-usage`로 복제해 전환하므로, 그 README의 수동 절차를 썼습니다(Mod 폴더 복사, Toolkit 레이아웃 하단 행의 Herdr 상태 왼쪽에 블록 하나). 두 모드에서 Codex 값과 함께 표시됐고 `update all`은 그 파일과 블록을 그대로 뒀습니다. `update all` 두 번: 두 번째는 변경도 백업도 없음(레이아웃을 직접 고친 뒤 첫 실행은 매니페스트만 다시 기록).
  - 창 재시작 두 번(`app.quit` 후 Herdr 다시 열기): herdr-core 프로세스가 그대로였고 터미널 12개와 Machine 2대가 유지됐으며, 레이아웃·Grid·Git 컨트롤·Usage Bar가 그대로 돌아왔습니다.
  - 미검증: 클릭과 드래그(크기 선택, 셀 선택 창, 셀 드래그, 경계), 좁은 창 순서(D19), 로그인이 필요한 Machine의 Machine Login, Usage Bar의 Claude 표시(Keychain 접근은 사용자가 승인할 사항), `bac5e44` 이전 herdr-git에서의 D28 여백, Light 테마.

테스트는 `npm test`로 실행합니다. 설치·업데이트·복원 테스트는 임시 설정 폴더와 합성 데이터를 사용합니다.

## 개발

| 경로 | 내용 |
|---|---|
| `features/terminal-grid/mods/terminal-grid/` | Terminal Grid Mod: `core.js`(순수 Grid 상태·레이아웃 트리), `integration.js`(git-tools 레이아웃 통합), `main.js`(UI) |
| `features/machine-login/mods/machine-login/` | Machine Login Mod: `login.js`(Machine 목록, 로그인 argv와 래퍼 스크립트, 사이드바 블록), `main.js`(UI) |
| `shared/i18n/` | Mod와 설치기가 함께 쓰는 번역. 설치 시 각 Mod의 `i18n/`으로 복사 |
| `install.mjs` | `install.sh`·`install.ps1`이 실행하는 설치기 |
| `test/toolkit.test.js` | 테스트 (`npm test`, 단일 테스트: `node --test --test-name-pattern="<이름>"`) |

외부 의존성과 빌드 단계는 없습니다. 변경 후 `npm test`를 실행하고, `./install.sh update terminal-grid machine-login`로 다시 설치하면 Herdr가 재시작 없이 Mod를 다시 불러옵니다. 설치된 사본은 `herdr-app check`로 확인합니다. 코딩 에이전트용 지침은 [CLAUDE.md](CLAUDE.md)에 있고, [AGENTS.md](AGENTS.md)가 다른 에이전트를 이 파일로 안내합니다.

## 번역 추가

번역은 `shared/i18n/locales/`에 있으며 `en.js`가 기준입니다.

1. `en.js`의 키와 Placeholder(`{name}`)를 확인합니다.
2. 같은 키를 모두 가진 `<code>.js`를 추가합니다. 영어 복수형은 `{ one, other }`를 사용합니다.
3. `shared/i18n/index.js`의 `CATALOGS`와 `LANGUAGES`에 등록합니다 (언어 이름은 그 언어로 표기).
4. `npm test`로 키와 Placeholder 정합성을 확인합니다.
5. 실제 Herdr에서 툴바, 팝업, Tooltip의 잘림을 확인합니다.

[MIT 라이선스](LICENSE) · [제3자 라이선스 및 배포 범위](THIRD_PARTY.md)
