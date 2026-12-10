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
- `worker/index.ts` — приём заказов
- `migrations/` — структура базы

## Заказы

Просмотр в панели Cloudflare: D1 → `newpapka-orders` → таблица `orders`.
