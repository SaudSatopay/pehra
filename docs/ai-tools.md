# AI tools used

The hackathon rules allow AI coding tools and ask that they be listed.

| Tool | Used for |
|---|---|
| Claude Code (Anthropic), with Claude Fable 5.2 and, for the later part of the build, Claude Opus 5.5 | Research before the event: the rules, AWS limits for new accounts, frost science, existing warning services, design for people who cannot read. Writing the design and the build plan the night before. During the event: writing the code, the tests and the documentation, running them, and checking the pages in a browser at phone size. |
| Claude Code subagents (the same models) | Web research in parallel, and an independent review of the design and of the finished code. |

The drawings (the tie-dyed sky, the lantern, the mandana pictures) are SVG and canvas code written this way. No image generator was used, and no generated image is in the repository.

**What the AI does not do.** No language model runs in Pehra. Whether to warn a farmer is decided by plain, tested code in `engine/`, and every message is fixed text in both languages. The voice is Amazon Polly reading that text.

**Human work.** Choosing the idea, the region and the direction; the AWS account and the deployment; the Telegram bot; the video. Still to do by people: a Hindi speaker from the region reading every message aloud, and a test on a cheap Android phone outdoors.
