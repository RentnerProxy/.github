/**
 * Builds the animated comic SVGs for the organization profile README.
 *
 * Mascot art and comic fonts come from the RentnerProxy landing page, so the
 * profile looks like proxy.rentner.dev. Every SVG embeds its images and fonts
 * because GitHub renders README images in isolation and blocks external loads.
 *
 *   bun install
 *   bun run build:profile --landing-page <path to RentnerProxyLandingPage>
 *
 * The landing page checkout needs its dependencies installed (for the fonts).
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import opentype from 'opentype.js'

const { values } = parseArgs({
    args: Bun.argv.slice(2),
    options: { 'landing-page': { type: 'string' } },
})
if (!values['landing-page']) {
    throw new Error(
        'Provide --landing-page pointing to a RentnerProxyLandingPage checkout',
    )
}

const landingPage = resolve(values['landing-page'])
const mascotDirectory = resolve(landingPage, 'public/assets/rentnerproxy/mascot')
const outputDirectory = resolve(import.meta.dir, '../profile/assets')

const ink = '#06120f'
const night = '#121a16'
const white = '#ffffff'
const proxy200 = '#a3ffb8'
const proxy300 = '#65f586'
const proxy400 = '#30ee61'
const proxy500 = '#18d348'
const mist300 = '#c1d2c9'
const mist500 = '#6e867a'

// ---------------------------------------------------------------- fonts

const fontSources = {
    display:
        'node_modules/@fontsource/bangers/files/bangers-latin-400-normal.woff',
    comic: 'node_modules/@fontsource/comic-neue/files/comic-neue-latin-700-normal.woff',
} as const
type FontId = keyof typeof fontSources

const fontBytes = {} as Record<FontId, Buffer>
const fontMetrics = {} as Record<FontId, opentype.Font>
for (const [id, path] of Object.entries(fontSources) as [FontId, string][]) {
    const bytes = readFileSync(resolve(landingPage, path))
    fontBytes[id] = bytes
    fontMetrics[id] = opentype.parse(new Uint8Array(bytes).buffer)
}

const fontFaces: Record<FontId, string> = {
    display: `@font-face{font-family:'RP Bangers';src:url(data:font/woff;base64,${fontBytes.display.toString('base64')}) format('woff')}.d{font-family:'RP Bangers',Impact,'Arial Narrow Bold',sans-serif}`,
    comic: `@font-face{font-family:'RP Comic';font-weight:700;src:url(data:font/woff;base64,${fontBytes.comic.toString('base64')}) format('woff')}.c{font-family:'RP Comic','Comic Sans MS',sans-serif;font-weight:700}`,
}

type Type = { font: FontId; size: number; spacing?: number }

const display = (size: number, spacing = 0.015): Type => ({
    font: 'display',
    size,
    spacing,
})
const comic = (size: number, spacing = 0.01): Type => ({
    font: 'comic',
    size,
    spacing,
})

function measure(content: string, type: Type) {
    for (const character of content) {
        if (character !== ' ' && fontMetrics[type.font].charToGlyphIndex(character) === 0) {
            throw new Error(`Font "${type.font}" has no glyph for "${character}" in "${content}"`)
        }
    }
    const advance = fontMetrics[type.font].getAdvanceWidth(content, type.size, {
        kerning: true,
    })
    return advance + (type.spacing ?? 0) * type.size * (content.length - 1)
}

// ---------------------------------------------------------------- helpers

const round = (value: number) => Math.round(value * 100) / 100

function escapeXml(value: string) {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
}

function image(file: string) {
    const bytes = readFileSync(resolve(mascotDirectory, file))
    return `data:image/webp;base64,${bytes.toString('base64')}`
}

function text(content: string, x: number, y: number, type: Type, attributes = '') {
    const spacing = type.spacing
        ? ` letter-spacing="${round(type.spacing * type.size)}"`
        : ''
    const className = type.font === 'display' ? 'd' : 'c'
    return `<text class="${className}" x="${round(x)}" y="${round(y)}" font-size="${type.size}"${spacing} ${attributes}>${escapeXml(content)}</text>`
}

/** White comic lettering with an ink outline and a hard offset shadow. */
function outlined(
    content: string,
    x: number,
    y: number,
    type: Type,
    {
        anchor = 'start',
        fill = white,
        shadow = ink,
    }: { anchor?: string; fill?: string; shadow?: string } = {},
) {
    const stroke = round(type.size * 0.14)
    const offset = round(type.size * 0.07)
    const shared = `text-anchor="${anchor}" stroke-width="${stroke}" stroke-linejoin="round"`
    return (
        text(content, x + offset, y + offset, type, `${shared} fill="${shadow}" stroke="${shadow}"`) +
        text(content, x, y, type, `${shared} fill="${fill}" stroke="${ink}" paint-order="stroke"`)
    )
}

