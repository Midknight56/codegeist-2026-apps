import { sampleComponents } from '@cg/engine-support-clock/fixtures';
import { savedProductLabels } from './labels';
export const SAMPLE_COMPONENTS: { name: string; product: string }[] = sampleComponents();
export const SAMPLE_PRODUCT_LABELS: string[] = savedProductLabels(SAMPLE_COMPONENTS.map((c) => c.product));
