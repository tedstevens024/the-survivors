# World generation spec (from the owner, 2026-12-16, word for word)

The plan that carries it out is round 11 in `docs/PLAN.md`, split into tested sub-rounds. Everything stays
code-only and original: the spec names kinds of places, not real businesses, and nothing uses real brands, logos
or signs.

---

You are fine-tuning the procedural world generation system for my 3D game. Update the map/world generator to support four distinct density zones—Big City, Medium City, Small City/Rural Town, and Country/Wilderness—along with zone-specific buildings, interior room layouts, and environmental micro-props.

### WORLD GENERATION REQUIREMENTS

#### 1. Zone Density & Transition Rules
- Implement distinct generation biomes/zones that transition naturally from high-density urban cores outward into suburban strips, small towns, and rural wilderness.
- Ensure every generated building has 100% enterable interiors with logical room-to-room architectural grammar (e.g., storefronts connect to back storage/offices, houses have kitchens/bathrooms/bedrooms, multi-story buildings have functional stairwells, fire escapes, or elevator shafts).
- Guarantee clear navigation paths and kiting/combat lanes inside buildings and across streets without blocking doorways or stairs with props.

#### 2. Zone Building Pools & Interior Archetypes

**ZONE A: Big City (Downtown / High-Density Urban)**
- **Style:** Verticality, concrete/brick/glass, multi-floor interiors, basements/subterranean levels, tight alleyways.
- **Residential:**
  - *High-Rise Luxury Apartments:* 10–30 floors, ground lobby with security desk, elevator shafts, stairwells, apartments, penthouse suites.
  - *Brick Brownstones / Rowhouses:* 3–4 narrow stories, front stoop stairs, basement apartments, roof access.
  - *Public Housing Projects:* Multi-building brick complexes, central courtyard, shared hallways, boarded-up units.
  - *Converted Warehouse Lofts:* Exposed brick, freight elevators, open floor plans, exterior fire escapes.
- **Commercial & Retail:**
  - *Bodega / Corner Deli:* Cramped aisles, deli counter, basement storage, back alley door.
  - *Multi-Story Department Store:* Escalators/stairs, clothing racks, cosmetics floor, loading dock.
  - *Bank / Financial Branch:* Teller counter with security glass, safety deposit vault, manager offices, ATM vestibule.
  - *Pharmacy / Drugstore:* Prescription counter in back, retail aisles, storage room.
  - *24-Hour Laundromat & Dry Cleaner:* Rows of washers/dryers, folding tables, hanging garment racks.
  - *Pawn Shop / Check Cashing:* Window security bars, glass display cases, locked back office.
  - *Fast Food Joint:* Kitchen fryers, walk-in freezer, counter seating.
- **Civic, Medical & Industrial:**
  - *Metropolitan Hospital:* ER bay, operating theaters, patient rooms, morgue basement, helipad roof.
  - *Police Precinct:* Holding cells, evidence locker, armory, dispatch room, garage.
  - *Fire Station:* Apparatus bay for trucks, living quarters, equipment lockers.
  - *Subway / Metro Station:* Street stairs, turnstiles, ticket booth, underground platforms, maintenance tunnels.
  - *Multi-Level Parking Garage:* Ramps, concrete pillars, toll booth, roof access.
  - *Construction Site:* Steel frame, scaffolding, crane, shipping container office, portable toilets.

**ZONE B: Medium City (Suburban / Commercial Strip)**
- **Style:** Wide multi-lane roads, large parking lots, 1–3 story buildings, modular strip malls, residential street grids.
- **Residential:**
  - *Two-Story Colonial / Craftsman House:* Front porch, attached 2-car garage, basement, backyard patio, fenced yard.
  - *Ranch-Style Single-Story House:* Ground-floor layout, carport, backyard shed.
  - *Garden-Style Apartment Complex:* 2–3 story buildings around a central courtyard/pool and parking lot.
  - *Duplex / Townhomes:* Shared center walls, mirrored layouts, small front lawns.
- **Commercial & Strip Malls:**
  - *Big-Box Grocery Store:* Wide aisles, produce/meat sections, back warehouse with loading bays.
  - *Hardware & Home Improvement Store:* Lumber aisles, tool shelves, garden center, forklift bays.
  - *Modular Strip Mall Units:* Mix-and-match storefronts (nail salon, martial arts dojo, pizza parlor, smoke shop, insurance office, dry cleaner).
  - *Auto Parts Store & Repair Garage:* Hydraulic lifts, tire racks, oil pit, waiting room.
  - *Gas Station + Convenience Mart:* Fuel canopy, underground tank hatches, walk-in cooler, car wash tunnel.
  - *Self-Storage Facility:* Rows of roll-up metal doors, fenced perimeter, gate, manager office.
  - *U-Shaped Motel:* Exterior walkways, ice machine alcove, laundry room, front office.
