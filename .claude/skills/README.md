# Skills de diseño vendorizadas

| Skill | Origen | Licencia | Notas |
|---|---|---|---|
| `gsap-core`, `gsap-react`, `gsap-scrolltrigger`, `gsap-timeline`, `gsap-plugins`, `gsap-utils`, `gsap-performance` | gsap-skills (oficiales de GSAP) | MIT | En `gsap-scrolltrigger`, corregido el ejemplo de scroll horizontal (`Max.max`, sin `scrub`) y añadida la sincronización con Lenis. |
| `emil-design-eng`, `choreograph`, `animate`, `animation-performance`, `apple-design`, `find-animation-opportunities`, `improve-animations`, `review-animations`, `fix-layout-shift`, `mobile-native` | github.com/emilkowalski/skills | MIT | En `review-animations`, quitado `disable-model-invocation` para que los agentes puedan usarla. |
| `shader-glsl`, `threejs-animation`, `particle-system` | github.com/iart-ai/webgl-animation-skills | MIT | `threejs-animation` y `particle-system`, solo si el proyecto usa Three.js. |
| `scroll-craft` | github.com/nateherkai/scroll-craft | MIT | **Quitado `scripts/kie.mjs`**, que sube imágenes a kie.ai (de pago); requiere OK de Jose. Quitado `allowed-tools`, que preaprobaba Bash. Necesita Chrome, ffmpeg y `playwright-core`. |
| `playwright-skill` | github.com/lackeyjb/playwright-skill | MIT | Para local (`npm run setup`); en la nube Playwright ya está instalado. Quitado `allowed-tools`, que preaprobaba node y npm. |

Copiadas sin cambios de `jmonzonc/undalab-pre` (rama `main`, commit `829f6d0`). `app/globals.css` excluye `.claude` del escaneo de Tailwind, para que estos archivos no añadan clases al CSS de la web.
