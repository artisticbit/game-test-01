# Star Catcher (Phaser 3 예제)

[Phaser 3](https://phaser.io) 웹 게임 엔진으로 만든 간단한 브라우저 게임입니다.
빌드 과정 없이 정적 파일만으로 동작하므로 GitHub Pages에 그대로 올리면 됩니다.

## 조작
- ← → 방향키, 또는 마우스/터치로 바구니 이동
- 별(노랑) +10점, 폭탄(빨강) 목숨 -1, 목숨 3개

## 구조
```
index.html     # Phaser를 CDN에서 불러오고 게임 스크립트 실행
src/main.js    # 게임 코드 (씬: Boot → Title → Game → GameOver)
.nojekyll      # GitHub Pages의 Jekyll 처리 비활성화
```

## 로컬 실행
`file://`로 직접 열어도 되지만, 로컬 서버를 쓰는 것을 권장합니다.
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
- 이미지/사운드 추가: `assets/` 폴더에 넣고 `this.load.image('key', 'assets/xxx.png')` (상대 경로 사용)
- 레벨, 아이템(자석·방패), 모바일 UI 등
