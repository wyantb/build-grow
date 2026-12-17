## AI Disclosure

Code: yes (90+%)
Story text: no
Proofreading text/grammar: yes
Building/job/resource text: yes
Game design: mostly no (see below)
Balance: some yes (20% influence? It could infer things like resource values well enough based on the invariants I described)
Graphics/sound: N/A
UI design: yes
Particles UI: yes

Editorialized, that's: I'm a professional software engineer. Objectively, LLMs are orders of magnitude faster at reading and writing code than I can ever be. With the particular models I used (on OpenHands platform I started with Kimi/Minimax/mostly Qwen, later found GLM5.2 and never looked back...until OpenHands went down for a few weeks, ok fine claude let's go), on the other hand, I have actual taste (e.g. the number of times I had to correct the code it generated where it just hardcoded a line for wood, then stone, then ... for a generic mechanism that should be a loop...oy). So game design is largely my beast; early on before the AGENTS.md was solid and tests in place, AI was continually mangling decisions I made. But I did have prompts like "Hey brainstorm some ideas that could go between the iron age and steelworking", or "What resource could be the product of plays + discourse + manuscripts". Building, resource, and job text is a hodgepodge I'd have difficulty tracing the influence of each in; describing what a "copper miner" does for a tooltip is more of a chore than an interesting design decision to me. I did have it help me with tests like "invariant: every manufacturing job should produce at least 1.5x the value, at neutral species stats, of the resources consumed by it", invariants around trade, and then it could infer decent default values for things like resources' baseFactor, baseRarity. I'm still ultimately responsible for balance and shook out ultimate confirmed values via playtesting (e.g. steam engineer production was an _intentional_ wall, and even when I told AI to make the costs steep it wasn't nearly steep enough).

I do think Evolve Idle (I consider this a fork of that), Kittens Game, and Idling to Rule the Gods are the largest influences into the game you see. These influences feel far greater to me in the result than LLM's raw/latent knowledge space/reproduction of other games embedded in the LLM's weights. So, take it or leave it as you will. It's open source, so this is given back to the community in any case.
