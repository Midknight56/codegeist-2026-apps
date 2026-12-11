## Runtimes and base images (Support Clock)

Before you write or change a Dockerfile, a compose file, `.nvmrc`, `go.mod`, `package.json` engines or any file that names a runtime or a base image, call the Support Clock tool `check-a-file` (MCP server `support-clock-mcp`). Send the file name and the text of the file.

Obey the answer for each line:

- "Supported until <date>." Go on.
- "Do not start anything new on it. <Name> signed for <component> only, until <date>." Leave the existing line alone. For new work use the release the answer names after "Use".
- "Do not use. Support ended <date> and nobody has signed for it." Do not write it. Use the release the answer names after "Use". If the answer names none, stop and ask.
- "No end date is published. Ask before you start something on it." Stop and ask.

Never decide a date or a signature yourself. Quote the answer in your pull request description.