function checkIcon(x: number, y: number, size: number) {
    const scale = round(size / 14)
    return `<path transform="translate(${round(x)} ${round(y)}) scale(${scale})" d="M1 7.5 5 11.5 13 2.5" fill="none" stroke="${ink}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`
}

function arrowIcon(kind: 'down' | 'out', x: number, y: number, size: number, color: string) {
    const scale = round(size / 16)
    const d = kind === 'down' ? 'M8 1.5V14.5M2.5 9 8 14.5 13.5 9' : 'M2.5 13.5 13.5 2.5M5 2.5H13.5V11'
    return `<path transform="translate(${round(x)} ${round(y)}) scale(${scale})" d="${d}" fill="none" stroke="${color}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`
}

/** Rounded comic chip with a check mark (".comic-chip" on the landing page). */
function chip(label: string, x: number, y: number, { fill = white, size = 17 } = {}) {
    const type = comic(size)
    const height = round(size * 2.05)
    const icon = size * 0.95
    const width = round(size * 0.75 + icon + size * 0.45 + measure(label, type) + size * 0.8)
    const svg =
        `<rect x="${x + 3}" y="${y + 3}" width="${width}" height="${height}" rx="6" fill="${ink}"/>` +
        `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="6" fill="${fill}" stroke="${ink}" stroke-width="2.5"/>` +
        checkIcon(x + size * 0.75, y + (height - icon) / 2, icon) +
        text(label, x + size * 0.75 + icon + size * 0.45, y + height / 2 + size * 0.36, type, `fill="${ink}"`)
    return { svg, width, height }
}

/** Square-cornered caption tag (".comic-caption" on the landing page). */
function caption(
    label: string,
    x: number,
    y: number,
    {
        anchor = 'start',
        fill = ink,
        color = proxy300,
        shadow = proxy500,
        size = 15,
    }: { anchor?: 'start' | 'middle'; fill?: string; color?: string; shadow?: string; size?: number } = {},
) {
    const type = comic(size, 0.06)
    label = label.toUpperCase()
    const width = round(measure(label, type) + size * 1.6)
    const height = round(size * 2.1)
    const left = anchor === 'middle' ? x - width / 2 : x
    const svg =
        `<rect x="${round(left + 4)}" y="${y + 4}" width="${width}" height="${height}" fill="${shadow}"/>` +
        `<rect x="${round(left)}" y="${y}" width="${width}" height="${height}" fill="${fill}" stroke="${ink}" stroke-width="3"/>` +
        text(label, left + size * 0.8, y + height / 2 + size * 0.37, type, `fill="${color}"`)
    return { svg, width, height }
}

const rightTail = 'M0 3C9 5 18 3 27 1C20 8 13 15 0 20'
const downTail = 'M5 0C7 8 5 15 1 23C10 18 17 10 21 0'

type Bubble = {
    cx: number
    cy: number
    rx: number
    ry: number
    tail: 'right' | 'bottom-left' | 'bottom-right'
    variants: string[][]
    type: Type
    period?: number
    fill?: string
}

/**
 * Oval speech balloon whose text cycles through the variants. The outline is
 * drawn twice as wide underneath, the tail on top of it and the fill last, so
 * the tail joins the oval without a seam.
 */
