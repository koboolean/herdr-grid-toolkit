[English](INSTALL.md) | [한국어](INSTALL.ko.md)

# Herdr Grid Toolkit 설치 가이드

이 가이드는 Herdr Grid Toolkit을 직접 설치하는 사용자와, 사용자를 대신해 설치하는 AI Coding Agent(Claude Code, Codex 등)를 위한 문서입니다. 내용은 [README](README.ko.md)를 따르며, 둘이 다르면 README가 기준입니다.

## 1. 설치 개요

1. 최신 Release로 Herdr Grid Toolkit을 설치합니다.
2. **Grid Toolkit** 레이아웃을 표시합니다.
3. 선택: Git 연동([herdr-git](https://github.com/ukkiee/herdr-git))을 추가합니다.
4. 선택: 지원되는 플랫폼에서 Usage Bar([herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar))를 추가합니다.

두 연동은 각자의 설치 방법, 업데이트, 라이선스를 가진 별도 프로젝트입니다. Toolkit은 이들 없이도 동작하며, 이들을 설치·업데이트·변경하지 않습니다.

## 2. 요구 사항

- **Herdr 0.1.18 이상**(0.1.20에서 확인). 설치 전에 Herdr를 한 번 실행해 `layouts/main.json`을 만들어 두세요.
- 설치기를 실행하는 컴퓨터에 **Node.js 18 이상**. Windows에서는 예를 들어 `winget install OpenJS.NodeJS.LTS`.
- Toolkit을 받기 위한 **Git**(Windows에서는 Git for Windows).
- `herdr-app --version`, `hc --version`, `herdr-app status`가 응답해야 합니다.

| 플랫폼 | 상태 |
|---|---|
| Apple Silicon macOS | 실제 장비에서 검증 |
| Windows 11(Windows PowerShell 5.1, Git Bash) | 실제 장비에서 검증 |
| Linux AMD64(Ubuntu 24.04, X11; `install.sh`) | Docker에서 검증([docker/README.md](docker/README.md)) |
| Intel macOS, Linux ARM64, 실제 Linux 데스크톱, PowerShell 7, cmd.exe | 검증하지 않음 |

검증 목록에 없는 플랫폼도 동작할 수 있지만 보장하지 않습니다. [검증 이력](docs/VERIFICATION.ko.md)을 참고하세요.

아래의 Herdr 설정 폴더(`<HERDR_HOME>`)는 기본적으로 `~/.config/herdr-app`이며, Windows에서는 설치기가 `%APPDATA%\herdr-app`도 확인합니다. `HERDR_APP_HOME` 또는 `--home DIR`로 다른 폴더를 지정할 수 있습니다.

## 3. Herdr Grid Toolkit 설치

`main` 브랜치(개발 중인 코드)가 아니라 최신 **Release**를 설치합니다. 최신 Release는 <https://github.com/koboolean/herdr-grid-toolkit/releases/latest>에 있으며, 아래 명령은 `v0.4.0`를 사용합니다. 최신 Release의 Tag로 바꿔 사용하세요.

### 이미 설치되어 있다면

`<HERDR_HOME>/herdr-grid-toolkit/manifest.json`이 있으면 Toolkit이 설치된 상태입니다. 다시 설치하거나 제거하지 말고, 설치에 사용한 클론을 업데이트하세요.

```sh
cd herdr-grid-toolkit                 # 클론한 폴더
git status                            # 직접 바꾼 내용이 있으면 먼저 commit 또는 stash하세요. 버리지 마세요
git fetch --tags
git checkout v0.4.0                   # 최신 Release의 Tag
./install.sh update all               # Windows PowerShell: .\install.ps1 update all
```

개발 버전(`main`)을 의도적으로 따라가는 경우에는 Tag 대신 `git checkout main`과 `git pull --ff-only`를 사용합니다. 그 외에는 `main`을 기본으로 사용하지 않습니다.

이전 이름(Herdr Koboolean Toolkit, 설정 폴더의 `herdr-koboolean-toolkit/`)으로 설치한 환경도 같은 `update all`이 옮깁니다. README의 [이전 안내](README.ko.md#herdr-koboolean-toolkit에서-이전하기)를 참고하세요.

### 새로 설치하기

macOS:

```sh
git clone --branch v0.4.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all
```

Windows PowerShell:

```powershell
git clone --branch v0.4.0 https://github.com/koboolean/herdr-grid-toolkit.git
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

## 4. 선택: Git 연동

[herdr-git](https://github.com/ukkiee/herdr-git)은 별도로 관리되는 외부 Mod이며 필수가 아닙니다. 설치되어 있으면 Grid Toolkit 레이아웃에 다음이 표시됩니다.

- 상단 행의 **브랜치 선택기**
- 사이드 패널의 **Changes 패널**(변경 파일, 커밋)
- 작업 영역 아래의 **Git Log** 패널

이 뷰는 표시 중인 Space나 Grid 셀을 따릅니다. Git 기능 자체는 herdr-git의 것입니다.

**버전.** Herdr Grid Toolkit은 안정 Release로 설치합니다. herdr-git은 독립적으로 관리되며 현재 Release가 없습니다. 그 README는 `main` 브랜치에서 설치하므로, 설치 시점에 따라 받는 Commit이 달라질 수 있습니다. 두 프로젝트의 버전 관리와 릴리스 정책은 서로 독립적이며, herdr-git을 임의의 Commit으로 고정하지 않습니다.

추가하려면:

1. `<HERDR_HOME>/mods/git-tools/mod.json`이 있으면 herdr-git이 이미 설치된 것입니다. 다시 설치하지 말고 3단계로 갑니다.
2. herdr-git 저장소의 **자체 README**에 따라 설치합니다. **Windows PowerShell 5.1**에서는 `&&`를 쓸 수 없으므로 `cd herdr-git && node install.mjs` 같은 줄은 명령을 나눠 실행합니다.

   ```powershell
   cd herdr-git
   node install.mjs
   ```

   macOS 터미널과 Git Bash에서는 그 README의 명령을 그대로 사용할 수 있습니다. 다른 Shell을 설치하거나 시스템 설정을 바꿀 필요는 없습니다.
3. Toolkit 폴더에서 `./install.sh update all`(Windows PowerShell: `.\install.ps1 update all`)을 실행합니다. 레이아웃을 다시 만들지 않고 herdr-git의 뷰를 Grid Toolkit 레이아웃에 배치합니다.
4. herdr-git 설치 과정에서 다른 레이아웃이 표시됐다면 Grid Toolkit을 다시 표시합니다(3절).

Windows에서 herdr-git은 이 컴퓨터의 폴더에 있는 저장소를 읽지 못합니다(`env`가 필요한데 Windows PATH에 없음). 연결된 Machine의 폴더는 동작합니다. herdr-git의 제약입니다.

**Git 연동은 `git-tools` 레이아웃과 다릅니다.** Grid Toolkit에서 herdr-git을 쓰는 데 `git-tools` 레이아웃은 필요 없습니다. herdr-git을 설치한 뒤 Toolkit의 `update all`을 실행하면 됩니다. 따라서 `./install.sh status`(`--lang ko`)가 다음처럼 표시돼도 연동은 정상입니다.

```text
git-tools      설치되지 않음 (…)
herdr-git      grid-toolkit 레이아웃에 패널 있음
```

Grid Toolkit 연동 여부는 `herdr-git` 줄로 확인합니다. `install git-tools`(herdr-git 자체 레이아웃 `git-tools`에 Grid 통합)는 별도의 선택이며, 사용자가 원할 때만 진행합니다.

## 5. 선택: Usage Bar

[herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar)는 별도로 관리되는 외부 Mod로, Herdr 하단에 AI 사용량(예: Claude Code, Codex)과 초기화까지 남은 시간을 표시합니다. 지원 공급자와 플랫폼은 그 프로젝트가 정하므로 그 README를 확인하세요. Windows는 지원하지 않습니다.

Grid Toolkit 레이아웃에 추가하려면:

1. `<HERDR_HOME>/mods/usage-bar/`가 있으면 이미 설치된 것입니다. 다시 설치하지 말고, 그 블록이 이미 `layouts/grid-toolkit.json`에 있으면 할 일이 없습니다.
2. **그 README의 수동 설치 절차**에 따라 Mod 폴더를 배치합니다. 그 `install.py`는 사용하지 마세요. 표시 중인 레이아웃을 `<레이아웃>-usage`로 복제해 전환하며, 복제본에는 Toolkit 단축키가 적용되지 않습니다.
3. `<HERDR_HOME>/layouts/grid-toolkit.json`의 하단 행 `status-row`에서 Herdr `status` 블록 왼쪽에 블록 하나를 추가합니다.

   ```json
   { "id": "usage-bar", "type": "block", "content": { "mod": "usage-bar" }, "size": { "weight": 1.35 }, "min": 300 }
   ```

   하단 행은 `[ Usage Bar | Herdr Status ]`가 됩니다. `status`는 그대로 둡니다.

Claude 값을 표시하려면 macOS Keychain 접근이 필요하며, 그 Mod의 팝업에서 사용자가 직접 허용합니다. Toolkit의 `update`와 `uninstall`은 그 파일과 블록을 건드리지 않습니다. `install toolkit-layout --rebuild`는 그 블록을 유지하지 않으며, 블록을 추가한 레이아웃은 제거할 때 변경된 레이아웃으로 취급됩니다(README의 [제거](README.ko.md#제거) 참고).

## 6. 설치 완료

- `./install.sh status`(`.\install.ps1 status`)는 설치된 기능과 표시 중인 레이아웃을 보여 줍니다.
- `herdr-app status`는 표시 중인 레이아웃과 오류를 보여 줍니다.
- 나중에 업데이트하려면 3절 "이미 설치되어 있다면"을, 제거하려면 README의 [제거](README.ko.md#제거)를 참고하세요.

## 7. AI Agent 지침

사용자를 대신해 Herdr Grid Toolkit을 설치합니다. 사용자의 언어로 안내하고, 설치에 필요한 일만 합니다.

### 진행 순서

1. OS와 요구 사항(2절)을 확인합니다. 빠진 것이 있으면 무엇인지 알리고 멈춥니다. 사용자의 동의 없이 Herdr나 Node.js를 설치하지 않습니다.
2. 설치 상태를 확인합니다: Toolkit(`<HERDR_HOME>/herdr-grid-toolkit/manifest.json`), herdr-git(`<HERDR_HOME>/mods/git-tools/mod.json`), Usage Bar(`<HERDR_HOME>/mods/usage-bar/`).
3. 최신 Release로 Toolkit을 설치하거나 업데이트합니다(3절).
4. Grid Toolkit 레이아웃: 설치기는 레이아웃을 전환하지 않습니다. 사용자가 Grid Toolkit 사용이나 표시를 요청했거나 요청에 전환이 이미 포함되어 있으면, 사용자의 Shell에 맞는 공식 전환 명령(3절)을 실행하고 다시 묻지 않습니다. 설치만 요청했다면 명령을 안내하거나 표시할지 확인합니다.
5. 선택적 연동을 **한 번에** 질문하되 현재 플랫폼이 지원하는 항목만 넣고, 답을 기다립니다.
   - macOS: Git Integration, Usage Bar.
   - Windows: Git Integration만(Usage Bar는 Windows를 지원하지 않으므로 묻지 않음). Windows에서 herdr-git이 이 컴퓨터의 폴더에 있는 저장소를 읽지 못한다는 점(4절)을 함께 알립니다.
   - 이미 설치된 항목은 빼고 그 사실을 알립니다(이미 설치된 herdr-git은 다시 설치하지 않고 `update all`로 연동).

   > Herdr Grid Toolkit은 다음 선택적 연동 기능을 지원합니다.
   >
   > - Git Integration: 브랜치, 변경 파일 및 Git 기록 확인
   > - Usage Bar: Claude Code 및 Codex 사용량 표시
   >
   > 어떤 연동 기능을 함께 설치하시겠습니까?
6. 선택한 항목을 차례로 설치하고 연동합니다: Git Integration(4절), 그다음 Usage Bar(5절). 선택하지 않은 것은 설치하지 않습니다.
7. 결과를 간결하게 보고합니다(아래).

### 원칙

- 사용자가 선택하지 않은 외부 Mod는 설치하지 않고, 이미 답한 항목(또는 요청에 이미 포함된 레이아웃 전환)은 다시 묻지 않습니다.
- 설치된 것은 다시 설치하지 않습니다. Toolkit은 `update all`을 사용합니다. 클론에 사용자가 직접 바꾼 내용이 있으면(`git status`) 어떻게 할지 묻고, 덮어쓰거나 버리지 않습니다.
- 외부 Mod는 각자의 설치 안내를 따릅니다. Toolkit, herdr-git, Usage Bar 어느 프로젝트의 소스도 수정하지 않습니다.
- 사용자의 터미널, Agent, Machine 연결, 설정을 유지합니다. 아무것도 종료·초기화·제거하지 않으며 Herdr를 재시작하지 않습니다.
- 설치기의 보호를 지킵니다. 사용자가 요청하지 않는 한 `--force`, `--rebuild`, `uninstall`을 사용하지 않습니다. 설치기가 직접 백업하므로 별도의 백업 절차를 추가하지 않습니다.
- 어떤 서비스에도 로그인하거나 인증 설정을 바꾸지 않으며, 인증 정보·토큰·API Key를 읽거나 수집하거나 출력하지 않습니다. macOS가 Keychain 접근을 요청하면 사용자가 직접 허용합니다.
- 단계가 실패하면 오류를 보여 주고 멈춥니다. 우회하지 않습니다.
- 설치 성공 여부만 확인합니다(`status`, `herdr-app status`). 기능 테스트나 회귀 테스트는 하지 않습니다.

### 최종 보고

실제로 일어난 일만 보고합니다. 예:

```text
Herdr Grid Toolkit 설치가 완료되었습니다.

- Herdr Grid Toolkit: 설치됨 (v0.4.0)
- Git Integration: 설치됨 / 건너뜀 / 이미 설치됨
- Usage Bar: 설치됨 / 건너뜀 / 이미 설치됨 / 지원하지 않음

현재 레이아웃: Grid Toolkit
```

"현재 레이아웃"은 `herdr-app status`에 표시된 대로 씁니다. 설치되지 않은 것을 설치됨으로 보고하지 않습니다.
