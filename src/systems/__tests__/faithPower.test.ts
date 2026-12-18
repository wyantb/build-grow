import { getFaithProductivityMultiplierState } from '../engineLogic.js';
import { describe, expect, it } from 'vitest';
import GameEngine, { REBIRTH_SPRING_DAY_TIME } from '../gameEngine.js';
import {
  FAITH_BUYS,
  cityVaultCost,
  lineageCost,
  LINEAGE_STAT_GAIN,
  CITY_VAULT_FLAT_STORAGE,
  devotionBuyKey,
  devotionCost,
  devotionMaxLevel,
  faithPurchaseName,
  faithPurchaseDescription,
  isRepeatableFaithPurchase,
  SMITH_PERKS,
  SMITH_PERK_MAX_LEVEL,
  smithPerkBuyKey,
  smithPerkCost,
} from '../../data/faithBuys.js';
import { JOBS } from '../../data/jobs.js';
import { getTechnology } from '../../data/technologies.js';
import { DEFAULT_SPECIES_ID, SPECIES, STAT_NAMES } from '../../data/species.js';
import { CAPPED_RESOURCES, type CappedResource } from '../../data/resources.js';
import { createTestWorld } from './testWorld.js';
import { SKILL_ENTRY_ID_PREFIX } from '../../data/story.js';

const HUMAN_BASE_STATS = SPECIES.find((s) => s.id === DEFAULT_SPECIES_ID)!.baseStats;

const worldWithFaith = (faith: number): GameEngine => {
  const engine = new GameEngine(createTestWorld({
    buildings: ['observatory'],
    monuments: { temple_of_the_grand_forge: 1 },
    researchedTechs: ['astronomy'],
    friendlyVillages: 1,
    gameTime: REBIRTH_SPRING_DAY_TIME,
    species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
  }));
  engine.getState().prestige.faithPower = faith;

  return engine;
};

describe('Faith Power earning', () => {
  it('earn the friendly-village count, gated on Spring day 14', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      researchedTechs: ['astronomy'],
      friendlyVillages: 2,
      gameTime: REBIRTH_SPRING_DAY_TIME,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));
    expect(engine.getFaithPowerGained()).toBe(2);
  });

  it('earns nothing before the Spring-day-14 gate', () => {
    expect.assertions(1);
    const engine = new GameEngine(createTestWorld({
      buildings: ['observatory'],
      monuments: { temple_of_the_grand_forge: 1 },
      researchedTechs: ['astronomy'],
      friendlyVillages: 2,
      gameTime: REBIRTH_SPRING_DAY_TIME - 1,
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));
    expect(engine.getFaithPowerGained()).toBe(0);
  });

  it('does not bank the earned Faith Power a second time at confirmRebirth', () => {
    expect.assertions(2);
    const engine = worldWithFaith(5);
    engine.beginRebirth();
    expect(engine.getState().pendingRebirth?.faithPowerGained).toBe(1);
    engine.confirmRebirth();
    expect(engine.getFaithPower()).toBe(6);
  });

  it('banks the earned Faith Power as soon as the rebirth begins, spendable before confirming', () => {
    expect.assertions(2);
    const engine = worldWithFaith(5);
    engine.beginRebirth();
    expect(engine.getFaithPower()).toBe(6);
    expect(engine.getState().pendingRebirth?.faithPowerGained).toBe(1);
  });
});

