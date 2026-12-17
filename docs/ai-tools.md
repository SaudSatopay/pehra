# AI tools used

The hackathon rules allow AI coding tools and ask that they be listed.

| Tool | Used for |
|---|---|
| Claude Code (Anthropic), model Claude Fable 5.2 | Research before the event (rules, past winners, AWS limits, frost science, existing warning services, low-literacy interface research). Writing the design and the build plan the night before. During the event: writing code and tests, running them, writing documentation. |
| Claude Code subagents (same model) | Parallel web research and independent review of the design and of the code. |

What the AI did not do: decide whether to alert a farmer. That decision is made by plain, tested code in `engine/`. If a language model is used at run time at all, it only rewords a message, behind a switch, and its output is checked against the facts before use.

Human work: choosing the idea, the calls to growers and extension staff, the Hindi read-through, the AWS account, the video.