function bubble(id: string, b: Bubble) {
    const fill = b.fill ?? white
    const scale = round(b.ry / 24)
    // Where the oval edge sits at a given x or y, so the tail base starts inside it.
    const edgeX = (y: number) => b.cx + b.rx * Math.sqrt(Math.max(0, 1 - ((y - b.cy) / b.ry) ** 2))
    const edgeY = (x: number) => b.cy + b.ry * Math.sqrt(Math.max(0, 1 - ((x - b.cx) / b.rx) ** 2))
    const tailStyle = `fill="${fill}" stroke="${ink}" stroke-width="${round(3 / scale)}" stroke-linecap="round" stroke-linejoin="round"`
    let tail: string
    let origin: string
    if (b.tail === 'right') {
        const ty = b.cy - b.ry * 0.45
        const tx = edgeX(ty + 20 * scale) - 7
        tail = `<path transform="translate(${round(tx)} ${round(ty)}) scale(${scale})" d="${rightTail}" ${tailStyle}/>`
        origin = '100% 50%'
    } else {
        const mirrored = b.tail === 'bottom-right'
        const tx = mirrored ? b.cx + b.rx * 0.5 - 24 * scale : b.cx - b.rx * 0.5
        const outerBase = mirrored ? tx + 19 * scale : tx + 5 * scale
        const ty = edgeY(outerBase) - 7
        const flip = mirrored ? ' scale(-1 1) translate(-24 0)' : ''
        tail = `<path transform="translate(${round(tx)} ${round(ty)}) scale(${scale})${flip}" d="${downTail}" ${tailStyle}/>`
        origin = mirrored ? '80% 100%' : '20% 100%'
    }
    const lineHeight = b.type.size * 1.16
    const count = b.variants.length
    const period = b.period ?? 3.6
    const cycle = period * count
    const texts = b.variants
        .map((lines, index) => {
            const top = b.cy - ((lines.length - 1) * lineHeight) / 2 + b.type.size * 0.35
            const delay = -(((count - index) % count) * period)
            const style = count > 1 ? ` style="animation-delay:${round(delay)}s"` : ''
            const className = count > 1 ? ` class="${id}-t${index === 0 ? ' on' : ''}"` : ''
            return (
                `<g${className}${style}>` +
                lines
                    .map((line, row) => text(line, b.cx, top + row * lineHeight, b.type, `fill="${ink}" text-anchor="middle"`))
                    .join('') +
                '</g>'
            )
        })
        .join('')
    const visible = round(100 / count - 1)
    const css =
        count > 1
            ? `.${id}-t{opacity:0;animation:${id}-cycle ${cycle}s linear infinite}.${id}-t.on{opacity:1}` +
              `@keyframes ${id}-cycle{0%,${visible}%{opacity:1}${round(visible + 0.6)}%,100%{opacity:0}}` +
              `.${id}{transform-box:fill-box;transform-origin:${origin};animation:pop ${period}s ease-out infinite}`
            : `.${id}{transform-box:fill-box;transform-origin:${origin};animation:pop ${period * 2}s ease-out infinite}`
    const svg =
        `<g class="${id}">` +
        `<ellipse cx="${b.cx}" cy="${b.cy}" rx="${b.rx}" ry="${b.ry}" fill="none" stroke="${ink}" stroke-width="6"/>` +
        tail +
        `<ellipse cx="${b.cx}" cy="${b.cy}" rx="${b.rx}" ry="${b.ry}" fill="${fill}"/>` +
        texts +
        '</g>'
    return { svg, css }
}

const popKeyframes =
    '@keyframes pop{0%{transform:scale(.55) rotate(-10deg);opacity:0}7%{transform:scale(1.07) rotate(1deg);opacity:1}12%,100%{transform:scale(1) rotate(0);opacity:1}}'

/** Fits an oval around the widest variant. */
function bubbleSize(variants: string[][], type: Type) {
    const widest = Math.max(...variants.flat().map((line) => measure(line, type)))
    const rows = Math.max(...variants.map((lines) => lines.length))
    const textHeight = rows * type.size * 1.16
    return { rx: round((widest / 2) * 1.36 + 10), ry: round((textHeight / 2) * 1.42 + 8) }
}

/** Sunburst made of wedges around 0,0 (".comic-rays" on the landing page). */
function rays(radius: number, color: string, opacity: number, { period = 15, width = 6 } = {}) {
    const wedges: string[] = []
    for (let angle = 0; angle < 360; angle += period) {
        const a = (angle * Math.PI) / 180
        const b = ((angle + width) * Math.PI) / 180
        wedges.push(
            `M0 0L${round(Math.cos(a) * radius)} ${round(Math.sin(a) * radius)}L${round(Math.cos(b) * radius)} ${round(Math.sin(b) * radius)}Z`,
        )
    }
    return `<path d="${wedges.join('')}" fill="${color}" opacity="${opacity}"/>`
}