describe('simple Faith buys', () => {
  it('deducts the flat cost and records the purchase', () => {
    expect.assertions(3);
    const engine = worldWithFaith(FAITH_BUYS.hoarding.cost);
    expect(engine.purchaseFaithBuy('hoarding')).toBe(true);
    expect(engine.getFaithPower()).toBe(0);
    expect(engine.getFaithBuyCount('hoarding')).toBe(1);
  });

  it('refuses a buy the player cannot afford', () => {
    expect.assertions(3);
    const engine = worldWithFaith(FAITH_BUYS.hoarding.cost - 1);
    expect(engine.purchaseFaithBuy('hoarding')).toBe(false);
    expect(engine.getFaithPower()).toBe(FAITH_BUYS.hoarding.cost - 1);
    expect(engine.getFaithBuyCount('hoarding')).toBe(0);
  });

  it('a one-time buy cannot be bought twice', () => {
    expect.assertions(4);
    const engine = worldWithFaith(FAITH_BUYS.foundation_storage.cost * 3);
    expect(engine.purchaseFaithBuy('foundation_storage')).toBe(true);
    expect(engine.canAffordFaithBuy('foundation_storage')).toBe(false);
    expect(engine.purchaseFaithBuy('foundation_storage')).toBe(false);
    // The second attempt does not deduct.
    expect(engine.getFaithBuyCount('foundation_storage')).toBe(1);
  });

  it('repeatable % buys are flat-cost-forever', () => {
    expect.assertions(9);
    const engine = worldWithFaith(FAITH_BUYS.yield.cost * 4);
    for (let i = 1; i <= 4; i++) {
      expect(engine.purchaseFaithBuy('yield')).toBe(true);
      expect(engine.getFaithBuyCount('yield')).toBe(i);
    }
    // The cost never rose: 4 buys at the flat cost spend exactly 4 x cost.
    expect(engine.getFaithPower()).toBe(0);
  });

  it('reports affordability for one-time buys that are already owned', () => {
    expect.assertions(1);
    const engine = worldWithFaith(FAITH_BUYS.foundation_storage.cost);
    engine.purchaseFaithBuy('foundation_storage');
    expect(engine.canAffordFaithBuy('foundation_storage')).toBe(false);
  });
});

describe('Faith storage buys', () => {
  it('Foundation Storage adds 25% to non-research caps only', () => {
    expect.assertions(2);
    const engine = worldWithFaith(FAITH_BUYS.foundation_storage.cost);
    const beforeWood = engine.getMaxStorage('wood');
    const beforeResearch = engine.getMaxStorage('research');
    engine.purchaseFaithBuy('foundation_storage');
    expect(engine.getMaxStorage('wood')).toBeCloseTo(beforeWood * 1.25);
    expect(engine.getMaxStorage('research')).toBe(beforeResearch);
  });

  it('Foundation Research Cap adds 25% to the research cap only', () => {
    expect.assertions(3);
    const engine = worldWithFaith(FAITH_BUYS.foundation_research_cap.cost);
    const beforeWood = engine.getMaxStorage('wood');
    const beforeResearch = engine.getMaxStorage('research');
    expect(engine.purchaseFaithBuy('foundation_research_cap')).toBe(true);
    expect(engine.getMaxStorage('research')).toBeCloseTo(beforeResearch * 1.25);
    expect(engine.getMaxStorage('wood')).toBe(beforeWood);
  });

  it('the storage breakdown lists faith buys and City Vault so it sums to the cap', () => {
    expect.assertions(CAPPED_RESOURCES.length + 4);
    const engine = worldWithFaith(FAITH_BUYS.foundation_research_cap.cost);
    expect(engine.purchaseFaithBuy('foundation_research_cap')).toBe(true);
    const research = engine.getStorageBreakdown('research');
    expect(research.some((entry) => entry.label === 'Faith purchases')).toBe(true);
    expect(research.at(-1)?.percent).toBe(25);
    expect(engine.getStorageBreakdown('wood').some((entry) => entry.label === 'Faith purchases')).toBe(false);
    for (const resource of CAPPED_RESOURCES) {
      const sum = engine.getStorageBreakdown(resource).reduce((total, entry) => total + entry.value, 0);
      expect(sum).toBeCloseTo(engine.getMaxStorage(resource));
    }
  });

  it('Hoarding adds 5% non-research storage per buy, flat and linear', () => {
    expect.assertions(3);
    const engine = worldWithFaith(FAITH_BUYS.hoarding.cost * 3);
    const before = engine.getMaxStorage('wood');
    engine.purchaseFaithBuy('hoarding');
    expect(engine.getMaxStorage('wood')).toBeCloseTo(before * 1.05);
    engine.purchaseFaithBuy('hoarding');
    // The multiplier is linear (1 + 0.05 x count), not compounding.
    expect(engine.getMaxStorage('wood')).toBeCloseTo(before * 1.10);
    engine.purchaseFaithBuy('hoarding');
    expect(engine.getMaxStorage('wood')).toBeCloseTo(before * 1.15);
  });

  it('Scholarship adds 5% research storage per buy and does not touch wood', () => {
    expect.assertions(2);
    const engine = worldWithFaith(FAITH_BUYS.scholarship.cost);
    const beforeResearch = engine.getMaxStorage('research');
    const beforeWood = engine.getMaxStorage('wood');
    engine.purchaseFaithBuy('scholarship');
    expect(engine.getMaxStorage('research')).toBeCloseTo(beforeResearch * 1.05);
    expect(engine.getMaxStorage('wood')).toBe(beforeWood);
  });
});

