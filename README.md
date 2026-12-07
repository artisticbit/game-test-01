# Star Catcher (Phaser 3 예제)

[Phaser 3](https://phaser.io) 웹 게임 엔진으로 만든 간단한 브라우저 게임입니다.
빌드 과정 없이 정적 파일만으로 동작하므로 GitHub Pages에 그대로 올리면 됩니다.

> 🏰 **Tower Keeper** (탑 수호 디펜스): [tower/](tower/) 폴더 — 배포 후 `https://<사용자명>.github.io/<저장소명>/tower/`
> 적이 탑 꼭대기에서 층마다 내려오고, 층마다 영웅 1명을 배치해 막는 디펜스. 아트: Kenney "Tiny Dungeon" (CC0)

## 조작
- ← → 방향키, 또는 마우스/터치로 바구니 이동

## 게임 내용
| 아이템 | 효과 |
|---|---|
| 별 | +10점 |
| 큰 별 | +50점 (빠르게 떨어짐) |
| 폭탄 | 목숨 -1 |
| 하트 | 목숨 +1 (최대 5) |
| 방패 | 폭탄 1회 방어 |
| 자석 | 6초간 별을 끌어당김 |
| 시계 | 5초간 낙하 속도 절반 |

- **콤보**: 별을 연속으로 받으면 5콤보마다 배율 +1 (최대 x5). 별을 놓치거나 폭탄에 맞으면 초기화
- **레벨**: 250점마다 레벨업. 낙하 속도·생성 빈도·폭탄 비율 증가
- **이펙트**: 파티클, 충격파, 화면 흔들림/플래시, 히트스톱, 레벨업 축포
- 최고 기록은 브라우저(localStorage)에 저장

## 구조
```
index.html     # Phaser를 CDN에서 불러오고 게임 스크립트 실행
src/main.js    # 게임 코드 (씬: Boot → Title → Game → GameOver)
assets/*.svg   # 이미지 (배경, 바구니, 아이템)
.nojekyll      # GitHub Pages의 Jekyll 처리 비활성화
```

## 로컬 실행
이미지를 파일로 불러오므로 `file://`로 직접 열면 동작하지 않습니다. 로컬 서버로 실행하세요.
```
npx serve .
```
또는
```
python -m http.server 8000
```

## GitHub Pages 배포
1. GitHub에 새 저장소 생성 (예: `star-catcher`)
2. 이 폴더를 푸시
   ```
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/<사용자명>/star-catcher.git
   git push -u origin main
   ```
3. 저장소 **Settings → Pages → Build and deployment**
   - Source: `Deploy from a branch`
   - Branch: `main` / `/ (root)` → Save
4. 1~2분 후 `https://<사용자명>.github.io/star-catcher/` 에서 플레이

## 확장 아이디어
- 이미지 교체: `assets/`의 SVG/PNG를 바꾸고 `BootScene.preload`에서 불러오기 (상대 경로 사용)
- 사운드: `this.load.audio(...)` 후 `this.sound.play(...)`
- 보스 스테이지, 업적, 모바일 전용 UI 등
