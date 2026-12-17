import { writeHansCases, writeHansStrings } from './zh-hans';

/** src/i18n/zh-Hans.ts is generated and not committed; make sure it exists and is current before any test imports it. */
export default function setup(): void {
  writeHansStrings();
  writeHansCases();
}