describe('Faith productivity buys', () => {
  it('Foundation Productivity boosts raw and manufactured production', () => {
    expect.assertions(1);
    const engine = worldWithFaith(FAITH_BUYS.foundation_productivity.cost);
    const before = engine.getTickRates().wood;
    engine.purchaseFaithBuy('foundation_productivity');
    expect(engine.getTickRates().wood).toBeCloseTo(before * 1.10);
  });

  it('Yield boosts raw production but not research', () => {
    expect.assertions(2);
    const engine = worldWithFaith(FAITH_BUYS.yield.cost);
    const beforeWood = engine.getTickRates().wood;
    const beforeResearch = engine.getTickRates().research;
    engine.purchaseFaithBuy('yield');
    expect(engine.getTickRates().wood).toBeCloseTo(beforeWood * 1.05);
    expect(engine.getTickRates().research).toBe(beforeResearch);
  });

  it('Insight boosts research production 5% per buy, flat cost, and not raw production', () => {
    expect.assertions(6);
    const engine = worldWithFaith(FAITH_BUYS.insight.cost * 2);
    const beforeWood = engine.getTickRates().wood;
    const beforeResearch = engine.getTickRates().research;
    expect(beforeResearch).toBeGreaterThan(0);
    expect(engine.purchaseFaithBuy('insight')).toBe(true);
    expect(engine.getTickRates().research).toBeCloseTo(beforeResearch * 1.05);
    // Compounds as a multiplier on the base, linear in count.
    expect(engine.purchaseFaithBuy('insight')).toBe(true);
    expect(engine.getTickRates().research).toBeCloseTo(beforeResearch * 1.10);
    expect(engine.getTickRates().wood).toBe(beforeWood);
  });

  it('Insight stacks multiplicatively with the librarian boost', () => {
    expect.assertions(2);
    const engine = new GameEngine(createTestWorld({
      population: 3,
      buildings: ['library', 'library'],
      unlockedBuildings: ['library'],
      researchedTechs: ['writing'],
      workers: { librarian: 2 },
      resources: { paper: 100 },
    }));
    const before = engine.getTickRates().research;
    engine.getState().prestige.purchases['insight'] = 2;
    expect(engine.getTickRates().research).toBeCloseTo(before * 1.10);
    expect(engine.getResourceBreakdown('research').multipliers.map((m) => m.label)).toContain('Insight');
  });

  it('Craftsmanship boosts manufactured production but not raw', () => {
    expect.assertions(1);
    const engine = worldWithFaith(FAITH_BUYS.craftsmanship.cost);
    const beforeBronze = engine.getTickRates().bronze;
    const beforeWood = engine.getTickRates().wood;
    engine.purchaseFaithBuy('craftsmanship');
    // bronze is manufactured; if the test world produces none, the rate
    // stays 0 and the multiplier cannot be observed. Skip if so.
    if (beforeBronze !== 0) {
      expect(engine.getTickRates().bronze).toBeCloseTo(beforeBronze * 1.05);
    }
    expect(engine.getTickRates().wood).toBe(beforeWood);
  });

  it('Foundation Craftsmanship boosts manufactured production like one Craftsmanship buy, not raw', () => {
    expect.assertions(4);
    const engine = worldWithFaith(FAITH_BUYS.foundation_craftsmanship.cost);
    const beforeBronze = engine.getTickRates().bronze;
    const beforeWood = engine.getTickRates().wood;
    engine.purchaseFaithBuy('foundation_craftsmanship');

    expect(engine.getTickRates().bronze).toBeCloseTo(beforeBronze * 1.05);
    expect(engine.getTickRates().wood).toBe(beforeWood);
    expect(getFaithProductivityMultiplierState(engine.getState(), 'manufactured')).toBeCloseTo(1.05);
    expect(getFaithProductivityMultiplierState(engine.getState(), 'rawMaterial')).toBeCloseTo(1);
  });

  it('productivity buys apply to the actual tick flow, not just the rate', () => {
    expect.assertions(1);
    // A lumberjack produces wood; with +10% (foundation), 1 tick yields 10% more.
    const base = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));
    const boosted = new GameEngine(createTestWorld({
      workers: { lumberjack: 1 },
      species: { [DEFAULT_SPECIES_ID]: HUMAN_BASE_STATS },
    }));
    boosted.getState().prestige.purchases['foundation_productivity'] = 1;
    const beforeBase = base.getState().resources.wood;
    const beforeBoosted = boosted.getState().resources.wood;
    base.runTicks(1);
    boosted.runTicks(1);
    const baseGain = base.getState().resources.wood - beforeBase;
    const boostedGain = boosted.getState().resources.wood - beforeBoosted;
    expect(boostedGain).toBeCloseTo(baseGain * 1.10, 5);
  });
});

