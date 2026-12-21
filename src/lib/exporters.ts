import PptxGenJS from 'pptxgenjs';
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { saveAs } from 'file-saver';
import { Citation, Presentation, QuizSet, ReportDoc, SlideItem } from '../types/forge';
import { getSlideTheme } from './themes';
import { sanitizeFilename } from './fileParser';

function formatCitationLine(c: Citation, idx: number): string {
  const parts = [`[${idx + 1}] ${c.title}`];
  if (c.locationRef) parts.push(`(${c.locationRef})`);
  if (c.url) parts.push(`— ${c.url}`);
  return parts.join(' ');
}

function stripHash(hex: string): string {
  return hex.replace('#', '');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function exportTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mime });
  saveAs(blob, sanitizeFilename(filename));
}

export function exportJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
  saveAs(blob, sanitizeFilename(filename));
}

/**
 * Exports a genuine editable 16:9 .pptx file with native text boxes, shapes,
 * charts, diagrams, speaker notes, and embedded images.
 */
export async function exportPresentationPptx(pres: Presentation): Promise<void> {
  const theme = getSlideTheme(pres.themeId);
  const accent = stripHash(pres.accentColor || theme.accent);
  const bg = stripHash(theme.bg);
  const surface = stripHash(theme.surface);
  const textCol = stripHash(theme.text);
  const muted = stripHash(theme.muted);
  const scale = pres.fontSizeScale || 1;
  const FONT = 'Arial';

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE'; // 13.333 x 7.5 in (16:9)
  pptx.title = pres.title;
  pptx.subject = pres.topic;
  pptx.author = 'FORGE AI';

  for (let idx = 0; idx < pres.slides.length; idx++) {
    const s: SlideItem = pres.slides[idx];
    const slide = pptx.addSlide();
    slide.background = { color: bg };
    const slideAccent = stripHash(s.accentOverride || pres.accentColor || theme.accent);

    // Subtle top hairline accent bar
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.08,
      fill: { color: slideAccent },
    });

    // Slide index footer
    if (s.layout !== 'title') {
      slide.addText(`${pres.title}  ·  ${idx + 1} / ${pres.slides.length}`, {
        x: 0.65,
        y: 7.0,
        w: 12,
        h: 0.35,
        fontFace: FONT,
        fontSize: 9,
        color: muted,
        align: 'right',
      });
    }

    if (s.speakerNotes) {
      slide.addNotes(s.speakerNotes);
    }

    if (s.layout === 'title' || s.layout === 'closing') {
      // Geometric accent block
      slide.addShape(pptx.ShapeType.rect, {
        x: 0.85,
        y: 2.05,
        w: 1.0,
        h: 0.1,
        fill: { color: slideAccent },
      });
      slide.addText(s.title, {
        x: 0.85,
        y: 2.35,
        w: 11.4,
        h: 1.6,
        fontFace: FONT,
        fontSize: Math.round(42 * scale),
        bold: true,
        color: textCol,
        valign: 'top',
      });
      if (s.subtitle || s.bullets.length > 0) {
        slide.addText(s.subtitle || s.bullets.join('\n'), {
          x: 0.85,
          y: 4.1,
          w: 9.8,
          h: 1.2,
          fontFace: FONT,
          fontSize: Math.round(18 * scale),
          color: muted,
        });
      }
      if (s.imageUrl && s.imageUrl.startsWith('data:image/') && !s.imageUrl.startsWith('data:image/svg')) {
        try {
          slide.addImage({
            data: s.imageUrl,
            x: 8.6,
            y: 1.6,
            w: 4.1,
            h: 3.1,
            sizing: { type: 'cover', w: 4.1, h: 3.1 },
          });
        } catch {
          // Skip invalid image safely instead of failing PPTX export
        }
      }
      continue;
    }

    // Standard header
    slide.addText(s.title, {
      x: 0.65,
      y: 0.48,
      w: 12.0,
      h: 0.72,
      fontFace: FONT,
      fontSize: Math.round(27 * scale),
      bold: true,
      color: textCol,
    });
    if (s.subtitle) {
      slide.addText(s.subtitle, {
        x: 0.65,
        y: 1.15,
        w: 12.0,
        h: 0.4,
        fontFace: FONT,
        fontSize: Math.round(14 * scale),
        color: muted,
      });
    }

    const topY = s.subtitle ? 1.75 : 1.45;

    if (s.layout === 'quote') {
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 1.2,
        y: 2.1,
        w: 10.9,
        h: 3.3,
        fill: { color: surface },
        line: { color: slideAccent, width: 1 },
        rectRadius: 0.14,
      });
      slide.addText(`“${s.bullets.join(' ') || s.subtitle || s.title}”`, {
        x: 1.8,
        y: 2.55,
        w: 9.7,
        h: 2.4,
        fontFace: FONT,
        fontSize: Math.round(24 * scale),
        italic: true,
        color: textCol,
        align: 'center',
        valign: 'middle',
      });
      continue;
    }

    if (s.layout === 'metrics' && s.metrics && s.metrics.length > 0) {
      const count = Math.min(4, s.metrics.length);
      const gap = 0.35;
      const cardW = (12.0 - gap * (count - 1)) / count;
      s.metrics.slice(0, 4).forEach((m, i) => {
        const x = 0.65 + i * (cardW + gap);
        slide.addShape(pptx.ShapeType.roundRect, {
          x,
          y: topY + 0.35,
          w: cardW,
          h: 2.2,
          fill: { color: surface },
          line: { color: muted, width: 0.5 },
          rectRadius: 0.1,
        });
        slide.addText(m.value, {
          x: x + 0.25,
          y: topY + 0.7,
          w: cardW - 0.5,
          h: 0.9,
          fontFace: FONT,
          fontSize: Math.round(34 * scale),
          bold: true,
          color: slideAccent,
          align: 'center',
        });
        slide.addText(m.label, {
          x: x + 0.25,
          y: topY + 1.65,
          w: cardW - 0.5,
          h: 0.7,
          fontFace: FONT,
          fontSize: Math.round(13 * scale),
          color: textCol,
          align: 'center',
        });
      });
      if (s.bullets.length > 0) {
        slide.addText(
          s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
          {
            x: 0.65,
            y: topY + 2.95,
            w: 12.0,
            h: 2.2,
            fontFace: FONT,
            fontSize: Math.round(15 * scale),
            color: muted,
            paraSpaceAfter: 8,
          }
        );
      }
      continue;
    }

    if (s.layout === 'two-column') {
      // Left column
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 0.65,
        y: topY,
        w: 5.8,
        h: 4.95,
        fill: { color: surface },
        rectRadius: 0.1,
      });
      slide.addText(
        s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
        {
          x: 0.95,
          y: topY + 0.35,
          w: 5.2,
          h: 4.3,
          fontFace: FONT,
          fontSize: Math.round(15.5 * scale),
          color: textCol,
          paraSpaceAfter: 10,
          valign: 'top',
        }
      );

      // Right column
      slide.addShape(pptx.ShapeType.roundRect, {
        x: 6.85,
        y: topY,
        w: 5.8,
        h: 4.95,
        fill: { color: surface },
        rectRadius: 0.1,
      });
      if (s.rightColumnTitle) {
        slide.addText(s.rightColumnTitle, {
          x: 7.15,
          y: topY + 0.25,
          w: 5.2,
          h: 0.45,
          fontFace: FONT,
          fontSize: Math.round(16 * scale),
          bold: true,
          color: slideAccent,
        });
      }
      slide.addText(
        (s.rightColumnBullets ?? []).map((b) => ({
          text: b,
          options: { bullet: true, breakLine: true },
        })),
        {
          x: 7.15,
          y: topY + (s.rightColumnTitle ? 0.78 : 0.35),
          w: 5.2,
          h: 3.9,
          fontFace: FONT,
          fontSize: Math.round(15.5 * scale),
          color: textCol,
          paraSpaceAfter: 10,
          valign: 'top',
        }
      );
      continue;
    }

    if (s.layout === 'timeline' && s.diagramNodes && s.diagramNodes.length > 0) {
      const nodes = s.diagramNodes.slice(0, 4);
      const gap = 0.3;
      const boxW = (12.0 - gap * (nodes.length - 1)) / nodes.length;
      nodes.forEach((n, i) => {
        const x = 0.65 + i * (boxW + gap);
        slide.addShape(pptx.ShapeType.roundRect, {
          x,
          y: topY + 0.4,
          w: boxW,
          h: 3.6,
          fill: { color: surface },
          line: { color: slideAccent, width: 1 },
          rectRadius: 0.1,
        });
        slide.addText(`0${i + 1}`, {
          x: x + 0.25,
          y: topY + 0.65,
          w: boxW - 0.5,
          h: 0.5,
          fontFace: FONT,
          fontSize: Math.round(22 * scale),
          bold: true,
          color: slideAccent,
        });
        slide.addText(n.title, {
          x: x + 0.25,
          y: topY + 1.25,
          w: boxW - 0.5,
          h: 0.65,
          fontFace: FONT,
          fontSize: Math.round(16 * scale),
          bold: true,
          color: textCol,
        });
        slide.addText(n.detail, {
          x: x + 0.25,
          y: topY + 1.95,
          w: boxW - 0.5,
          h: 1.75,
          fontFace: FONT,
          fontSize: Math.round(13.5 * scale),
          color: muted,
        });
      });
      continue;
    }

    // visual-right or bullets with optional visual panel
    const hasVisual =
      s.visualType === 'image' && s.imageUrl
        ? true
        : s.visualType === 'chart' && (s.chartData?.length ?? 0) > 0
          ? true
          : (s.visualType === 'svg-flow' || s.visualType === 'svg-grid') &&
              (s.diagramNodes?.length ?? 0) > 0
            ? true
            : false;

    const textW = hasVisual ? 6.1 : 11.8;

    slide.addText(
      s.bullets.map((b) => ({ text: b, options: { bullet: true, breakLine: true } })),
      {
        x: 0.65,
        y: topY + 0.15,
        w: textW,
        h: 4.9,
        fontFace: FONT,
        fontSize: Math.round(17 * scale),
        color: textCol,
        paraSpaceAfter: 12,
        valign: 'top',
      }
    );

    if (hasVisual) {
      if (s.visualType === 'image' && s.imageUrl && s.imageUrl.startsWith('data:image/') && !s.imageUrl.startsWith('data:image/svg')) {
        try {
          slide.addImage({
            data: s.imageUrl,
            x: 7.1,
            y: topY + 0.15,
            w: 5.55,
            h: 4.3,
            sizing: { type: 'contain', w: 5.55, h: 4.3 },
          });
        } catch {
          // Skip invalid image safely instead of failing PPTX export
        }
      } else if (s.visualType === 'chart' && s.chartData && s.chartData.length > 0) {
        slide.addChart(
          pptx.ChartType.bar,
          [
            {
              name: s.title,
              labels: s.chartData.map((d) => d.label),
              values: s.chartData.map((d) => d.value),
            },
          ],
          {
            x: 7.05,
            y: topY + 0.2,
            w: 5.65,
            h: 4.2,
            barDir: 'col',
            chartColors: [slideAccent],
            showLegend: false,
            showValue: true,
            valAxisLabelColor: muted,
            catAxisLabelColor: textCol,
          }
        );
      } else if (s.diagramNodes && s.diagramNodes.length > 0) {
        const nodes = s.diagramNodes.slice(0, 4);
        const hBox = 0.96;
        const gapY = 0.2;
        nodes.forEach((n, i) => {
          const y = topY + 0.2 + i * (hBox + gapY);
          slide.addShape(pptx.ShapeType.roundRect, {
            x: 7.15,
            y,
            w: 5.5,
            h: hBox,
            fill: { color: surface },
            line: { color: accent, width: 0.75 },
            rectRadius: 0.08,
          });
          slide.addText(n.title, {
            x: 7.4,
            y: y + 0.12,
            w: 5.0,
            h: 0.34,
            fontFace: FONT,
            fontSize: Math.round(13.5 * scale),
            bold: true,
            color: slideAccent,
          });
          slide.addText(n.detail, {
            x: 7.4,
            y: y + 0.46,
            w: 5.0,
            h: 0.42,
            fontFace: FONT,
            fontSize: Math.round(11.5 * scale),
            color: muted,
          });
        });
      }
    }
  }

  if (pres.citations && pres.citations.length > 0) {
    const citSlide = pptx.addSlide();
    citSlide.background = { color: bg };
    citSlide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.333,
      h: 0.08,
      fill: { color: accent },
    });
    citSlide.addText('Nguồn trích dẫn gốc', {
      x: 0.65,
      y: 0.52,
      w: 12.0,
      h: 0.65,
      fontFace: FONT,
      fontSize: Math.round(26 * scale),
      bold: true,
      color: textCol,
    });
    citSlide.addText(
      pres.citations.map((c, ci) => ({
        text: formatCitationLine(c, ci),
        options: { bullet: false, breakLine: true },
      })),
      {
        x: 0.65,
        y: 1.4,
        w: 12.0,
        h: 5.3,
        fontFace: FONT,
        fontSize: Math.round(13 * scale),
        color: muted,
        paraSpaceAfter: 8,
        valign: 'top',
      }
    );
  }

  await pptx.writeFile({ fileName: `${sanitizeFilename(pres.title)}.pptx` });
}

