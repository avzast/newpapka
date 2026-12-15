# Ёлочная лавка

Интернет-магазин новогодних игрушек: React + Vite + TypeScript, API на Cloudflare Worker, заказы в Cloudflare D1.

## Локальный запуск

```sh
npm install
node node_modules/wrangler/bin/wrangler.js d1 migrations apply DB --local
npm run dev
```

## Где что менять

- `shared/products.ts` — товары и цены
- `shared/order.ts` — проверка заказа
- `worker/index.ts` — приём заказов и маршруты API
- `worker/assistant.ts`, `shared/assistant.ts` — ИИ-консультант: цикл вызова функции `find_products`, проверка аргументов, журнал
- `migrations/` — структура базы

## Заказы

Просмотр в панели Cloudflare: D1 → `newpapka-orders` → таблица `orders`.

## ИИ-консультант

Workers AI, модель `@cf/google/gemma-4-26b-a4b-it`, binding `AI` (`wrangler.jsonc`, `remote: true`: при `npm run dev` запросы идут в настоящую модель, нужен вход `wrangler login`). Модель сама решает, вызывать ли `find_products`; цены и товары берутся только из этой функции.