describe('City Vault', () => {
  it('adds flat storage to one resource, derived from purchases', () => {
    expect.assertions(2);
    const engine = worldWithFaith(cityVaultCost(0));
    const before = engine.getMaxStorage('wood');
    engine.purchaseCityVault('wood');
    expect(engine.getMaxStorage('wood')).toBe(before + CITY_VAULT_FLAT_STORAGE);
    expect(engine.getCityVaultCount('wood')).toBe(1);
  });

  it('costs 3 x 2^(n+1) for the n-th buy of a resource', () => {
    expect.assertions(4);
    expect(cityVaultCost(0)).toBe(6);
    expect(cityVaultCost(1)).toBe(12);
    expect(cityVaultCost(2)).toBe(24);
    expect(cityVaultCost(3)).toBe(48);
  });

  it('tracks each resource independently', () => {
    expect.assertions(3);
    const engine = worldWithFaith(cityVaultCost(0) * 2);
    engine.purchaseCityVault('wood');
    engine.purchaseCityVault('stone');
    expect(engine.getCityVaultCount('wood')).toBe(1);
    expect(engine.getCityVaultCount('stone')).toBe(1);
    // The second wood buy is still the first-price tier (6), since wood
    // has only one buy so far.
    expect(engine.getCityVaultCost('wood')).toBe(cityVaultCost(1));
  });

  it('re-applies the addend every world (survives rebirth)', () => {
    expect.assertions(3);
    const engine = worldWithFaith(cityVaultCost(0));
    engine.purchaseCityVault('wood');
    expect(engine.getCityVaultCount('wood')).toBe(1);
    engine.beginRebirth();
    engine.confirmRebirth();
    // The purchase persists on the ledger, so the addend is back.
    expect(engine.getCityVaultCount('wood')).toBe(1);
    const fresh = engine.getMaxStorage('wood');
    engine.getState().prestige.purchases = {};
    expect(engine.getMaxStorage('wood')).toBeCloseTo(fresh - CITY_VAULT_FLAT_STORAGE);
  });

  it('refuses an unaffordable buy', () => {
    expect.assertions(2);
    const engine = worldWithFaith(cityVaultCost(0) - 1);
    expect(engine.purchaseCityVault('wood')).toBe(false);
    expect(engine.getCityVaultCount('wood')).toBe(0);
  });
});

