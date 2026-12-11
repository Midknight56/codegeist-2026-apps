// The one message of a spent month, and the mark that lets a request move. Both the server and the screens read this file.

/** Shown by every screen, chat answer and tool once the month's use is spent. */
export const FAIR_USE_FULL = 'Monthly fair use reached. Checks start again next month. A request that was not checked can still move.';

/** The workflow rule in the manifest passes while a request carries this property with a date that is still to come. */
export const PAUSED_PROP = 'cg.iggo.paused';
