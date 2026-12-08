[English](README.md) | [한국어](README.ko.md)

# Herdr Grid Toolkit

**One grid. Multiple spaces. Multiple machines.**

여러 Space와 연결된 Machine의 기존 터미널을 하나의 사용자 정의 Grid에 배치하고, 실행 중인 세션을 중단하지 않고 직접 작업할 수 있는 Herdr Toolkit입니다.

[GitHub 저장소](https://github.com/koboolean/herdr-grid-toolkit) · MIT License

![Herdr Grid Toolkit: 여섯 Space의 2×3 Grid, 채팅 화면, Agent 상태, 셀 이름과 색](docs/images/grid-toolkit.png)

*여섯 Space를 담은 2×3 Grid: 채팅으로 표시한 Agent(herdr-chat), 상태가 보이는 Agent 터미널 둘, Shell 셋, 셀마다 이름과 색, 그리고 Herdr 사이드바. 예시 프로젝트이며 사이드바의 다른 Space는 촬영을 위해 이름을 바꿨습니다.*

## 소개

Herdr Grid Toolkit은 [Herdr](https://github.com/herdrdev/herdr-app) 데스크톱 앱을 위한 Mod 묶음과 설치기입니다. 중심 기능은 **Terminal Grid**입니다. 이 컴퓨터나 연결된 Machine의 여러 Space에서 이미 실행 중인 터미널을 한 Grid에 나란히 표시하고 그 안에서 바로 입력합니다. 여기에 macOS와 Windows 공통 작업 화면인 **Grid Toolkit 레이아웃**, 로그인이 필요한 Machine을 위한 사이드바 버튼인 **Machine Login**, 사용자 설정을 보호하는 **설치기**가 함께 제공됩니다. Herdr의 일부가 아닌 독립 프로젝트이며, Herdr의 기능을 대체하지 않습니다.

## 왜 Herdr Grid Toolkit인가

- **터미널은 그 자리에 그대로 있습니다.** 셀은 Herdr가 이미 실행 중인 터미널을 *표시*할 뿐입니다. 아무것도 시작·이동·재시작·종료하지 않으므로 Agent와 Shell의 상태와 PID가 유지됩니다.
- **여러 Space와 Machine을 한 화면에.** 이 컴퓨터의 Shell, 다른 Space의 Agent, 연결된 Machine의 터미널을 한 Grid에 함께 놓을 수 있습니다.
- **한 번에 돌아옵니다.** 구성한 Grid는 저장되며, Grid 버튼이나 단축키로 바로 복귀하고 같은 키로 탭 화면으로 돌아갑니다.
- **사용자 설정을 덮어쓰지 않습니다.** 설치기는 변경 전마다 백업하고, 직접 수정한 파일과 레이아웃을 덮어쓰지 않으며, 반복 실행해도 바뀌는 것이 없습니다.

Agent를 실행하거나 터미널 하나를 분할하는 도구가 아니라, 이미 있는 터미널을 배치하는 도구입니다.

## 기능

**Terminal Grid** (핵심 기능)
- 1×1부터 10×10까지 구성 가능한 Grid, 셀 제거로 비정형 배치
- 모든 Space와 연결된 Machine의 터미널(Space·Machine 간)
- 기존 터미널을 그대로 재사용하며, 셀은 직접 입력 가능한 터미널 뷰
- 셀 드래그로 교환·이동, 경계 드래그로 행·열 크기 조절, 배치별 글자 크기
- 사용 중인 Pane 이동 키로 셀 사이 키보드 이동
- 행·열, 셀, 크기, 제거한 셀, 글자 크기를 저장
- 셀 초기화와 모든 셀 초기화(터미널은 계속 실행)
- 탭 화면과 저장된 Grid 사이 즉시 전환

**Grid Toolkit 레이아웃**
- Herdr 기본 Mod로 만든 macOS·Windows 공통 작업 레이아웃
- 탭 바 옆 Toolkit 버튼(macOS는 오른쪽, Windows는 왼쪽), 좁은 창에서는 창 버튼보다 먼저 자리를 내줌
- Herdr 기본 창 제어와 제목 표시줄 동작 유지
- herdr-git 뷰 선택적 배치
- 업데이트해도 사용자 레이아웃, 크기, 사용자나 다른 Mod가 추가한 블록 유지

**Machine Login**
- 로그인이 필요한 Machine마다 사이드바 행 표시
- Login 버튼이 Herdr 자체 `hc machine login`을 이 컴퓨터의 터미널에서 실행하고, 사용자는 평소처럼 그 안에서 로그인
- Machine마다 로그인 터미널 하나(다시 누르면 같은 터미널을 표시)

**설치기**
- 전체 또는 기능별 `install`, `update`, `status`, `uninstall`, `backup`, `restore`
- 변경 전마다 백업, 사용자 수정과 설정을 덮어쓰지 않음
- Toolkit과 설치기 모두 English·한국어 지원

## 플랫폼 지원

| 플랫폼 | 상태 |
|---|---|
| macOS (Apple Silicon) | 실제 환경에서 검증 |
| Windows 11 | 실제 환경에서 검증 |
| macOS (Intel) | 검증하지 않음 |
| Linux AMD64, ARM64 (Ubuntu 24.04, X11) | Docker에서 검증 |
| 실제 Linux 데스크톱 | 검증하지 않음 |

"검증"은 해당 환경에 설치하고 실제 입력으로 사용해 확인했다는 뜻입니다. 자세한 내용은 [검증 기록](docs/VERIFICATION.ko.md)을 참고하세요. Linux 검증은 선택 사항인 Docker 개발 환경([docker/README.md](docker/README.md))에서 했으며, Toolkit 설치 방법이 아닙니다. 검증하지 않은 플랫폼은 동작할 수도 있지만 지원한다고 보장하지 않습니다. [Herdr Gallery에서 추가하기](#herdr-gallery에서-추가하기)는 그 절차를 재현해 따로 확인했습니다. Windows 11과 Docker의 Linux ARM64에서는 복사, 레이아웃 사용, 키, Grid, 설치기의 넘겨받기를, macOS에서는 복사한 Mod의 check와 넘겨받기만 확인했고(레이아웃 사용은 미확인), Linux AMD64는 확인하지 않았습니다.

## 요구 사항

- Herdr 0.1.18 이상(0.1.20에서 확인). 설치 전에 Herdr를 한 번 실행해 `layouts/main.json`을 만들어 두세요.
- 설치기를 실행할 컴퓨터에 Node.js 18 이상. Windows 예: `winget install OpenJS.NodeJS.LTS`. PATH에 아직 없으면 `install.ps1`이 `%ProgramFiles%\nodejs`에서도 찾습니다.
- 다른 Mod는 필요하지 않습니다. 직접 설치하면 Toolkit과 함께 동작하는 Mod는 [호환 Mod](#호환-mod)에 있습니다.
- 설치 전에 `herdr-app --version`, `hc --version`, `herdr-app status`가 응답하는지 확인하세요.

## 설치

### AI Agent로 설치하기 (권장)

Claude Code 또는 Codex를 사용하고 계신가요? AI Agent에게 설치를 요청하는 것만으로 Herdr Grid Toolkit을 설치할 수 있습니다.

Claude Code, Codex 또는 선호하는 AI Coding Agent를 실행한 후 아래 프롬프트를 복사하여 전달하세요.

```text
https://github.com/koboolean/herdr-grid-toolkit/blob/main/INSTALL.ko.md 문서를 읽고 안내에 따라 Herdr Grid Toolkit을 설치해 줘.
```

AI Agent가 다음 순서로 설치를 진행합니다.

1. 현재 환경 및 설치 요구사항 확인
2. Herdr Grid Toolkit 최신 안정 버전 설치
3. 설치 결과 및 Grid Toolkit Layout 사용 방법 안내

AI Agent는 Herdr Grid Toolkit만 설치합니다. 다른 Mod의 설치 여부를 묻거나 내려받거나 설치하지 않습니다. Toolkit과 함께 동작하는 Mod는 [호환 Mod](#호환-mod)를 참고하세요.

AI Agent가 문서에 명시된 설치 절차를 수행할 수 있다면 직접 설정할 필요가 없습니다. 일부 과정에서는 사용자 승인이나 직접 조작이 필요할 수 있습니다.

### 직접 설치하기

직접 설치하려면 [설치 가이드](INSTALL.ko.md)를 참고하세요. 아래 명령은 최신 안정 Release인 `v0.7.0`를 설치합니다(클론은 그 Release에 고정된 "detached HEAD" 상태이며 정상입니다).

```sh
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all
```

Windows PowerShell:

```powershell
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
.\install.ps1 install all
```

개발 버전을 쓰려면 `--branch` 없이 클론합니다(`main` 브랜치, [업데이트](#업데이트) 참고). `install all`은 Grid Toolkit 레이아웃(`toolkit-layout`), Terminal Grid Mod, Machine Login을 설치하며 herdr-git이 필요하지 않습니다. 다른 Herdr 설정 폴더는 `--home` 또는 `HERDR_APP_HOME`으로 지정하고, 설치기 메시지를 한국어로 보려면 `--lang ko`를 붙입니다(Toolkit 화면 언어는 Herdr 안에서 선택).

| 작업 | macOS | Windows PowerShell |
|---|---|---|
| 설치 | `./install.sh install all` | `.\install.ps1 install all` |
| 업데이트 | `./install.sh update all` | `.\install.ps1 update all` |
| 상태 | `./install.sh status` | `.\install.ps1 status` |
| 백업 | `./install.sh backup` | `.\install.ps1 backup` |
| 설정 복원 | `./install.sh restore BACKUP_NAME` | `.\install.ps1 restore BACKUP_NAME` |
| 기존 환경에 Grid Toolkit 레이아웃 추가 | `./install.sh install toolkit-layout` | `.\install.ps1 install toolkit-layout` |
| Grid Toolkit 레이아웃 다시 만들기([업데이트](#업데이트) 참고) | `./install.sh install toolkit-layout --rebuild` | `.\install.ps1 install toolkit-layout --rebuild` |
| 기능 하나 설치·업데이트 | `./install.sh install machine-login` | `.\install.ps1 install machine-login` |
| 기능 하나 제거 | `./install.sh uninstall machine-login` | `.\install.ps1 uninstall machine-login` |
| Toolkit이 설치한 것 모두 제거 | `./install.sh uninstall all` | `.\install.ps1 uninstall all` |
| herdr-git git-tools에 통합(선택) | `./install.sh install git-tools` | `.\install.ps1 install git-tools` |
| git-tools의 Grid 통합 제거 | `./install.sh uninstall git-tools` | `.\install.ps1 uninstall git-tools` |

지정할 수 있는 기능 이름: `toolkit-layout`, `terminal-grid`, `machine-login`, `git-tools`. 설치기는 변경 전 만든 백업 경로를 출력합니다.

### Herdr Gallery에서 추가하기

저장소의 `grid-toolkit/` 폴더는 [Herdr Gallery](https://herdr.dev/gallery/)의 **Layouts** 형식입니다. Grid Toolkit 레이아웃, 번역이 포함된 Terminal Grid와 Machine Login Mod, `RECIPE.md`, 미리보기 이미지가 들어 있습니다. Gallery에 표시되면 그 추가 문구로 에이전트가 이 레이아웃과 두 Mod 폴더를 Herdr 설정 폴더에 복사합니다. Herdr가 Gallery의 레이아웃을 추가하는 방식 그대로입니다. 설치 방식에 따른 차이는 다음과 같습니다.

| | Gallery에서 추가 | 설치기로 설치 |
|---|---|---|
| Grid Toolkit 레이아웃, Terminal Grid, Machine Login | 예 | 예 |
| Grid 키(전환, 셀 간 이동, 안전한 닫기) | 레이아웃에서 Grid가 처음 시작할 때 사용자 키 설정에 맞춰 추가 | 설치기가 사용자 키 설정에 맞춰 추가 |
| 탭 바 옆 Toolkit 버튼 | 모든 시스템에서 왼쪽 | macOS는 오른쪽, Windows·Linux는 왼쪽 |
| herdr-git git-tools 레이아웃의 Grid, herdr-git 패널 | 아니요 | 예(`install git-tools`, herdr-git이 설치되어 있으면 패널) |
| 백업, 업데이트, 상태, 제거, 복원 | 아니요. 제거하려면 파일을 지웁니다 | 예 |

이미 설치기로 설치했다면 Gallery에서 다시 추가하지 말고 `update all`로 업데이트하세요([업데이트](#업데이트) 참고). Herdr Gallery 절차는 덮어쓰지 않으므로 이름이 이미 있으면 이름을 바꾼 사본을 추가하는데, Toolkit은 이를 지원하지 않습니다(Mod가 자기 이름으로 블록과 명령을 찾음). 항목이 먼저 설치 여부를 확인하게 하는 방법은 Herdr에 없으며, Recipe가 에이전트에게 멈추도록 안내합니다. Gallery로 추가한 것을 업데이트하거나 설치기가 관리하게 하려면 클론에서 `install all`을 실행하세요. 레이아웃과 Mod가 Gallery에서 추가된 그대로이면 설치기가 넘겨받습니다(직접 바꾼 레이아웃은 사용자의 것으로 두고 설치기는 멈춥니다. [업데이트](#업데이트) 참고).

## 시작하기

1. 설치한 뒤 **Grid Toolkit**을 바로 표시합니다. macOS와 Git Bash에서는 `herdr-app do layout.switch '{"name":"grid-toolkit"}'`, Windows PowerShell 5.1에서는 `herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'`를 실행합니다(PowerShell 5.1은 이스케이프하지 않은 안쪽 따옴표를 제거함). 또는 macOS Cmd+Shift+L / Windows·Linux Ctrl+Shift+L을 그 레이아웃이 나올 때까지 누릅니다(Herdr의 `layout.switch`로 누를 때마다 다음 레이아웃으로 넘어가며 목록을 열지 않음). 설치기는 레이아웃을 자동으로 전환하지 않습니다.
2. 상단의 그리드 아이콘을 누릅니다(또는 Cmd+Option+G / Ctrl+Shift+G). 처음에는 행과 열을 고릅니다.
3. 빈 셀의 `+`를 눌러 어느 Space나 Machine의 터미널이든 고릅니다.
4. 같은 키나 아이콘으로 탭 화면에 돌아가고, 다시 누르면 Grid가 그대로 돌아옵니다.

## Terminal Grid

1. 상단 행의 그리드 아이콘(통합한 경우 herdr-git `git-tabs` 행)으로 Grid를 엽니다. 처음에는 마우스로 1–10행과 1–10열을 고르고 클릭해 적용합니다. 그다음부터는 아이콘, Cmd+Option+G / Ctrl+Shift+G, `terminal-grid.toggle`이 저장된 Grid(행·열, 셀, 크기, 제거한 셀)를 바로 복원하고, Grid에서는 탭 화면으로 돌아가 Grid에서 선택돼 있던 Shell(그 Space, 탭, Pane)을 표시합니다. 행·열은 Grid 툴바의 크기 버튼(`2×3 ▾` 또는 `4셀 ▾`)에서 바꿉니다.
2. 빈 셀의 추가 버튼에서 Space, 탭, 터미널 이름으로 검색합니다. 좁은 셀에서는 말줄임 버튼에서 셀 메뉴를 엽니다.
3. 셀 경계를 드래그해 행 높이와 같은 행 안의 열 너비를 바꿉니다. 균등 분할 버튼으로 되돌립니다.
4. 글자 크기는 터미널 영역과 분할 비율을 따릅니다. `−`와 `+`로 7–32px 사이에서 바꾸고 `↺`로 자동 크기로 돌아갑니다.
5. 터미널 아이콘으로 탭 목록을 다시 표시합니다. Grid에서는 Pane 사이 이동(`pane.go`)에 쓰는 모든 키가 셀 사이를 이동합니다. Herdr macOS 키맵은 Cmd+Option+방향키, Windows 키맵은 Alt+방향키와 Alt+H/J/K/L입니다.
6. 셀을 클릭하면 그 Shell의 Space가 Spaces 사이드바에 선택된 것으로 표시되고 그 탭이 선택됩니다. 키보드는 셀에 남습니다.
7. Grid 모드에서 사이드바의 Space, Agent, 탭을 선택할 때 그 대상을 보여 주는 셀이 있으면 Grid를 유지하고 그 셀로 키보드를 옮깁니다. 선택한 터미널의 셀, 없으면 선택한 탭의 셀, 없으면 선택한 Space의 셀 순입니다. 어느 셀도 보여 주지 않는 대상만 Grid를 종료하고 선택한 대상을 표시합니다. Grid 셀 구성은 다음을 위해 유지됩니다. Herdr는 이런 클릭을 Mod에 알려 주지 않으므로, Grid는 선택된 Space나 탭의 변화, 또는 키보드가 Grid 셀에서 표시 중인 Agent의 Pane으로 옮겨 가는 것을 신호로 씁니다. 사이드바 접기·크기 조절, 메뉴, 상태 변경, 터미널이 끝난 셀로는 종료되지 않습니다.

Grid를 줄이면 보이지 않게 된 슬롯을 기억했다가 다시 키우면 되돌립니다. 행·열, 크기 비율, 직접 정한 글자 크기는 배치별로 저장됩니다. 모드를 바꿔도 Shell의 위치나 PID는 바뀌지 않습니다.

### 셀 이동과 초기화

셀 헤더의 제목을 드래그해 다른 셀(헤더, 터미널 영역, 빈 셀 어디든)에 놓습니다. 할당된 셀에 놓으면 둘을 바꾸고, 빈 셀에 놓으면 그 터미널을 옮깁니다. 드래그는 헤더에서만 시작하므로 터미널의 텍스트 선택, 스크롤, 마우스 입력은 평소대로 동작합니다. Grid 밖에 놓거나 Escape를 누르면 취소됩니다. Herdr는 Mod가 터미널 블록 위에 그리는 것을 허용하지 않으므로 할당된 셀의 강조는 헤더에 표시됩니다.

셀 헤더에는 프로젝트(Space 이름)가 가장 먼저 큰 글자로 표시되고, 셀이 충분히 넓으면 Machine, 탭, 터미널이 함께 표시됩니다. 점은 Herdr가 알려주는 Agent 상태(작업 중, 입력 필요, 완료, 대기)를 나타내며 일반 Shell에는 표시하지 않습니다. 입력이 필요한 Agent의 셀은 테두리와 문구로 강조되고, 연결이 끊긴 Machine의 셀은 연결 끊김을 표시합니다. 헤더를 우클릭(좁은 셀은 ⋯)하면 셀 전용 이름과 색상을 지정하거나 초기화할 수 있으며, 이 설정은 터미널을 옮기면 함께 이동하고 배치를 해제하면 사라집니다. Herdr는 Agent의 오류 상태를 제공하지 않으므로 Grid도 표시하지 않습니다.

할당된 셀의 `×`는 터미널 할당을 해제합니다(**셀 초기화**. 좁은 셀의 메뉴와 터미널 선택의 해제도 같음). 한 번 더 누르면 빈 셀을 제거하며, 마지막 빈 셀은 항상 남습니다. 같은 행의 남은 셀이 그 자리를 채웁니다. 툴바의 셀 추가 버튼으로 제거한 셀을 하나씩 되돌리거나, 크기 버튼으로 전체 사각형을 다시 고릅니다.

Grid 툴바의 지우개 버튼(셀 도구 옆, Grid 모드에서만 표시)은 **모든 셀 초기화**입니다. 확인하면 숨겨진 슬롯을 포함해 모든 셀의 터미널 할당을 해제합니다. 행·열, 제거한 셀, 크기, 글자 크기, Grid 모드는 유지되고 터미널과 Agent는 계속 실행되며, 취소하면 아무것도 바뀌지 않습니다. 할당된 셀이 없으면 비활성화됩니다. 비운 Grid도 저장된 Grid이므로 Grid 버튼으로 빈 상태 그대로 바로 돌아옵니다.

터미널 선택 창은 검색과 함께 배치 여부(**전체**, **미배치**, **배치됨**, 각각 현재 검색 기준 개수 표시, 숨겨진 셀의 터미널도 배치됨)로 거를 수 있고, Machine → Space → 터미널 구조를 유지하며, 각 터미널의 프로그램과 탭을 보여주고 작업 제목이 있으면 두 번째 줄에 표시합니다. 하단에는 지금 표시된 목록의 요약이 나옵니다. 셀 헤더는 좁아져도 이름, 상태, ⋯(모든 동작, 이름과 색상)를 유지합니다. 300px 미만이면 이동과 교체가 ⋯로 들어가고, 155px 미만이면 확대와 배치 해제도 들어갑니다. 상태는 하나의 요소로, 공간이 있으면 점과 문구를 함께 표시합니다.

Grid 툴바는 Grid에 배치된 Agent(숨겨진 셀 포함, 일반 Shell 제외)를 Herdr 상태별로 요약하며, 해당 Agent가 있는 상태만 보이고 **입력 필요**는 문구로 표시합니다. 누르면 그 셀로 키보드를 옮기고, 여러 개이면 목록에서 고릅니다. 숨겨진 셀은 목록에 보이지만 키보드를 받지 않습니다. 상태가 바뀌었다고 저절로 이동하지 않습니다.

**그리드 프로필**(툴바)은 Grid의 배치를 이름을 붙여 저장합니다. 프로필은 터미널 실행 환경이 아니라 저장된 화면 구성입니다: 행·열, 셀별 터미널, 셀 이름과 색상, 제거한 셀, 크기, 글자 크기(확대 상태는 제외). 메뉴에서 저장, 적용, 갱신, 이름 변경, 삭제를 합니다. 변경된 Grid는 프로필 이름 뒤에 `*`가 붙고 저절로 저장되지 않습니다. 저장하지 않은 변경이 있을 때 전환하면 저장 후 전환, 저장하지 않고 전환, 취소 중에서 고릅니다. 프로필은 Grid에 보이는 구성만 바꾸며 터미널을 시작·이동·종료하지 않고, 프로필의 터미널이 없어졌으면 그 셀은 비워 둡니다(프로필에는 남음). 프로필을 삭제해도 화면의 Grid는 그대로입니다. 프로필은 Herdr shared state(`terminal-grid.profiles`)에 저장되며, 프로필이 없어도 Grid는 전과 같이 동작합니다.

배치, 제거한 셀, 분할 크기, 직접 정한 글자 크기는 이 컴퓨터의 Herdr 공유 상태에 저장됩니다. 배치된 Shell은 현재 Space, 탭, Pane, Machine과 대조해 확인합니다.

## Grid Toolkit 레이아웃

`install all`(또는 `install toolkit-layout`)은 `layouts/grid-toolkit.json`을 만들며 **Grid Toolkit**으로 표시됩니다. Herdr 기본 Mod(검색과 사이드바 접기가 있는 브랜드 행, Spaces, Agents, Settings와 Add machine, Herdr 탭 바, Pane 헤더, Files와 Changes, Herdr 상태)만으로 만든 Toolkit 자체 디자인이며 macOS와 Windows에서 같습니다. Herdr `main`의 복사본이 아니며 herdr-git이 필요하지 않습니다.

- **상단 행:** Herdr 탭 바와 그 옆의 Toolkit 버튼입니다. Changes, herdr-git 브랜치 선택기, Git(herdr-git 설치 시), 그다음 터미널·Grid 모드 버튼 순서입니다. macOS에서는 탭 오른쪽, Windows(와 Linux)에서는 왼쪽에 있습니다. Herdr 탭 바가 최소화·최대화·닫기를 자기 오른쪽 끝에 그리기 때문입니다. Files와 Changes는 Herdr 설정을 따릅니다. Grid 모드에서는 Grid 툴바가 탭 바 자리를 대신하며 Files/Changes와, 시스템이 그리지 않는 경우 창 버튼을 함께 표시하고 탭 바처럼 창을 드래그할 수 있습니다.
- **하단 행:** Herdr 자체 상태(Machine, 브랜치, Agent). 다른 Mod가 블록을 추가할 수 있습니다([선택적 연동](#선택적-연동) 참고).
- **좁은 창:** 창 버튼보다 Toolkit이 먼저 자리를 내줍니다. Git 이름이 먼저 빠지고(아이콘은 남고 이름은 툴팁에), 그다음 herdr-git 브랜치 선택기가 좁아졌다가 빠지고, Git 버튼, 모드 버튼 순으로 빠지며, 창이 넓어지면 돌아옵니다. Herdr는 최소 창 너비를 두지 않으며 사이드바를 접으면 공간이 돌아옵니다.
- **레이아웃은 사용자의 것입니다.** 업데이트는 레이아웃을 그대로 둡니다(크기, 패널, Grid, 사용자나 다른 Mod가 추가한 블록). 화면에 표시 중일 때는 다시 만들기와 제거를 거부하고, 직접 바꾼 구조는 `--force` 없이는 유지됩니다.
- **herdr-git의 `git-tools`:** `install git-tools`는 herdr-git 자체 레이아웃에도 Grid를 통합합니다(Machine Login도 함께). 이 명령 없이는 Toolkit이 `git-tools`를 건드리지 않습니다.

## Machine Login

`hc machine add`로 추가한 Machine이 로그인이 필요하면 Herdr는 `needs a login: run hc machine login <name>`을 표시합니다. Machine Login은 그런 Machine마다 사이드바 Spaces 위(Grid Toolkit 레이아웃, 통합한 경우 `git-tools`)에 행을 추가하고, 그 명령을 대신 실행하는 **로그인** 버튼을 둡니다.

- 표시 중인 Space가 다른 Machine에 있어도 이 컴퓨터의 Space에 새 탭으로 실행하고 그 터미널에 포커스를 줍니다. 비밀번호나 코드는 그 안의 `hc`에 직접 입력하며, Toolkit은 이를 읽거나 저장하거나 전달하지 않고 Herdr 자체 로그인 방식을 그대로 사용합니다.
- Machine 이름은 `hc machine ls`에서 가져와 인수로만 전달하며 셸 명령 안에 넣지 않습니다.
- 성공하면 터미널이 스스로 닫힙니다. 실패하거나 Ctrl+C를 누르면 메시지와 `hc` 종료 코드가 Enter를 누를 때까지 남습니다. 실행 중에는 행에 `로그인 중…`이 표시되고 버튼이 **열기**로 바뀌어 같은 터미널을 표시하므로, 한 Machine에 로그인 터미널이 둘 생기지 않습니다.
- 로그인이 필요한 Machine만 행이 생기며, 없으면 블록이 공간을 차지하지 않습니다. 15초마다(로그인 중에는 3초마다) 상태를 확인하고, `hc`가 응답하지 않으면 추측하지 않고 `상태 확인 불가`를 표시합니다.
- Grid 모드에서는 먼저 탭 화면으로 돌아간 뒤 터미널을 엽니다. Grid는 저장된 채로 남습니다.
- Windows에서는 `hc machine login <name>`을 PowerShell에서 직접 실행하며, 끝나면 메시지가 PowerShell 프롬프트 위에 남고 탭은 닫을 때까지 열려 있습니다.

`uninstall machine-login`은 사이드바 블록과 Mod 파일만 제거합니다.

## 단축키

| 동작 | macOS | Windows, Linux |
|---|---|---|
| 다음 레이아웃(Herdr의 `layout.switch`, 레이아웃을 차례로 전환) | Cmd+Shift+L | Ctrl+Shift+L |
| Grid 켜기·끄기(Grid Toolkit 레이아웃) | Cmd+Option+G | Ctrl+Shift+G |
| 셀 사이 이동(Grid) | 사용 중인 `pane.go` 키(기본 Cmd+Option+방향키) | 사용 중인 `pane.go` 키(기본 Alt+방향키, Alt+H/J/K/L. Linux에서 Alt+위·아래는 Herdr의 Agent 키) |
| 안전한 닫기(Grid) | 사용 중인 탭·Pane 닫기 키 | 사용 중인 탭·Pane 닫기 키 |

Toolkit은 이 키를 자기 레이아웃의 키 섹션에만 추가하며, 이미 쓰는 키는 덮어쓰지 않습니다. 그대로 둔 키는 알려 주며, 그 경우 Grid 버튼으로 같은 동작을 할 수 있습니다.

## 호환 Mod

Herdr Grid Toolkit은 자체 구성 요소인 Terminal Grid Mod, Machine Login, Grid Toolkit 레이아웃만 설치합니다. 아래 Mod는 설치·업데이트·라이선스가 따로인 별도 프로젝트입니다. Toolkit은 이들을 요구하거나 내려받거나 설치·업데이트·제거하지 않고 그 소스나 설정을 바꾸지 않으며, 사용자가 설치한 Mod를 감지해 함께 동작할 뿐입니다. 각 프로젝트의 README에 따라 설치하세요. 하나도 없어도 Toolkit의 모든 기능이 동작합니다.

### herdr-git

- **저장소:** [ukkiee/herdr-git](https://github.com/ukkiee/herdr-git)
- **Toolkit의 호환 기능:** 설치되어 있고 그 Mod가 로드되면 `install`과 `update`가 그 뷰를 Grid Toolkit 레이아웃에 배치합니다. 사이드 패널의 Changes(커밋) 패널과 Files, 작업 영역 아래의 Log 패널(처음에는 닫힘), Changes와 Git 버튼 사이의 브랜치 선택기, 패널을 여는 Changes·Git 버튼입니다. 이 뷰는 herdr-git의 판단에 따라 포커스된 터미널이나 Grid 셀을 따릅니다. Git 기능 자체(커밋, 푸시, 풀, 체크아웃, 브랜치, 워크트리, 태그, 팝업 메뉴, 데이터)는 herdr-git의 것입니다. 원할 때만 `install git-tools`로 herdr-git 자체 `git-tools` 레이아웃에도 Grid를 통합합니다.
- **지원 플랫폼과 제약:** 지원 플랫폼은 그 프로젝트가 정합니다. Windows(Git for Windows 필요)에서는 이 컴퓨터 폴더의 저장소를 읽지 못하며, 연결된 Machine의 폴더는 동작합니다. herdr-git의 제약입니다.
- **적용 방법:** 그 README에 따라 설치한 뒤 Toolkit의 `./install.sh update all`(`.\install.ps1 update all`)을 한 번 실행합니다. herdr-git을 제거하면 그 뷰가 스스로 숨고 다음 `update`가 레이아웃에서 꺼내며, 다시 설치하면 이후 `update`가 되돌립니다.

### herdr-usage-bar

- **저장소:** [berkeatac/herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar)
- **Toolkit의 호환 기능:** 자동으로 하는 일은 없습니다. Toolkit은 AI 사용량을 직접 측정하지 않으며, 이 Mod의 블록은 사용자가 Grid Toolkit 레이아웃에 직접 배치합니다. Toolkit의 `update`와 `uninstall`은 그 파일과 블록을 건드리지 않으며, `--rebuild`는 블록을 유지하지 않습니다.
- **지원 플랫폼과 제약:** 지원하는 제공자와 플랫폼은 그 프로젝트가 정하며 Windows는 지원하지 않습니다. Claude 값은 macOS Keychain 접근이 필요하며 그 Mod의 팝업에서 직접 승인합니다.
- **적용 방법:** 그 프로젝트의 `install.py`는 표시 중인 레이아웃을 `<레이아웃>-usage`로 복제해 전환하는데, 복제본에는 Toolkit 단축키(`layout:grid-toolkit` 키 섹션)가 적용되지 않습니다. 대신 그 README의 수동 절차로 Mod 폴더를 배치하고, `layouts/grid-toolkit.json`의 하단 행 `status-row`에서 `status` 왼쪽에 블록 하나를 추가합니다: `{ "id": "usage-bar", "type": "block", "content": { "mod": "usage-bar" }, "size": { "weight": 1.35 }, "min": 300 }`.

### herdr-chat

- **저장소:** [naruse/herdr-chat](https://github.com/naruse/herdr-chat)
- **Toolkit의 호환 기능:** Agent가 있는 Grid 셀을 터미널 대신 그 프로젝트의 채팅 화면으로 볼 수 있습니다. 헤더의 채팅 버튼(좁은 셀에서는 ⋯ 메뉴)으로 전환하고, 터미널 버튼으로 되돌립니다. 같은 Agent를 다르게 보여 줄 뿐이라 프로세스와 세션이 유지되고, 아무것도 시작·복사·종료하지 않습니다. 선택은 셀에 저장됩니다. 터미널과 함께 이동하고, Grid 프로필에 저장되며, 셀 할당을 해제하면 사라집니다. 채팅 기능 자체(대화, 전송, 응답, 도구 실행, 질문, 읽는 세션 기록, 지원 Agent와 운영체제)는 herdr-chat의 것입니다.
- **셀이 대신 터미널을 보여 주는 경우:** herdr-chat이 설치되어 있지 않을 때(공개 manifest로 확인: New chat 대화상자를 가진 focusable `chat` 뷰와 `chat-file`), 터미널이 Agent가 아니거나 종료되었을 때, herdr-chat Pane이 어디든 열려 있을 때(셀 안의 화면에는 자기 Pane이 없어 Close chat이 다른 탭의 포커스된 herdr-chat Pane을 닫음), 같은 Machine의 같은 폴더에서 같은 종류의 Agent가 하나 더 실행 중일 때입니다. 마지막 조건은 Codex에서 본 경우를 피할 뿐, herdr-chat의 세션 연결을 바로잡지는 않습니다. 저장된 선택은 유지됩니다. 이유가 사라지면 채팅 버튼으로 다시 채팅을 볼 수 있습니다. herdr-chat의 화면은 열릴 때 키보드를 가져가므로 저절로 돌아오지는 않습니다.
- **검증:** macOS(Apple Silicon), Herdr 0.1.20, herdr-chat `05ef3ed`의 Claude Code 2.1.332. 프로세스와 세션을 유지한 양방향 전환, 전송과 응답, 입력이 분리된 채팅 셀 두 개, 채팅·터미널 셀 혼합, 셀 교환, 확대와 복원, Grid 축소, 프로필을 확인했습니다. 검증하지 않음: 다른 Agent, 원격 Machine, Windows와 Linux. 최신 지원 Agent와 운영체제는 그 프로젝트를 참고하세요.
- **알려진 제약(herdr-chat):**
  - Codex: herdr-chat은 Codex 프로세스가 열어 둔 기록 파일로 세션을 찾습니다. macOS의 Codex 0.174에서는 이 방법이 실패해 그 폴더의 최신 세션, 즉 다른 Codex의 대화를 보여 주었고 메시지는 올바른 터미널로 갔습니다. 그래서 한 폴더에 같은 종류의 Agent가 둘이면 터미널을 보여 줍니다. 같은 폴더에서 Herdr 밖에서 시작한 Codex는 Toolkit이 알 수 없습니다.
  - 각 Agent의 세션 파일을 읽으므로 Agent 업데이트에 따라 표시 내용이 달라질 수 있고, 동작 여부는 herdr-chat 버전에 따라 다릅니다.
  - 입력창에는 약 400px이 필요합니다. 더 좁으면 전송 버튼이 잘립니다(Enter로는 전송됨). 셀을 확대하세요.
  - 채팅 화면이 열릴 때마다 그 화면을 위한 짧은 보조 프로세스가 한 번 실행됩니다(세션을 저장하지 않는 `claude -p` 또는 `codex app-server`). 예를 들어 셀을 전환하거나 옮길 때입니다. Side chat은 모델에 질문하므로 사용량에 포함됩니다.
  - 채팅 화면은 열릴 때 키보드를 입력창으로 가져갑니다. 키보드를 가진 셀을 채팅으로 바꾸면, 숨겨진 터미널로 입력이 가지 않도록 그 셀의 헤더가 키보드를 받아 둡니다. 입력하려면 입력창을 클릭하세요. 채팅으로 보이는 Agent를 선택하면(사이드바, Terminal 버튼의 Peek에서 Go to) 터미널 셀처럼 Grid가 유지되고 그 셀의 헤더가 키보드를 받아 둡니다. 입력하려면 입력창을 클릭하세요. 채팅 셀의 할당을 해제한 뒤에는 셀을 클릭해야 다시 입력할 수 있습니다.
- **적용 방법:** 그 README에 따라 설치합니다(Grid가 쓰는 것은 그 Mod들입니다). Toolkit은 1분 안에 알아차리며 `update all`은 필요하지 않습니다.

## 업데이트

최신 안정 Release로 업데이트합니다([Release 페이지](https://github.com/koboolean/herdr-grid-toolkit/releases/latest)에서 Tag 확인).

```sh
cd herdr-grid-toolkit        # 또는 Clone한 폴더(이름과 무관)
git status                   # 직접 바꾼 내용이 있으면 먼저 commit 또는 stash하세요. 버리지 마세요
git fetch --tags
git checkout v0.7.0          # 최신 Release의 Tag
./install.sh update all      # Windows: .\install.ps1 update all
```

**개발 버전:** `main` 브랜치를 따라가는 경우 `git checkout main`과 `git pull --ff-only` 뒤 `update all`을 실행합니다. `main`에는 아직 릴리스되지 않은 변경이 있을 수 있습니다.

`update all`은 **설치된 기능만** 업데이트하고 새 기능을 추가하지 않으며, 반복 실행해도 바뀌는 것이 없습니다. 사용 중인 Grid Toolkit 레이아웃을 유지하고 없는 Toolkit 구성 요소만 추가하며 Toolkit 자체 컨트롤의 순서만 맞춥니다. Herdr는 재시작 없이 Mod를 다시 불러옵니다.

`install toolkit-layout --rebuild`는 업데이트가 아닙니다. 레이아웃을 Toolkit 디자인으로 새로 씁니다. 이전 파일은 먼저 백업되고, 화면에 표시 중일 때는 거부되며, 다른 Mod가 추가한 블록(예: 외부 Usage Bar)은 새 파일에 없으므로 다시 배치해야 합니다.

**백업**은 Herdr 설정 폴더의 `herdr-grid-toolkit/backups/`에 보관됩니다. `restore BACKUP_NAME`은 그 백업의 `keys.json`, `settings.json`, 아직 남아 있는 사용자 레이아웃을 되돌립니다. 이름 없이 실행하면 가장 오래된 백업, 즉 Toolkit이 처음 무언가를 바꾸기 전 상태를 씁니다. 현재 상태를 먼저 백업하며, Mod 파일·`shared.json`·Claude Code 설정은 복원하지 않고, 나중에 만든 레이아웃을 제거하거나 기능을 제거하지 않습니다.

## 제거

```sh
./install.sh uninstall all          # Windows: .\install.ps1 uninstall all
```

Toolkit이 설치한 것(Mod, Grid Toolkit 레이아웃과 그 단축키)을 제거합니다. herdr-git, 다른 Mod의 파일과 그 자체 설정은 제거하지 않습니다. 변경하기 전에 두 가지를 확인하며, 하나라도 해당하면 아무것도 제거하지 않습니다.

- **표시 중인 레이아웃.** Grid Toolkit 레이아웃이 표시 중이면 제거할 수 없습니다. 먼저 다른 레이아웃을 표시하세요(`herdr-app do layout.switch '{"name":"main"}'`. Windows PowerShell 5.1에서는 안쪽 따옴표를 `\"`로 쓰세요, [문제 해결](#문제-해결) 참고. 또는 Cmd+Shift+L / Ctrl+Shift+L로 다음 레이아웃). `--force`로도 바뀌지 않습니다.
- **레이아웃 변경.** Toolkit이 만든 뒤 구조가 바뀌었다면(직접 추가·이동·제거한 블록, 외부 Usage Bar처럼 다른 Mod의 안내에 따라 추가한 블록 포함) 실행을 멈추고 그 파일을 알려 주므로, 수정한 내용이 예기치 않게 사라지지 않습니다. 크기, 접기, 패널 표시 여부, Grid 셀은 변경으로 보지 않습니다.

그래도 바뀐 레이아웃을 제거하려면 먼저 추가한 내용을 확인한 뒤 `./install.sh uninstall all --force`(`.\install.ps1 uninstall all --force`)를 실행합니다. 레이아웃 파일과 함께 그 안에 배치한 것(직접 추가한 블록, 다른 Mod의 블록)도 제거되며, 다른 Mod 자체는 설치된 채로 남습니다. `--force`는 바뀐 레이아웃의 제거만 허용하며(`herdr-app` 없이 설치기를 실행할 때도 쓰임), 표시 중인 레이아웃을 제거하거나 Toolkit이 설치하지 않은 파일을 제거하지는 않습니다. 외부 Usage Bar를 쓴다고 해서 반드시 `--force`가 필요한 것은 아니며, 먼저 그 블록을 레이아웃에서 빼도 됩니다.

제거 전에 설정 폴더의 `herdr-grid-toolkit/backups/`에 백업을 만들며, 백업은 제거 후에도 남습니다. `restore`는 `keys.json`, `settings.json`, 아직 남아 있는 레이아웃만 되돌리므로 제거한 레이아웃은 되돌리지 않습니다. 그 파일은 해당 백업의 `layouts/` 폴더에 있으니 `layouts/`로 복사해 되돌릴 수 있습니다.

## Herdr Koboolean Toolkit에서 이전하기

이 프로젝트는 처음에 **Herdr Koboolean Toolkit**(`koboolean/herdr-koboolean-toolkit`)으로 공개되었습니다. 저장소 이름이 바뀌었고 이전 URL은 자동으로 연결되지만, Clone의 원격 주소를 새 주소로 바꾸세요.

```sh
git remote set-url origin https://github.com/koboolean/herdr-grid-toolkit.git
git pull --ff-only
./install.sh update all             # Windows: .\install.ps1 update all
```

Clone 폴더 이름은 그대로 두어도 됩니다. 이름 변경 때 버전은 0.1.0 그대로였으므로 설치기는 버전 번호가 아니라 실제 설치 상태로 이전할 내용을 판단합니다. 다음 `install` 또는 `update`는:

- **설치기 폴더를 옮깁니다.** `herdr-koboolean-toolkit/`을 `herdr-grid-toolkit/`으로 통째로 옮기며, 매니페스트와 모든 백업은 그대로이고 매니페스트 안의 경로만 갱신합니다. 두 폴더가 모두 있으면 아무것도 합치지 않고 멈추므로, 사용할 폴더만 남긴 뒤 다시 실행하세요.
- **레이아웃을 복사합니다.** `koboolean-toolkit`을 있는 그대로 `grid-toolkit`(제목 Grid Toolkit)으로 복사합니다. Grid, 크기, herdr-git 뷰, 사용자나 다른 Mod가 추가한 블록, 키 섹션(`layout:koboolean-toolkit` → `layout:grid-toolkit`)이 그대로입니다. Grid, 터미널, Agent, Machine 연결, 단축키, 설정은 바뀌지 않습니다.
- **레이아웃을 자동으로 전환하지 않습니다.** `herdr-app do layout.switch '{"name":"grid-toolkit"}'`(macOS, Git Bash) 또는 `herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'`(Windows PowerShell 5.1)로 Grid Toolkit을 표시하거나, Cmd+Shift+L / Ctrl+Shift+L(다음 레이아웃)을 그 레이아웃이 나올 때까지 누르세요(`status`가 알려 줍니다). 전환한 뒤의 `update all`이 `koboolean-toolkit`과 그 섹션의 Toolkit 단축키를 정리합니다. 복사 후 그 레이아웃을 바꿨다면 정리하지 않고 알려 줍니다.
- **언어 설정을 옮깁니다.** Grid가 처음 시작될 때 `grid-toolkit.language`로 옮기며, 그 전까지는 `koboolean-toolkit.language`를 읽습니다. 이전 키는 지우지 않습니다.

Herdr는 레이아웃별 클릭 상태(패널 크기, 열림·닫힘)를 자체 폴더에 보관하며, 이를 복사하는 유일한 공식 방법(`layout.clone`)은 레이아웃을 전환합니다. 그래서 새 레이아웃을 처음 표시할 때는 레이아웃 파일의 크기와 패널 상태에서 시작합니다.

**이전 `v0.1.0` Tag로 설치한 경우**(detached checkout): 그 Tag는 이름을 바꾸며 제거되었고, 새 `v0.1.0`은 다른 Commit을 가리킵니다. 먼저 `git status`로 직접 바꾼 내용이 있는지 확인하세요. `git rev-parse v0.1.0`이 `da8629294b43bb7b949c40a063af4ef9c5fbebe6`이면 이전 Tag이므로 그것만 지우고(`git tag -d v0.1.0`), 직접 `main`으로 전환한 뒤(`git switch main`) 위처럼 업데이트하세요.

**0.1.0보다 오래된 설치**(Toolkit 자체 Usage Bar 포함): 다음 `install`이나 `update`가 한 번 정리합니다. 먼저 Toolkit이 설정했던 Claude Code statusLine을 되돌리고(사용자가 직접 설정한 statusLine은 유지), Toolkit이 추가한 Usage Bar 블록과 파일(Toolkit이 대체했던 이전 Usage Mod 파일은 복원), 수집기가 만든 캐시를 제거합니다. 모든 변경 전에 백업하고 실패하면 되돌립니다. Claude Code 설정을 읽거나 쓸 수 없거나 직접 작성한 명령이 이전 수집기를 계속 호출하면 그 파일을 남기고 다음 업데이트에서 마저 정리합니다. 소유자가 불확실한 캐시(`mods/usage-bar`에 다른 Mod가 있는 경우)는 유지합니다. `install usage-bar`, `install claude-statusline`, `--dock`은 이제 지원이 제거되었다는 안내만 출력합니다.

## 알려진 제약

- **표시 중인 Space 재선택**은 아무것도 바꾸지 않습니다. Herdr가 이벤트를 알려 주지 않기 때문입니다. Grid에서는 그 Space가 선택된 셀의 Space입니다. Grid 셀에 한 번도 키보드가 간 적 없을 때 표시 중인 Agent를 다시 선택해도 Grid를 종료하지 않습니다. Grid 버튼이나 단축키를 사용하세요.
- **Windows와 herdr-git:** herdr-git은 이 컴퓨터 폴더의 저장소를 읽지 못합니다(`env`가 필요하지만 Windows PATH에 없음). 연결된 Machine의 폴더는 동작합니다. herdr-git의 제약이며 Toolkit은 우회하지 않습니다.
- **Windows와 외부 Usage Bar:** 그 프로젝트가 Windows를 지원하지 않습니다.
- **herdr-git 브랜치 선택기:** Herdr가 Files와 Changes를 한 블록으로 그리므로 그 사이에 둘 수 없고, 아이콘 전용 모드가 없으며, 최근 herdr-git에서는 아래 구분선을 그리지 않습니다. 0.1.0의 정렬 수정 이전에 만든 레이아웃은 herdr-git을 `bac5e44` 이후로 업데이트하면 약 4px 아래에 놓일 수 있습니다. `git-vcs-widget` 블록에 `"padding": [4, 0], "background": "chrome"`을 추가하거나, 다시 만든 뒤 다른 Mod의 블록을 다시 배치하세요.
- **설치기:** 백업을 만든 실행의 다음 실행은 매니페스트의 백업 목록을 한 번 갱신합니다. 그 밖에는 바뀌지 않습니다.
- **이전:** 이전 레이아웃의 패널 크기와 열림 상태는 `grid-toolkit`으로 옮겨지지 않습니다(위 참고).
- **검증하지 않음:** macOS(Intel), 실제 Linux 데스크톱(Linux AMD64와 ARM64는 Docker에서만 검증).

## 문제 해결

- Grid 버튼이 보이지 않으면 `./install.sh status`로 설치 상태와 현재 레이아웃을, `herdr-app status`의 `errors`를 확인하세요.
- 설치가 실패하면 아무것도 바뀌지 않습니다. 쓴 파일은 되돌리거나 제거하며, 실패 전에 만든 백업은 남습니다.
- `herdr-app check`는 번역이 포함된 저장소의 Mod 폴더(`grid-toolkit/mods/terminal-grid`, `.../machine-login`)에서도 동작합니다. 변경 후에는 설치된 사본(`<HERDR_HOME>/mods/...`)을 확인하세요.
- Windows PowerShell 5.1에서 `herdr-app do layout.switch`가 `args are not JSON`을 출력하면 안쪽 큰따옴표가 빠진 것입니다. `\"`로 쓰세요(`'{\"name\":\"grid-toolkit\"}'`). Git Bash에서는 백슬래시 없이 씁니다.
- Herdr Koboolean Toolkit에서 옮길 때 다른 프로그램(그 폴더를 연 편집기, 터미널, 파일 창 등)이 `herdr-koboolean-toolkit/`의 파일을 열고 있으면 업데이트가 멈추며 아무것도 바뀌지 않습니다. 설치기가 사용자 언어로 알려 주며, 괄호 안에 시스템 원래 코드와 문구를 함께 표시합니다: 읽을 수 없는 매니페스트(`EBUSY`), 또는 파일 사용 중이거나 권한이 부족해 옮길 수 없는 폴더(Windows에서 `EBUSY` 또는 `EPERM`). 그 프로그램을 종료하거나 폴더 권한을 확인한 뒤 `update all`을 다시 실행하세요.
- 언어: Grid 툴바의 설정 버튼(지우개 오른쪽, 빈 Grid에서도 열리지만 Grid 모드에서만 표시되며 일반 모드에서는 Toolkit 설정을 열 수 없음)에서 `English | 한국어`를 고릅니다. Terminal Grid와 Machine Login이 Herdr 재시작 없이 함께 바뀝니다.

## 기여

| 경로 | 내용 |
|---|---|
| `grid-toolkit/` | Herdr 홈 구조의 Gallery 폴더: `layouts/grid-toolkit.json`, `mods/`, `RECIPE.md`, `preview.png`. 설치기도 여기서 Mod를 복사 |
| `grid-toolkit/mods/terminal-grid/` | Terminal Grid Mod: `core.js`(순수 Grid 상태와 레이아웃 트리), `integration.js`(레이아웃 통합), `main.js`(UI) |
| `grid-toolkit/mods/machine-login/` | Machine Login Mod: `login.js`(Machine 행, 로그인 argv, 사이드바 블록), `main.js`(UI) |
| `shared/i18n/` | Mod와 설치기가 함께 쓰는 번역. 각 Mod `i18n/`의 원본 |
| `scripts/gallery.mjs` | `npm run gallery`: Gallery 폴더의 레이아웃과 각 Mod의 `i18n/`을 원본에서 생성(다르면 테스트 실패) |
| `install.mjs` | `install.sh`와 `install.ps1`이 실행하는 설치기 |
| `test/toolkit.test.js` | 테스트(`npm test`, 하나만: `node --test --test-name-pattern="<name>"`) |

외부 의존성과 빌드 단계는 없습니다. 변경 후 `npm test`를 실행하고 `./install.sh update terminal-grid machine-login`으로 다시 설치하면(Herdr가 재시작 없이 다시 불러옴) 설치된 사본을 `herdr-app check`로 확인합니다. 코딩 에이전트용 지침은 [CLAUDE.md](CLAUDE.md)에 있고, [AGENTS.md](AGENTS.md)가 다른 에이전트를 안내합니다.

**번역 추가:** 번역은 `shared/i18n/locales/`에 있으며 `en.js`가 기준입니다. 모든 키와 자리표시자(`{name}`. 영어 복수형은 `{ one, other }`)를 갖춘 `<code>.js`를 추가하고, `shared/i18n/index.js`의 `CATALOGS`와 `LANGUAGES`에 등록한 뒤 `npm run gallery`와 `npm test`를 실행하고, 실제 Herdr 창에서 툴바와 팝업이 잘리지 않는지 확인합니다.

## 라이선스

[MIT License](LICENSE) © koboolean.

## 감사의 말

- [Herdr](https://github.com/herdrdev/herdr-app): 이 프로젝트가 확장하는 앱. Herdr 0.1.18 tabs Mod를 Grid 툴바의 Files·Changes 버튼 참고로 삼았습니다(Apache License 2.0).
- ukkiee의 [herdr-git](https://github.com/ukkiee/herdr-git)(MIT). 설치되어 있으면 Toolkit이 그 뷰를 배치합니다.
- 자세한 내용과 라이선스 전문: [THIRD_PARTY.md](THIRD_PARTY.md), [licenses/](licenses/).