/**
 * Exports a standalone interactive 16:9 HTML presentation with keyboard navigation.
 */
export function exportPresentationHtml(pres: Presentation): void {
  const theme = getSlideTheme(pres.themeId);
  const accent = pres.accentColor || theme.accent;

  const slidesHtml = pres.slides
    .map((s, idx) => {
      const bullets = s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('');
      const rightBullets = (s.rightColumnBullets ?? []).map((b) => `<li>${escapeHtml(b)}</li>`).join('');
      const metricsHtml = (s.metrics ?? [])
        .map(
          (m) =>
            `<div class="metric"><div class="metric-val">${escapeHtml(m.value)}</div><div class="metric-lbl">${escapeHtml(m.label)}</div></div>`
        )
        .join('');
      const nodesHtml = (s.diagramNodes ?? [])
        .map(
          (n, i) =>
            `<div class="node"><span class="node-num">0${i + 1}</span><strong>${escapeHtml(n.title)}</strong><p>${escapeHtml(n.detail)}</p></div>`
        )
        .join('');
      const chartHtml =
        s.visualType === 'chart' && s.chartData?.length
          ? (() => {
              const max = Math.max(...s.chartData.map((d) => Math.abs(d.value)), 1);
              return `<div class="chart">${s.chartData
                .map(
                  (d) =>
                    `<div class="bar-row"><span class="bar-lbl">${escapeHtml(d.label)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.round((Math.abs(d.value) / max) * 100)}%"></div></div><span class="bar-val">${d.value}</span></div>`
                )
                .join('')}</div>`;
            })()
          : '';
      const imgHtml =
        s.imageUrl && s.imageUrl.startsWith('data:image/')
          ? `<img class="slide-img" src="${s.imageUrl}" alt="${escapeHtml(s.title)}" />`
          : '';

      let bodyHtml = '';
      if (s.layout === 'title' || s.layout === 'closing') {
        bodyHtml = `<div class="center-layout"><div class="accent-bar"></div><h1>${escapeHtml(s.title)}</h1>${s.subtitle ? `<p class="lead">${escapeHtml(s.subtitle)}</p>` : ''}${bullets ? `<ul class="bullets">${bullets}</ul>` : ''}${imgHtml}</div>`;
      } else if (s.layout === 'metrics') {
        bodyHtml = `<h2>${escapeHtml(s.title)}</h2>${s.subtitle ? `<p class="sub">${escapeHtml(s.subtitle)}</p>` : ''}<div class="metrics-grid">${metricsHtml}</div>${bullets ? `<ul class="bullets">${bullets}</ul>` : ''}`;
      } else if (s.layout === 'two-column') {
        bodyHtml = `<h2>${escapeHtml(s.title)}</h2><div class="two-col"><div class="panel"><ul class="bullets">${bullets}</ul></div><div class="panel">${s.rightColumnTitle ? `<h3>${escapeHtml(s.rightColumnTitle)}</h3>` : ''}<ul class="bullets">${rightBullets}</ul></div></div>`;
      } else if (s.layout === 'quote') {
        bodyHtml = `<h2>${escapeHtml(s.title)}</h2><blockquote class="quote">“${escapeHtml(s.bullets.join(' ') || s.subtitle || '')}”</blockquote>`;
      } else if (s.layout === 'timeline') {
        bodyHtml = `<h2>${escapeHtml(s.title)}</h2><div class="timeline-grid">${nodesHtml}</div>`;
      } else {
        const right = imgHtml || chartHtml || (nodesHtml ? `<div class="nodes-col">${nodesHtml}</div>` : '');
        bodyHtml = `<h2>${escapeHtml(s.title)}</h2>${s.subtitle ? `<p class="sub">${escapeHtml(s.subtitle)}</p>` : ''}<div class="${right ? 'split' : 'single'}"><ul class="bullets">${bullets}</ul>${right ? `<div class="visual">${right}</div>` : ''}</div>`;
      }

      return `<section class="slide ${idx === 0 ? 'active' : ''}" data-index="${idx}" data-notes="${escapeHtml(s.speakerNotes || '')}">${bodyHtml}<div class="footer">${escapeHtml(pres.title)} · ${idx + 1} / ${pres.slides.length}</div></section>`;
    })
    .join('\n');

  const citationsSlideHtml =
    pres.citations && pres.citations.length > 0
      ? `<section class="slide" data-index="${pres.slides.length}" data-notes="Danh sách nguồn trích dẫn gốc được bảo toàn từ gói tin NEXUS AI."><h2>Nguồn trích dẫn gốc</h2><ul class="bullets">${pres.citations
          .map((c, ci) => {
            const safeTitle = escapeHtml(c.title);
            const loc = c.locationRef ? ` <span style="opacity:.75;font-family:monospace">(${escapeHtml(c.locationRef)})</span>` : '';
            const safeUrl =
              c.url && /^https?:\/\//i.test(c.url)
                ? ` — <a href="${escapeHtml(c.url)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent)">${escapeHtml(c.url)}</a>`
                : '';
            return `<li><strong>[${ci + 1}]</strong> ${safeTitle}${loc}${safeUrl}</li>`;
          })
          .join('')}</ul><div class="footer">${escapeHtml(pres.title)} · Nguồn trích dẫn</div></section>`
      : '';

  const html = `<!doctype html>
<html lang="${pres.language}">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>${escapeHtml(pres.title)}</title>
<style>
  :root { --bg: ${theme.bg}; --surface: ${theme.surface}; --text: ${theme.text}; --muted: ${theme.muted}; --accent: ${accent}; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #07090d; color: var(--text); font-family: "Be Vietnam Pro", "Plus Jakarta Sans", system-ui, sans-serif; min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 16px; }
  .stage { width: min(1280px, 100%); aspect-ratio: 16/9; background: var(--bg); position: relative; overflow: hidden; border: 1px solid rgba(255,255,255,0.12); border-radius: 10px; box-shadow: 0 24px 60px rgba(0,0,0,0.45); }
  .slide { position: absolute; inset: 0; padding: 56px 64px 48px; display: none; flex-direction: column; justify-content: flex-start; border-top: 5px solid var(--accent); }
  .slide.active { display: flex; }
  .center-layout { margin: auto 0; max-width: 82%; }
  .accent-bar { width: 72px; height: 5px; background: var(--accent); margin-bottom: 24px; }
  h1 { font-size: clamp(28px, 4vw, 54px); line-height: 1.15; margin-bottom: 18px; }
  h2 { font-size: clamp(22px, 2.8vw, 36px); margin-bottom: 12px; }
  h3 { font-size: 18px; color: var(--accent); margin-bottom: 12px; }
  .lead { font-size: clamp(16px, 1.8vw, 22px); color: var(--muted); line-height: 1.5; }
  .sub { font-size: 16px; color: var(--muted); margin-bottom: 20px; }
  .bullets { list-style: none; display: grid; gap: 14px; margin-top: 12px; font-size: clamp(14px, 1.5vw, 20px); line-height: 1.45; }
  .bullets li { padding-left: 20px; position: relative; }
  .bullets li::before { content: ""; position: absolute; left: 0; top: 0.6em; width: 7px; height: 7px; border-radius: 2px; background: var(--accent); }
  .split { display: grid; grid-template-columns: 1.1fr 1fr; gap: 32px; flex: 1; align-items: center; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; flex: 1; margin-top: 12px; }
  .panel { background: var(--surface); border: 1px solid rgba(148,163,184,0.2); border-radius: 10px; padding: 24px; }
  .metrics-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin: 20px 0; }
  .metric { background: var(--surface); border: 1px solid rgba(148,163,184,0.2); border-radius: 10px; padding: 24px; text-align: center; }
  .metric-val { font-size: 38px; font-weight: 700; color: var(--accent); margin-bottom: 8px; }
  .metric-lbl { font-size: 14px; color: var(--muted); }
  .timeline-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-top: 24px; }
  .node { background: var(--surface); border: 1px solid rgba(148,163,184,0.22); border-radius: 10px; padding: 16px; }
  .node-num { color: var(--accent); font-weight: 700; font-size: 13px; display: block; margin-bottom: 6px; }
  .node p { color: var(--muted); font-size: 13px; margin-top: 6px; line-height: 1.4; }
  .nodes-col { display: grid; gap: 12px; }
  .slide-img { max-width: 100%; max-height: 360px; object-fit: contain; border-radius: 8px; margin-inline: auto; display: block; }
  .quote { margin: auto 0; background: var(--surface); border: 1px solid var(--accent); border-radius: 12px; padding: 40px; font-size: clamp(20px, 2.4vw, 30px); font-style: italic; text-align: center; line-height: 1.5; }
  .chart { display: grid; gap: 14px; background: var(--surface); padding: 22px; border-radius: 10px; }
  .bar-row { display: grid; grid-template-columns: 110px 1fr 48px; align-items: center; gap: 10px; font-size: 13px; }
  .bar-track { height: 12px; background: rgba(148,163,184,0.2); border-radius: 99px; overflow: hidden; }
  .bar-fill { height: 100%; background: var(--accent); border-radius: 99px; }
  .bar-val { text-align: right; font-variant-numeric: tabular-nums; }
  .footer { position: absolute; right: 28px; bottom: 16px; font-size: 12px; color: var(--muted); }
  .controls { margin-top: 14px; display: flex; gap: 10px; align-items: center; color: #cbd5e1; font-size: 13px; }
  button { background: #1e293b; color: #f8fafc; border: 1px solid rgba(255,255,255,0.14); padding: 8px 16px; border-radius: 8px; cursor: pointer; }
  button:hover { background: var(--accent); }
  #notesBox { margin-top: 10px; width: min(1280px, 100%); background: #111827; color: #cbd5e1; padding: 12px 16px; border-radius: 8px; font-size: 13px; display: none; }
  @media print {
    body { background: #fff; padding: 0; }
    .controls, #notesBox { display: none !important; }
    .stage { border: none; box-shadow: none; width: 100%; aspect-ratio: auto; }
    .slide { position: relative; display: flex !important; page-break-after: always; aspect-ratio: 16/9; }
  }
</style>
</head>
<body>
  <div class="stage">${slidesHtml}${citationsSlideHtml}</div>
  <div class="controls">
    <button onclick="prev()">← Trước</button>
    <span id="counter">1 / ${pres.slides.length + (citationsSlideHtml ? 1 : 0)}</span>
    <button onclick="next()">Tiếp →</button>
    <button onclick="toggleNotes()">Ghi chú</button>
  </div>
  <div id="notesBox"></div>
<script>
  const slides = Array.from(document.querySelectorAll('.slide'));
  let i = 0;
  function show(n) {
    i = (n + slides.length) % slides.length;
    slides.forEach((el, idx) => el.classList.toggle('active', idx === i));
    document.getElementById('counter').textContent = (i + 1) + ' / ' + slides.length;
    document.getElementById('notesBox').textContent = slides[i].dataset.notes || 'Không có ghi chú thuyết trình.';
  }
  function next() { show(i + 1); }
  function prev() { show(i - 1); }
  function toggleNotes() {
    const b = document.getElementById('notesBox');
    b.style.display = b.style.display === 'block' ? 'none' : 'block';
    b.textContent = slides[i].dataset.notes || 'Không có ghi chú thuyết trình.';
  }
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === ' ') next();
    if (e.key === 'ArrowLeft') prev();
  });
</script>
</body>
</html>`;

  exportTextFile(`${pres.title}.html`, html, 'text/html;charset=utf-8');
}

/**
 * Exports a ReportDoc as a real editable Microsoft Word (.docx) file.
 */
export async function exportReportDocx(report: ReportDoc): Promise<void> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({
      text: report.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 120 },
    }),
    new Paragraph({
      children: [new TextRun({ text: report.subtitle, italics: true, color: '475569', size: 24 })],
      spacing: { after: 180 },
    }),
    new Paragraph({
      children: [
        new TextRun({
          text: `Tác giả: ${report.author}  ·  Cập nhật: ${new Date(report.updatedAt).toLocaleDateString('vi-VN')}`,
          color: '64748B',
          size: 20,
        }),
      ],
      spacing: { after: 320 },
      border: { bottom: { color: 'CBD5E1', space: 8, style: BorderStyle.SINGLE, size: 6 } },
    }),
    new Paragraph({
      text: report.language === 'vi' ? 'Tóm tắt điều hành' : 'Executive Summary',
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 240, after: 120 },
    }),
    new Paragraph({
      text: report.executiveSummary,
      spacing: { after: 260 },
    }),
    new Paragraph({
      text: report.language === 'vi' ? 'Mục lục' : 'Table of Contents',
      heading: HeadingLevel.HEADING_1,
      spacing: { before: 200, after: 120 },
    }),
  ];

  report.sections.forEach((sec, i) => {
    children.push(
      new Paragraph({
        text: `${i + 1}. ${sec.heading}`,
        spacing: { after: 60 },
      })
    );
  });

  report.sections.forEach((sec, i) => {
    children.push(
      new Paragraph({
        text: `${i + 1}. ${sec.heading}`,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 320, after: 120 },
      })
    );

    const lines = sec.content.split('\n');
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (trimmed.startsWith('### ')) {
        children.push(
          new Paragraph({ text: trimmed.slice(4), heading: HeadingLevel.HEADING_3, spacing: { before: 180, after: 80 } })
        );
      } else if (trimmed.startsWith('## ')) {
        children.push(
          new Paragraph({ text: trimmed.slice(3), heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 90 } })
        );
      } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
        children.push(
          new Paragraph({
            text: trimmed.slice(2).replace(/\*\*/g, ''),
            bullet: { level: 0 },
            spacing: { after: 60 },
          })
        );
      } else {
        children.push(
          new Paragraph({
            text: trimmed.replace(/\*\*/g, ''),
            spacing: { after: 110 },
          })
        );
      }
    }

    if (sec.table && sec.table.headers.length > 0) {
      children.push(
        new Paragraph({
          children: [new TextRun({ text: sec.table.caption, bold: true, size: 20, color: '1E293B' })],
          spacing: { before: 180, after: 80 },
        })
      );
      const headerRow = new TableRow({
        children: sec.table.headers.map(
          (h) =>
            new TableCell({
              shading: { fill: 'E2E8F0' },
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  children: [new TextRun({ text: h, bold: true, size: 20 })],
                }),
              ],
            })
        ),
      });
      const bodyRows = sec.table.rows.map(
        (r) =>
          new TableRow({
            children: sec.table!.headers.map(
              (_h, ci) =>
                new TableCell({
                  children: [new Paragraph({ text: r[ci] ?? '' })],
                })
            ),
          })
      );
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [headerRow, ...bodyRows],
        })
      );
    }

    if (sec.chart && sec.chart.data.length > 0) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: `Biểu đồ dữ liệu: ${sec.chart.title}${sec.chart.unit ? ` (${sec.chart.unit})` : ''}`,
              bold: true,
              size: 20,
            }),
          ],
          spacing: { before: 180, after: 80 },
        })
      );
      const chartTable = new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                shading: { fill: 'EFF6FF' },
                children: [new Paragraph({ children: [new TextRun({ text: 'Hạng mục', bold: true })] })],
              }),
              new TableCell({
                shading: { fill: 'EFF6FF' },
                children: [new Paragraph({ children: [new TextRun({ text: sec.chart.primaryLabel || 'Giá trị', bold: true })] })],
              }),
            ],
          }),
          ...sec.chart.data.map(
            (d) =>
              new TableRow({
                children: [
                  new TableCell({ children: [new Paragraph({ text: d.name })] }),
                  new TableCell({
                    children: [new Paragraph({ text: `${d.value}${sec.chart?.unit ? ` ${sec.chart.unit}` : ''}` })],
                  }),
                ],
              })
          ),
        ],
      });
      children.push(chartTable);
    }
  });

  if (report.citations && report.citations.length > 0) {
    children.push(
      new Paragraph({
        text: report.language === 'vi' ? 'Nguồn trích dẫn gốc' : 'Original Citations',
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 320, after: 120 },
      })
    );
    report.citations.forEach((c, ci) => {
      children.push(
        new Paragraph({
          text: formatCitationLine(c, ci),
          spacing: { after: 70 },
        })
      );
    });
  }

  const doc = new Document({
    sections: [{ children }],
  });
  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${sanitizeFilename(report.title)}.docx`);
}