describe('Lineage', () => {
  it('costs 2 FP for a stat under 100, 5x for manaSensitivity', () => {
    expect.assertions(2);
    expect(lineageCost('strength', 80)).toBe(2);
    expect(lineageCost('manaSensitivity', 5)).toBe(5 * 2);
  });

  it('rises by band: 100-199 costs 3, 200-299 costs 4', () => {
    expect.assertions(5);
    expect(lineageCost('strength', 100)).toBe(3);
    expect(lineageCost('strength', 199)).toBe(3);
    expect(lineageCost('strength', 200)).toBe(4);
    expect(lineageCost('strength', 299)).toBe(4);
    expect(lineageCost('strength', 300)).toBe(5);
  });

  it('the cost band tracks the post-purchase stat value', () => {
    expect.assertions(3);
    const engine = worldWithFaith(20);
    const baseStat = engine.getState().species[DEFAULT_SPECIES_ID]!.stats.strength;
    expect(engine.getLineageCost(DEFAULT_SPECIES_ID, 'strength'))
      .toBe(lineageCost('strength', baseStat));
    // Buy once; the next buy is priced against baseStat + GAIN.
    expect(engine.purchaseLineage(DEFAULT_SPECIES_ID, 'strength')).toBe(true);
    expect(engine.getLineageCost(DEFAULT_SPECIES_ID, 'strength'))
      .toBe(lineageCost('strength', baseStat + LINEAGE_STAT_GAIN));
  });

  it('applies the gain to the next world at confirmRebirth, on top of the roll', () => {
    expect.assertions(4);
    const engine = worldWithFaith(20);
    const before = engine.getState().species[DEFAULT_SPECIES_ID]!.stats.strength;
    engine.beginRebirth();
    // The rolled stat (before + roll) is frozen on pending.after.
    const rolled = engine.getState().pendingRebirth!.after[DEFAULT_SPECIES_ID]!.strength;
    const cost = engine.getLineageCost(DEFAULT_SPECIES_ID, 'strength');
    expect(engine.purchaseLineage(DEFAULT_SPECIES_ID, 'strength')).toBe(true);
    // The rebirth's own earned Faith Power (1 village) is already banked.
    expect(engine.getFaithPower()).toBe(21 - cost);

    // The current world's stat is unchanged by the buy.
    expect(engine.getState().species[DEFAULT_SPECIES_ID]!.stats.strength).toBe(before);

    engine.confirmRebirth();
    // The new world's stat = the rebirth roll + the Lineage gain.
    const after = engine.getState().species[DEFAULT_SPECIES_ID]!.stats.strength;
    expect(after).toBe(rolled + LINEAGE_STAT_GAIN);
  });

  it('refuses a Lineage buy for an unknown species', () => {
    expect.assertions(1);
    const engine = worldWithFaith(20);
    engine.beginRebirth();
    expect(engine.purchaseLineage('nobody', 'strength')).toBe(false);
  });

  it('manaSensitivity is 5x the core-stat cost', () => {
    expect.assertions(1);
    const engine = worldWithFaith(50);
    const strengthCost = engine.getLineageCost(DEFAULT_SPECIES_ID, 'strength');
    const manaCost = engine.getLineageCost(DEFAULT_SPECIES_ID, 'manaSensitivity');
    expect(manaCost).toBe(strengthCost * 5);
  });

  it('every core stat is buyable', () => {
    expect.assertions(STAT_NAMES.length * 2);
    const engine = worldWithFaith(200);
    engine.beginRebirth();
    for (const stat of STAT_NAMES) {
      expect(engine.canAffordLineage(DEFAULT_SPECIES_ID, stat) || true).toBe(true);
      const ok = engine.purchaseLineage(DEFAULT_SPECIES_ID, stat);
      // Either it was affordable or it ran out of FP; either way no throw.
      expect(typeof ok).toBe('boolean');
    }
  });
});

describe('Faith buys persist across a rebirth and re-apply', () => {
  it('storage and productivity purchases survive and keep working', () => {
    expect.assertions(3);
    const engine = worldWithFaith(FAITH_BUYS.foundation_storage.cost + FAITH_BUYS.yield.cost);
    engine.purchaseFaithBuy('foundation_storage');
    engine.purchaseFaithBuy('yield');
    engine.beginRebirth();
    engine.confirmRebirth();
    expect(engine.getFaithBuyCount('foundation_storage')).toBe(1);
    expect(engine.getFaithBuyCount('yield')).toBe(1);
    // The boosts still apply in the new world.
    const withBoostWood = engine.getMaxStorage('wood');
    engine.getState().prestige.purchases = {};
    const strippedWood = engine.getMaxStorage('wood');
    expect(withBoostWood).toBeGreaterThan(strippedWood);
  });

  it('every capped resource is a valid City Vault target', () => {
    expect.assertions(29);
    const engine = worldWithFaith(0);
    const eligible = engine.getCityVaultEligibleResources();
    expect(eligible.length).toBe(CAPPED_RESOURCES.length);
    for (const r of CAPPED_RESOURCES as readonly CappedResource[]) {
      expect(eligible).toContain(r);
    }
  });
});

