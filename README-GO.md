# Корзина на Go (WebAssembly, без сервера)

Полностью статическая версия корзины для `kr1-html-css-shop_remake`: логика написана на Go и скомпилирована в `js/cart.wasm` (`GOOS=js GOARCH=wasm`). Сервер не нужен — работает на GitHub Pages или любом статическом хостинге.

## Установка в репозиторий `kr1-html-css-shop_remake`

1. Распакуйте архив в корень репозитория (с заменой `js/shop.js`). HTML-файлы менять не нужно — `js/shop.js` сам подгружает `js/wasm_exec.js` и `js/cart.wasm`.
2. Откройте сайт через любой статический сервер (например, `python3 -m http.server`) или опубликуйте на GitHub Pages.

## Пересборка из исходников Go

```bash
cd go-cart
go test -v ./...
GOOS=js GOARCH=wasm go build -ldflags="-s -w" -o ../js/cart.wasm ./cmd/wasm
```
