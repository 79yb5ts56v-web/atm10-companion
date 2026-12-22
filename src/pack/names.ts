/** Readable names derived from IDs. The quest files don't carry item names, so these are labelled as guesses in the UI. */
export const pretty = (id: string): string =>
  (id.includes(':') ? id.slice(id.indexOf(':') + 1) : id)
    .split('/').pop()!
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const MOD_NAMES: Record<string, string> = {
  ae2: 'Applied Energistics 2', allthemodium: 'Allthemodium', allthetweaks: 'All The Tweaks', apotheosis: 'Apotheosis',
  ars_nouveau: 'Ars Nouveau', bigreactors: 'Extreme Reactors', create: 'Create', draconicevolution: 'Draconic Evolution',
  farmersdelight: "Farmer's Delight", farmingforblockheads: 'Farming for Blockheads', cookingforblockheads: 'Cooking for Blockheads',
  ftbfiltersystem: 'FTB Filter System', hostilenetworks: 'Hostile Neural Networks', immersiveengineering: 'Immersive Engineering',
  industrialforegoing: 'Industrial Foregoing', irons_spellbooks: "Iron's Spells 'n Spellbooks", mekanism: 'Mekanism',
  mekanismgenerators: 'Mekanism Generators', minecraft: 'Minecraft', modern_industrialization: 'Modern Industrialization',
  mysticalagriculture: 'Mystical Agriculture', pneumaticcraft: 'PneumaticCraft', powah: 'Powah', productivebees: 'Productive Bees',
  productivetrees: 'Productive Trees', refinedstorage: 'Refined Storage', silentgear: 'Silent Gear', twilightforest: 'The Twilight Forest',
  sophisticatedstorage: 'Sophisticated Storage', sophisticatedbackpacks: 'Sophisticated Backpacks', occultism: 'Occultism',
  oritech: 'Oritech', theurgy: 'Theurgy', evilcraft: 'EvilCraft', integrateddynamics: 'Integrated Dynamics',
  justdirethings: 'Just Dire Things', modularrouters: 'Modular Routers', functionalstorage: 'Functional Storage',
};
export const modName = (ns: string): string => MOD_NAMES[ns] ?? pretty(ns);
export const nsOf = (itemId: string): string => itemId.slice(0, itemId.indexOf(':'));
