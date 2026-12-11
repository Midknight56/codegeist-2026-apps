export function judgesMarkdown(spec: {
  app: string;
  install: string[];
  sample: { step: string; expect: string }[];
  admin?: string[];
  remove: string;
}): string {
  const sections: string[] = [`# ${spec.app}`];

  const installLines = spec.install.map((step, i) => `${i + 1}. ${step}`);
  sections.push(['## Install', '', ...installLines].join('\n'));

  const sampleLines = spec.sample.map(
    (item, i) => `${i + 1}. ${item.step}\n   Expect: ${item.expect}`,
  );
  sections.push(['## Try the sample', '', ...sampleLines].join('\n'));

  if (spec.admin && spec.admin.length > 0) {
    const adminLines = spec.admin.map((step, i) => `${i + 1}. ${step}`);
    sections.push(['## Admin', '', ...adminLines].join('\n'));
  }

  sections.push(['## Remove the sample', '', spec.remove].join('\n'));

  return `${sections.join('\n\n')}\n`;
}
