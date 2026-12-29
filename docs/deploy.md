# 배포와 되돌리기

Cloudflare Workers 무료 요금제에 맞춰 만들었습니다(하루 요청 10만 건, SQLite 방식 Durable Objects 포함. 2026년 12월 [공식 문서](https://developers.cloudflare.com/workers/platform/limits/) 기준).

## 처음 배포

```sh
npm install
npx wrangler login                       # 브라우저에서 Cloudflare 로그인
npx wrangler secret put GENRANK_API_KEY  # 키를 물으면 붙여 넣는다. 화면에 보이지 않고, 코드에도 남지 않는다
npm run deploy                           # 끝나면 https://matjanggu.<계정>.workers.dev 주소가 나온다
```

배포한 뒤 첫 화면을 한 번 열면 자료를 받기 시작합니다. 키의 한도에 맞춰 나눠 받습니다. 공모전에 등록한 키(분당 30회, 하루 1,000회)면 20개 분야를 10분 안에 채웁니다. 보통 키(분당 10회, 하루 100회)는 하루 60회까지만 미리 받으므로 첫날 8개 분야쯤 채우고 다음 날 이어서 받습니다. 받아 두지 않은 분야도 방문자가 열면 그때 받습니다.

## 확인

- `/healthz`가 `{"ok":true, ...}`
- 첫 화면에 ‘예시 자료’ 띠가 없고, ‘예시 결과 보기’를 누르면 실제 이름이 나온다
- 분야 하나를 열어 GenRank.com의 같은 분야와 순위, 기준 주가 맞는지 본다

## 되돌리기

```sh
npx wrangler deployments list
npx wrangler rollback <버전 ID>          # 바로 앞 판으로는 ID 없이
```

저장본은 언제든 다시 받을 수 있는 사본이라 잃어도 됩니다. 키가 새어 나갔다면 https://www.genrank.com/api-key 에서 새로 발급하세요. 옛 키는 1분 안에 멈춥니다. 그다음 `wrangler secret put`을 다시 합니다.

## 내리기

`npx wrangler delete`. 공모전 규정에 따라 2027년 1월 19일까지는 내리지 않습니다.