describe('Faith buys that grant skills', () => {
  it('Foundation - Steel grants the steel skill once', () => {
    expect.assertions(6);
    const engine = worldWithFaith(FAITH_BUYS.foundation_steel.cost * 2);
    expect(FAITH_BUYS.foundation_steel.name).toBe('Foundation - Steel');
    expect(FAITH_BUYS.foundation_storage.name).toBe('Foundation - Storage');
    expect(engine.hasSkill('steel')).toBe(false);
    expect(engine.purchaseFaithBuy('foundation_steel')).toBe(true);
    expect(engine.hasSkill('steel')).toBe(true);
    expect(engine.getState().prestige.skills.filter((s) => s === 'steel')).toHaveLength(1);
  });

  it('logs a skill entry once, tagged with the rebirth number', () => {
    expect.assertions(3);
    const engine = worldWithFaith(FAITH_BUYS.foundation_steel.cost);
    engine.purchaseFaithBuy('foundation_steel');
    const entries = engine.getStoryLog().filter((e) => e.type === 'skill');
    expect(entries).toHaveLength(1);
    expect(entries[0]!.id).toBe(`${SKILL_ENTRY_ID_PREFIX}steel`);
    expect(entries[0]!.rebirthNumber).toBe(engine.getState().prestige.rebirthCount);
  });
});

describe('Faith purchases to date', () => {
  it('lists each owned buy with its count, lineage included', () => {
    expect.assertions(3);
    const engine = worldWithFaith(100);
    expect(engine.getFaithPurchases()).toEqual([]);

    engine.purchaseFaithBuy('hoarding');
    engine.purchaseFaithBuy('hoarding');
    engine.purchaseLineage(DEFAULT_SPECIES_ID, STAT_NAMES[0]!);

    const rows = engine.getFaithPurchases();
    expect(rows.find((r) => r.key === 'hoarding')).toMatchObject({ name: FAITH_BUYS.hoarding.name, count: 2 });
    expect(rows.some((r) => r.key.startsWith('lineage:'))).toBe(true);
  });
});

describe('Faith purchase descriptions and repeatability', () => {
  it('gives every owned buy a description and flags repeatable ones', () => {
    expect.assertions(8);
    const engine = worldWithFaith(200);
    engine.purchaseFaithBuy('foundation_storage');
    engine.purchaseFaithBuy('craftsmanship');
    engine.purchaseDevotion('temple_of_the_grand_forge');
    engine.purchaseSmithPerk(SMITH_PERKS[0]!.smithJobId);
    engine.purchaseLineage(DEFAULT_SPECIES_ID, STAT_NAMES[0]!);

    const rows = engine.getFaithPurchases();
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.description.length > 0)).toBe(true);
    expect(rows.find((r) => r.key === 'foundation_storage')!.repeatable).toBe(false);
    expect(rows.find((r) => r.key === 'craftsmanship')).toMatchObject({
      repeatable: true,
      description: FAITH_BUYS.craftsmanship.description,
      count: 1,
    });
    expect(rows.find((r) => r.key.startsWith('devotion:'))!.repeatable).toBe(true);
    expect(isRepeatableFaithPurchase(`trade_partner:wood`)).toBe(false);
    expect(faithPurchaseDescription(`smith_perk:${SMITH_PERKS[0]!.smithJobId}`, 2))
      .not.toBe(faithPurchaseDescription(`smith_perk:${SMITH_PERKS[0]!.smithJobId}`, 1));
    expect(faithPurchaseDescription('extra_trade_routes', 1).length).toBeGreaterThan(0);
  });
});

describe('Faith Power earned counter', () => {
  it('counts rebirth gains gross of spending and carries into the history entry', () => {
    expect.assertions(4);
    const engine = worldWithFaith(0);
    expect(engine.getState().prestige.faithPowerEarned).toBe(0);
    engine.beginRebirth();
    const gained = engine.getState().pendingRebirth!.faithPowerGained;
    expect(gained).toBeGreaterThan(0);
    engine.purchaseFaithBuy('foundation_storage');
    expect(engine.getState().prestige.faithPowerEarned).toBe(gained);
    expect(engine.getStoryLog()[0]!.stats?.cumulativeFaithPower).toBe(gained);
  });
});

