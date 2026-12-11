// The shared kit's names, re-exported from @cg/kit. numberWord belongs to this entry only.
export { plural, countList, numbersIn, unknownNumbers, SAMPLE_LABEL, SAMPLE_PROPERTY } from '@cg/kit';

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export const numberWord = (n: number): string => (n >= 0 && n <= 10 ? WORDS[n] : String(n));
