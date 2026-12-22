Deliverable: game
Anchor: none

FRAME      360×640 (9:16 portrait; smallest readable figure: 18×24 chibi cat = 5% of width); 3× integer scale to 1080×1920; orthographic flat 2D cutaway elevation
OPENING VIEW  Full interstellar warship drifting in deep space (top: stars, ringed planet, incoming miner shuttle; middle: left elevator + 4 living decks; bottom: dark DOCK 0 console)
INPUT      nb3-pixel-scene-craft clean-plate warship + 8 chroma-key extracted binary-alpha sprites (6 chibi cats + 2 shuttles); real-time lighting computed by pixelcore WebGL2 deferred engine
PLANES     space (Z.SKY, unlit deep ink #141414 + stars/planet); ship_wall (Z.WALL, occ=0, unlit neutral steel albedo + Sobel relief normals); ship_hull (Z.SURFACE, occ=255 real 2D light occluders); actors (Z.ACTOR, live lit chibi cats & shuttles)
SHAPES     Armored warship silhouette, dorsal turret & docking collar, left elevator shaft, 4 horizontal decks / 8 cabins, twin bottom thrusters, incoming shuttle, 10+ live cats
FORMS      Sobel relief normals across every hull plate, pipe, machine and girder; round shading on live actors
MATERIALS  Unlit neutral monochrome steel (0x2a2a2a wall cavities, 0xb8b8b8 details, 0xc8c8c8 hull armor) + curated emissive screens/reactor/thrusters
LIGHT      Weak cool starlight key + dynamic cabin point lights (reactor pulse, welding arc flashes, elevator carriage lamp, bridge radar sweep, EVA helmet headlamp, docking beacon searchlight) blocked by occ=255 steel decks & bulkheads
MOTION     Fixed 1/60s sim: elevator carriage + cat waterfall, walking/delivery cats, zero-G wash/catnip bobbers, hamster-wheel sprinter, flickering welding sparks, swaying EVA tether, thruster exhaust, docking shuttle approach
PALETTE    Live switchable: MONO 8 (8-step ink-wash #141414..#F4F4F4 + Bayer dither) and 1-BIT (strict 2-color #141414 + #F4F4F4 + WebGL2 ordered dither)
FORMAT     Playable WebGL2 vertical slice; zero external CDN dependencies · BANNED: soft color gradients, pure #000000 black, pre-baked lighting · QA: final, light, normal, occluder, 1-bit dither & mid-dock climax captures
COMPAT     Windows ANGLE D3D11 native WebGL2 verified (--gpu default --strict): project-local gi.js uses fix:'vis' (0/25 leak on 8px steel bulkheads) and composite.glsl.js uses lean branchless pointVis (12 taps) for <10ms FXC link
