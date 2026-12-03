# Desktop Animal

ThÃº cÆ°ng pixel art Ä‘i láº¡i trÃªn mÃ n hÃ¬nh desktop. XÃ¢y dá»±ng báº±ng **Tauri 2** (Rust) + **TypeScript/Canvas** (Vite).

## YÃªu cáº§u

- Node.js 20+
- Rust (stable, MSVC toolchain) + Visual Studio Build Tools (C++)
- WebView2 (cÃ³ sáºµn trÃªn Windows 10/11)

## Cháº¡y

```powershell
npm install
npm run tauri dev     # cháº¿ Ä‘á»™ phÃ¡t triá»ƒn
npm run tauri build   # Ä‘Ã³ng gÃ³i installer
```

App khÃ´ng hiá»‡n trÃªn taskbar â€” dÃ¹ng **icon á»Ÿ khay há»‡ thá»‘ng** Ä‘á»ƒ áº©n/hiá»‡n thÃº cÆ°ng hoáº·c thoÃ¡t.

## Kiáº¿n trÃºc

| Pháº§n | File | Vai trÃ² |
|---|---|---|
| Overlay window | `src-tauri/src/lib.rs` | Cá»­a sá»• trong suá»‘t, luÃ´n trÃªn cÃ¹ng, phá»§ work area (chá»«a taskbar); tray menu |
| Cursor tracker | `src-tauri/src/lib.rs` | Thread Rust gá»­i vá»‹ trÃ­ chuá»™t toÃ n cá»¥c (~60Hz) qua event `cursor-pos` |
| Click-through | `src/core/clickThrough.ts` | Hit-test pet; chá»‰ báº¯t chuá»™t khi con trá» náº±m trÃªn pet, cÃ²n láº¡i click xuyÃªn qua |
| Stage | `src/core/stage.ts` | Canvas toÃ n mÃ n hÃ¬nh, xá»­ lÃ½ DPI |
| Pets | `src/pets/` | Logic vÃ  hiá»ƒn thá»‹ thÃº cÆ°ng |

## Tiáº¿n Ä‘á»™

- [x] GÄ 0 â€” Khá»Ÿi táº¡o dá»± Ã¡n
- [x] GÄ 1 â€” Overlay window + click-through chá»n lá»c
- [ ] GÄ 2 â€” Sprite & animation engine, Ä‘á»•i mÃ u
- [ ] GÄ 3 â€” Behavior AI + hiá»‡u á»©ng
- [ ] GÄ 4 â€” UI quáº£n lÃ½ pet + tray
- [ ] GÄ 5 â€” TÆ°Æ¡ng tÃ¡c chuá»™t
- [ ] GÄ 6 â€” Nhiá»u pet + lÆ°u cáº¥u hÃ¬nh
- [ ] GÄ 7 â€” Test, tá»‘i Æ°u, Ä‘Ã³ng gÃ³i
