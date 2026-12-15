import { expect, type Page } from "@playwright/test";

/**
 * Helper compartilhado de responsividade (mobile-first) exigido por
 * `governance:check-responsive`: toda spec E2E de página MUST importar e
 * chamar `runResponsiveChecks(page)` — ver **Responsividade mobile-first**
 * em `agents.md`. MUST NOT reimplementar estes asserts inline nas specs.
 */

export const RESPONSIVE_WIDTHS = [360, 375] as const;
export const DEFAULT_DESKTOP_VIEWPORT = { width: 1280, height: 720 } as const;
export const MIN_TOUCH_TARGET_PX = 44;

/**
 * Alvos de toque primários. Links `display: inline` no fluxo de texto são
 * dispensados dentro do assert (exceção de inline links da WCAG 2.5.8).
 */
const DEFAULT_TOUCH_TARGET_SELECTOR = 'a[href], button, [role="button"]';

export interface TouchTargetOptions {
  /** Seletor dos alvos de toque a medir (default: CTAs interativos). */
  selector?: string;
  /** Tamanho mínimo em px para largura e altura (default: 44). */
  minSize?: number;
}

export interface ReducedMotionOptions {
  /** Elementos animados a ignorar (ex.: spinner legítimo de loading). */
  ignoreSelector?: string;
}

export interface ResponsiveCheckOptions {
  /** Larguras mobile a validar contra overflow horizontal (default: 360 e 375). */
  widths?: readonly number[];
  touchTargets?: TouchTargetOptions;
  reducedMotion?: ReducedMotionOptions;
  /** Viewport restaurado ao final; `false` mantém o último viewport mobile. */
  restoreViewport?: { width: number; height: number } | false;
}

/**
 * Aguarda o layout assentar após trocar o viewport: webfonts prontas, dois
 * frames e o fim das animações/transições CSS finitas. Medir com a fonte
 * fallback ainda aplicada (botões a 43.9px em navegação quente) ou durante
 * uma transição (`size-7` → `max-lg:size-11` com `transition-all` do shadcn;
 * computed height 43.48px na CI do PR #1153) reprovava o assert de 44px.
 * Animações infinitas (spinners) são ignoradas.
 */
async function waitForLayoutSettle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
    });
    const pendingAnimations = document
      .getAnimations()
      .filter(
        (animation) =>
          animation.playState === "running" &&
          animation.effect?.getTiming().iterations !== Infinity,
      )
      .map((animation) => animation.finished.catch(() => undefined));

    if (pendingAnimations.length > 0) {
      await Promise.race([
        Promise.all(pendingAnimations),
        new Promise<void>((resolve) => setTimeout(resolve, 2000)),
      ]);
    }
  });
}

type Rgba = { r: number; g: number; b: number; a: number };

function parseColor(color: string): Rgba | null {
  const match = /rgba?\(([^)]+)\)/.exec(color);
  if (!match) return null;
  const parts = match[1].split(",").map((part) => Number.parseFloat(part.trim()));
  const [r = 0, g = 0, b = 0] = parts;
  const a = parts.length > 3 && !Number.isNaN(parts[3]) ? parts[3] : 1;
  return { r, g, b, a };
}

/** Composição alpha-over: `fg` sobre `bg` (bg tratado como já composto). */
function compositeOver(fg: Rgba, bg: Rgba): Rgba {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  return {
    r: (fg.r * fg.a + bg.r * bg.a * (1 - fg.a)) / a,
    g: (fg.g * fg.a + bg.g * bg.a * (1 - fg.a)) / a,
    b: (fg.b * fg.a + bg.b * bg.a * (1 - fg.a)) / a,
    a,
  };
}

/** Luminância relativa (WCAG) de uma cor já composta (opaca). */
function relativeLuminance(color: Rgba): number {
  const linearize = (channel: number) => {
    const c = channel / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linearize(color.r) + 0.7152 * linearize(color.g) + 0.0722 * linearize(color.b);
}

const OPAQUE_WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };

/**
 * Razão de contraste WCAG entre duas cores `rgb()`/`rgba()`. Cores com alpha
 * são compostas antes da luminância: o background sobre branco opaco
 * (melhor aproximação sem conhecer a pilha real) e o foreground sobre esse
 * background efetivo — `rgba(0,0,0,.5)` sobre branco vira ~4:1, não 21:1.
 */
