# Light link, PLL and TIA in 3D

An interactive 3D reference for high-speed analog circuits, from system level down to transistor level.
It runs in the browser with no build step.

**Live page:** https://claude.ai/artifact/CZpt4yriHJ1Vh4eN482Z7W

## Inspiration

This project grew out of a report I wrote: *Wideband Trans-Impedance Amplifier Design*, my final project report for
ESE 5720 (Analog Integrated Circuits) at the University of Pennsylvania, Fall 2025. That design is a 45 nm CMOS
transimpedance amplifier with a common-gate input, six resistively loaded differential stages and source-follower
outputs. The "Inside the TIA" view redraws that schematic device for device, with the device names and the DC
operating point from the report's schematic.

I wanted a way to see how such a circuit fits into a whole optical link, and to understand each block at more than
one level. Everything else here was built around that idea.

## What is in it

| View | What it shows |
|---|---|
| The link | A bit travelling through an optical link: PLL, micro-ring modulator, fiber, photodiode, TIA, equalizer, latch and clock recovery. System level. |
| Inside the PLL | A live charge-pump PLL you can lock, kick or break. Each block (phase-frequency detector, charge pump, loop filter, VCO, divider, buffer) opens to its transistor-level schematic. |
| Inside the TIA | Two designs: the open-loop common-gate design from the report, and a textbook shunt-feedback TIA for comparison. Both open to transistor level. |
| How small is it | A zoom from a fingernail to an atom, with a chip, a PLL, a TIA and a transistor at true relative size. |

Each block has a plain-language explanation, the key formula, what goes wrong, and interview-style questions with answers.

## Three levels

- **System level:** blocks and the signals between them.
- **Transistor level:** the schematic inside one block.
- **Physical level:** the real devices on silicon and their true sizes.

## Run it

Serve the folder with any static file server and open `index.html`:

```bash
python3 -m http.server 8000
```

It loads three.js r128 from a CDN, so it needs an internet connection. `DIST.md` lists the files the page needs at run time.

## Limits

- The simulations are simplified behavioural and small-signal models, slowed down enormously. Values are typical, not from any product.
- The moving signals in the TIA view come from that generic model, not from the report's operating point.
- It was tested in headless Chrome only.

## Layout

- `index.html`, `shell.js`, `style.css`: the page, tabs and routing
- `scene.js`, `app.js`, `steps.js`, `model.js`: the link view
- `fx/`: shared 3D kit (renderer, glow, schematic symbols, camera, picking)
- `pll/`: PLL simulation, text, scene and circuits
- `tia/`: TIA model, text, scene and circuits
- `scale/`: the size view
- `tools/`: headless test and screenshot scripts
- `SPEC.md`: the design brief

## Credits

Designed and directed by Anirudh Devarakonda. Built with Claude (Anthropic).

## License

MIT. See `LICENSE`.