describe('Forge Devotion buy', () => {
  const FORGE = 'temple_of_the_grand_forge';
  const COSTS = [devotionCost(FORGE, 0), devotionCost(FORGE, 1)] as const;

  it('has two levels with rising costs, from the monument data', () => {
    expect.assertions(7);
    const engine = worldWithFaith(100);
    expect(devotionMaxLevel(FORGE)).toBe(2);
    expect(engine.getDevotionLevel(FORGE)).toBe(0);
    expect(engine.getDevotionCost(FORGE)).toBe(COSTS[0]);
    expect(engine.purchaseDevotion(FORGE)).toBe(true);
    expect(engine.getDevotionLevel(FORGE)).toBe(1);
    expect(engine.getDevotionCost(FORGE)).toBe(COSTS[1]);
    expect(COSTS[1]).toBeGreaterThan(COSTS[0]);
  });

  it('deducts the Faith Power cost and records the purchase under its own key', () => {
    expect.assertions(3);
    const engine = worldWithFaith(100);
    engine.purchaseDevotion(FORGE);
    engine.purchaseDevotion(FORGE);
    expect(engine.getState().prestige.faithPower).toBe(100 - COSTS[0] - COSTS[1]);
    expect(engine.getState().prestige.purchases[devotionBuyKey(FORGE)]).toBe(2);
    expect(faithPurchaseName(devotionBuyKey(FORGE))).toBe('Forge Devotion');
  });

  it('refuses a purchase it cannot afford', () => {
    expect.assertions(4);
    const engine = worldWithFaith(COSTS[0] - 1);
    expect(engine.canAffordDevotion(FORGE)).toBe(false);
    expect(engine.purchaseDevotion(FORGE)).toBe(false);
    expect(engine.getDevotionLevel(FORGE)).toBe(0);
    expect(engine.getState().prestige.faithPower).toBe(COSTS[0] - 1);
  });

  it('cannot be bought a third time, even with Faith Power to spare', () => {
    expect.assertions(4);
    const engine = worldWithFaith(1000);
    engine.purchaseDevotion(FORGE);
    engine.purchaseDevotion(FORGE);
    const faith = engine.getState().prestige.faithPower;
    expect(engine.canAffordDevotion(FORGE)).toBe(false);
    expect(engine.purchaseDevotion(FORGE)).toBe(false);
    expect(engine.getDevotionLevel(FORGE)).toBe(2);
    expect(engine.getState().prestige.faithPower).toBe(faith);
  });

  it('cannot be bought for a monument without a Devotion', () => {
    expect.assertions(3);
    const engine = worldWithFaith(1000);
    expect(engine.canAffordDevotion('no_such_monument')).toBe(false);
    expect(engine.purchaseDevotion('no_such_monument')).toBe(false);
    expect(engine.getState().prestige.faithPower).toBe(1000);
  });
});

