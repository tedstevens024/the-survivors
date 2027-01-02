// Everything one can carry in Survival: what each thing is, how to use it, what it is for, how many go in one slot, what it
// weighs, and what it looks like. The shapes here draw the pictures in the menus and lie on the ground when dropped.
// Things marked `surv` exist only in Survival: they never turn up in Arcade or in the hideout's market.
(() => {
  const Z = window.Z, I = (Z.Items = {}), PR = Z.Prog;
  I.CATS = [['all', 'All'], ['gun', 'Weapons'], ['tool', 'Tools'], ['food', 'Food & drink'], ['med', 'Medical'], ['raw', 'Raw materials'], ['part', 'Parts'], ['att', 'Gun parts'], ['val', 'Special']];

  // ---------------------------------------------------------------- new things (Survival only)
  // [id, name, category, stack, kg, value, tier, colour, extras]
  const NEW = [
    ['log', 'Timber', 'raw', 20, 1.6, 9, 0, '#7a5836'], ['stick', 'Branches', 'raw', 50, 0.15, 2, 0, '#8a6a44'], ['fiber', 'Plant Fibre', 'raw', 50, 0.05, 2, 0, '#8fa05a'],
    ['resin', 'Pine Resin', 'raw', 30, 0.1, 8, 0, '#d08a28'], ['clay', 'Clay', 'raw', 30, 0.6, 4, 0, '#a4664a'], ['ironore', 'Iron Ore', 'raw', 30, 0.8, 10, 0, '#8a5038'], ['coal', 'Coal', 'raw', 30, 0.35, 8, 0, '#2a2a2e'],
    ['sand', 'Sand', 'raw', 30, 0.6, 3, 0, '#cdb27c'], ['hide', 'Raw Hide', 'raw', 20, 0.8, 18, 0, '#8a6a50'], ['fat', 'Animal Fat', 'raw', 20, 0.3, 8, 0, '#e6dcc0'], ['bone', 'Bones', 'raw', 30, 0.25, 5, 0, '#ddd2b8'], ['feather', 'Feathers', 'raw', 50, 0.01, 3, 0, '#8c8478'],
    ['leather', 'Leather', 'part', 20, 0.4, 32, 1, '#7a4a28'], ['rope', 'Rope', 'part', 20, 0.4, 16, 0, '#b89a64'], ['glass', 'Glass Pane', 'part', 20, 0.8, 18, 0, '#a8c8c8'], ['brick', 'Fired Bricks', 'part', 40, 0.7, 9, 0, '#9a4a34'],
    ['mortar', 'Concrete Mix', 'part', 40, 0.8, 12, 0, '#9a9890'], ['steel', 'Steel Ingot', 'part', 20, 1.4, 130, 2, '#b4bec8'], ['pipe', 'Steel Pipe', 'part', 20, 0.8, 22, 0, '#8c949c'], ['spring', 'Springs', 'part', 30, 0.1, 18, 0, '#a8aeb4'],
    ['rubber', 'Rubber', 'part', 30, 0.4, 12, 0, '#2c2c2e'], ['plastic', 'Plastic', 'part', 40, 0.1, 8, 0, '#4a7aa0'], ['tape', 'Duct Tape', 'part', 20, 0.15, 24, 0, '#8e949a'], ['oil', 'Machine Oil', 'part', 20, 0.5, 26, 0, '#3a4a2c'],
    ['motor', 'Electric Motor', 'part', 5, 2.2, 95, 1, '#4c5a60'], ['bulb', 'Light Bulb', 'part', 20, 0.05, 14, 0, '#ffe8b0'], ['contacts', 'Silver Contacts', 'part', 30, 0.05, 60, 1, '#d8dee6'],
    ['berries', 'Wild Berries', 'food', 30, 0.05, 5, 0, '#7a2a4a', { food: 6, drink: 4 }], ['mushroom', 'Mushrooms', 'food', 30, 0.05, 6, 0, '#b08a60', { food: 8 }], ['herbs', 'Wild Herbs', 'med', 30, 0.03, 8, 0, '#5a8a3c'],
    ['potato', 'Potato', 'food', 30, 0.2, 6, 0, '#b08a50', { food: 9 }], ['corn', 'Corn', 'food', 30, 0.2, 6, 0, '#e0b840', { food: 9 }], ['seedpotato', 'Seed Potatoes', 'raw', 30, 0.05, 6, 0, '#8a6a40'], ['seedcorn', 'Corn Seed', 'raw', 50, 0.02, 6, 0, '#d8a838'],
    ['compost', 'Compost', 'raw', 20, 0.6, 6, 0, '#4a3826'], ['rawfish', 'Raw Fish', 'food', 10, 0.4, 14, 0, '#8a9aa4', { food: 10 }], ['grillfish', 'Grilled Fish', 'food', 10, 0.35, 34, 1, '#c08a50', { food: 42, heal: 8 }],
    ['roast', 'Roast Meat', 'food', 10, 0.45, 42, 1, '#9a4a28', { food: 50, heal: 12 }], ['soup', 'Garden Soup', 'food', 10, 0.5, 48, 1, '#d08a3a', { food: 48, drink: 25, heal: 15 }], ['cornbread', 'Corn Bread', 'food', 10, 0.3, 30, 1, '#d8a848', { food: 40 }],
    ['tea', 'Herbal Tea', 'food', 10, 0.35, 32, 1, '#7a9a4a', { drink: 50, heal: 10, warm: 1 }], ['poultice', 'Herb Poultice', 'med', 10, 0.1, 30, 0, '#7a9a58', { heal: 30, bandage: 1 }],
  ];
  for (const [id, name, cat, stack, kg, v, tier, color, x] of NEW) PR.ITEMS[id] = Object.assign({ name, w: 1, h: 1, kg, v, tier, color, cat, stack, surv: 1 }, cat === 'raw' || cat === 'part' ? { mat: 1 } : {}, x || {});

  // ---------------------------------------------------------------- the things that were there before: group, stack, Survival weight
  const OLD = {
    scrap: ['raw', 50, 0.35], stone: ['raw', 50, 0.45], planks: ['raw', 50, 0.4], nails: ['part', 50, 0.1], repairkit: ['tool', 5, 1.2], water: ['food', 10, 0.5], soda: ['food', 10, 0.35], jerky: ['food', 20, 0.1], bandage: ['med', 10, 0.1], splint: ['med', 10, 0.3],
    wire: ['part', 40, 0.15], cans: ['food', 10, 0.4], batt: ['part', 20, 0.3], pills: ['med', 10, 0.05], cloth: ['raw', 50, 0.08], medkit: ['med', 5, 0.8], board: ['part', 10, 0.2], parts: ['part', 20, 0.6], radio: ['val', 1, 1.2], antib: ['med', 10, 0.05],
    tools: ['tool', 3, 2.0], fuel: ['part', 10, 2.0], watch: ['val', 5, 0.1], jewel: ['val', 5, 0.2], optic: ['part', 5, 0.6], silver: ['val', 10, 1.5], drive: ['val', 5, 0.05], reel: ['val', 5, 0.8], serum: ['med', 5, 0.3], rawmeat: ['food', 10, 0.5], cookedmeat: ['food', 10, 0.45],
    dirtywater: ['food', 10, 0.5], keycard: ['val', 5, 0.05], forgediron: ['part', 30, 0.8], gunpowder: ['part', 30, 0.2], biosample: ['val', 1, 0.35], counteragent: ['val', 1, 0.4],
  };
  for (const id in OLD) { const d = PR.ITEMS[id], [cat, stack, kg] = OLD[id]; d.cat = cat; d.stack = stack; d.skg = kg; }

  // what it is / how to use it / what it is for
  const T = {
    scrap: ['Bent sheet, brackets and offcuts of steel.', 'Break wrecks, lamps and machines with a tool, or search tool cabinets.', 'The base of most building and of simple guns. Smelt it into iron.'],
    stone: ['Rough fieldstone.', 'Swing a tool at boulders, or at brick and concrete walls.', 'Stone walls, the furnace, and the first tools.'],
    planks: ['Sawn boards.', 'Saw timber into them, or pull wooden walls and furniture apart.', 'Floors, walls, stairs and furniture.'],
    nails: ['A box of steel nails.', 'Turn up in broken furniture. An anvil makes them by the handful.', 'Hold everything made of wood together.'],
    repairkit: ['Belts, clamps, sealant and a jack in a roll.', 'Hold the interact key at a broken-down car, or use Mend on a broken gun.', 'Gets one vehicle or one broken gun working again.'],
    water: ['Clean, sealed drinking water.', 'Drink it with right click or the quick eat key.', 'Thirst. Also goes into medicine, tea and soup.'],
    soda: ['It lost its fizz years ago.', 'Drink it with right click.', 'A little thirst and a little hunger.'],
    jerky: ['Dried strips of meat that keep for ever.', 'Eat it with right click. A drying rack makes more.', 'Light food for long trips. It makes you a little thirsty.'],
    bandage: ['A clean, rolled dressing.', 'Use it with right click or the quick heal key.', 'Stops bleeding and steadies a limp.'],
    splint: ['Two straight boards and strips of cloth.', 'Use it with right click when an arm or a leg is broken.', 'Sets broken bones.'],
    wire: ['Copper wire, stripped from walls and cars.', 'Break lamps, wrecks and concrete.', 'Everything electric, snares and tripwires.'],
    cans: ['Something in tomato sauce. The label is gone.', 'Eat it with right click or the quick eat key.', 'Solid food that needs no fire.'],
    batt: ['A handful of batteries that still hold a charge.', 'Found in houses, cars and tool cabinets.', 'Lamps, sensors, turrets and battery banks.'],
    pills: ['Strong painkillers.', 'Use them with right click.', 'Give back 25 health. A chemistry table turns them into better medicine.'],
    cloth: ['Clean cotton, torn into strips.', 'Pull it from furniture, bales and bags.', 'Bandages, beds, curtains, sails and fuses.'],
    medkit: ['A field surgeon\'s case.', 'Use it with right click or the quick heal key.', 'Gives back 75 health, stops bleeding and steadies an arm.'],
    board: ['A circuit board with most of its chips.', 'Found in machines, terminals and tool cabinets.', 'The brain of turrets, sensors and radios.'],
    parts: ['Bolts, firing pins and barrels from many guns.', 'Take them out of wrecks, safes and raiders\' crates.', 'Mending guns and building new ones.'],
    radio: ['A soldier\'s field radio. It still hisses.', 'Build it into a radio post at your base.', 'A radio post warns you before a horde and lets you call the trader.'],
    antib: ['A sealed course of antibiotics.', 'Use it with right click once you are infected, or press X.', 'Takes 50% off an infection, and gives back 40 health.'],
    tools: ['Spanners, drivers, a hacksaw and a good hammer.', 'Keep it in the pack: Mend uses it on a broken gun. A workbench needs one.', 'Builds the workbench and mends a gun without other parts.'],
    fuel: ['Twenty litres of petrol.', 'Hold the interact key at a vehicle, or pour it into a generator.', 'Cars, generators, fire bottles and flame traps.'],
    watch: ['A gold wristwatch, still ticking.', 'Take it apart at a workbench.', 'Its movement times charges and runs motion sensors.'],
    jewel: ['Rings and chains, knotted in a velvet pouch.', 'Melt it down in a furnace.', 'Turns into silver contacts for fine electronics.'],
    optic: ['The glass out of a military sight.', 'Build it into a turret, or trade it.', 'Gives an auto turret eyes: a long-range turret needs one.'],
    silver: ['Four stamped bars from a bank or a safe.', 'Melt them down in a furnace.', 'Silver contacts for solar panels, sensors and long-range turrets.'],
    drive: ['A drive full of locked files.', 'Study it at a workbench.', 'Teaches you something new: 1 skill point.'],
    reel: ['Lab footage on a metal reel.', 'Study it at a workbench.', 'Teaches you a lot at once: 2 skill points.'],
    serum: ['A military syringe without a label.', 'Use it with right click.', 'Heals everything and cures infection.'],
    rawmeat: ['Fresh meat from a hunt.', 'Cook it over a fire first: raw meat hardly fills you.', 'Roasts, stew, and dried meat for the road.'],
    cookedmeat: ['Thick meat stew, still warm.', 'Eat it with right click.', 'The best meal there is: food, water and health.'],
    dirtywater: ['Cloudy water from a river or a pond.', 'Boil it over a fire. Drinking it as it is can make you ill.', 'Clean water once boiled, and water for garden beds.'],
    keycard: ['A red HELIOS access card.', 'Hold the interact key at a sealed HELIOS door.', 'Opens one bunker vault.'],
    forgediron: ['A bar of clean iron.', 'Smelt scrap or ore in a furnace.', 'Iron tools, nails, pipes, hinges and bars. The first step to steel.'],
    gunpowder: ['Grey smokeless powder.', 'Mix it at a chemistry table.', 'Ammunition, charges and mines.'],
    biosample: ['A frozen HELIOS sample. Keep it cold.', 'Take it to a chemistry table.', 'The heart of the counter-agent.'],
    counteragent: ['The cure HELIOS never let out.', 'Use it where the last mission tells you to.', 'Ends the outbreak\'s hold on this place.'],
    log: ['Lengths of trunk with the bark on.', 'Fell trees with an axe.', 'Saw it into planks, or burn it as fuel.'],
    stick: ['Straight dry branches.', 'Pick them up under trees, or take them from bushes.', 'Handles, arrows, stakes and kindling.'],
    fiber: ['Tough stems, stripped of their leaves.', 'Pull up tall plants.', 'Twist it into rope, or plait it into simple bedding.'],
    resin: ['Sticky amber drops from a pine.', 'Fell pines and other trees.', 'Torches, glue and waterproof seams.'],
    clay: ['Heavy red clay from a river bank.', 'Dig where the ground is wet, or break rocks near water.', 'Fire it into bricks. The furnace is lined with it.'],
    ironore: ['Rust-red stone, heavy for its size.', 'Break boulders with a pick.', 'Two of them smelt into a bar of iron.'],
    coal: ['Black, light and dusty.', 'Break boulders with a pick.', 'Burns long and hot. Steel can\'t be made without it.'],
    sand: ['Clean, sharp sand.', 'Dig it at the water\'s edge, or break concrete.', 'Glass and concrete.'],
    hide: ['The skin of an animal, still raw.', 'Hunt healthy animals.', 'A drying rack turns it into leather.'],
    fat: ['White fat from an animal.', 'Hunt healthy animals.', 'Lamp fuel, soap for wounds, and grease for machines.'],
    bone: ['Clean, dry bones.', 'Hunt, or search what the infected leave behind.', 'Needles, glue and compost.'],
    feather: ['Flight feathers.', 'Hunt birds, or pick them up where birds sit.', 'Arrows that fly straight, and soft beds.'],
    leather: ['Tanned, strong and supple.', 'Hang raw hide on a drying rack.', 'Grips, belts, armour pads and bellows.'],
    rope: ['Hand-twisted rope.', 'Twist it from plant fibre.', 'Bridges, beds, traps and the bow.'],
    glass: ['A clear pane.', 'Melt sand in a furnace.', 'Windows, lamps and garden roofs.'],
    brick: ['Hard red bricks.', 'Fire clay in a furnace.', 'Brick walls, ovens and chimneys.'],
    mortar: ['Dry concrete in a bag. Just add water.', 'Mix it from stone and sand at a workbench.', 'Concrete walls and floors.'],
    steel: ['A polished steel bar.', 'Smelt iron with coal in a furnace.', 'Steel walls, steel tools and the strongest traps.'],
    pipe: ['Straight steel pipe.', 'Break lamps and fences, or make it at an anvil.', 'Guns, water collectors, railings and frames.'],
    spring: ['Coil springs of every size.', 'Pull apart furniture, wrecks and guns.', 'Traps, triggers and tools that snap.'],
    rubber: ['Strips cut from tyres.', 'Break wrecks.', 'Seals, grips and insulation.'],
    plastic: ['Broken casings and bottles.', 'Turns up in most bags and crates.', 'Insulation, boxes and water collectors.'],
    tape: ['Holds anything, for a while.', 'Search tool cabinets.', 'Quick repairs and gun attachments.'],
    oil: ['Dark oil for moving parts.', 'Drain wrecks, or render it from animal fat.', 'Keeps tools and engines alive. Needed for steel tools.'],
    motor: ['A small motor that still turns.', 'Break machines and wrecks.', 'Blade traps, drawbridges and power doors.'],
    bulb: ['It glows when you hold it to a battery.', 'Break street lamps and room lamps.', 'Every kind of lamp.'],
    contacts: ['Fine silver tips on brass.', 'Melt silver or jewelry in a furnace.', 'Solar panels, sensors and long-range turrets.'],
    berries: ['Dark, sweet berries.', 'Pick bushes. Eat them with right click.', 'A bite to eat on the way, and tea.'],
    mushroom: ['Brown caps that smell of the woods.', 'Pick them in the forest. Eat them, or better, cook them.', 'Soup and stew.'],
    herbs: ['Bitter green leaves.', 'Pick them in meadows and at the edge of the woods.', 'Poultices, tea and antibiotics.'],
    potato: ['Earthy and firm.', 'Grow them in a garden bed.', 'Soup, or seed for the next bed.'],
    corn: ['A ripe cob.', 'Grow it in a garden bed.', 'Corn bread, soup and fuel.'],
    seedpotato: ['Small potatoes with eyes.', 'Plant them in a garden bed and water it.', 'Grow into five or six potatoes.'],
    seedcorn: ['Dry kernels in a paper bag.', 'Plant them in a garden bed and water it.', 'Grow into a row of corn.'],
    compost: ['Dark, crumbling earth.', 'Rot down plants, bones and leftovers at a workbench.', 'Fills garden beds and makes plants grow twice as fast.'],
    rawfish: ['Fresh from the water.', 'Shoot fish, or spear them in the shallows. Grill it first.', 'Grilled fish.'],
    grillfish: ['Crisp skin, white meat.', 'Eat it with right click.', 'A good meal and a little health.'],
    roast: ['Meat roasted over open fire.', 'Eat it with right click.', 'A good meal and a little health.'],
    soup: ['Potato, corn and mushrooms.', 'Eat it with right click.', 'Food, water and health in one bowl.'],
    cornbread: ['Dense and sweet.', 'Eat it with right click.', 'Filling, and it keeps.'],
    tea: ['Hot, bitter and good for you.', 'Drink it with right click.', 'Thirst, a little health, and it warms you.'],
    poultice: ['Crushed herbs in a warm cloth.', 'Use it with right click.', 'Stops bleeding, takes 12% off an infection and gives back 30 health.'],
  };
  I.text = (id) => {
    const d = PR.ITEMS[id]; if (!d) return ['', '', ''];
    if (T[id]) return T[id];
    if (d.tooltext) return d.tooltext;
    if (d.gun) { const g = Z.Guns.byId[d.gun]; return [`${g.label}, ${g.mode} fire.`, 'Equip it with right click or drag it onto a weapon slot.', `Up to ${g.mag} rounds, good to about ${Math.round(g.range)} m.`]; }
    if (d.att) { const a = Z.Attach.byId[d.att], sl = Z.Attach.SLOTS.find(s => s.id === a.slot); return [`A gun attachment for the ${sl.name.toLowerCase()} slot.`, 'Fit it with the Modify button beside a gun.', a.desc]; }
    return ['', '', ''];
  };
  I.cat = (id) => { const d = PR.ITEMS[id]; return d.gun ? 'gun' : d.att ? 'att' : d.cat || 'val'; };
  I.catName = (id) => (I.CATS.find(c => c[0] === I.cat(id)) || ['', 'Item'])[1];
  I.kg = (id) => { const d = PR.ITEMS[id]; return d.skg != null ? d.skg : d.gun || d.att ? d.kg * 0.6 : d.kg; };
  I.stack = (id) => { const d = PR.ITEMS[id]; return d.gun || d.att || d.dur ? 1 : d.stack || 1; };

  // ---------------------------------------------------------------- shapes
  const mats = new Map();
  const C = (c) => { const q = new Z.M.Color(c); return q.convertSRGBToLinear ? q.convertSRGBToLinear() : q; };
  const mat = (kind, c) => {
    const key = kind + c; let m = mats.get(key); if (m) return m; const X = Z.T || {}, S = (o) => new THREE.MeshStandardMaterial(Object.assign({ color: C(c) }, o));
    m = kind === 'steel' ? S({ roughness: 0.34, metalness: 0.72 }) : kind === 'dull' ? S({ roughness: 0.56, metalness: 0.3, normalMap: X.gunmetalN }) : kind === 'wood' ? S({ roughness: 0.82, map: X.wood, normalMap: X.woodN }) : kind === 'bark' ? S({ roughness: 0.95, map: X.bark, normalMap: X.barkN })
      : kind === 'rock' ? S({ roughness: 0.93, map: X.rock, normalMap: X.rockN }) : kind === 'cloth' ? S({ roughness: 0.96, map: X.weave, normalMap: X.weaveN }) : kind === 'glass' ? S({ roughness: 0.06, metalness: 0.0, transparent: true, opacity: 0.42 }) : kind === 'gloss' ? S({ roughness: 0.18 })
        : kind === 'glow' ? new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(1.6), toneMapped: false }) : kind === 'leaf' ? S({ roughness: 0.75, side: THREE.DoubleSide }) : S({ roughness: 0.6 });
    mats.set(key, m); return m;
  };
  const Q = Z.Geo;
  // b: rounded box, c: cylinder, s: ball, l: turned shape, t: ring, k: cone, r: a rough lump
  const lump = (r, seed, sq = 1) => { const g = Q.icosphere(r, 2), P = g.attributes.position.array, h = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7 + seed * 53.3) * 43758.5453; return n - Math.floor(n); }; for (let i = 0; i < P.length; i += 3) { const L = Math.hypot(P[i], P[i + 1], P[i + 2]) || 1, a = Math.round(P[i] / L * 1.7), b = Math.round(P[i + 1] / L * 1.7), c = Math.round(P[i + 2] / L * 1.7), k = 0.78 + 0.34 * h(a, b, c); P[i] *= k; P[i + 1] *= k * sq; P[i + 2] *= k; } g.computeVertexNormals(); return g; };
  class Kit {
    constructor() { this.g = new Z.S.Group(); }
    put(geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const o = new Z.S.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; this.g.add(o); return this; }
    b(w, h, d, m, x, y, z, rx, ry, rz, bev = 0.006) { return this.put(Q.bevelBox(w, h, d, Math.min(bev, w / 4, h / 4, d / 4), 2), m, x, y, z, rx, ry, rz); }
    c(rt, rb, h, m, x, y, z, rx, ry, rz, n = 22) { return this.put(Q.cylinder(rt, rb, h, n), m, x, y, z, rx, ry, rz); }
    s(r, m, x, y, z, sx = 1, sy = 1, sz = 1) { this.put(Q.sphere(r, 20, 14), m, x, y, z); this.g.children[this.g.children.length - 1].scale.set(sx, sy, sz); return this; }
    t(r, tube, m, x, y, z, rx, ry, rz, arc) { return this.put(Q.torus(r, tube, 10, 26, arc), m, x, y, z, rx, ry, rz); }
    k(r, h, m, x, y, z, rx, ry, rz) { return this.put(Q.cone(r, h, 18), m, x, y, z, rx, ry, rz); }
    l(pts, m, x, y, z, rx, ry, rz) { return this.put(Q.lathe(pts, 28), m, x, y, z, rx, ry, rz); }
    r(r, seed, m, x, y, z, sq = 1) { return this.put(lump(r, seed, sq), m, x, y, z); }
  }
  const leafy = (K, c, n, L, spread, y0 = 0) => { for (let i = 0; i < n; i++) { const a = i * 2.4, t = 0.35 + (i % 3) * 0.22, p = Q.path(); p.moveTo(0, 0).quadraticCurveTo(L * 0.22, L * 0.45, 0, L).quadraticCurveTo(-L * 0.22, L * 0.45, 0, 0); const g = Q.extrude(p, { depth: 0.002, bevelEnabled: false, curveSegments: 6 }); K.put(g, mat('leaf', i % 2 ? c : c), Math.cos(a) * spread * 0.2, y0 + (i % 4) * L * 0.10, Math.sin(a) * spread * 0.2, t * Math.cos(a) * spread * 6, a, t * spread * 6); } return K; };
  const bottle = (K, c, cap, liquid) => K.l([[0, 0], [0.032, 0], [0.036, 0.008], [0.036, 0.115], [0.030, 0.140], [0.014, 0.165], [0.013, 0.190], [0, 0.190]], mat('glass', c)).l([[0, 0.004], [0.031, 0.004], [0.032, 0.105], [0, 0.105]], mat('gloss', liquid || c)).c(0.0155, 0.0155, 0.018, mat('paint', cap), 0, 0.193, 0).c(0.0366, 0.0366, 0.045, mat('paint', '#e8e4d8'), 0, 0.066, 0);
  const tin = (K, c, h = 0.11, r = 0.037) => K.c(r, r, h, mat('dull', '#c8ccd0'), 0, h / 2, 0).c(r + 0.0008, r + 0.0008, h * 0.74, mat('paint', c), 0, h / 2, 0).t(r, 0.0018, mat('steel', '#d8dcde'), 0, h, 0, Math.PI / 2).t(r, 0.0018, mat('steel', '#d8dcde'), 0, 0.001, 0, Math.PI / 2);
  const ingot = (K, m, n = 1) => { for (let i = 0; i < n; i++) { const g = Q.bevelBox(0.16, 0.036, 0.062, 0.006, 2), P = g.attributes.position.array; for (let j = 0; j < P.length; j += 3) if (P[j + 1] > 0) { P[j] *= 0.88; P[j + 2] *= 0.74; } g.computeVertexNormals(); K.put(g, m, i === 2 ? 0 : (i - 0.5) * 0.0, i === 2 ? 0.055 : 0.018, i === 2 ? 0 : (i - 0.5) * 0.074 * (n > 1 ? 1 : 0), 0, i === 2 ? 0.25 : 0, 0); } return K; };
  const box = (K, c, w, h, d, label) => K.b(w, h, d, mat('paint', c), 0, h / 2, 0).b(w * 0.62, h * 0.5, 0.002, mat('paint', label || '#efe9da'), 0, h * 0.5, d / 2 + 0.001, 0, 0, 0, 0.0005);
  const bowl = (K, food) => K.l([[0, 0], [0.036, 0], [0.040, 0.004], [0.072, 0.044], [0.075, 0.050], [0.071, 0.050], [0.040, 0.010], [0, 0.008]], mat('gloss', '#d8d0c0')).l([[0, 0.040], [0.066, 0.040], [0, 0.043]], mat('gloss', food));
  const round = (K, x, y, z, rx, rz, L = 0.05, c = '#d8a848', tipc = '#b87848') => { const g = new Z.S.Group(), k = new Kit(); k.c(0.0062, 0.0064, L * 0.64, mat('steel', c), 0, L * 0.32, 0).c(0.0068, 0.0068, 0.003, mat('steel', c), 0, 0.002, 0).k(0.0054, L * 0.36, mat('steel', tipc), 0, L * 0.82, 0); g.add(k.g); g.position.set(x, y, z); g.rotation.set(rx, 0, rz); K.g.add(g); return K; };
  const S = {
    // things that are made but never lie in the pack: what the recipe shows
    x_arrows: K => { for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.055, x = Math.sin(a) * 0.02 + (i - 3) * 0.010, z = (i % 3) * 0.012; K.c(0.0032, 0.0032, 0.36, mat('wood', i % 2 ? '#c8a070' : '#b08858'), x, 0.19, z, 0, 0, -a, 8).k(0.0085, 0.030, mat('steel', '#a8b0b8'), x + Math.sin(a) * 0.19, 0.382, z, 0, 0, -a); for (let f = 0; f < 3; f++) K.b(0.0012, 0.062, 0.020, mat('leaf', ['#e8e0cc', '#8a8270', '#b04030'][f]), x - Math.sin(a) * 0.14 + Math.sin(f * 2.1) * 0.008, 0.052, z + Math.cos(f * 2.1) * 0.008, 0, f * 2.1, -a, 0.0004); } return K.t(0.040, 0.005, mat('cloth', '#b89a64'), 0, 0.17, 0.012, Math.PI / 2); },
    x_rounds: K => { K.b(0.11, 0.045, 0.07, mat('paint', '#8a6a44'), 0, 0.0225, 0).b(0.10, 0.004, 0.060, mat('paint', '#3a2c1e'), 0, 0.0455, 0); for (let i = 0; i < 15; i++) round(K, -0.040 + (i % 5) * 0.020, 0.016, -0.020 + ((i / 5) | 0) * 0.020, 0, 0); return round(round(K, 0.085, 0.0065, 0.035, 1.57, 0.5), 0.075, 0.0065, 0.060, 1.57, -0.7); },
    x_pressed: K => { K.b(0.16, 0.085, 0.085, mat('dull', '#4a5638'), 0, 0.0425, 0).b(0.164, 0.014, 0.089, mat('dull', '#3c4630'), 0, 0.086, 0).b(0.08, 0.030, 0.002, mat('paint', '#e0c060'), 0, 0.045, 0.0436).c(0.004, 0.004, 0.06, mat('steel', '#a0a8ac'), 0, 0.106, 0, 0, 0, Math.PI / 2); for (let i = 0; i < 6; i++) round(K, -0.055 + i * 0.022, 0.0065, 0.062 + (i % 2) * 0.012, 1.57, (i - 2.5) * 0.12, 0.058, '#d8b050', '#a8b0b8'); return K; },
    x_belt: K => { for (let i = 0; i < 16; i++) { const a = -0.5 + i * 0.27, x = -0.11 + i * 0.0145, y = 0.030 + Math.sin(i * 0.55) * 0.022; round(K, x, y, -0.026, 1.57, 0, 0.056, '#d0a040', '#a86838'); K.b(0.013, 0.004, 0.030, mat('dull', '#3a4046'), x, y + 0.007, -0.010); void a; } return K; },
    x_pipebomb: K => K.c(0.022, 0.022, 0.17, mat('dull', '#7a8288'), 0, 0.026, 0, 0, 0, Math.PI / 2).c(0.027, 0.027, 0.026, mat('dull', '#565c62'), -0.085, 0.026, 0, 0, 0, Math.PI / 2, 6).c(0.027, 0.027, 0.026, mat('dull', '#565c62'), 0.085, 0.026, 0, 0, 0, Math.PI / 2, 6).c(0.0026, 0.0026, 0.075, mat('cloth', '#c84030'), 0.03, 0.080, 0.006, 0.2, 0, -0.5, 8).t(0.0235, 0.004, mat('cloth', '#2a2a2c'), -0.03, 0.026, 0, 0, Math.PI / 2).t(0.0235, 0.004, mat('cloth', '#2a2a2c'), 0.02, 0.026, 0, 0, Math.PI / 2),
    x_scrapbomb: K => { K.c(0.036, 0.036, 0.095, mat('dull', '#9a8068'), 0, 0.048, 0).c(0.037, 0.037, 0.008, mat('steel', '#c0c4c6'), 0, 0.096, 0).c(0.0026, 0.0026, 0.06, mat('cloth', '#c84030'), 0.008, 0.125, 0, 0.15, 0, -0.35, 8); for (let i = 0; i < 9; i++) K.c(0.0022, 0.0016, 0.055, mat('steel', '#a8b0b6'), Math.cos(i * 0.7) * 0.036, 0.030 + (i % 3) * 0.022, Math.sin(i * 0.7) * 0.036, Math.sin(i) * 1.2, 0, 1.2 + (i % 4) * 0.3, 6); return K.t(0.038, 0.004, mat('steel', '#70767a'), 0, 0.034, 0, Math.PI / 2).t(0.038, 0.004, mat('steel', '#70767a'), 0, 0.070, 0, Math.PI / 2); },
    x_firebottle: K => bottle(K, '#7a9a5a', '#4a3a2a', '#c87828').c(0.011, 0.015, 0.055, mat('cloth', '#e0d4b8'), 0.004, 0.215, 0, 0, 0, -0.2, 8).k(0.014, 0.050, mat('glow', '#ff8a30'), 0.014, 0.262, 0).k(0.008, 0.030, mat('glow', '#ffe080'), 0.013, 0.256, 0.004),
    scrap: K => K.b(0.17, 0.006, 0.11, mat('dull', '#8a7468'), 0, 0.012, 0, 0.12, 0.3, 0.06).b(0.12, 0.006, 0.07, mat('dull', '#a4a8a8'), 0.02, 0.028, 0.02, -0.16, -0.5, 0.12).b(0.15, 0.016, 0.016, mat('dull', '#70625a'), -0.01, 0.042, -0.02, 0.1, 0.9, 0.1).t(0.026, 0.007, mat('dull', '#8e9498'), 0.045, 0.046, -0.025, 1.2, 0.2).c(0.008, 0.008, 0.09, mat('steel', '#9aa0a4'), -0.05, 0.036, 0.03, 0.2, 0, 1.4),
    stone: K => K.r(0.062, 3, mat('rock', '#b4b0a6'), -0.035, 0.045, 0, 0.8).r(0.048, 8, mat('rock', '#a09c94'), 0.055, 0.035, 0.022, 0.8).r(0.036, 5, mat('rock', '#c2beb4'), 0.02, 0.028, 0.065, 0.8),
    planks: K => { for (let i = 0; i < 4; i++) K.b(0.36, 0.018, 0.062, mat('wood', i % 2 ? '#d8b27c' : '#c49a64'), (i % 2) * 0.012, 0.01 + i * 0.0195, (i % 2 ? 0.006 : -0.004), 0, (i - 1.5) * 0.05, 0, 0.003); return K; },
    nails: K => { K.b(0.10, 0.05, 0.07, mat('paint', '#8c6a42'), 0, 0.025, 0).b(0.094, 0.004, 0.064, mat('dull', '#6a7078'), 0, 0.051, 0); for (let i = 0; i < 14; i++) { const a = i * 1.7; K.c(0.0021, 0.0014, 0.052, mat('steel', '#b4bcc4'), Math.cos(a) * 0.032 * (0.4 + (i % 3) * 0.3), 0.058 + (i % 4) * 0.003, Math.sin(a * 1.3) * 0.022, 1.2 + (i % 5) * 0.2, a, 0.6, 8).c(0.0052, 0.0052, 0.002, mat('steel', '#c8d0d6'), 0.05 + (i % 3) * 0.012 - 0.01, 0.003, -0.05 + i * 0.008, 0, 0, 0, 10); } return K; },
    repairkit: K => K.b(0.24, 0.10, 0.13, mat('gloss', '#c07a20'), 0, 0.05, 0, 0, 0, 0, 0.012).b(0.245, 0.012, 0.135, mat('paint', '#2a2a2c'), 0, 0.066, 0).t(0.030, 0.006, mat('paint', '#2a2a2c'), 0, 0.104, 0, 0, 0, 0, Math.PI).b(0.03, 0.026, 0.008, mat('steel', '#c0c6ca'), -0.06, 0.066, 0.068).b(0.03, 0.026, 0.008, mat('steel', '#c0c6ca'), 0.06, 0.066, 0.068).b(0.09, 0.03, 0.002, mat('paint', '#f0e8d8'), 0, 0.03, 0.066),
    water: K => bottle(K, '#a8d4ee', '#2a6ab0', '#4a98cc'), dirtywater: K => bottle(K, '#a8b89a', '#4a4a40', '#6a6a3c'),
    soda: K => K.l([[0, 0], [0.026, 0], [0.031, 0.007], [0.031, 0.104], [0.026, 0.114], [0.025, 0.112], [0, 0.111]], mat('dull', '#d04040')).c(0.0314, 0.0314, 0.03, mat('gloss', '#f0ece0'), 0, 0.058, 0).t(0.008, 0.0016, mat('steel', '#d0d4d6'), 0.008, 0.113, 0, Math.PI / 2),
    jerky: K => { for (let i = 0; i < 5; i++) K.b(0.15, 0.008, 0.026, mat('gloss', i % 2 ? '#6a2c18' : '#803a20'), (i - 2) * 0.006, 0.006 + i * 0.007, (i - 2) * 0.012, 0.15 * (i % 2 ? 1 : -1), i * 0.35 - 0.6, 0.06 * (i - 2), 0.003); return K; },
    bandage: K => K.c(0.034, 0.034, 0.058, mat('cloth', '#f4f0e6'), 0, 0.034, 0, 0, 0, Math.PI / 2).c(0.010, 0.010, 0.060, mat('cloth', '#c8c2b2'), 0, 0.034, 0, 0, 0, Math.PI / 2).b(0.058, 0.002, 0.075, mat('cloth', '#f0ece0'), 0, 0.002, 0.045, 0, 0, 0, 0.0005).b(0.02, 0.0015, 0.006, mat('paint', '#c03030'), 0, 0.0685, 0, 0, 0, 0, 0.0004).b(0.006, 0.0015, 0.02, mat('paint', '#c03030'), 0, 0.0685, 0, 0, 0, 0, 0.0004),
    splint: K => { K.b(0.024, 0.30, 0.010, mat('wood', '#d0a870'), -0.026, 0.15, 0, 0, 0, 0.03).b(0.024, 0.30, 0.010, mat('wood', '#c09860'), 0.026, 0.15, 0, 0, 0, -0.03); for (const y of [0.06, 0.15, 0.24]) K.b(0.092, 0.026, 0.020, mat('cloth', '#e8e2d2'), 0, y, 0, 0, 0, 0.05); return K; },
    wire: K => { for (let i = 0; i < 6; i++) K.t(0.052 + (i % 2) * 0.004, 0.005, mat('steel', '#d07a40'), 0, 0.008 + i * 0.0085, 0, Math.PI / 2 + (i % 2 ? 0.05 : -0.04), 0, i); return K.c(0.005, 0.005, 0.06, mat('steel', '#d07a40'), 0.075, 0.012, 0.02, 0, 0, 1.4); },
    cans: K => tin(K, '#a83a2a').b(0.034, 0.034, 0.001, mat('paint', '#f0e4c8'), 0, 0.056, 0.0378, 0, 0, 0, 0.0003), 
    batt: K => { for (const [x, z, r] of [[-0.018, 0, 0], [0.016, 0.004, 0], [0, -0.034, 1]]) K.c(0.0145, 0.0145, 0.066, mat('gloss', r ? '#2a2e34' : '#30363c'), x, r ? 0.016 : 0.033, z, r ? 0 : 0, 0, r ? Math.PI / 2 : 0).c(0.0148, 0.0148, 0.020, mat('dull', '#d08a30'), r ? x + 0.022 : x, r ? 0.016 : 0.055, z, 0, 0, r ? Math.PI / 2 : 0).c(0.005, 0.005, 0.005, mat('steel', '#d8dcde'), r ? x + 0.036 : x, r ? 0.016 : 0.068, z, 0, 0, r ? Math.PI / 2 : 0); return K; },
    pills: K => K.c(0.024, 0.024, 0.062, mat('glass', '#e08a30'), 0, 0.031, 0).c(0.0245, 0.0245, 0.032, mat('paint', '#f4f0e8'), 0, 0.030, 0).c(0.027, 0.027, 0.017, mat('paint', '#f8f8f4'), 0, 0.070, 0).s(0.007, mat('gloss', '#f8f8f8'), 0.045, 0.005, 0.02, 1, 0.6, 1).s(0.007, mat('gloss', '#f8f8f8'), 0.056, 0.005, -0.004, 1, 0.6, 1),
    antib: K => K.b(0.10, 0.026, 0.056, mat('paint', '#e8f0f8'), 0, 0.013, 0).b(0.10, 0.008, 0.0565, mat('paint', '#3a78c0'), 0, 0.021, 0).b(0.074, 0.003, 0.046, mat('dull', '#c8ced4'), 0.024, 0.030, 0.012, 0.05, 0.3, 0).s(0.006, mat('gloss', '#60a8e8'), 0.008, 0.033, 0.012, 1, 0.6, 1).s(0.006, mat('gloss', '#60a8e8'), 0.028, 0.033, 0.006, 1, 0.6, 1).s(0.006, mat('gloss', '#60a8e8'), 0.046, 0.033, 0.001, 1, 0.6, 1),
    cloth: K => { for (let i = 0; i < 4; i++) K.b(0.15 - i * 0.004, 0.013, 0.11 - i * 0.003, mat('cloth', ['#d8d0be', '#c8c0ae', '#e0d8c6', '#b8b09e'][i]), 0, 0.007 + i * 0.0135, 0, 0, (i % 2 ? 0.05 : -0.04), 0, 0.006); return K; },
    medkit: K => K.b(0.20, 0.13, 0.075, mat('cloth', '#b83030'), 0, 0.065, 0, 0, 0, 0, 0.016).b(0.012, 0.055, 0.004, mat('paint', '#f8f4ec'), 0, 0.066, 0.038).b(0.055, 0.012, 0.004, mat('paint', '#f8f4ec'), 0, 0.066, 0.0385).t(0.024, 0.005, mat('cloth', '#702020'), 0, 0.130, 0, 0, 0, 0, Math.PI).b(0.202, 0.004, 0.077, mat('steel', '#c0c4c8'), 0, 0.102, 0),
    board: K => { K.b(0.13, 0.004, 0.09, mat('gloss', '#1f6a3c'), 0, 0.004, 0, 0, 0, 0, 0.001).b(0.034, 0.007, 0.034, mat('paint', '#1c1c20'), -0.02, 0.009, 0.004).b(0.020, 0.006, 0.012, mat('paint', '#1c1c20'), 0.034, 0.009, 0.022).b(0.014, 0.006, 0.026, mat('paint', '#1c1c20'), 0.040, 0.009, -0.020); for (let i = 0; i < 4; i++) K.c(0.0045, 0.0045, 0.014, mat('gloss', i % 2 ? '#2a4aa0' : '#c0a040'), -0.052 + i * 0.013, 0.013, 0.034, 0, 0, 0, 12); for (let i = 0; i < 9; i++) K.b(0.006, 0.002, 0.010, mat('steel', '#e0b850'), -0.052 + i * 0.013, 0.007, -0.041, 0, 0, 0, 0.0004); return K; },
    parts: K => K.c(0.011, 0.011, 0.17, mat('dull', '#50565c'), -0.01, 0.012, -0.03, 0, 0.1, Math.PI / 2).b(0.09, 0.022, 0.028, mat('dull', '#687078'), 0.02, 0.012, 0.018, 0, -0.3, 0).b(0.022, 0.05, 0.010, mat('steel', '#9aa2aa'), -0.05, 0.010, 0.036, Math.PI / 2, 0.4, 0).t(0.012, 0.0035, mat('steel', '#b0b8be'), 0.072, 0.006, -0.004, Math.PI / 2).c(0.004, 0.004, 0.05, mat('steel', '#c4ccd2'), 0.03, 0.005, 0.052, 0, 0.6, Math.PI / 2),
    radio: K => K.b(0.13, 0.19, 0.055, mat('paint', '#4a5638'), 0, 0.095, 0, 0, 0, 0, 0.008).c(0.022, 0.022, 0.004, mat('paint', '#1e2218'), -0.028, 0.055, 0.028, Math.PI / 2).b(0.07, 0.026, 0.003, mat('glow', '#60c060'), 0, 0.150, 0.0275).c(0.010, 0.010, 0.012, mat('paint', '#1a1c16'), 0.036, 0.070, 0.031, Math.PI / 2).c(0.010, 0.010, 0.012, mat('paint', '#1a1c16'), 0.036, 0.040, 0.031, Math.PI / 2).c(0.0022, 0.003, 0.16, mat('dull', '#30342c'), 0.050, 0.265, -0.010),
    tools: K => { K.b(0.27, 0.07, 0.12, mat('gloss', '#b02a22'), 0, 0.035, 0, 0, 0, 0, 0.006).b(0.20, 0.010, 0.014, mat('dull', '#30343a'), 0, 0.100, 0).b(0.012, 0.04, 0.014, mat('dull', '#30343a'), -0.095, 0.085, 0).b(0.012, 0.04, 0.014, mat('dull', '#30343a'), 0.095, 0.085, 0).c(0.006, 0.006, 0.20, mat('steel', '#c4ccd2'), 0, 0.075, 0.032, 0, 0.05, Math.PI / 2).c(0.010, 0.012, 0.08, mat('gloss', '#e0a020'), 0.075, 0.076, -0.028, 0, 0.08, Math.PI / 2).b(0.10, 0.007, 0.018, mat('steel', '#a8b0b6'), -0.05, 0.075, -0.030); return K; },
    fuel: K => { K.b(0.23, 0.29, 0.10, mat('gloss', '#a82018'), 0, 0.145, 0, 0, 0, 0, 0.02); for (const s of [1, -1]) K.b(0.19, 0.012, 0.004, mat('gloss', '#8a1810'), 0, 0.145, 0.050, 0, 0, s * 0.80).b(0.19, 0.012, 0.004, mat('gloss', '#8a1810'), 0, 0.145, -0.050, 0, 0, s * 0.80); for (const z of [-0.026, 0, 0.026]) K.b(0.12, 0.012, 0.012, mat('gloss', '#8a1810'), -0.02, 0.318, z); return K.b(0.012, 0.034, 0.066, mat('gloss', '#8a1810'), -0.078, 0.304, 0).b(0.012, 0.034, 0.066, mat('gloss', '#8a1810'), 0.038, 0.304, 0).c(0.017, 0.017, 0.03, mat('dull', '#2a2a2c'), 0.082, 0.302, 0, 0, 0, -0.4); },
    watch: K => K.t(0.030, 0.006, mat('steel', '#a06a20'), 0, 0.030, -0.004, 0, Math.PI / 2, 0).c(0.020, 0.020, 0.009, mat('steel', '#e8c050'), 0.0, 0.062, -0.004).c(0.016, 0.016, 0.010, mat('gloss', '#f8f4e8'), 0, 0.0625, -0.004).b(0.0015, 0.001, 0.012, mat('paint', '#202020'), 0, 0.068, -0.009, 0, 0, 0, 0.0002).b(0.009, 0.001, 0.0015, mat('paint', '#202020'), 0.004, 0.068, -0.004, 0, 0, 0, 0.0002).c(0.003, 0.003, 0.004, mat('steel', '#e8c050'), 0.0225, 0.062, -0.004, 0, 0, Math.PI / 2),
    jewel: K => K.l([[0, 0], [0.040, 0.002], [0.048, 0.022], [0.040, 0.048], [0.018, 0.062], [0.024, 0.074], [0.020, 0.076], [0, 0.066]], mat('cloth', '#7a2a6a')).t(0.018, 0.0024, mat('steel', '#e8c050'), 0, 0.062, 0, Math.PI / 2).t(0.012, 0.0024, mat('steel', '#e8c050'), 0.058, 0.004, 0.020, Math.PI / 2).s(0.005, mat('gloss', '#e03050'), 0.058, 0.010, 0.032).t(0.012, 0.002, mat('steel', '#e0e4e8'), 0.046, 0.004, 0.042, Math.PI / 2 - 0.2).s(0.005, mat('gloss', '#60d0ff'), 0.046, 0.009, 0.054),
    optic: K => K.c(0.026, 0.026, 0.11, mat('dull', '#38444c'), 0, 0.040, 0, 0, 0, Math.PI / 2).c(0.032, 0.029, 0.034, mat('dull', '#2c363c'), 0.066, 0.040, 0, 0, 0, -Math.PI / 2).c(0.028, 0.028, 0.002, mat('gloss', '#7a50c0'), 0.084, 0.040, 0, 0, 0, Math.PI / 2).c(0.024, 0.024, 0.002, mat('gloss', '#3a7a90'), -0.0565, 0.040, 0, 0, 0, Math.PI / 2).c(0.010, 0.010, 0.02, mat('dull', '#2c363c'), 0, 0.072, 0).b(0.06, 0.012, 0.03, mat('dull', '#2c363c'), 0, 0.007, 0),
    silver: K => ingot(K, mat('steel', '#e4eaf0'), 3), forgediron: K => ingot(K, mat('dull', '#8e98a2'), 2), steel: K => ingot(K, mat('steel', '#c4d0da'), 3),
    drive: K => K.b(0.075, 0.012, 0.11, mat('dull', '#30363c'), 0, 0.008, 0).b(0.05, 0.001, 0.06, mat('paint', '#e8eef0'), 0, 0.0146, 0.012, 0, 0, 0, 0.0002).b(0.006, 0.002, 0.006, mat('glow', '#40e0ff'), 0.026, 0.0148, -0.042, 0, 0, 0, 0.0005).b(0.03, 0.006, 0.010, mat('steel', '#d0b860'), 0, 0.008, -0.059),
    reel: K => { K.c(0.085, 0.085, 0.003, mat('dull', '#8a9096'), 0, 0.020, 0, 0, 0, 0, 40).c(0.085, 0.085, 0.003, mat('dull', '#8a9096'), 0, 0.002, 0, 0, 0, 0, 40).c(0.070, 0.070, 0.015, mat('gloss', '#3a2418'), 0, 0.011, 0, 0, 0, 0, 40).c(0.012, 0.012, 0.024, mat('steel', '#c8ced2'), 0, 0.012, 0); for (let i = 0; i < 5; i++) { const a = i * Math.PI * 0.4; K.c(0.017, 0.017, 0.0032, mat('paint', '#241a14'), Math.cos(a) * 0.045, 0.0202, Math.sin(a) * 0.045); } return K; },
    serum: K => K.c(0.013, 0.013, 0.11, mat('glass', '#c8f8d0'), 0, 0.085, 0).c(0.011, 0.011, 0.066, mat('glow', '#58e070'), 0, 0.066, 0).c(0.005, 0.005, 0.05, mat('paint', '#e8ecee'), 0, 0.160, 0).c(0.016, 0.016, 0.004, mat('paint', '#e8ecee'), 0, 0.186, 0).b(0.046, 0.004, 0.018, mat('paint', '#e8ecee'), 0, 0.141, 0).c(0.0012, 0.0008, 0.045, mat('steel', '#d8e0e4'), 0, 0.010, 0, 0, 0, 0, 8).c(0.006, 0.003, 0.012, mat('paint', '#e8ecee'), 0, 0.026, 0),
    rawmeat: K => K.r(0.058, 4, mat('gloss', '#a83440'), 0, 0.034, 0, 0.55).r(0.050, 7, mat('gloss', '#e0b8a8'), 0.010, 0.026, -0.022, 0.42).c(0.009, 0.011, 0.10, mat('gloss', '#ece2cc'), -0.062, 0.032, 0.008, 0, 0.1, Math.PI / 2).s(0.013, mat('gloss', '#ece2cc'), -0.112, 0.036, 0.002).s(0.012, mat('gloss', '#ece2cc'), -0.110, 0.026, 0.014),
    roast: K => K.r(0.058, 4, mat('gloss', '#7a3a1a'), 0, 0.034, 0, 0.58).r(0.044, 9, mat('gloss', '#9a5226'), 0.014, 0.040, 0.012, 0.50).c(0.009, 0.011, 0.10, mat('gloss', '#e8dcc0'), -0.062, 0.032, 0.008, 0, 0.1, Math.PI / 2).s(0.013, mat('gloss', '#e8dcc0'), -0.112, 0.036, 0.002).s(0.012, mat('gloss', '#e8dcc0'), -0.110, 0.026, 0.014),
    cookedmeat: K => bowl(K, '#8a4418').r(0.016, 2, mat('gloss', '#6a3012'), -0.020, 0.044, 0.010).r(0.014, 5, mat('gloss', '#74381a'), 0.024, 0.044, -0.008).r(0.012, 7, mat('gloss', '#d88a30'), 0.004, 0.045, 0.030).r(0.011, 3, mat('gloss', '#d88a30'), -0.010, 0.045, -0.030),
    soup: K => bowl(K, '#d8903a').r(0.013, 2, mat('gloss', '#e8d090'), -0.022, 0.044, 0.014).r(0.012, 5, mat('gloss', '#f0c840'), 0.022, 0.044, 0.010).r(0.012, 7, mat('gloss', '#a07848'), 0.002, 0.044, -0.026).b(0.012, 0.002, 0.006, mat('leaf', '#4a8a30'), 0.010, 0.045, 0.030, 0, 0.6, 0),
    keycard: K => K.b(0.086, 0.002, 0.054, mat('gloss', '#c83028'), 0, 0.028, 0, Math.PI / 2 - 0.25, 0, 0, 0.0008).b(0.070, 0.0024, 0.008, mat('paint', '#181818'), 0, 0.044, 0.0042, Math.PI / 2 - 0.25, 0, 0, 0.0004).b(0.014, 0.0026, 0.011, mat('steel', '#e0c060'), -0.024, 0.024, -0.001, Math.PI / 2 - 0.25, 0, 0, 0.0004),
    gunpowder: K => tin(K, '#5a5248', 0.095, 0.040).c(0.014, 0.014, 0.010, mat('dull', '#303438'), 0, 0.100, 0).k(0.030, 0.020, mat('rock', '#4a4a4c'), 0.066, 0.010, 0.020),
    biosample: K => K.c(0.026, 0.026, 0.012, mat('dull', '#c0c8d0'), 0, 0.006, 0).c(0.022, 0.022, 0.10, mat('glass', '#a0e8ff'), 0, 0.062, 0).c(0.013, 0.013, 0.080, mat('glow', '#38b8f0'), 0, 0.058, 0).c(0.026, 0.026, 0.016, mat('dull', '#c0c8d0'), 0, 0.120, 0).b(0.010, 0.10, 0.004, mat('dull', '#c0c8d0'), 0.025, 0.062, 0).b(0.010, 0.10, 0.004, mat('dull', '#c0c8d0'), -0.025, 0.062, 0),
    counteragent: K => K.c(0.026, 0.026, 0.012, mat('dull', '#d8c070'), 0, 0.006, 0).c(0.022, 0.022, 0.10, mat('glass', '#b0ffd0'), 0, 0.062, 0).c(0.013, 0.013, 0.080, mat('glow', '#30d880'), 0, 0.058, 0).c(0.026, 0.026, 0.016, mat('dull', '#d8c070'), 0, 0.120, 0).b(0.010, 0.10, 0.004, mat('dull', '#d8c070'), 0.025, 0.062, 0).b(0.010, 0.10, 0.004, mat('dull', '#d8c070'), -0.025, 0.062, 0),
    log: K => { for (const [x, y, z] of [[0, 0.045, -0.046], [0, 0.045, 0.046], [0.01, 0.122, 0]]) K.c(0.044, 0.046, 0.36, mat('bark', '#9a8068'), x, y, z, 0, 0, Math.PI / 2).c(0.040, 0.040, 0.362, mat('wood', '#e0bc88'), x, y, z, 0, 0, Math.PI / 2); return K; },
    stick: K => { for (let i = 0; i < 6; i++) K.c(0.0055, 0.0085, 0.34 - (i % 3) * 0.04, mat('bark', i % 2 ? '#a88a68' : '#8a6c4c'), (i - 2.5) * 0.004, 0.010 + (i % 3) * 0.013, (i - 2.5) * 0.011, 0, (i - 2.5) * 0.12, Math.PI / 2, 10); return K.b(0.018, 0.045, 0.060, mat('cloth', '#b89a64'), 0, 0.024, 0, 0, 0, 0, 0.010); },
    fiber: K => { for (let i = 0; i < 16; i++) K.c(0.0016, 0.0030, 0.26 - (i % 4) * 0.02, mat('leaf', i % 3 ? '#9cae60' : '#7c9048'), Math.cos(i * 1.9) * 0.016, 0.13, Math.sin(i * 1.9) * 0.016, Math.sin(i * 1.9) * 0.16, 0, -Math.cos(i * 1.9) * 0.16, 6); return K.t(0.018, 0.005, mat('cloth', '#b89a64'), 0, 0.10, 0, Math.PI / 2); },
    resin: K => K.r(0.034, 3, mat('gloss', '#c87818'), -0.012, 0.028, 0, 0.9).r(0.022, 6, mat('gloss', '#e09a30'), 0.034, 0.018, 0.014).r(0.015, 8, mat('gloss', '#e8ac48'), 0.012, 0.012, 0.040),
    clay: K => K.r(0.062, 2, mat('paint', '#a8644a'), 0, 0.040, 0, 0.7).r(0.036, 7, mat('paint', '#98563e'), 0.066, 0.024, 0.020, 0.75), 
    ironore: K => K.r(0.060, 5, mat('rock', '#a06a50'), -0.020, 0.044, 0, 0.85).r(0.042, 9, mat('rock', '#8a5a48'), 0.056, 0.030, 0.018, 0.85).s(0.010, mat('steel', '#c88a60'), -0.020, 0.084, 0.026, 1, 0.5, 1).s(0.008, mat('steel', '#c88a60'), 0.020, 0.062, 0.042).s(0.008, mat('steel', '#c88a60'), -0.060, 0.056, 0.036),
    coal: K => K.r(0.050, 2, mat('gloss', '#1c1c20'), -0.026, 0.038, 0, 0.85).r(0.040, 6, mat('gloss', '#242428'), 0.044, 0.030, 0.012, 0.85).r(0.028, 8, mat('gloss', '#18181c'), 0.006, 0.022, 0.052, 0.85),
    sand: K => K.l([[0, 0], [0.095, 0], [0.080, 0.012], [0.048, 0.034], [0.014, 0.054], [0, 0.056]], mat('rock', '#e8cc94')),
    compost: K => K.l([[0, 0], [0.095, 0], [0.080, 0.014], [0.046, 0.036], [0.014, 0.050], [0, 0.052]], mat('rock', '#5a4630')).c(0.002, 0.002, 0.04, mat('leaf', '#5a8a38'), 0.004, 0.066, 0, 0, 0, 0.1, 6).s(0.011, mat('leaf', '#6aa040'), 0.012, 0.086, 0, 1, 0.35, 0.7).s(0.010, mat('leaf', '#6aa040'), -0.008, 0.080, 0.002, 1, 0.35, 0.7),
    hide: K => K.c(0.034, 0.034, 0.17, mat('cloth', '#8a6644'), 0, 0.034, 0, 0, 0, Math.PI / 2).c(0.022, 0.022, 0.173, mat('cloth', '#d8b498'), 0, 0.034, 0, 0, 0, Math.PI / 2).b(0.165, 0.006, 0.07, mat('cloth', '#8a6644'), 0, 0.004, 0.046, 0, 0, 0, 0.002).b(0.010, 0.074, 0.074, mat('cloth', '#b89a64'), 0.046, 0.035, 0, 0, 0, 0, 0.02).b(0.010, 0.074, 0.074, mat('cloth', '#b89a64'), -0.046, 0.035, 0, 0, 0, 0, 0.02),
    fat: K => K.r(0.045, 3, mat('gloss', '#f0e4c4'), -0.016, 0.032, 0, 0.7).r(0.032, 6, mat('gloss', '#e8d8b0'), 0.040, 0.022, 0.014, 0.7), 
    bone: K => { for (let i = 0; i < 3; i++) { const a = i * 0.9 - 0.8, y = 0.012 + i * 0.013; K.c(0.007, 0.007, 0.13, mat('gloss', '#e8dec4'), 0, y, 0, 0, a, Math.PI / 2); for (const s of [1, -1]) for (const q of [0.010, -0.010]) K.s(0.011, mat('gloss', '#e8dec4'), Math.cos(a) * s * 0.066 + Math.sin(a) * q, y, -Math.sin(a) * s * 0.066 + Math.cos(a) * q); } return K; },
    feather: K => { for (let i = 0; i < 3; i++) { const p = Q.path(); p.moveTo(0, 0).quadraticCurveTo(0.026, 0.05, 0.016, 0.13).quadraticCurveTo(0.006, 0.17, 0, 0.18).quadraticCurveTo(-0.014, 0.12, -0.016, 0.06).quadraticCurveTo(-0.010, 0.02, 0, 0); K.put(Q.extrude(p, { depth: 0.0015, bevelEnabled: false, curveSegments: 8 }), mat('leaf', ['#6a6258', '#9a9284', '#4a443c'][i]), (i - 1) * 0.02, 0.02, i * 0.006, 0, 0, (1 - i) * 0.42).c(0.0011, 0.0018, 0.20, mat('gloss', '#e8e0d0'), (i - 1) * 0.02 - Math.sin((1 - i) * 0.42) * 0.09, 0.02 + Math.cos((1 - i) * 0.42) * 0.09, i * 0.006 + 0.001, 0, 0, (1 - i) * 0.42, 6); } return K; },
    leather: K => { for (let i = 0; i < 3; i++) K.b(0.15 - i * 0.006, 0.010, 0.11 - i * 0.005, mat('gloss', ['#6a3c1e', '#7c4826', '#8a522c'][i]), 0, 0.006 + i * 0.011, 0, 0, (i - 1) * 0.07, 0, 0.004); return K; },
    rope: K => { for (let i = 0; i < 5; i++) K.t(0.050 - (i % 2) * 0.004, 0.0085, mat('cloth', i % 2 ? '#c4a468' : '#b08e54'), 0, 0.010 + i * 0.015, 0, Math.PI / 2 + (i % 2 ? 0.04 : -0.04), 0, i); return K.c(0.008, 0.008, 0.08, mat('cloth', '#c4a468'), 0.066, 0.010, 0.040, Math.PI / 2, 0, 0.3); },
    glass: K => K.b(0.15, 0.19, 0.005, mat('glass', '#b8e4e8'), 0, 0.10, 0.010, -0.12, 0.25, 0, 0.001).b(0.15, 0.19, 0.005, mat('glass', '#c8f0f0'), 0.012, 0.10, -0.014, -0.12, 0.15, 0, 0.001).b(0.16, 0.012, 0.05, mat('wood', '#c49a64'), 0, 0.006, 0),
    brick: K => { for (const [x, y, z, r] of [[-0.052, 0.018, 0, 0], [0.052, 0.018, 0.002, 0.04], [0, 0.054, 0, -0.06]]) K.b(0.098, 0.034, 0.050, mat('rock', '#c0603f'), x, y, z, 0, r, 0, 0.003); return K; },
    mortar: K => K.b(0.15, 0.19, 0.075, mat('cloth', '#c8c4b8'), 0, 0.095, 0, 0, 0, 0, 0.022).b(0.10, 0.06, 0.002, mat('paint', '#6a7078'), 0, 0.10, 0.0385).b(0.15, 0.012, 0.03, mat('cloth', '#a8a498'), 0, 0.190, 0), 
    pipe: K => { for (const [y, z, m] of [[0.014, -0.016, '#8c969e'], [0.014, 0.016, '#a0a8ae'], [0.041, 0, '#969ea6']]) K.c(0.014, 0.014, 0.28, mat('steel', m), 0, y, z, 0, 0, Math.PI / 2).c(0.0105, 0.0105, 0.2805, mat('paint', '#181a1c'), 0, y, z, 0, 0, Math.PI / 2); return K; },
    spring: K => { for (const [x, z, r, n] of [[-0.024, 0, 0.018, 9], [0.026, 0.012, 0.012, 11]]) for (let i = 0; i < n; i++) K.t(r, 0.0021, mat('steel', '#b8c0c6'), x, 0.004 + i * 0.0085, z, Math.PI / 2 + 0.13, 0, 0); return K; },
    rubber: K => K.t(0.060, 0.022, mat('paint', '#262628'), 0, 0.022, 0, Math.PI / 2).b(0.11, 0.010, 0.030, mat('paint', '#303032'), 0.02, 0.050, 0.01, 0.1, 0.5, 0.05), 
    plastic: K => K.b(0.09, 0.05, 0.06, mat('gloss', '#3f78a8'), -0.02, 0.025, 0, 0, 0.3, 0, 0.012).b(0.07, 0.006, 0.05, mat('gloss', '#d8d8d4'), 0.040, 0.030, 0.020, 0.6, 0.2, 0.3).c(0.016, 0.018, 0.05, mat('gloss', '#c84838'), 0.046, 0.025, -0.034), 
    tape: K => K.l([[0.026, -0.022], [0.052, -0.022], [0.052, 0.022], [0.026, 0.022]], mat('dull', '#a8aeb4'), 0, 0.052, 0, Math.PI / 2).l([[0.024, -0.022], [0.0265, -0.022], [0.0265, 0.022], [0.024, 0.022]], mat('paint', '#b08850'), 0, 0.052, 0, Math.PI / 2).b(0.044, 0.002, 0.05, mat('dull', '#a8aeb4'), 0, 0.002, 0.026, 0, Math.PI / 2, 0, 0.0005),
    oil: K => K.b(0.095, 0.15, 0.05, mat('gloss', '#3c5a34'), 0, 0.075, 0, 0, 0, 0, 0.012).b(0.06, 0.06, 0.002, mat('paint', '#e8c860'), 0, 0.070, 0.0262).c(0.013, 0.013, 0.02, mat('paint', '#1c1c1c'), 0.026, 0.158, 0).c(0.004, 0.006, 0.05, mat('paint', '#1c1c1c'), 0.026, 0.19, 0),
    motor: K => { K.c(0.044, 0.044, 0.10, mat('dull', '#46606a'), 0, 0.050, 0, 0, 0, Math.PI / 2).c(0.046, 0.046, 0.014, mat('dull', '#30363a'), 0.054, 0.050, 0, 0, 0, Math.PI / 2).c(0.046, 0.046, 0.014, mat('dull', '#30363a'), -0.054, 0.050, 0, 0, 0, Math.PI / 2).c(0.007, 0.007, 0.05, mat('steel', '#c8d0d4'), 0.082, 0.050, 0, 0, 0, Math.PI / 2).b(0.10, 0.010, 0.08, mat('dull', '#30363a'), 0, 0.005, 0); for (let i = 0; i < 8; i++) K.b(0.084, 0.006, 0.005, mat('dull', '#3a525c'), 0, 0.050 + Math.sin(i * Math.PI / 4) * 0.045, Math.cos(i * Math.PI / 4) * 0.045, i * Math.PI / 4, 0, 0); return K; },
    bulb: K => K.l([[0, 0.030], [0.013, 0.032], [0.016, 0.046], [0.030, 0.072], [0.031, 0.086], [0.022, 0.106], [0, 0.114]], mat('glass', '#fff4d0')).c(0.013, 0.013, 0.026, mat('steel', '#c0a868'), 0, 0.020, 0).c(0.005, 0.009, 0.008, mat('paint', '#202020'), 0, 0.004, 0).t(0.007, 0.0012, mat('glow', '#ffb040'), 0, 0.078, 0),
    contacts: K => { K.b(0.10, 0.008, 0.064, mat('paint', '#2a3038'), 0, 0.004, 0); for (let i = 0; i < 6; i++) K.c(0.0065, 0.0065, 0.008, mat('steel', '#c89a40'), -0.034 + (i % 3) * 0.034, 0.012, i > 2 ? 0.016 : -0.016).s(0.006, mat('steel', '#f0f4f8'), -0.034 + (i % 3) * 0.034, 0.017, i > 2 ? 0.016 : -0.016, 1, 0.6, 1); return K; },
    berries: K => { for (let i = 0; i < 11; i++) { const a = i * 2.4, q = Math.sqrt(i) * 0.013; K.s(0.0125, mat('gloss', i % 3 ? '#5a1c48' : '#80284e'), Math.cos(a) * q, 0.012 + (i < 4 ? 0.016 : 0), Math.sin(a) * q); } return leafy(K, '#4c7a30', 4, 0.05, 0.1, 0.02); },
    mushroom: K => { for (const [x, z, k] of [[-0.018, 0, 1], [0.030, 0.010, 0.72], [0.006, 0.036, 0.52]]) K.l([[0, 0], [0.011 * k, 0], [0.008 * k, 0.025 * k], [0.009 * k, 0.048 * k], [0, 0.05 * k]], mat('paint', '#e8dcc4'), x, 0, z).l([[0, 0.040 * k], [0.030 * k, 0.042 * k], [0.033 * k, 0.047 * k], [0.026 * k, 0.062 * k], [0.012 * k, 0.071 * k], [0, 0.073 * k]], mat('gloss', '#a87440'), x, 0, z); return K; },
    herbs: K => leafy(K, '#5c9440', 12, 0.10, 0.14).t(0.012, 0.004, mat('cloth', '#b89a64'), 0, 0.016, 0, Math.PI / 2),
    potato: K => K.r(0.040, 3, mat('paint', '#b48c54'), -0.024, 0.030, 0, 0.78).r(0.034, 6, mat('paint', '#a47c48'), 0.042, 0.026, 0.010, 0.8).r(0.026, 8, mat('paint', '#c09a60'), 0.008, 0.020, 0.046, 0.8), 
    seedpotato: K => K.r(0.024, 3, mat('paint', '#9a7444'), -0.022, 0.020, 0, 0.8).r(0.022, 6, mat('paint', '#8c683c'), 0.026, 0.018, 0.006, 0.8).c(0.002, 0.004, 0.020, mat('leaf', '#b8c878'), -0.018, 0.044, 0, 0.2, 0, 0.3, 6).c(0.002, 0.004, 0.016, mat('leaf', '#b8c878'), 0.030, 0.038, 0.008, 0, 0, -0.4, 6),
    corn: K => { K.c(0.016, 0.022, 0.15, mat('paint', '#e8c050'), 0, 0.024, 0, 0, 0, Math.PI / 2 - 0.05); for (let r = 0; r < 9; r++) for (let i = 0; i < 12; i++) { const a = r * Math.PI * 2 / 9 + (i % 2) * 0.1, x = -0.066 + i * 0.0118, R = 0.0205 - i * 0.0005; K.put(Q.sphere(0.0064, 6, 5), mat('gloss', i % 3 ? '#f0c840' : '#e4b430'), x, 0.026 + Math.sin(a) * R, Math.cos(a) * R); } for (const s of [1, -1]) K.b(0.12, 0.004, 0.034, mat('leaf', '#8aa848'), 0.060, 0.016, s * 0.022, s * 0.6, s * 0.18, 0, 0.001); return K; },
    seedcorn: K => { K.b(0.07, 0.075, 0.035, mat('cloth', '#c8a878'), 0, 0.037, 0, 0, 0, 0, 0.012); for (let i = 0; i < 9; i++) K.s(0.006, mat('gloss', '#e8b838'), 0.036 + (i % 3) * 0.011, 0.005, 0.014 + ((i / 3) | 0) * 0.011, 1, 0.6, 1.2); return K; },
    rawfish: K => fish(K, '#8c9ea8', '#c8d4d8'), grillfish: K => fish(K, '#a86a34', '#c88a4c'),
    cornbread: K => K.b(0.12, 0.042, 0.08, mat('paint', '#d8a040'), 0, 0.021, 0, 0, 0.2, 0, 0.012).b(0.118, 0.008, 0.078, mat('paint', '#a86c28'), 0, 0.041, 0, 0, 0.2, 0, 0.004).b(0.022, 0.040, 0.078, mat('paint', '#e8b858'), 0.080, 0.020, 0.018, 0, 0.35, -0.12, 0.004),
    tea: K => K.l([[0, 0], [0.028, 0], [0.032, 0.006], [0.034, 0.070], [0.031, 0.070], [0.029, 0.008], [0, 0.006]], mat('gloss', '#5a6a70')).l([[0, 0.058], [0.030, 0.058], [0, 0.059]], mat('gloss', '#8a9a34')).t(0.017, 0.0045, mat('gloss', '#5a6a70'), 0.040, 0.038, 0, 0, 0, 0).b(0.018, 0.001, 0.008, mat('leaf', '#5a9038'), 0.004, 0.060, 0.006, 0, 0.5, 0, 0.0003),
    poultice: K => K.b(0.10, 0.018, 0.075, mat('cloth', '#e4dcc8'), 0, 0.010, 0, 0, 0.2, 0, 0.007).r(0.030, 5, mat('leaf', '#5a8a40'), 0, 0.022, 0, 0.45).b(0.012, 0.024, 0.078, mat('cloth', '#d0c6b0'), 0.034, 0.011, 0.006, 0, 0.2, 0, 0.005),
  };
  function fish(K, c, belly) { const L = [[0, -0.095], [0.010, -0.080], [0.024, -0.040], [0.027, 0], [0.020, 0.040], [0.009, 0.075], [0.006, 0.088]]; K.l(L, mat('gloss', c), 0, 0.030, 0, 0, 0, Math.PI / 2); const o = K.g.children[0]; o.scale.set(1, 1, 0.55); const p = Q.path(); p.moveTo(0, 0).lineTo(0.045, 0.034).lineTo(0.034, 0).lineTo(0.045, -0.034).lineTo(0, 0); K.put(Q.extrude(p, { depth: 0.002, bevelEnabled: false }), mat('leaf', c), -0.082, 0.030, 0, 0, Math.PI, 0); const q = Q.path(); q.moveTo(-0.03, 0).lineTo(0, 0.020).lineTo(0.03, 0.004).lineTo(-0.03, 0); K.put(Q.extrude(q, { depth: 0.002, bevelEnabled: false }), mat('leaf', c), 0, 0.054, 0); return K.s(0.0045, mat('gloss', '#101010'), 0.068, 0.034, 0.010).s(0.020, mat('gloss', belly), 0.010, 0.022, 0, 2.4, 0.7, 0.55); }
  I.SHAPES = S;
  // a thing's shape, about as big as it really is, standing on y = 0
  I.model = (id) => {
    const d = PR.ITEMS[id]; if (!d) { const K = new Kit(); if (S[id]) S[id](K); return K.g; }
    if (d.gun) { const w = Z.Guns.make(d.gun), g = Z.Guns.build(w.def, 0).group; g.rotation.y = Math.PI / 2; const h = new Z.S.Group(); h.add(g); return h; }
    if (d.tool && Z.Tools) { const t = Z.Tools.model(d.tool); if (t) return t; }
    const f = S[d.shape || id]; const K = new Kit(); if (f) f(K); else if (d.att) box(K, { optic: '#30383e', barrel: '#40464c', stock: '#4a3a2a', mag: '#30343a' }[d.att && Z.Attach.byId[d.att].slot] || '#38424a', 0.10, 0.05, 0.05, d.color); else box(K, d.color || '#807868', 0.09, 0.07, 0.06);
    return K.g;
  };
  // the picture in the menus: `turn`, how it is seen
  const VIEW = { log: [0.7, 0.35], planks: [0.7, 0.4], pipe: [0.7, 0.35], stick: [0.8, 0.45], wire: [0.5, 0.55], rope: [0.5, 0.55], reel: [0.4, 0.8], board: [0.5, 0.75], keycard: [0.25, 0.25], spring: [0.4, 0.3], sand: [0.4, 0.35], drive: [0.6, 0.75], contacts: [0.5, 0.65], cookedmeat: [0.4, 0.75], soup: [0.4, 0.75], rawfish: [0.35, 0.4], grillfish: [0.35, 0.4], corn: [0.45, 0.5], feather: [0.1, 0.1] };
  I.view = (id) => VIEW[id] || [0.55, 0.38];
  I.mat = mat; I.Kit = Kit; I.lump = lump;
})();