export function exportReportMarkdown(report: ReportDoc): void {
  const parts: string[] = [
    `# ${report.title}`,
    `*${report.subtitle}*`,
    '',
    `**Tác giả:** ${report.author} | **Cập nhật:** ${new Date(report.updatedAt).toLocaleDateString('vi-VN')}`,
    '',
    '## Tóm tắt điều hành',
    report.executiveSummary,
    '',
    '## Mục lục',
    ...report.sections.map((s, i) => `${i + 1}. ${s.heading}`),
    '',
  ];

  report.sections.forEach((sec, i) => {
    parts.push(`## ${i + 1}. ${sec.heading}`, '', sec.content, '');
    if (sec.table?.headers.length) {
      parts.push(`**${sec.table.caption}**`, '');
      parts.push(`| ${sec.table.headers.join(' | ')} |`);
      parts.push(`| ${sec.table.headers.map(() => '---').join(' | ')} |`);
      sec.table.rows.forEach((r) => {
        parts.push(`| ${sec.table!.headers.map((_h, ci) => r[ci] ?? '').join(' | ')} |`);
      });
      parts.push('');
    }
    if (sec.chart?.data.length) {
      parts.push(`**Dữ liệu biểu đồ: ${sec.chart.title}**`, '');
      parts.push(`| Hạng mục | ${sec.chart.primaryLabel} |`);
      parts.push('| --- | --- |');
      sec.chart.data.forEach((d) => parts.push(`| ${d.name} | ${d.value}${sec.chart?.unit ? ` ${sec.chart.unit}` : ''} |`));
      parts.push('');
    }
  });

  if (report.citations && report.citations.length > 0) {
    parts.push('## Nguồn trích dẫn gốc', '');
    report.citations.forEach((c, ci) => {
      const link = c.url && /^https?:\/\//i.test(c.url) ? `[${c.title}](${c.url})` : c.title;
      const loc = c.locationRef ? ` · \`${c.locationRef}\`` : '';
      parts.push(`${ci + 1}. ${link}${loc}`);
    });
    parts.push('');
  }

  exportTextFile(`${report.title}.md`, parts.join('\n'), 'text/markdown;charset=utf-8');
}

