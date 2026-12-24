# AgentGuard-Sentinel

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25584962.svg)](https://doi.org/10.5281/zenodo.25584962)  
Live app: https://agentguard-sentinel.onrender.com

**If your AI agent is tricked or makes a mistake, how bad could it get, and what should you change first?**

AgentGuard-Sentinel is a free check for people who approve, buy or look after AI agents: AI programs that can act, not only answer. You describe the agent, and the app shows what could go wrong, which powers to remove, and what to fix first.

It is a research prototype by Prof Muthu Ramachandran, to accompany his Springer books *Guide to AI for Cybersecurity*. It is not a security test, a certificate or legal advice.

## Try it

Download the repository and open `index.html` in a web browser. Nothing needs to be installed. What you type is not saved or sent anywhere.

## What is in version 0.1

1. Describe your agent, or load one of five made-up examples
2. What could go wrong: the ten OWASP risks for AI agents, in plain words
3. Permission check: keep, narrow, add approval or remove
4. Dangerous combinations: powers that are safe alone but harmful together
5. Action plan and a report to download

Planned for version 0.2: a trap test for hidden instructions, a tamper-evident record of an agent's actions, and a trust score.

## Limits

The app checks your description, not the agent itself. Its scores have not yet been compared with experts' ratings, and a low score does not prove that an agent is safe.

## Tests

```
node tests/test_agents.js
python tests/test_browser.py
```

## Licence and credits

MIT licence. `js/core.js` and most of `css/style.css` are reused from [Trust-Sentinel](https://github.com/Muthuuk/Trust-Sentinel), MIT License, Copyright (c) 2026 Muthu Ramachandran, Forti5 Technologies Ltd. Risk names come from the [OWASP Top 10 for Agentic Applications 2026](https://genai.owasp.org/top-10-for-agentic-applications-2026/); the explanations are our own words.