export function contrastRatio(foreground: string, background: string): number {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (!fg || !bg) return 21;
  const effectiveBg = compositeOver(bg, OPAQUE_WHITE);
  const effectiveFg = compositeOver(fg, effectiveBg);
  const l1 = relativeLuminance(effectiveFg);
  const l2 = relativeLuminance(effectiveBg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Sem overflow horizontal: `scrollWidth <= innerWidth + 1` em cada largura
 * mobile (mesmo assert de agents.md — Visual Verification / Verificação medida).
 */
export async function assertNoHorizontalOverflow(
  page: Page,
  widths: readonly number[] = RESPONSIVE_WIDTHS,
): Promise<void> {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 });
    await waitForLayoutSettle(page);
    // Em caso de overflow, nomeia quem passa da borda direita da janela: sem
    // isso a falha só diz "false" e o elemento é caçado às cegas em CI.
    const overflow = await page.evaluate(() => {
      const viewportWidth = window.innerWidth;
      const describe = (element: Element) => {
        const id = element.id ? `#${element.id}` : "";
        const classes = (element.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
        const rect = element.getBoundingClientRect();
        return `${element.tagName.toLowerCase()}${id}${classes.map((name) => `.${name}`).join("")} (esquerda ${rect.left.toFixed(0)}, direita ${rect.right.toFixed(0)}, largura ${rect.width.toFixed(0)})`;
      };
      const hasOverflow = document.documentElement.scrollWidth > viewportWidth + 1;
      const offenders = hasOverflow
        ? Array.from(document.querySelectorAll("body *"))
            .filter((element) => element.getBoundingClientRect().right > viewportWidth + 1)
            .slice(0, 8)
            .map(describe)
        : [];
      return { hasOverflow, scrollWidth: document.documentElement.scrollWidth, viewportWidth, offenders };
    });
    // Sem elemento fora da borda, o overflow vem de pseudo-elemento ou de
    // transform (o scroll horizontal conta os dois, getBoundingClientRect não).
    // Esconde um elemento por vez e lista os que fazem o overflow sumir: a
    // cadeia de ancestrais em ordem de documento, terminando no culpado.
    const hidingFixes =
      overflow.hasOverflow && overflow.offenders.length === 0
        ? await page.evaluate(() => {
            const limit = window.innerWidth + 1;
            const found: string[] = [];
            for (const element of Array.from(document.querySelectorAll<HTMLElement>("body *"))) {
              const previous = element.style.display;
              element.style.display = "none";
              const fixed = document.documentElement.scrollWidth <= limit;
              element.style.display = previous;
              if (!fixed) continue;
              const id = element.id ? `#${element.id}` : "";
              const classes = (element.getAttribute("class") ?? "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
              found.push(`${element.tagName.toLowerCase()}${id}${classes.map((name) => `.${name}`).join("")}`);
              if (found.length >= 15) break;
            }
            return found;
          })
        : [];
    expect(
      overflow.hasOverflow,
      `sem overflow horizontal em ${width}px (scrollWidth ${overflow.scrollWidth} > ${overflow.viewportWidth}); passam da borda: ${overflow.offenders.join(" | ") || "nenhum elemento identificado"}${hidingFixes.length > 0 ? `; esconder resolve (do ancestral ao culpado): ${hidingFixes.join(" > ")}` : ""}`,
    ).toBe(false);
  }
}

/**
 * Alvos de toque visíveis ≥ 44×44 no viewport mobile (360px). Elementos
 * `display: inline` no fluxo de texto e elementos sem área são dispensados.
 *
 * Elementos no idioma `sr-only` também são dispensados, por **dois**
 * critérios somados — a classe e a geometria:
 *
 * 1. `classList.contains("sr-only")` — o caso declarado, como o skip link
 *    "Pular para o conteúdo" do shell do backoffice
 *    (`.sr-only focus:not-sr-only`). Por design ele só fica visível e
 *    tocável quando recebe foco de teclado; nunca faz parte do fluxo de
 *    toque em repouso, então medi-lo é falso positivo.
 * 2. A assinatura geométrica do idioma: `position: absolute` +
 *    `overflow: hidden` + caixa ≤ 1×1. Pega o mesmo padrão quando ele vem
 *    de CSS próprio em vez da classe utilitária. É estreita de propósito —
 *    um botão real nunca é 1×1 absoluto com overflow hidden.
 *
 * Um skip link só vira alvo real quando recebe foco, e aí já nasce com
 * padding de CTA; medi-lo escondido reprovaria toda página que faz a coisa
 * certa de acessibilidade.
 */
export async function assertTouchTargets(
  page: Page,
  options: TouchTargetOptions = {},
): Promise<void> {
  const selector = options.selector ?? DEFAULT_TOUCH_TARGET_SELECTOR;
  const minSize = options.minSize ?? MIN_TOUCH_TARGET_PX;

  await page.setViewportSize({ width: RESPONSIVE_WIDTHS[0], height: 800 });
  await waitForLayoutSettle(page);

  const measureUndersizedTargets = () =>
    page.evaluate(
      ({ selector: targetSelector, minSize: minTargetSize }) => {
        const describe = (element: Element) => {
          const id = element.id ? `#${element.id}` : "";
          const text = (element.textContent ?? "").trim().slice(0, 40);
          return `${element.tagName.toLowerCase()}${id}${text ? ` "${text}"` : ""}`;
        };
        return Array.from(document.querySelectorAll(targetSelector))
          .filter((element) => {
            const style = window.getComputedStyle(element);
            if (style.display === "inline" || style.visibility === "hidden") return false;
            if (element.classList.contains("sr-only")) return false;
            // A switch nested inside a label inherits that label's clickable
            // area, so measure the effective target rather than only its track.
            const effectiveTarget =
              element.getAttribute("role") === "switch"
                ? element.closest("label") ?? element
                : element;
            const rect = effectiveTarget.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) return false;
            // Idioma `sr-only`: visualmente escondido, não é alvo de toque.
            const isVisuallyHidden =
              style.position === "absolute" &&
              style.overflow === "hidden" &&
              rect.width <= 1 &&
              rect.height <= 1;
            if (isVisuallyHidden) return false;
            return rect.width < minTargetSize || rect.height < minTargetSize;
          })
          .map((element) => {
            const effectiveTarget =
              element.getAttribute("role") === "switch"
                ? element.closest("label") ?? element
                : element;
            const rect = effectiveTarget.getBoundingClientRect();
            const style = window.getComputedStyle(effectiveTarget);
            const rootFontSize = window.getComputedStyle(document.documentElement).fontSize;
            return `${describe(effectiveTarget)} (${rect.width.toFixed(2)}×${rect.height.toFixed(2)}; computed ${style.height}; rem ${rootFontSize})`;
          });
      },
      { selector, minSize },
    );

  // Mede até estabilizar: numa navegação quente o assert corre contra
  // animação de entrada/hidratação e vê os alvos ~2% menores (43.9px) por
  // alguns frames. Violação real é steady-state e continua reprovando no
  // assert final, que preserva o diagnóstico completo (medidas exatas,
  // computed height e rem — padrão do PR #1149).
  const deadline = Date.now() + 5_000;
  let undersized = await measureUndersizedTargets();
  while (undersized.length > 0 && Date.now() < deadline) {
    await page.waitForTimeout(250);
    undersized = await measureUndersizedTargets();
  }

  expect(
    undersized,
    `alvos de toque < ${minSize}×${minSize}px em 360px: ${undersized.join("; ")}`,
  ).toEqual([]);
}