/** Jagged comic explosion (ComicBurst on the landing page), 100×100 box. */
function burstPath() {
    const points = 22
    return (
        Array.from({ length: points * 2 }, (_, index) => {
            const angle = (Math.PI * index) / points - Math.PI / 2
            const radius = index % 2 === 0 ? 49 : index % 4 === 1 ? 38 : 41
            return `${index === 0 ? 'M' : 'L'}${(50 + Math.cos(angle) * radius).toFixed(1)} ${(50 + Math.sin(angle) * radius).toFixed(1)}`
        }).join(' ') + ' Z'
    )
}

/** Three emphasis strokes ("ActionTicks"), 40×40 box. */
function ticks(x: number, y: number, size: number, { mirrored = false, rotate = 0, delay = 0 } = {}) {
    const scale = round(size / 40)
    const flip = mirrored ? ' scale(-1 1) translate(-40 0)' : ''
    return (
        `<g transform="translate(${x} ${y}) rotate(${rotate}) scale(${scale})${flip}">` +
        `<g class="ticks" style="animation-delay:${delay}s">` +
        `<path d="M9 27 4 11M18 24 23 4M25 31 38 22" fill="none" stroke="${ink}" stroke-width="4.5" stroke-linecap="round"/>` +
        '</g></g>'
    )
}

const ticksKeyframes =
    '.ticks{transform-box:fill-box;transform-origin:0 100%;animation:ticks 2.6s ease-out infinite}' +
    '@keyframes ticks{0%{opacity:0;transform:scale(.4)}18%,55%{opacity:1;transform:scale(1)}75%,100%{opacity:0;transform:scale(1.18)}}'