export function exportQuizMarkdown(quiz: QuizSet): void {
  const lines: string[] = [`# ${quiz.title}`, `Độ khó: ${quiz.difficulty}`, '', '## Câu hỏi'];
  quiz.questions.forEach((q, i) => {
    lines.push(`### Câu ${i + 1}: ${q.prompt}`);
    if (q.options?.length) {
      q.options.forEach((o, oi) => lines.push(`- ${String.fromCharCode(65 + oi)}. ${o}`));
    }
    lines.push('', `> **Đáp án:** ${q.correctAnswer}`, `> **Giải thích:** ${q.explanation}`, '');
  });
  if (quiz.flashcards.length) {
    lines.push('## Flashcards');
    quiz.flashcards.forEach((c, i) => {
      lines.push(`- **Thẻ ${i + 1}:** ${c.front} → ${c.back}`);
    });
  }
  if (quiz.citations && quiz.citations.length > 0) {
    lines.push('', '## Nguồn trích dẫn gốc');
    quiz.citations.forEach((c, ci) => {
      const link = c.url && /^https?:\/\//i.test(c.url) ? `[${c.title}](${c.url})` : c.title;
      const loc = c.locationRef ? ` · \`${c.locationRef}\`` : '';
      lines.push(`${ci + 1}. ${link}${loc}`);
    });
  }
  exportTextFile(`${quiz.title}.md`, lines.join('\n'), 'text/markdown;charset=utf-8');
}