/**
 * `prefers-reduced-motion: reduce` respeitado: após emular a preferência e
 * recarregar, nenhuma animação CSS decorativa **infinita** (duração > 50ms)
 * pode continuar rodando em elemento visível. Transições e animações
 * one-shot de entrada são toleradas. ATENÇÃO: recarrega a página.
 */
export async function assertReducedMotion(
  page: Page,
  options: ReducedMotionOptions = {},
): Promise<void> {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.reload({ waitUntil: "domcontentloaded" });
  await waitForLayoutSettle(page);

  const infiniteAnimations = await page.evaluate(
    ({ ignoreSelector }) => {
      const parseSeconds = (value: string) => {
        const first = value.split(",")[0]?.trim() ?? "0s";
        const numeric = Number.parseFloat(first);
        if (Number.isNaN(numeric)) return 0;
        return first.endsWith("ms") ? numeric / 1000 : numeric;
      };
      return Array.from(document.querySelectorAll("body *"))
        .filter((element) => {
          if (ignoreSelector && element.matches(ignoreSelector)) return false;
          const style = window.getComputedStyle(element);
          if (style.animationName === "none" || style.display === "none") return false;
          if (style.visibility === "hidden") return false;
          if (!style.animationIterationCount.split(",").some((count) => count.trim() === "infinite")) {
            return false;
          }
          if (style.animationPlayState.split(",").every((state) => state.trim() === "paused")) {
            return false;
          }
          const rect = element.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) return false;
          return parseSeconds(style.animationDuration) > 0.05;
        })
        .map((element) => {
          const style = window.getComputedStyle(element);
          return `${element.tagName.toLowerCase()}.${Array.from(element.classList).join(".")} (${style.animationName})`;
        });
    },
    { ignoreSelector: options.ignoreSelector ?? null },
  );

  expect(
    infiniteAnimations,
    `animações infinitas rodando sob prefers-reduced-motion: ${infiniteAnimations.join("; ")}`,
  ).toEqual([]);

  await page.emulateMedia({ reducedMotion: null });
}

/**
 * Pacote completo obrigatório (agents.md — Responsividade mobile-first):
 * 1. sem overflow horizontal em 360/375;
 * 2. alvos de toque ≥ 44×44 em 360px;
 * 3. `prefers-reduced-motion` respeitado (recarrega a página).
 * Chamar após a página estar carregada; asserts que dependem de estado da
 * página devem vir ANTES (o passo 3 recarrega). Restaura 1280×720 ao final.
 */
export async function runResponsiveChecks(
  page: Page,
  options: ResponsiveCheckOptions = {},
): Promise<void> {
  await assertNoHorizontalOverflow(page, options.widths ?? RESPONSIVE_WIDTHS);
  await assertTouchTargets(page, options.touchTargets ?? {});
  await assertReducedMotion(page, options.reducedMotion ?? {});

  if (options.restoreViewport !== false) {
    await page.setViewportSize(options.restoreViewport ?? DEFAULT_DESKTOP_VIEWPORT);
    await waitForLayoutSettle(page);
  }
}
