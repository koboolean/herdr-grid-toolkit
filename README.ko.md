[English](README.md) | [한국어](README.ko.md)

# Herdr Grid Toolkit

**One grid. Multiple spaces. Multiple machines.**

[Herdr](https://github.com/herdrdev/herdr-app)를 위한 Space·Machine 간 터미널 Grid입니다. 여러 Space와 연결된 Machine의 기존 터미널을 하나의 사용자 정의 Grid에 배치하고, 실행 중인 세션을 중단하지 않고 직접 작업할 수 있습니다. Herdr의 일부가 아닌 독립 프로젝트이며, Herdr의 공개 Mod·레이아웃 API로 만들었습니다.

![Herdr Grid Toolkit: 여섯 Space의 2×3 Grid, 채팅 화면, Agent 상태, 셀 이름과 색](docs/images/grid-toolkit.png)

*여섯 Space를 담은 2×3 Grid: 채팅으로 표시한 Agent(herdr-chat), 상태가 보이는 Agent 터미널 둘, Shell 셋, 셀마다 이름과 색, 그리고 Herdr 사이드바. 예시 프로젝트이며 사이드바의 다른 Space는 촬영을 위해 이름을 바꿨습니다.*

## 기능

- **Terminal Grid:** 모든 Space와 연결된 Machine의 터미널을 1×1부터 10×10까지 나란히 표시하고, 그 안에서 바로 입력합니다.
- **재시작 없음:** 셀은 Herdr가 이미 실행 중인 터미널을 표시할 뿐이므로 Agent와 Shell의 프로세스와 상태가 유지됩니다.
- **자유로운 배치:** 셀을 드래그해 교환·이동하고, 행·열 크기를 조절하고, 셀을 제거하거나 하나만 확대합니다.
- **한 번에 복귀:** 구성한 Grid는 저장되며, 버튼이나 단축키 하나로 Grid와 탭 화면을 오갑니다.
- **Grid Profiles:** 배치 전체를 이름으로 저장하고 전환합니다.
- **Agent 상태:** 셀마다 Herdr가 알려 주는 Agent 상태를 표시하고, 툴바가 입력이 필요한 Agent를 모아 보여 줍니다.
- **셀 이름과 색:** 셀에 자체 이름과 색 표시를 붙입니다.
- **Machine Login:** 로그인이 필요한 연결된 Machine마다 사이드바에 버튼을 표시합니다.
- **선택적 채팅 화면:** [herdr-chat](https://github.com/naruse/herdr-chat)을 설치하면 Agent 셀을 터미널 대신 채팅 화면으로 볼 수 있습니다.
- **안전한 설치기:** 변경 전마다 백업하고 직접 수정한 파일과 레이아웃을 덮어쓰지 않습니다. 영어와 한국어를 지원합니다.

## 설치

Herdr 0.1.18 이상(0.1.20에서 확인)이 필요하며, 설치기를 쓰려면 Node.js 18 이상이 필요합니다. 자세한 내용은 [설치 가이드](INSTALL.ko.md)를 참고하세요.

### AI Agent로 설치하기 (권장)

코딩 Agent(Claude Code, Codex 등)에 다음 프롬프트를 입력하세요.

```text
https://github.com/koboolean/herdr-grid-toolkit/blob/main/INSTALL.ko.md 문서를 읽고 안내에 따라 Herdr Grid Toolkit을 설치해 줘.
```

Agent가 요구 사항을 확인하고 최신 안정 Release를 설치한 뒤 Grid Toolkit 레이아웃을 표시하는 방법을 안내합니다. Toolkit만 설치하며 다른 Mod는 설치하지 않습니다.

### 직접 설치하기

최신 안정 Release는 `v0.7.0`입니다.

```sh
git clone --branch v0.7.0 https://github.com/koboolean/herdr-grid-toolkit.git
cd herdr-grid-toolkit
./install.sh install all            # Windows PowerShell: .\install.ps1 install all
```

그다음 `herdr-app do layout.switch '{"name":"grid-toolkit"}'`(Windows PowerShell 5.1: `'{\"name\":\"grid-toolkit\"}'`)로 레이아웃을 표시하고 상단의 그리드 아이콘(macOS Cmd+Option+G, Windows·Linux Ctrl+Shift+G)을 누르세요. 업데이트, 제거, 백업과 그 밖의 설치기 명령은 [설치 가이드](INSTALL.ko.md#6-참고-그-밖의-설치기-작업)에 있습니다.

### Herdr Gallery에서 추가하기

저장소의 `grid-toolkit/` 폴더는 [Herdr Gallery](https://herdr.dev/gallery/)의 **Layouts** 형식입니다. Gallery에 표시되면 그 추가 문구로 Agent가 레이아웃과 두 Mod를 복사합니다. Herdr가 Gallery의 레이아웃을 추가하는 방식 그대로입니다. Gallery로 추가한 사본에는 설치기가 없으므로 백업, 업데이트·상태·제거 명령, herdr-git 통합이 없고, Toolkit 버튼은 모든 시스템에서 탭 바 왼쪽에 있습니다. 나중에 설치기의 `install all`을 실행하면 Gallery에서 추가된 그대로인 사본을 넘겨받습니다([자세히](INSTALL.ko.md#herdr-gallery에서-추가하기)).

> **이미 설치기로 설치했다면** Gallery에서 다시 추가하지 말고 `./install.sh update all`(`.\install.ps1 update all`)로 업데이트하세요. 이름이 이미 있으면 Gallery는 이름을 바꾼 사본을 추가하는데, Toolkit은 이를 지원하지 않습니다.

## 호환성

| 플랫폼 | 설치기 | Gallery에서 추가 |
|---|---|---|
| macOS (Apple Silicon) | 검증 | 일부 검증(Mod check, 설치기 넘겨받기) |
| Windows 11 | 검증 | 검증 |
| Linux AMD64, ARM64 (Ubuntu 24.04, X11, Docker) | 검증 | ARM64 검증, AMD64 미검증 |
| macOS (Intel), 실제 Linux 데스크톱 | 검증하지 않음 | 검증하지 않음 |

"검증"은 해당 환경에 설치하고 실제 입력으로 사용해 확인했다는 뜻입니다. Linux는 선택 사항인 [Docker 환경](docker/README.md)에서 확인했으며, 이는 설치 방법이 아닙니다. 검증하지 않은 플랫폼은 동작할 수도 있지만 보장하지 않습니다. 자세한 내용은 [검증 기록](docs/VERIFICATION.ko.md)을 참고하세요.

## 호환 Mod

각자의 설치 방법, 업데이트, 라이선스를 가진 별도 프로젝트입니다. Toolkit은 이들을 요구하거나 설치·업데이트·제거하지 않으며, 사용자가 직접 설치하면 함께 동작합니다. 자세한 내용과 제약은 [사용 가이드](docs/USAGE.ko.md#호환-mod)를 참고하세요.

| Mod | Toolkit이 하는 일 | 참고 |
|---|---|---|
| [herdr-git](https://github.com/ukkiee/herdr-git) (ukkiee) | Changes, Files, Log, 브랜치 화면을 Grid Toolkit 레이아웃에 배치하고 포커스된 셀을 따라가게 함 | 설치 후 `update all`을 한 번 실행. Windows에서는 로컬 폴더를 읽지 못함(그 프로젝트의 제약) |
| [herdr-usage-bar](https://github.com/berkeatac/herdr-usage-bar) (berkeatac) | 자동으로 하는 일 없음: 사용자가 레이아웃에 블록을 추가 | Windows 미지원 |
| [herdr-chat](https://github.com/naruse/herdr-chat) (naruse) | Agent 셀을 채팅 화면으로 바꾸고 되돌림 | macOS의 Claude Code, Windows에서 원격 macOS Agent로 검증. Windows 로컬 Agent는 미지원(그 프로젝트의 제약) |

## 문서

- [설치 가이드](INSTALL.ko.md): 요구 사항, 설치, 업데이트, 제거, 백업, Gallery, Herdr Koboolean Toolkit에서 이전
- [사용 가이드](docs/USAGE.ko.md): Grid, Profiles, 레이아웃, Machine Login, 단축키, 호환 Mod, 알려진 제약, 문제 해결, 기여
- [검증 기록](docs/VERIFICATION.ko.md)
- [Releases](https://github.com/koboolean/herdr-grid-toolkit/releases): 버전별 변경 사항
- 기여자와 코딩 Agent: [CLAUDE.md](CLAUDE.md), [AGENTS.md](AGENTS.md)

## 라이선스

[MIT License](LICENSE) © koboolean. [Herdr](https://github.com/herdrdev/herdr-app)(Apache License 2.0)를 위해 만들었으며, Grid 툴바의 Files·Changes 버튼은 Herdr tabs Mod를 참고했습니다. 설치되어 있으면 [herdr-git](https://github.com/ukkiee/herdr-git)(MIT)의 화면을 배치합니다. 자세한 내용: [THIRD_PARTY.md](THIRD_PARTY.md), [licenses/](licenses/).
