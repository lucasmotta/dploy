import { styleText } from "node:util";

type Format = Parameters<typeof styleText>[0];

/**
 * Style a string for the terminal using Node's built-in `util.styleText`.
 * Colors are automatically dropped when the output is not a TTY or when
 * NO_COLOR / NODE_DISABLE_COLORS is set.
 */
export function paint(text: string, ...formats: Extract<Format, string>[]): string {
  return formats.length ? styleText(formats, text) : text;
}
