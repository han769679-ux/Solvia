---
name: verify
description: Use when about to report a change to 요셉의 사무실 (studio/), SOLVIA 777 (solvia777/) or 공무원 보고서 MASTER (report-master/) as done, fixed or ready to publish.
---

# 끝났다고 말하기 전에 검사

바꾼 앱의 시험을 돌리고, **휴대폰 폭(390px)으로 결과를 눈으로 본 뒤에** 끝났다고 말한다.

| 바꾼 곳 | 돌릴 것 |
|---|---|
| `studio/` | `cd studio && npm ci --ignore-scripts` → `npm test && npm run e2e` |
| `solvia777/` | `for f in solvia777/tests/*.e2e.cjs; do node "$f" \|\| echo "FAIL $f"; done` (gif는 ffmpeg 필요) |
| `studio/js/video-gif.js` 또는 777의 GIF | 두 곳을 같이 고치고 `node solvia777/tests/gif.e2e.cjs` |
| `report-master/` | `cd report-master/tools && npm ci --ignore-scripts && npm test && npm run build` → `node ../tests/app.e2e.cjs <결과 폴더>` |

## 눈으로 보기

- 시험이 통과해도 화면이나 완성 이미지를 저장해 직접 연다. 상세 이미지는 긴 상품 이름·긴 옵션으로도 만든다.
- 글 잘림·겹침·옆으로 넘침, 손님에게 보이는 빈칸이 없어야 한다.

## 다시 올리기 전 (아티팩트)

- 저장소의 다른 브랜치와 올라가 있는 판이 더 새 것이 아닌지 확인하고, 새 것이면 합친 뒤 올린다.

## 보고

- 돌린 시험과 결과, 돌리지 않은 것, 눈으로 확인하지 못한 것(실제 휴대폰, 실제 클로드 답, 실제 상품 사진)을 쉬운 한국어로 말한다.
- 실패하면 실패했다고 말한다. 시험을 지우거나 건너뛰어 통과시키지 않는다.
