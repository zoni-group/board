/**
 * Checks a lesson file the way Import lesson… does, without a browser: for coding agents and
 * scripts (`npm run check:lesson -- lesson.json`). Text is measured by estimate, so page
 * heights are close to, not exactly, what the board shows.
 */
import { parseLesson } from './lesson-format.ts';
import type { LessonIssue } from './lesson-format.ts';
import { LONG_PAGE, buildLessonBoard, layoutLessonPage, withAnswers } from './lesson-layout.ts';

export interface LessonCheck {
  /** 0: ready to import; 1: it would be refused; 2: it imports, with notes worth fixing. */
  code: 0 | 1 | 2;
  report: string[];
}

/** A stand-in canvas: about 0.55 em per character, 0.6 em in bold. */
export function estimatingContext(): CanvasRenderingContext2D {
  const ctx = {
    font: '16px sans-serif',
    save() {},
    restore() {},
    measureText(text: string) {
      const size = Number(/([\d.]+)px/.exec(ctx.font)?.[1] ?? 16);
      const em = /\bbold\b/.test(ctx.font) ? 0.6 : 0.55;
      return { width: [...text].length * size * em } as TextMetrics;
    },
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

export function checkLesson(
  input: string,
  describe: (issue: LessonIssue) => string,
  ctx: CanvasRenderingContext2D = estimatingContext()
): LessonCheck {
  const result = parseLesson(input);
  if (!result.ok)
    return {
      code: 1,
      report: [
        'Not importable. Fix these and check again:',
        ...result.issues.map((issue) => `  - ${describe(issue)}`),
      ],
    };
  const { lesson } = result;
  const { warnings } = buildLessonBoard(ctx, lesson, { fallbackName: 'Lesson', template: true });
  const notes = [...result.warnings, ...warnings];
  const pages = withAnswers(lesson);
  const report = [
    `"${lesson.title}": ${pages.length} page(s)` +
      (pages.length > lesson.pages.length ? `, the last one the answers made by the board` : ''),
    `Pages (one screen holds about ${LONG_PAGE} units):`,
    ...pages.map(
      (page, index) =>
        `  ${index + 1}. ${page.title || '(no title)'}: about ${Math.round(layoutLessonPage(ctx, page).height)}`
    ),
  ];
  if (notes.length)
    report.push(
      'Imports, with notes worth fixing:',
      ...notes.map((issue) => `  - ${describe(issue)}`)
    );
  else report.push('Ready to import.');
  return { code: notes.length ? 2 : 0, report };
}