- **Civic & Recreation:**
  - *High School / Middle School:* Lockers, classrooms, gymnasium, cafeteria, science labs, bleachers.
  - *Community Recreation Center:* Indoor basketball court, weight room, locker rooms.
  - *Public Library:* Bookshelves, computer area, study rooms, basement archives.
  - *Veterinary Clinic:* Exam rooms, kennels, grooming tubs.

**ZONE C: Small City / Rural Town (Main Street / Industrial Edge)**
- **Style:** Historic 1–2 story brick Main Street storefronts, older wood-frame homes, agricultural/rail infrastructure.
- **Residential:**
  - *Older Victorian / Town Farmhouse:* Wrap-around porch, cellar storm doors, detached garage, large yard.
  - *Mobile Home / Trailer Park:* Single-wide and double-wide trailers, metal skirting, wooden decks, gravel driveways.
  - *Boarding House / Bed & Breakfast:* Multiple small bedrooms, shared dining room, parlor.
- **Main Street & Local Businesses:**
  - *Mom-and-Pop General Store:* Wooden floors, hardware corner, canned goods, post office counter.
  - *Classic Diner:* Booth seating, counter with stools, flat-top grill kitchen.
  - *Dive Bar / Tavern:* Pool tables, dartboards, barstools, back alley exit.
  - *Gun & Tackle / Sporting Goods Shop:* Locked weapon racks, ammo shelves, fishing gear.
  - *Barber Shop / Salon:* Swivel chairs, mirrors, waiting bench.
  - *Local Print Shop / Newspaper Office:* Printing presses, desks, paper storage.
- **Industrial & Civic:**
  - *Grain Elevator & Feed Store:* Tall silos, bagged fertilizer warehouse, loading scales.
  - *Train Depot & Rail Yard:* Freight cars, switching tower, loading platforms, tracks.
  - *Volunteer Fire Dept & Town Hall:* Combined brick building, siren tower, meeting hall.
  - *Water Treatment Plant / Water Tower:* Fenced pumps, tanks, catwalks.
  - *Junkyard / Salvage Yard:* Stacked crushed cars, guard shack, office trailer, scrap piles.

**ZONE D: Country / Wilderness / Rural Outskirts**
- **Style:** High isolation, dirt/gravel roads, wood and corrugated metal structures, homesteads, natural tree/terrain cover.
- **Residential & Homesteads:**
  - *Working Farmhouse:* Mudroom, root cellar, wood-burning stove, large kitchen, wrap-around porch.
  - *Hunting Cabin / A-Frame:* Loft bedroom, fireplace, gun cabinet, wooden deck, firewood stack.
  - *Off-Grid Bunker / Prepper Compound:* Reinforced concrete hatch/entrance, generator room, food storage shelving, solar panels.
  - *Abandoned Homestead:* Partially collapsed roof, boarded windows, rusted tractor, stone well.
- **Agricultural & Outbuildings (Cluster near Farmhouses):**
  - *Red Timber Barn:* Hayloft, livestock stalls, tack room, large sliding doors.
  - *Metal Equipment Shed / Pole Barn:* Farm machinery, welding station, fuel drums.
  - *Greenhouse / Nursery:* Glass/plastic panels, potting tables, irrigation pipes.
  - *Small Outbuildings:* Chicken coop, grain silo, smokehouse.
- **Roadside & Wilderness Infrastructure:**
  - *Rural Gas Station / Bait & Tackle:* 2 old gas pumps, bait coolers, small store, attached owner's living quarters.
  - *Fire Lookout Tower:* Tall steel/wood frame, stairs/catwalk, glass-walled cab with radio desk and map table.
  - *Ranger Station / Campground:* Log office, bathhouse, picnic pavilions, RV pads, fire pits.
  - *Lumber Mill / Sawmill:* Log piles, conveyor belts, saw shed, sawdust mounds.
  - *Electrical Substation / Radio Tower:* Chain-link fence, transformers, small control shack.
  - *Water Crossings:* Covered wooden bridge, wooden fishing pier, small boathouse.

#### 3. Zone-Specific Street & Environmental Micro-Props
Populate exterior streets, alleys, yards, and wilderness perimeters using zone-appropriate prop sets:
- **Big & Medium City Props:** Dumpsters, newspaper boxes, bus shelters, fire hydrants, scaffolding, traffic lights, streetlights, parked vehicles, rooftop HVAC units, alley pallets/crates.
- **Small City & Country Props:** Propane tanks, rusted mailboxes, split-rail/chain-link fences, hay bales, firewood stacks, wooden utility poles with transformers, cars on cinder blocks, highway/mile-marker signs, drainage culverts.

### IMPLEMENTATION INSTRUCTIONS
1. Organize these building archetypes into weighted procedural spawn tables per zone so buildings cluster logically (e.g., commercial buildings on main roads/intersections, residential homes on side streets, barns/silos paired with farmhouses).
2. Ensure modular variety (exterior facades, roof styles, interior room permutations, and prop placement seeds) so repeated building archetypes do not look identical.
3. Verify collision meshes, doorway clearances, stair navmeshes, and multi-floor sightlines across all generated structures.
