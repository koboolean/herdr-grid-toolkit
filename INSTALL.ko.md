[English](INSTALL.md) | [한국어](INSTALL.ko.md)

# Herdr Grid Toolkit 설치 가이드

이 가이드는 Herdr Grid Toolkit을 직접 설치하는 사용자와, 사용자를 대신해 설치하는 AI Coding Agent(Claude Code, Codex 등)를 위한 문서입니다. 내용은 [README](README.ko.md)를 따르며, 둘이 다르면 README가 기준입니다.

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

검증 목록에 없는 플랫폼도 동작할 수 있지만 보장하지 않습니다. [검증 이력](docs/VERIFICATION.ko.md)을 참고하세요. 이 표는 이 가이드의 설치기 기준이며, Herdr Gallery에서 추가하는 방식은 Windows 11과 Docker의 Linux ARM64에서 확인했고 macOS는 일부만 확인했습니다(README [플랫폼 지원](README.ko.md#플랫폼-지원)).

아래의 Herdr 설정 폴더(`<HERDR_HOME>`)는 기본적으로 `~/.config/herdr-app`이며, Windows에서는 설치기가 `%APPDATA%\herdr-app`도 확인합니다. `HERDR_APP_HOME` 또는 `--home DIR`로 다른 폴더를 지정할 수 있습니다.

## 3. Herdr Grid Toolkit 설치

`main` 브랜치(개발 중인 코드)가 아니라 최신 **Release**를 설치합니다. 최신 Release는 <https://github.com/koboolean/herdr-grid-toolkit/releases/latest>에 있으며, 아래 명령은 `v0.7.0`를 사용합니다. 최신 Release의 Tag로 바꿔 사용하세요.

### 이미 설치되어 있다면

`<HERDR_HOME>/herdr-grid-toolkit/manifest.json`이 있으면 Toolkit이 설치된 상태입니다. 다시 설치하거나 제거하지 말고, 설치에 사용한 클론을 업데이트하세요.

```sh
cd herdr-grid-toolkit                 # 클론한 폴더
git status                            # 직접 바꾼 내용이 있으면 먼저 commit 또는 stash하세요. 버리지 마세요
git fetch --tags
git checkout v0.7.0                   # 최신 Release의 Tag
./install.sh update all               # Windows PowerShell: .\install.ps1 update all
```

개발 버전(`main`)을 의도적으로 따라가는 경우에는 Tag 대신 `git checkout main`과 `git pull --ff-only`를 사용합니다. 그 외에는 `main`을 기본으로 사용하지 않습니다.

Herdr Gallery에서 추가한 경우(`<HERDR_HOME>/layouts/grid-toolkit.json`과 `mods/terminal-grid/`는 있지만 `herdr-grid-toolkit/manifest.json`이 없음)에는 다시 추가하지 말고 아래 *새로 설치하기*를 따르세요. `install all`은 레이아웃과 Mod가 Gallery에서 추가된 그대로이면 넘겨받고, 레이아웃을 직접 바꿨다면 아무것도 바꾸지 않고 멈춥니다(README의 [Herdr Gallery에서 추가하기](README.ko.md#herdr-gallery에서-추가하기)).

이전 이름(Herdr Koboolean Toolkit, 설정 폴더의 `herdr-koboolean-toolkit/`)으로 설치한 환경도 같은 `update all`이 옮깁니다. README의 [이전 안내](README.ko.md#herdr-koboolean-toolkit에서-이전하기)를 참고하세요.

### 새로 설치하기

macOS:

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

`install all`은 Grid Toolkit 레이아웃, Terminal Grid Mod, Machine Login을 설치합니다. 변경할 파일을 먼저 백업해 그 경로를 출력하고, 두 Mod를 `herdr-app check`로 확인합니다. 설치기 메시지를 한국어로 보려면 `--lang ko`를 붙이세요. `git clone`은 클론을 고정된 Release에 둡니다("detached HEAD"). 정상입니다.

### Grid Toolkit 레이아웃 표시

설치기는 레이아웃을 전환하지 않습니다. 다음 명령으로 Grid Toolkit을 표시합니다.

| Shell | 명령 |
|---|---|
| macOS 터미널, Git Bash | `herdr-app do layout.switch '{"name":"grid-toolkit"}'` |
| Windows PowerShell 5.1 | `herdr-app do layout.switch '{\"name\":\"grid-toolkit\"}'` |

또는 Cmd+Shift+L(macOS) / Ctrl+Shift+L(Windows, Linux)을 Grid Toolkit이 나올 때까지 누릅니다. 누를 때마다 다음 레이아웃으로 넘어갑니다. 그다음 상단의 그리드 아이콘(Cmd+Option+G / Ctrl+Shift+G)으로 Grid를 엽니다. [시작하기](README.ko.md#시작하기)를 참고하세요.

## 4. 설치 완료

- `./install.sh status`(`.\install.ps1 status`)는 설치된 기능과 표시 중인 레이아웃을 보여 줍니다.
- `herdr-app status`는 표시 중인 레이아웃과 오류를 보여 줍니다.
- 나중에 업데이트하려면 3절 "이미 설치되어 있다면"을, 제거하려면 README의 [제거](README.ko.md#제거)를 참고하세요.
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

- Herdr Grid Toolkit: 설치됨 (v0.7.0)

현재 레이아웃: Grid Toolkit
```

"현재 레이아웃"은 `herdr-app status`에 표시된 대로 씁니다. 설치되지 않은 것을 설치됨으로 보고하지 않습니다.
