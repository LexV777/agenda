# js/vendor — codice di terzi

## anthropic-sdk.js

L'SDK ufficiale di Anthropic per JavaScript, `@anthropic-ai/sdk` **1.20.0**
(licenza Apache-2.0, testo in `LICENSE-anthropic-sdk.txt`, sorgente su
https://github.com/anthropics/anthropic-sdk-typescript), impacchettato in un unico modulo per il browser,
perché l'agenda non ha una fase di build. Lo usa solo la skill «Messaggio vocale», che lo carica quando serve.

Il file esporta il client, `Anthropic`.

Per rifarlo con una versione nuova (serve Node), in una cartella di lavoro fuori dall'agenda:

```
npm install @anthropic-ai/sdk esbuild
```

poi un file `ingresso.mjs` con

```js
export { default as Anthropic } from '@anthropic-ai/sdk';
```

e

```
npx esbuild ingresso.mjs --bundle --format=esm --platform=browser --target=es2022 --minify --legal-comments=eof --outfile=<agenda>/js/vendor/anthropic-sdk.js
```

Aggiorna qui il numero di versione e copia di nuovo il file LICENSE del pacchetto.