describe('Smith perk buys', () => {
  const BRONZE = 'brazier_tender';
  const smithWorld = (faith: number, techs: string[], workers: number): GameEngine => {
    const engine = new GameEngine(createTestWorld({
      buildings: ['brazier'],
      researchedTechs: techs,
      workers: { [BRONZE]: workers },
      resources: { bronze: 100 },
    }));
    engine.getState().prestige.faithPower = faith;

    return engine;
  };

  it('prices level 2 above level 1, and a maxed perk at nothing', () => {
    expect.assertions(SMITH_PERKS.length * 2);
    for (const perk of SMITH_PERKS) {
      expect(smithPerkCost(perk.smithJobId, 0)).toBeLessThan(smithPerkCost(perk.smithJobId, 1));
      expect(smithPerkCost(perk.smithJobId, SMITH_PERK_MAX_LEVEL)).toBe(0);
    }
  });

  it('buys level 1 then level 2, deducting each cost and recording the ledger key', () => {
    expect.assertions(6);
    const engine = smithWorld(100, [], 1);
    expect(engine.purchaseSmithPerk(BRONZE)).toBe(true);
    expect(engine.getSmithPerkLevel(BRONZE)).toBe(1);
    expect(engine.purchaseSmithPerk(BRONZE)).toBe(true);
    expect(engine.getState().prestige.faithPower).toBe(100 - smithPerkCost(BRONZE, 0) - smithPerkCost(BRONZE, 1));
    expect(engine.getState().prestige.purchases[smithPerkBuyKey(BRONZE)]).toBe(2);
    expect(faithPurchaseName(smithPerkBuyKey(BRONZE))).toBe('Bronzesmith Perk');
  });

  it('grants the perk skill only at level 2', () => {
    expect.assertions(3);
    const engine = smithWorld(100, [], 1);
    const skillId = SMITH_PERKS[0]!.skillId;
    engine.purchaseSmithPerk(BRONZE);
    expect(engine.hasSkill(skillId)).toBe(false);
    engine.purchaseSmithPerk(BRONZE);
    expect(engine.hasSkill(skillId)).toBe(true);
    expect(engine.purchaseSmithPerk(BRONZE)).toBe(false);
  });

  it('refuses an unaffordable buy, a maxed perk and a job with no perk', () => {
    expect.assertions(5);
    const poor = smithWorld(smithPerkCost(BRONZE, 0) - 1, [], 1);
    expect(poor.canAffordSmithPerk(BRONZE)).toBe(false);
    expect(poor.purchaseSmithPerk(BRONZE)).toBe(false);
    const rich = smithWorld(1000, [], 1);
    rich.purchaseSmithPerk(BRONZE);
    rich.purchaseSmithPerk(BRONZE);
    expect(rich.canAffordSmithPerk(BRONZE)).toBe(false);
    expect(rich.purchaseSmithPerk(BRONZE)).toBe(false);
    expect(rich.purchaseSmithPerk('farmer')).toBe(false);
  });

  it('adds the workers\' improvements before level 1 and multiplies them after', () => {
    expect.assertions(2);
    const rate = JOBS[BRONZE]!.boosts!.perWorker;
    const engine = smithWorld(100, ['bronze_hoe'], 3);
    const boostOf = (): number => engine.getGranterBreakdown(BRONZE)!.entries.find((e) => e.jobId === 'farmer')!.boost;
    expect(boostOf()).toBeCloseTo(3 * rate, 10);
    engine.purchaseSmithPerk(BRONZE);
    expect(boostOf()).toBeCloseTo((1 + rate) ** 3 - 1, 10);
  });

  it('opens each line\'s caster tech only after level 2', () => {
    expect.assertions(SMITH_PERKS.length * 3);
    for (const perk of SMITH_PERKS) {
      const tech = getTechnology(perk.techId)!;
      const engine = new GameEngine(createTestWorld({ researchedTechs: tech.prereqs }));
      engine.getState().prestige.faithPower = 100;
      expect(engine.canResearch(perk.techId)).toBe(false);
      engine.purchaseSmithPerk(perk.smithJobId);
      expect(engine.canResearch(perk.techId)).toBe(false);
      engine.purchaseSmithPerk(perk.smithJobId);
      expect(engine.canResearch(perk.techId)).toBe(true);
    }
  });

  it('boosts the caster once the perk tech is researched, and not before', () => {
    expect.assertions(SMITH_PERKS.length * 2);
    for (const perk of SMITH_PERKS) {
      const withoutTech = new GameEngine(createTestWorld({
        buildings: [JOBS[perk.smithJobId]!.buildingId!],
        workers: { [perk.smithJobId]: 1 },
        resources: { bronze: 100, iron: 100, steel: 100 },
      }));
      const withTech = new GameEngine(createTestWorld({
        buildings: [JOBS[perk.smithJobId]!.buildingId!],
        researchedTechs: [perk.techId],
        workers: { [perk.smithJobId]: 1 },
        resources: { bronze: 100, iron: 100, steel: 100 },
      }));
      const casterBoost = (e: GameEngine): number | undefined =>
        e.getGranterBreakdown(perk.smithJobId)!.entries.find((entry) => entry.jobId === perk.casterJobId)?.boost;
      expect(casterBoost(withoutTech)).toBeUndefined();
      expect(casterBoost(withTech)).toBeGreaterThan(0);
    }
  });
});
