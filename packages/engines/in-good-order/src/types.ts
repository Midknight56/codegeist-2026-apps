export interface RawImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel. */
  data: Uint8ClampedArray;
}

export type FileKind = 'pdf' | 'jpeg' | 'png' | 'heic' | 'other';
export type Status = 'pass' | 'fail' | 'cannot';
export type TestId = 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'T8' | 'T9' | 'T10';

export interface TestResult {
  id: TestId;
  status: Status;
  /** Plain words for the person: why it passed, failed or could not be told. */
  reason: string;
  /** The page a failure belongs to, counted from 1. */
  page?: number;
  /** Information only (T9 and "seen before"). Never fails a slot. */
  info?: string;
  /** The measured numbers, for the file detail screen and the bench. */
  data?: Record<string, number | string>;
}

export interface Settings {
  /** T5: Laplacian variance (on a picture scaled to 1000 px on its long side) under this is "blurred". */
  blurMinVariance: number;
  /** T5: a score from the least up to this is neither refused nor passed: "cannot tell", a person looks. On 150 real phone photos the score cannot tell the two apart there. */
  blurLookBelow: number;
  /** T6: the least long and short side of a picture, in pixels. */
  minLongSide: number;
  minShortSide: number;
  /** T4: the share of pixels that differ from the page's own background; under this the page is blank. */
  blankInkShare: number;
  /** T8: pictures whose hash differs in this many bits or fewer (of 256) count as nearly the same. */
  nearCopyMaxBits: number;
  /** A file over this size is tested in the browser only. */
  maxServerBytes: number;
  /** T9: a change date this many days after the creation date is reported. */
  savedAgainMinDays: number;
}

export interface Slot {
  id: string;
  name: string;
  required: boolean;
  /** Which kinds of file the slot takes. */
  kinds: ('pdf' | 'image')[];
  minPages?: number;
  /** Words in a file name or in the PDF's text that point to this slot. */
  keywords: string[];
}

export interface Seen {
  name: string;
  sha256: string;
  phash?: string;
  /** Set when the earlier file belongs to another request. */
  requestKey?: string;
  /** When that request's files were checked (ISO time). */
  at?: string;
}

export interface FileReport {
  name: string;
  kind: FileKind;
  bytes: number;
  sha256: string;
  phash?: string;
  pages?: number;
  results: TestResult[];
  /** fail if any test failed; cannot if none failed and one could not be told; else pass. */
  verdict: Status;
  failures: TestResult[];
  /** Text of the first pages, kept in memory for slot proposal only. Never stored. */
  textSample?: string;
  /** Sign lines for the agent, from T9 and "seen before". */
  infos: string[];
}
