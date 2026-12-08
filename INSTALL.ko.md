[English](INSTALL.md) | [한국어](INSTALL.ko.md)

# Herdr Grid Toolkit 설치 가이드

이 가이드는 Herdr Grid Toolkit을 직접 설치하는 사용자와, 사용자를 대신해 설치하는 AI Coding Agent(Claude Code, Codex 등)를 위한 문서입니다. [README](README.ko.md)는 개요를, 이 가이드는 설치기의 세부 내용을, [docs/USAGE.ko.md](docs/USAGE.ko.md)는 사용 방법을 다룹니다.

## 1. 설치 개요

1. 최신 Release로 Herdr Grid Toolkit을 설치합니다.
2. **Grid Toolkit** 레이아웃을 표시합니다.

이 가이드는 Toolkit 자체(Grid Toolkit 레이아웃, Terminal Grid Mod, Machine Login)만 설치합니다. herdr-git처럼 Toolkit과 함께 동작하는 다른 Mod는 원하면 각 프로젝트의 안내에 따라 사용자가 직접 설치하는 별도 프로젝트입니다. Toolkit은 이들 없이도 동작하며 이들을 설치·업데이트·제거하지 않습니다. README의 [호환 Mod](README.ko.md#호환-mod)를 참고하세요.

## 2. 요구 사항

- **Herdr 0.1.18 이상**(0.1.20에서 확인). 설치 전에 Herdr를 한 번 실행해 `layouts/main.json`을 만들어 두세요.
- 설치기를 실행하는 컴퓨터에 **Node.js 18 이상**. Windows에서는 예를 들어 `winget install OpenJS.NodeJS.LTS`.
- Toolkit을 받기 위한 **Git**(Windows에서는 Git for Windows).
- `herdr-app --version`, `hc --version`, `herdr-app status`가 응답해야 합니다.

| 플랫폼 | 상태 |
|---|---|
| Apple Silicon macOS | 실제 장비에서 검증 |
| Windows 11(Windows PowerShell 5.1, Git Bash) | 실제 장비에서 검증 |
| Linux AMD64, ARM64(Ubuntu 24.04, X11; `install.sh`) | Docker에서 검증([docker/README.md](docker/README.md)) |
| Intel macOS, 실제 Linux 데스크톱, PowerShell 7, cmd.exe | 검증하지 않음 |

검증 목록에 없는 플랫폼도 동작할 수 있지만 보장하지 않습니다. [검증 이력](docs/VERIFICATION.ko.md)을 참고하세요. 이 표는 이 가이드의 설치기 기준이며, Herdr Gallery에서 추가하는 방식은 Windows 11과 Docker의 Linux ARM64에서 확인했고 macOS는 일부만 확인했습니다(README [호환성](README.ko.md#호환성)).

아래의 Herdr 설정 폴더(`<HERDR_HOME>`)는 기본적으로 `~/.config/herdr-app`이며, Windows에서는 설치기가 `%APPDATA%\herdr-app`도 확인합니다. `HERDR_APP_HOME` 또는 `--home DIR`로 다른 폴더를 지정할 수 있습니다.

## 3. Herdr Grid Toolkit 설치

`main` 브랜치(개발 중인 코드)가 아니라 최신 **Release**를 설치합니다. 최신 Release는 <https://github.com/koboolean/herdr-grid-toolkit/releases/latest>에 있으며, 아래 명령은 `v0.7.1`를 사용합니다. 최신 Release의 Tag로 바꿔 사용하세요.

### 이미 설치되어 있다면

`<HERDR_HOME>/herdr-grid-toolkit/manifest.json`이 있으면 Toolkit이 설치된 상태입니다. 다시 설치하거나 제거하지 말고, 설치에 사용한 클론을 업데이트하세요.

```sh
cd herdr-grid-toolkit                 # 클론한 폴더
git status                            # 직접 바꾼 내용이 있으면 먼저 commit 또는 stash하세요. 버리지 마세요
git fetch --tags
git checkout v0.7.1                   # 최신 Release의 Tag
./install.sh update all               # Windows PowerShell: .\install.ps1 update all
```

개발 버전(`main`)을 의도적으로 따라가는 경우에는 Tag 대신 `git checkout main`과 `git pull --ff-only`를 사용합니다. 그 외에는 `main`을 기본으로 사용하지 않습니다.

Herdr Gallery에서 추가한 경우(`<HERDR_HOME>/layouts/grid-toolkit.json`과 `mods/terminal-grid/`는 있지만 `herdr-grid-toolkit/manifest.json`이 없음)에는 다시 추가하지 말고 아래 *새로 설치하기*를 따르세요. `install all`은 레이아웃과 Mod가 Gallery에서 추가된 그대로이면 넘겨받고, 레이아웃을 직접 바꿨다면 아무것도 바꾸지 않고 멈춥니다(아래 [Herdr Gallery에서 추가하기](#herdr-gallery에서-추가하기)).

이전 이름(Herdr Koboolean Toolkit, 설정 폴더의 `herdr-koboolean-toolkit/`)으로 설치한 환경도 같은 `update all`이 옮깁니다. 아래 [Herdr Koboolean Toolkit에서 이전하기](#herdr-koboolean-toolkit에서-이전하기)를 참고하세요.

### 새로 설치하기

macOS:

```sh
git clone --branch v0.7.1 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all
```

Windows PowerShell:

```powershell
git clone --branch v0.7.1 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
.\install.ps1 install all
```

`install all`은 Grid Toolkit 레이아웃, Terminal Grid Mod, Machine Login을 설치합니다. 변경할 파일을 먼저 백업해 그 경로를 출력하고, 두 Mod를 `herdr-app check`로 확인합니다. 설치기 메시지를 한국어로 보려면 `--lang ko`를 붙이세요. `git clone`은 클론을 고정된 Release에 둡니다("detached HEAD"). 정상입니다.

### Grid Toolkit 레이아웃 표시

설치기는 레이아웃을 전환하지 않습니다. 다음 명령으로 Grid Toolkit을 표시합니다.

| Shell | 명령 |
|---|---|
| macOS 터미널, Git Bash | `herdr-app do layout.switch '{"name":"grid-toolkit"}'` |
| Windows PowerShell 5.1 | `herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'` |

또는 Cmd+Shift+L(macOS) / Ctrl+Shift+L(Windows, Linux)을 Grid Toolkit이 나올 때까지 누릅니다. 누를 때마다 다음 레이아웃으로 넘어갑니다. 그다음 상단의 그리드 아이콘(Cmd+Option+G / Ctrl+Shift+G)으로 Grid를 엽니다. [시작하기](docs/USAGE.ko.md#시작하기)를 참고하세요.

## 4. 설치 완료

- `./install.sh status`(`.\install.ps1 status`)는 설치된 기능과 표시 중인 레이아웃을 보여 줍니다.
- `herdr-app status`는 표시 중인 레이아웃과 오류를 보여 줍니다.
- 나중에 업데이트하려면 3절 "이미 설치되어 있다면"을, 제거하려면 아래 [제거](#제거)를 참고하세요.
- `status`에는 Toolkit과 함께 동작하는 Mod(`git-tools`, `herdr-git`)의 줄도 있습니다. 그 Mod의 통합 여부만 나타내며, `not installed`는 정상이고 Toolkit 설치와 무관합니다. 나중에 설치한 Mod는 `update all`을 다시 실행하면 통합됩니다(README [호환 Mod](README.ko.md#호환-mod)).

## 5. AI Agent 지침

사용자를 대신해 Herdr Grid Toolkit을 설치합니다. 사용자의 언어로 안내하고, 설치에 필요한 일만 합니다.

### 진행 순서

1. OS와 요구 사항(2절)을 확인합니다. 빠진 것이 있으면 무엇인지 알리고 멈춥니다. 사용자의 동의 없이 Herdr나 Node.js를 설치하지 않습니다.
2. Toolkit 설치 여부를 확인합니다(`<HERDR_HOME>/herdr-grid-toolkit/manifest.json`. 이 파일 없이 `layouts/grid-toolkit.json`과 `mods/terminal-grid/`가 있으면 Herdr Gallery에서 추가한 것입니다: 3절).
3. 최신 Release로 Toolkit을 설치하거나 업데이트합니다(3절).
4. Grid Toolkit 레이아웃: 설치기는 레이아웃을 전환하지 않습니다. 사용자가 Grid Toolkit 사용이나 표시를 요청했거나 요청에 전환이 이미 포함되어 있으면, 사용자의 Shell에 맞는 공식 전환 명령(3절)을 실행하고 다시 묻지 않습니다. 설치만 요청했다면 명령을 안내하거나 표시할지 확인합니다.
5. 결과를 간결하게 보고합니다(아래).

### 원칙

- Toolkit만 설치합니다. 다른 Mod(herdr-git, Usage Bar 등)의 설치 여부를 묻지 않고, 내려받기·클론·설치·업데이트·제거·로그인·설정을 하지 않습니다. 이미 설치된 Mod는 그대로 두며, 지원하는 Mod는 Toolkit의 `install`/`update`가 스스로 통합합니다.
- 요청에 이미 포함된 레이아웃 전환은 다시 묻지 않습니다.
- 설치된 것은 다시 설치하지 않습니다. Toolkit은 `update all`을 사용합니다. 클론에 사용자가 직접 바꾼 내용이 있으면(`git status`) 어떻게 할지 묻고, 덮어쓰거나 버리지 않습니다.
- Toolkit이든 다른 Mod든 어느 프로젝트의 소스도 수정하지 않습니다.
- 사용자의 터미널, Agent, Machine 연결, 설정을 유지합니다. 아무것도 종료·초기화·제거하지 않으며 Herdr를 재시작하지 않습니다.
- 설치기의 보호를 지킵니다. 사용자가 요청하지 않는 한 `--force`, `--rebuild`, `uninstall`을 사용하지 않습니다. 설치기가 직접 백업하므로 별도의 백업 절차를 추가하지 않습니다.
- 어떤 서비스에도 로그인하거나 인증 설정을 바꾸지 않으며, 인증 정보·토큰·API Key를 읽거나 수집하거나 출력하지 않습니다. macOS가 Keychain 접근을 요청하면 사용자가 직접 허용합니다.
- 단계가 실패하면 오류를 보여 주고 멈춥니다. 우회하지 않습니다.
- 설치 성공 여부만 확인합니다(`status`, `herdr-app status`). 기능 테스트나 회귀 테스트는 하지 않습니다.

### 최종 보고

실제로 일어난 일만 보고합니다. 예:

```text
Herdr Grid Toolkit 설치가 완료되었습니다.

- Herdr Grid Toolkit: 설치됨 (v0.7.1)

현재 레이아웃: Grid Toolkit
```

"현재 레이아웃"은 `herdr-app status`에 표시된 대로 씁니다. 설치되지 않은 것을 설치됨으로 보고하지 않습니다.

## 6. 참고: 그 밖의 설치기 작업

설치에 필요한 내용은 위에 있으며, 이 절은 이후 작업과 특수한 경우를 다룹니다.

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

#### Herdr Gallery에서 추가하기

저장소의 `grid-toolkit/` 폴더는 [Herdr Gallery](https://herdr.dev/gallery/)의 **Layouts** 형식입니다. Grid Toolkit 레이아웃, 번역이 포함된 Terminal Grid와 Machine Login Mod, `RECIPE.md`, 미리보기 이미지가 들어 있습니다. Gallery에 표시되면 그 추가 문구로 에이전트가 이 레이아웃과 두 Mod 폴더를 Herdr 설정 폴더에 복사합니다. Herdr가 Gallery의 레이아웃을 추가하는 방식 그대로입니다. 설치 방식에 따른 차이는 다음과 같습니다.

| | Gallery에서 추가 | 설치기로 설치 |
|---|---|---|
| Grid Toolkit 레이아웃, Terminal Grid, Machine Login | 예 | 예 |
| Grid 키(전환, 셀 간 이동, 안전한 닫기) | 레이아웃에서 Grid가 처음 시작할 때 사용자 키 설정에 맞춰 추가 | 설치기가 사용자 키 설정에 맞춰 추가 |
| 탭 바 옆 Toolkit 버튼 | 모든 시스템에서 왼쪽 | macOS는 오른쪽, Windows·Linux는 왼쪽 |
| herdr-git git-tools 레이아웃의 Grid, herdr-git 패널 | 아니요 | 예(`install git-tools`, herdr-git이 설치되어 있으면 패널) |
| 백업, 업데이트, 상태, 제거, 복원 | 아니요. 제거하려면 파일을 지웁니다 | 예 |

이미 설치기로 설치했다면 Gallery에서 다시 추가하지 말고 `update all`로 업데이트하세요([업데이트](#업데이트) 참고). Herdr Gallery 절차는 덮어쓰지 않으므로 이름이 이미 있으면 이름을 바꾼 사본을 추가하는데, Toolkit은 이를 지원하지 않습니다(Mod가 자기 이름으로 블록과 명령을 찾음). 항목이 먼저 설치 여부를 확인하게 하는 방법은 Herdr에 없으며, Recipe가 에이전트에게 멈추도록 안내합니다. Gallery로 추가한 것을 업데이트하거나 설치기가 관리하게 하려면 클론에서 `install all`을 실행하세요. 레이아웃과 Mod가 Gallery에서 추가된 그대로이면 설치기가 넘겨받습니다(직접 바꾼 레이아웃은 사용자의 것으로 두고 설치기는 멈춥니다. [업데이트](#업데이트) 참고).

### 업데이트

최신 안정 Release로 업데이트합니다([Release 페이지](https://github.com/koboolean/herdr-grid-toolkit/releases/latest)에서 Tag 확인).

```sh
cd herdr-grid-toolkit        # 또는 Clone한 폴더(이름과 무관)
git status                   # 직접 바꾼 내용이 있으면 먼저 commit 또는 stash하세요. 버리지 마세요
git fetch --tags
git checkout v0.7.1          # 최신 Release의 Tag
./install.sh update all      # Windows: .\install.ps1 update all
```

**개발 버전:** `main` 브랜치를 따라가는 경우 `git checkout main`과 `git pull --ff-only` 뒤 `update all`을 실행합니다. `main`에는 아직 릴리스되지 않은 변경이 있을 수 있습니다.

`update all`은 **설치된 기능만** 업데이트하고 새 기능을 추가하지 않으며, 반복 실행해도 바뀌는 것이 없습니다. 사용 중인 Grid Toolkit 레이아웃을 유지하고 없는 Toolkit 구성 요소만 추가하며 Toolkit 자체 컨트롤의 순서만 맞춥니다. Herdr는 재시작 없이 Mod를 다시 불러옵니다.

`install toolkit-layout --rebuild`는 업데이트가 아닙니다. 레이아웃을 Toolkit 디자인으로 새로 씁니다. 이전 파일은 먼저 백업되고, 화면에 표시 중일 때는 거부되며, 다른 Mod가 추가한 블록(예: 외부 Usage Bar)은 새 파일에 없으므로 다시 배치해야 합니다.

**백업**은 Herdr 설정 폴더의 `herdr-grid-toolkit/backups/`에 보관됩니다. `restore BACKUP_NAME`은 그 백업의 `keys.json`, `settings.json`, 아직 남아 있는 사용자 레이아웃을 되돌립니다. 이름 없이 실행하면 가장 오래된 백업, 즉 Toolkit이 처음 무언가를 바꾸기 전 상태를 씁니다. 현재 상태를 먼저 백업하며, Mod 파일·`shared.json`·Claude Code 설정은 복원하지 않고, 나중에 만든 레이아웃을 제거하거나 기능을 제거하지 않습니다.

### 제거

```sh
./install.sh uninstall all          # Windows: .\install.ps1 uninstall all
```

Toolkit이 설치한 것(Mod, Grid Toolkit 레이아웃과 그 단축키)을 제거합니다. herdr-git, 다른 Mod의 파일과 그 자체 설정은 제거하지 않습니다. 변경하기 전에 두 가지를 확인하며, 하나라도 해당하면 아무것도 제거하지 않습니다.

- **표시 중인 레이아웃.** Grid Toolkit 레이아웃이 표시 중이면 제거할 수 없습니다. 먼저 다른 레이아웃을 표시하세요(`herdr-app do layout.switch '{"name":"main"}'`. Windows PowerShell 5.1에서는 안쪽 따옴표를 `\"`로 쓰세요, [문제 해결](docs/USAGE.ko.md#문제-해결) 참고. 또는 Cmd+Shift+L / Ctrl+Shift+L로 다음 레이아웃). `--force`로도 바뀌지 않습니다.
- **레이아웃 변경.** Toolkit이 만든 뒤 구조가 바뀌었다면(직접 추가·이동·제거한 블록, 외부 Usage Bar처럼 다른 Mod의 안내에 따라 추가한 블록 포함) 실행을 멈추고 그 파일을 알려 주므로, 수정한 내용이 예기치 않게 사라지지 않습니다. 크기, 접기, 패널 표시 여부, Grid 셀은 변경으로 보지 않습니다.

그래도 바뀐 레이아웃을 제거하려면 먼저 추가한 내용을 확인한 뒤 `./install.sh uninstall all --force`(`.\install.ps1 uninstall all --force`)를 실행합니다. 레이아웃 파일과 함께 그 안에 배치한 것(직접 추가한 블록, 다른 Mod의 블록)도 제거되며, 다른 Mod 자체는 설치된 채로 남습니다. `--force`는 바뀐 레이아웃의 제거만 허용하며(`herdr-app` 없이 설치기를 실행할 때도 쓰임), 표시 중인 레이아웃을 제거하거나 Toolkit이 설치하지 않은 파일을 제거하지는 않습니다. 외부 Usage Bar를 쓴다고 해서 반드시 `--force`가 필요한 것은 아니며, 먼저 그 블록을 레이아웃에서 빼도 됩니다.

제거 전에 설정 폴더의 `herdr-grid-toolkit/backups/`에 백업을 만들며, 백업은 제거 후에도 남습니다. `restore`는 `keys.json`, `settings.json`, 아직 남아 있는 레이아웃만 되돌리므로 제거한 레이아웃은 되돌리지 않습니다. 그 파일은 해당 백업의 `layouts/` 폴더에 있으니 `layouts/`로 복사해 되돌릴 수 있습니다.

### Herdr Koboolean Toolkit에서 이전하기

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