function document({
    width,
    height,
    title,
    description,
    fonts,
    css,
    body,
}: {
    width: number
    height: number
    title: string
    description: string
    fonts: FontId[]
    css: string
    body: string
}) {
    const reducedMotion = '@media (prefers-reduced-motion:reduce){*{animation:none!important}}'
    return (
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-labelledby="title desc">` +
        `<title id="title">${escapeXml(title)}</title><desc id="desc">${escapeXml(description)}</desc>` +
        `<style>${fonts.map((font) => fontFaces[font]).join('')}${css}${reducedMotion}</style>` +
        body +
        '</svg>\n'
    )
}

function write(name: string, svg: string) {
    writeFileSync(resolve(outputDirectory, name), svg)
    console.log(`${name.padEnd(28)} ${(svg.length / 1024).toFixed(0).padStart(4)} KB`)
}

// ---------------------------------------------------------------- hero

function hero(theme: 'light' | 'dark') {
    const width = 1200
    const height = 560
    const panel = { x: 8, y: 8, w: 1166, h: 526 }
    const shadow = theme === 'dark' ? white : ink

    // Title block
    const titleLines = ['RentnerProxy.', 'Caddy reverse', 'proxy manager.'].map((line) => line.toUpperCase())
    const maxTitleWidth = 560
    const titleSize = Math.min(
        90,
        Math.floor(maxTitleWidth / (Math.max(...titleLines.map((line) => measure(line, display(100)))) / 100)),
    )
    const titleType = display(titleSize)
    const left = 60
    const kicker = caption('Self-hosted · Open source · MIT', left, 64)
    const titleTop = 196
    const lineGap = titleSize * 0.9
    const title = titleLines.map((line, index) => outlined(line, left, titleTop + index * lineGap, titleType)).join('')
    const subtitleY = titleTop + 2 * lineGap + 54
    const subtitle = text('Connect, protect and manage your apps.', left, subtitleY, comic(23), `fill="${ink}"`)
    let chipX = left
    const chips = ['Automatic HTTPS', 'CrowdSec', 'HTTP/3']
        .map((label) => {
            const c = chip(label, chipX, subtitleY + 24)
            chipX += c.width + 14
            return c.svg
        })
        .join('')

    // Mascot holding the dashboard tablet (HeroMascot on the landing page)
    const box = { x: 692, y: 46, w: 452 }
    const boxHeight = box.w * 1.04
    const bodyWidth = box.w * 0.76
    const bodyHeight = (bodyWidth * 373) / 320
    const body = `<g transform="translate(${round(box.x + box.w * 0.12)} ${box.y})"><g class="breathe"><image href="${image('cables-v1-640.webp')}" width="${round(bodyWidth)}" height="${round(bodyHeight)}"/></g></g>`

    const tabletWidth = box.w * 0.9
    const bezel = 5 + tabletWidth * 0.022
    const screenWidth = tabletWidth - bezel * 2
    const screenHeight = (screenWidth * 531) / 1080
    const tabletHeight = screenHeight + bezel * 2
    const toastType = comic(15)
    const toastLabel = 'Certificate renewed'
    const toastWidth = round(15 * 0.7 + 14 + 15 * 0.4 + measure(toastLabel, toastType) + 15 * 0.75)
    const toastHeight = 31
    const toastX = round(tabletWidth * 0.93 - toastWidth)
    const toastY = round(tabletHeight * 0.9 - toastHeight)
    const handWidth = tabletWidth * 0.13
    const handHeight = (handWidth * 242) / 160
    const hand = image('hand-grip-v1-160.webp')
    const tablet =
        `<g transform="translate(${round(box.x + box.w * 0.05)} ${round(box.y + boxHeight * 0.47)})"><g class="tilt">` +
        `<rect x="10" y="10" width="${round(tabletWidth)}" height="${round(tabletHeight)}" rx="22" fill="${white}"/>` +
        `<rect width="${round(tabletWidth)}" height="${round(tabletHeight)}" rx="22" fill="${ink}"/>` +
        `<circle cx="${round(tabletWidth / 2)}" cy="${round(bezel / 2)}" r="3" fill="${mist500}"/>` +
        `<clipPath id="screen"><rect x="${round(bezel)}" y="${round(bezel)}" width="${round(screenWidth)}" height="${round(screenHeight)}" rx="12"/></clipPath>` +
        `<image clip-path="url(#screen)" href="${image('dashboard-v1-720.webp')}" x="${round(bezel)}" y="${round(bezel)}" width="${round(screenWidth)}" height="${round(screenHeight)}" preserveAspectRatio="xMinYMin slice"/>` +
        `<rect x="${round(bezel)}" y="${round(bezel)}" width="${round(screenWidth)}" height="${round(screenHeight)}" rx="12" fill="none" stroke="${white}" stroke-opacity=".8" stroke-width="2"/>` +
        `<g transform="translate(${toastX} ${toastY})"><g class="toast">` +
        `<rect x="2.5" y="2.5" width="${toastWidth}" height="${toastHeight}" rx="6" fill="${ink}"/>` +
        `<rect width="${toastWidth}" height="${toastHeight}" rx="6" fill="${proxy300}" stroke="${ink}" stroke-width="2.5"/>` +
        checkIcon(15 * 0.7, (toastHeight - 14) / 2, 14) +
        text(toastLabel, 15 * 0.7 + 14 + 15 * 0.4, toastHeight / 2 + 15 * 0.36, toastType, `fill="${ink}"`) +
        '</g></g>' +
        `<image href="${hand}" width="${round(handWidth)}" height="${round(handHeight)}" transform="translate(${round(tabletWidth * 0.935)} ${round(tabletHeight * 0.22)}) rotate(4)"/>` +
        `<image href="${hand}" width="${round(handWidth)}" height="${round(handHeight)}" transform="translate(${round(-tabletWidth * 0.065 + handWidth)} ${round(tabletHeight * 0.3)}) rotate(-6) scale(-1 1)"/>` +
        '</g></g>'

    const bubbleType = comic(18)
    const variants = [
        ['Runs like', 'a charm!'],
        ['HTTPS?', 'Already done.'],
        ['Certificate renewed.', 'Coffee?'],
        ['Off work', 'at four.'],
    ].map((lines) => lines.map((line) => line.toUpperCase()))
    const size = bubbleSize(variants, bubbleType)
    const speech = bubble('hb', {
        cx: round(box.x + 70),
        cy: round(box.y + 42),
        ...size,
        tail: 'right',
        variants,
        type: bubbleType,
    })

    const css =
        `.spin{transform-box:fill-box;transform-origin:center;animation:spin 140s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}` +
        `.breathe{transform-box:fill-box;transform-origin:50% 100%;animation:breathe 3.8s ease-in-out infinite}@keyframes breathe{50%{transform:scale(1.012,1.024)}}` +
        `.tilt{transform-box:fill-box;transform-origin:center;transform:rotate(-4deg);animation:tilt 6.4s ease-in-out infinite}@keyframes tilt{0%,100%{transform:rotate(-4deg) translateY(0)}50%{transform:rotate(-2deg) translateY(-5px)}}` +
        `.toast{transform-box:fill-box;transform-origin:center;animation:toast 6.6s ease-out 1.4s infinite both}@keyframes toast{0%{opacity:0;transform:translateY(14px) rotate(-8deg)}6.4%,54%{opacity:1;transform:translateY(0) rotate(0)}63.6%,100%{opacity:0;transform:translateY(-6px)}}` +
        ticksKeyframes +
        popKeyframes +
        speech.css

    const bodyMarkup =
        `<rect x="${panel.x + 14}" y="${panel.y + 14}" width="${panel.w}" height="${panel.h}" rx="10" fill="${shadow}"/>` +
        `<clipPath id="panel"><rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="10"/></clipPath>` +
        `<pattern id="hatch" width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="2" height="11" fill="${ink}" opacity=".13"/></pattern>` +
        `<g clip-path="url(#panel)">` +
        `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" fill="${proxy400}"/>` +
        `<g transform="translate(905 300)"><g class="spin">${rays(1100, white, 0.3)}</g></g>` +
        `<path d="M0 360 0 560 330 560Z" fill="url(#hatch)"/>` +
        body +
        ticks(box.x + box.w * 0.8, box.y + 6, 50, { rotate: 12 }) +
        ticks(box.x + box.w * 0.18, box.y + 46, 38, { mirrored: true, rotate: -12, delay: 1.3 }) +
        tablet +
        kicker.svg +
        title +
        subtitle +
        chips +
        speech.svg +
        '</g>' +
        `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="10" fill="none" stroke="${ink}" stroke-width="6"/>`

    return document({
        width,
        height,
        title: 'RentnerProxy – Caddy reverse proxy manager',
        description:
            'Comic banner: the RentnerProxy grandpa mascot holds a tablet with the RentnerProxy dashboard while a toast says “Certificate renewed”. Self-hosted, open source, MIT licensed.',
        fonts: ['display', 'comic'],
        css,
        body: bodyMarkup,
    })
}

// ---------------------------------------------------------------- feature cards

type Feature = {
    id: string
    title: string
    caption: string
    bubble: string[]
    art: string
    artSize: [number, number]
    artWidth: number
    artX: number
}

function featureCard(feature: Feature) {
    const width = 400
    const height = 400
    const card = { x: 6, y: 16, w: 378, h: 370 }
    const artHeight = (feature.artWidth * feature.artSize[1]) / feature.artSize[0]
    const artY = card.y + card.h - artHeight + 10
    const tag = caption(feature.caption, card.x + 18, 2, { size: 15 })
    const titleType = display(68, 0.02)
    const bubbleType = comic(20)
    const variants = [feature.bubble.map((line) => line.toUpperCase())]
    const size = bubbleSize(variants, bubbleType)
    const speech = bubble(`fb-${feature.id}`, {
        cx: round(card.x + 18 + size.rx),
        cy: 166,
        ...size,
        tail: 'right',
        variants,
        type: bubbleType,
        period: 3.6,
    })
    const css =
        `.bob{animation:bob 4.6s ease-in-out infinite}@keyframes bob{50%{transform:translateY(-8px)}}` +
        `.burst{transform-box:fill-box;transform-origin:center;animation:burst 7s ease-in-out infinite}@keyframes burst{50%{transform:rotate(8deg) scale(1.04)}}` +
        popKeyframes +
        speech.css
    const body =
        `<rect x="${card.x + 8}" y="${card.y + 8}" width="${card.w}" height="${card.h}" rx="6" fill="${proxy500}"/>` +
        `<clipPath id="card"><rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" rx="6"/></clipPath>` +
        `<g clip-path="url(#card)">` +
        `<rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" fill="${white}"/>` +
        `<g transform="translate(${feature.artX - 46} ${round(artY - 34)}) scale(${round((feature.artWidth + 110) / 100)})"><path class="burst" d="${burstPath()}" fill="${proxy300}" stroke="${ink}" stroke-width="${round(3.5 / ((feature.artWidth + 110) / 100))}" stroke-linejoin="round"/></g>` +
        `<g class="bob"><image href="${image(feature.art)}" x="${feature.artX}" y="${round(artY + 8)}" width="${feature.artWidth}" height="${round(artHeight)}"/></g>` +
        text(feature.title.toUpperCase(), card.x + 22, card.y + 88, titleType, `fill="${ink}"`) +
        speech.svg +
        '</g>' +
        `<rect x="${card.x}" y="${card.y}" width="${card.w}" height="${card.h}" rx="6" fill="none" stroke="${ink}" stroke-width="4"/>` +
        tag.svg
    return document({
        width,
        height,
        title: `${feature.title} ${feature.caption}`,
        description: `Comic card: the RentnerProxy mascot says “${feature.bubble.join(' ')}”`,
        fonts: ['display', 'comic'],
        css,
        body,
    })
}

// ---------------------------------------------------------------- buttons

type Button = { id: string; label: string; icon: 'down' | 'out'; fill: string; color: string; shadow: string }

function button(spec: Button) {
    const type = display(30, 0.05)
    const padding = 24
    const iconSize = 17
    const labelWidth = measure(spec.label.toUpperCase(), type)
    const innerWidth = round(padding * 2 + labelWidth + 12 + iconSize)
    const innerHeight = 58
    const width = innerWidth + 3 + 6 + 2
    const height = innerHeight + 3 + 6 + 2
    const body =
        `<rect x="${3 + 6}" y="${3 + 6}" width="${innerWidth}" height="${innerHeight}" rx="10" fill="${spec.shadow}"/>` +
        `<rect x="3" y="3" width="${innerWidth}" height="${innerHeight}" rx="10" fill="${spec.fill}" stroke="${ink}" stroke-width="3"/>` +
        text(spec.label.toUpperCase(), 3 + padding, 3 + innerHeight / 2 + 30 * 0.36, type, `fill="${spec.color}"`) +
        arrowIcon(spec.icon, 3 + padding + labelWidth + 12, 3 + (innerHeight - iconSize) / 2, iconSize, spec.color)
    return document({
        width: round(width),
        height,
        title: spec.label,
        description: `${spec.label} button`,
        fonts: ['display'],
        css: '',
        body,
    })
}

// ---------------------------------------------------------------- section headings

function heading(kicker: string, title: string) {
    const width = 1200
    const titleType = display(78, 0.02)
    const tag = caption(kicker, width / 2, 8, { anchor: 'middle', size: 16 })
    const body =
        tag.svg +
        outlined(title.toUpperCase(), width / 2, 136, titleType, { anchor: 'middle', shadow: proxy500 })
    return document({
        width,
        height: 160,
        title: `${kicker}: ${title}`,
        description: title,
        fonts: ['display', 'comic'],
        css: '',
        body,
    })
}

// ---------------------------------------------------------------- footer

function footer() {
    const width = 1200
    const height = 380
    const panel = { x: 8, y: 8, w: 1166, h: 350 }
    const headScale = 0.66
    const frameWidth = 175
    const frameHeight = 192
    const logoX = 62
    const logoY = 56
    const wordType = display(72, 0.03)
    const wordX = logoX + frameWidth * headScale + 18
    const wordY = logoY + frameHeight * headScale * 0.72
    const rentnerWidth = measure('RENTNER', wordType) + wordType.size * 0.03
    const hammockWidth = 640
    const hammockHeight = (hammockWidth * 478) / 1400
    const hammockX = 506
    const hammockY = 128
    const bubbleType = comic(19)
    const variants = [['Proxy’s running.', 'Time for a beer!'].map((line) => line.toUpperCase())]
    const size = bubbleSize(variants, bubbleType)
    const speech = bubble('fb', {
        cx: 922,
        cy: 82,
        ...size,
        tail: 'bottom-left',
        variants,
        type: bubbleType,
        period: 3.5,
    })
    const link = caption('proxy.rentner.dev', logoX, 262, { fill: proxy400, color: ink, shadow: white, size: 16 })
    const css =
        `.spin{transform-box:fill-box;transform-origin:center;animation:spin 160s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}` +
        `.blink{animation:blink 5.2s step-end infinite}@keyframes blink{0%{transform:translateX(0)}84%{transform:translateX(-${frameWidth}px)}85.4%{transform:translateX(-${frameWidth * 2}px)}86.8%{transform:translateX(-${frameWidth * 3}px)}88.2%{transform:translateX(-${frameWidth * 4}px)}89.6%{transform:translateX(-${frameWidth * 5}px)}91%{transform:translateX(-${frameWidth * 6}px)}92.4%{transform:translateX(-${frameWidth * 7}px)}93.8%{transform:translateX(-${frameWidth * 8}px)}95.2%,100%{transform:translateX(0)}}` +
        `.swing{transform-box:fill-box;transform-origin:50% 0;animation:swing 5.2s ease-in-out infinite}@keyframes swing{0%,100%{transform:rotate(-1.4deg)}50%{transform:rotate(1.4deg)}}` +
        popKeyframes +
        speech.css
    const body =
        `<rect x="${panel.x + 12}" y="${panel.y + 12}" width="${panel.w}" height="${panel.h}" rx="10" fill="${proxy500}"/>` +
        `<clipPath id="panel"><rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="10"/></clipPath>` +
        `<clipPath id="frame"><rect width="${frameWidth}" height="${frameHeight}"/></clipPath>` +
        `<g clip-path="url(#panel)">` +
        `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" fill="${night}"/>` +
        `<g transform="translate(830 330)"><g class="spin">${rays(1000, proxy400, 0.09)}</g></g>` +
        `<g transform="translate(${hammockX} ${hammockY})"><g class="swing"><image href="${image('hammock-v2-800.webp')}" width="${hammockWidth}" height="${round(hammockHeight)}"/></g></g>` +
        `<g transform="translate(${logoX} ${logoY}) scale(${headScale})"><g clip-path="url(#frame)"><image class="blink" href="${image('head-blink-v1-192.webp')}" width="${frameWidth * 9}" height="${frameHeight}"/></g></g>` +
        text('RENTNER', wordX, wordY, wordType, `fill="${white}"`) +
        text('PROXY', wordX + rentnerWidth, wordY, wordType, `fill="${proxy400}"`) +
        text('Caddy reverse proxy manager with a web UI.', logoX, 218, comic(21), `fill="${mist300}"`) +
        text('Self-hosted · Open source · MIT licensed', logoX, 246, comic(17), `fill="${mist500}"`) +
        link.svg +
        speech.svg +
        '</g>' +
        `<rect x="${panel.x}" y="${panel.y}" width="${panel.w}" height="${panel.h}" rx="10" fill="none" stroke="${ink}" stroke-width="5"/>`
    return document({
        width,
        height,
        title: 'RentnerProxy – proxy’s running, time for a beer!',
        description:
            'The RentnerProxy grandpa relaxes in a green hammock between two server racks, holding a beer. Next to him the blinking RentnerProxy logo.',
        fonts: ['display', 'comic'],
        css,
        body,
    })
}

// ---------------------------------------------------------------- build

mkdirSync(outputDirectory, { recursive: true })

write('hero-light.svg', hero('light'))
write('hero-dark.svg', hero('dark'))

const features: Feature[] = [
    {
        id: 'connect',
        title: 'Connect!',
        caption: 'Automatic HTTPS',
        bubble: ['All wired', 'up!'],
        art: 'proxy-box-v2-320.webp',
        artSize: [320, 370],
        artWidth: 210,
        artX: 172,
    },
    {
        id: 'protect',
        title: 'Protect!',
        caption: 'CrowdSec · OIDC · MFA',
        bubble: ['Nobody gets', 'past me.'],
        art: 'shield-v2-320.webp',
        artSize: [320, 411],
        artWidth: 200,
        artX: 180,
    },
    {
        id: 'manage',
        title: 'Manage!',
        caption: 'Monitoring & backups',
        bubble: ['Backups? Done', 'overnight.'],
        art: 'laptop-v1-320.webp',
        artSize: [320, 332],
        artWidth: 226,
        artX: 160,
    },
]
for (const feature of features) write(`feature-${feature.id}.svg`, featureCard(feature))

const buttons: Button[] = [
    { id: 'install', label: 'Get started', icon: 'down', fill: proxy400, color: ink, shadow: ink },
    { id: 'github', label: 'View on GitHub', icon: 'out', fill: ink, color: white, shadow: proxy500 },
    { id: 'website', label: 'Website', icon: 'out', fill: white, color: ink, shadow: proxy500 },
    { id: 'discord', label: 'Discord', icon: 'out', fill: white, color: ink, shadow: proxy500 },
]
for (const spec of buttons) write(`button-${spec.id}.svg`, button(spec))

write('heading-features.svg', heading('RentnerProxy / Features', 'Your server! Your rules!'))
write('heading-product.svg', heading('Inside the product', 'This is what control looks like.'))
write('heading-apps.svg', heading('Optional apps · Marketplace soon', 'Add only what you need.'))
write('footer.svg', footer())