export async function exportQuizDocx(quiz: QuizSet): Promise<void> {
  const children: Paragraph[] = [
    new Paragraph({ text: quiz.title, heading: HeadingLevel.TITLE, spacing: { after: 180 } }),
    new Paragraph({ text: `Chủ đề: ${quiz.topic}  ·  Độ khó: ${quiz.difficulty}`, spacing: { after: 220 } }),
    new Paragraph({ text: 'Phần I — Đề kiểm tra', heading: HeadingLevel.HEADING_1, spacing: { after: 120 } }),
  ];
  quiz.questions.forEach((q, i) => {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: `Câu ${i + 1}: ${q.prompt}`, bold: true })],
        spacing: { before: 140, after: 80 },
      })
    );
    if (q.options?.length) {
      q.options.forEach((o, oi) => {
        children.push(new Paragraph({ text: `${String.fromCharCode(65 + oi)}. ${o}`, spacing: { after: 40 } }));
      });
    } else {
      children.push(new Paragraph({ text: 'Trả lời: ....................................................................................', spacing: { after: 120 } }));
    }
  });
  children.push(new Paragraph({ text: 'Phần II — Đáp án & Giải thích', heading: HeadingLevel.HEADING_1, spacing: { before: 320, after: 120 } }));
  quiz.questions.forEach((q, i) => {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `Câu ${i + 1}: ${q.correctAnswer} — `, bold: true }),
          new TextRun({ text: q.explanation }),
        ],
        spacing: { after: 80 },
      })
    );
  });
  if (quiz.citations && quiz.citations.length > 0) {
    children.push(
      new Paragraph({ text: 'Phần III — Nguồn trích dẫn gốc', heading: HeadingLevel.HEADING_1, spacing: { before: 320, after: 120 } })
    );
    quiz.citations.forEach((c, ci) => {
      children.push(new Paragraph({ text: formatCitationLine(c, ci), spacing: { after: 70 } }));
    });
  }
  const doc = new Document({ sections: [{ children }] });
  const blob = await Packer.toBlob(doc);
  saveAs(blob, `${sanitizeFilename(quiz.title)}.docx`);
}
