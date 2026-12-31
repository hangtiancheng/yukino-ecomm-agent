# Yukino Ecomm animation assets

The [player component](../../app/components/lottie.tsx) uses `@lottiefiles/dotlottie-web`. The [app entry point](../../app/main.ts) loads the player from the same-origin URL `/wasm/dotlottie-player.wasm`. Each dotLottie archive contains `manifest.json` and `animations/animation.json`. The original samples come from the fixtures directory in [LottieFiles/dotlottie-web](https://github.com/LottieFiles/dotlottie-web).

| File              | Source fixture                      | Use                         |
| ----------------- | ----------------------------------- | --------------------------- |
| `cat-hero.lottie` | `lottie/cat_loader.json`            | Empty chat                  |
| `yarn.lottie`     | `lottie/yarn_loading.json`          | Page loading indicator      |
| `notfound.lottie` | `lottie/error_404.json`             | Unmatched routes            |
| `loading.lottie`  | `lottie/material_wave_loading.json` | Spare loading animation     |
| `success.lottie`  | `lottie/confetti2.json`             | Spare success animation     |
| `empty.lottie`    | `lottie/open_envelope.json`         | Spare empty-state animation |

After upgrading the player, run these checks from the repository root. If the binaries differ, copy the dependency's WASM file into `client/public/wasm/` and rebuild the client.

```sh
cmp client/node_modules/@lottiefiles/dotlottie-web/dist/dotlottie-player.wasm client/public/wasm/dotlottie-player.wasm
for asset in client/public/lottie/*.lottie; do unzip -t "$asset"; done
```

Serve the binary as `application/wasm`. Verify that the SPA fallback leaves asset requests intact and that animations do not autoplay when the browser requests reduced motion.
