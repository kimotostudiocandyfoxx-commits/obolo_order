import { foldFood } from '@obolo/shared';
import type { Bati2Species } from './bati2';

/**
 * client 2026-12-11 ({bati2} N3, the ~30 popular animals' bases painted ahead): the animals members are most likely to
 * name for their second Bati, each with its fixed English species (the key of its base: `bati2-base:<en>` and the
 * bundled apps/api/assets/bati2-bases/<file>.jpg), the features that make it that animal, the ways it is said (matched
 * after foldFood: NFKC, katakana → hiragana, spaces dropped) and the English names the language model may answer for it
 * (so a word not listed still lands on the same base). A word found here skips the language model.
 */
export interface Bati2SpeciesPreset extends Bati2Species {
  /** the bundled base's file name (apps/api/assets/bati2-bases/<file>.jpg) */
  file: string;
  /** the ways a member says it (Japanese kana / kanji, English) */
  words: string[];
  /** other English names the language model may give (folded the same way) */
  aliases?: string[];
}

export const BATI2_SPECIES_PRESETS: Bati2SpeciesPreset[] = [
  { en: 'cat', file: 'cat', features: ['pointed triangular ears', 'whiskers', 'small pink nose', 'long swishing tail', 'soft fur'], words: ['ねこ', 'ネコ', '猫', 'にゃんこ', 'こねこ', '子猫', 'cat', 'kitten'], aliases: ['domestic cat', 'kitty', 'house cat'] },
  { en: 'dog', file: 'dog', features: ['floppy or perked ears', 'round snout with a black nose', 'wagging tail', 'soft fur', 'four paws'], words: ['いぬ', 'イヌ', '犬', 'わんこ', 'こいぬ', '子犬', 'しばいぬ', '柴犬', 'dog', 'puppy'], aliases: ['domestic dog', 'shiba inu', 'shiba', 'doggy'] },
  { en: 'rabbit', file: 'rabbit', features: ['very long upright ears', 'round fluffy tail', 'twitching pink nose', 'big hind feet'], words: ['うさぎ', 'ウサギ', '兎', 'うさちゃん', 'rabbit', 'bunny'], aliases: ['bunny rabbit', 'hare'] },
  { en: 'fox', file: 'fox', features: ['tall pointed ears', 'narrow pointed snout', 'big bushy tail with a white tip', 'orange fur with white chest'], words: ['きつね', 'キツネ', '狐', 'fox'], aliases: ['red fox'] },
  { en: 'wolf', file: 'wolf', features: ['wild wolf, not a dog or husky', 'long narrow muzzle and sharp amber eyes', 'thick shaggy neck ruff', 'grey and white wild coat', 'straight bushy tail held low'], words: ['おおかみ', 'オオカミ', '狼', 'wolf'], aliases: ['grey wolf', 'gray wolf'] },
  { en: 'giant panda', file: 'panda', features: ['round black ears', 'black eye patches', 'white body with black arms and legs', 'round chubby shape'], words: ['ぱんだ', 'パンダ', 'じゃいあんとぱんだ', 'panda', 'giant panda'], aliases: ['panda', 'panda bear'] },
  { en: 'red panda', file: 'red-panda', features: ['russet red fur', 'white face markings', 'ringed bushy tail', 'small rounded ears'], words: ['れっさーぱんだ', 'レッサーパンダ', 'red panda'], aliases: ['lesser panda'] },
  { en: 'bear', file: 'bear', features: ['small round ears', 'big round head and snout', 'thick brown fur', 'heavy paws'], words: ['くま', 'クマ', '熊', 'くまさん', 'bear', 'teddy bear'], aliases: ['brown bear', 'grizzly bear', 'black bear'] },
  { en: 'polar bear', file: 'polar-bear', features: ['white fluffy fur', 'small round ears', 'black nose', 'big paws'], words: ['しろくま', 'シロクマ', '白熊', 'ほっきょくぐま', 'ホッキョクグマ', '北極熊', 'polar bear'], aliases: ['white bear'] },
  { en: 'penguin', file: 'penguin', features: ['black back and white belly', 'small orange beak', 'flipper wings', 'short orange feet'], words: ['ぺんぎん', 'ペンギン', 'penguin'], aliases: ['emperor penguin', 'baby penguin'] },
  { en: 'owl', file: 'owl', features: ['big round forward-facing eyes', 'small hooked beak', 'feathered ear tufts', 'speckled brown feathers'], words: ['ふくろう', 'フクロウ', '梟', 'みみずく', 'ミミズク', 'owl'], aliases: ['barn owl', 'snowy owl', 'horned owl'] },
  { en: 'hamster', file: 'hamster', features: ['round chubby body', 'puffy cheek pouches', 'tiny round ears', 'tiny pink paws'], words: ['はむすたー', 'ハムスター', 'はむ', 'ハム太', 'hamster'], aliases: ['golden hamster', 'dwarf hamster'] },
  { en: 'otter', file: 'otter', features: ['sleek brown fur', 'small round ears', 'whiskered round snout', 'webbed paws', 'long thick tail'], words: ['かわうそ', 'カワウソ', '獺', 'らっこ', 'ラッコ', 'otter', 'sea otter'], aliases: ['sea otter', 'river otter'] },
  { en: 'dolphin', file: 'dolphin', features: ['smooth grey skin', 'curved dorsal fin', 'long beak-like snout', 'flippers and a tail fluke'], words: ['いるか', 'イルカ', '海豚', 'dolphin'], aliases: ['bottlenose dolphin'] },
  { en: 'shark', file: 'shark', features: ['tall triangular dorsal fin', 'gill slits', 'crescent tail fin', 'pale belly', 'rows of little teeth'], words: ['さめ', 'サメ', '鮫', 'shark'], aliases: ['great white shark', 'white shark', 'hammerhead shark'] },
  { en: 'whale', file: 'whale', features: ['huge rounded head', 'grooved pale throat', 'small flippers', 'wide tail fluke', 'blowhole on top'], words: ['くじら', 'クジラ', '鯨', 'whale'], aliases: ['blue whale', 'humpback whale', 'killer whale', 'orca'] },
  { en: 'octopus', file: 'octopus', features: ['round soft head', 'eight curling tentacles', 'suction cups', 'smooth spotted skin'], words: ['たこ', 'タコ', '蛸', 'octopus'], aliases: [] },
  { en: 'axolotl', file: 'axolotl', features: ['feathery pink gill fronds on both sides of the head', 'wide smiling mouth', 'smooth pink skin', 'long finned tail', 'four small legs'], words: ['うーぱーるーぱー', 'ウーパールーパー', 'あほろーとる', 'アホロートル', 'axolotl'], aliases: ['mexican axolotl'] },
  { en: 'dragon', file: 'dragon', features: ['small horns', 'bat-like wings', 'scaly skin', 'long tail with a spade tip', 'clawed feet'], words: ['どらごん', 'ドラゴン', 'りゅう', '竜', '龍', 'dragon'], aliases: ['western dragon', 'baby dragon'] },
  { en: 'unicorn', file: 'unicorn', features: ['single spiral horn on the forehead', 'flowing mane', 'horse body with hooves', 'long flowing tail'], words: ['ゆにこーん', 'ユニコーン', 'いっかくじゅう', '一角獣', 'unicorn'], aliases: [] },
  { en: 'phoenix', file: 'phoenix', features: ['fiery red and gold feathers', 'long flowing tail plumes', 'crest of flame feathers', 'curved beak'], words: ['ふぇにっくす', 'フェニックス', 'ふしちょう', '不死鳥', 'ほうおう', '鳳凰', 'phoenix'], aliases: ['firebird', 'fire bird'] },
  { en: 'lion', file: 'lion', features: ['big fluffy mane', 'round ears', 'golden fur', 'tail with a tuft at the end'], words: ['らいおん', 'ライオン', '獅子', 'lion'], aliases: ['lion cub'] },
  { en: 'tiger', file: 'tiger', features: ['orange fur with black stripes', 'white muzzle and chest', 'round ears', 'long striped tail'], words: ['とら', 'トラ', '虎', 'tiger'], aliases: ['bengal tiger', 'tiger cub'] },
  { en: 'capybara', file: 'capybara', features: ['barrel-shaped body', 'blunt square snout', 'small round ears', 'coarse brown fur', 'no tail'], words: ['かぴばら', 'カピバラ', 'capybara'], aliases: [] },
  { en: 'hedgehog', file: 'hedgehog', features: ['back covered in short spines', 'pointed snout with a black nose', 'small round ears', 'soft pale face'], words: ['はりねずみ', 'ハリネズミ', '針鼠', 'hedgehog'], aliases: [] },
  { en: 'koala', file: 'koala', features: ['big fluffy round ears', 'large dark oval nose', 'grey fur', 'round body'], words: ['こあら', 'コアラ', 'koala'], aliases: ['koala bear'] },
  { en: 'squirrel', file: 'squirrel', features: ['huge fluffy curled tail', 'small pointed ears', 'little paws held up', 'reddish brown fur'], words: ['りす', 'リス', '栗鼠', 'squirrel', 'chipmunk'], aliases: ['red squirrel', 'chipmunk'] },
  { en: 'frog', file: 'frog', features: ['big round eyes on top of the head', 'wide mouth', 'smooth green skin', 'long folded back legs'], words: ['かえる', 'カエル', '蛙', 'frog'], aliases: ['tree frog', 'toad'] },
  { en: 'turtle', file: 'turtle', features: ['domed patterned shell', 'scaly head and legs', 'short tail', 'beak-like mouth'], words: ['かめ', 'カメ', '亀', 'turtle', 'tortoise'], aliases: ['tortoise', 'sea turtle'] },
  { en: 'snake', file: 'snake', features: ['long coiled body', 'smooth scales', 'forked tongue', 'no legs'], words: ['へび', 'ヘビ', '蛇', 'snake'], aliases: ['python', 'cobra', 'serpent'] },
  { en: 'elephant', file: 'elephant', features: ['long trunk', 'big fan-shaped ears', 'small tusks', 'thick grey legs'], words: ['ぞう', 'ゾウ', '象', 'elephant'], aliases: ['baby elephant'] },
  { en: 'gorilla', file: 'gorilla', features: ['broad muscular chest', 'long strong arms', 'dark fur and bare dark face', 'heavy brow'], words: ['ごりら', 'ゴリラ', 'gorilla'], aliases: ['silverback gorilla'] },
  { en: 'rhinoceros beetle', file: 'beetle', features: ['big curved horn on the head', 'shiny hard brown shell', 'six jointed legs', 'antennae'], words: ['かぶとむし', 'カブトムシ', '兜虫', 'beetle', 'rhinoceros beetle'], aliases: ['beetle', 'japanese rhinoceros beetle', 'stag beetle'] },
];

const byWord = new Map<string, Bati2SpeciesPreset>();
const byEn = new Map<string, Bati2SpeciesPreset>();
for (const p of BATI2_SPECIES_PRESETS) {
  for (const w of p.words) byWord.set(foldFood(w), p);
  for (const e of [p.en, ...(p.aliases ?? [])]) byEn.set(foldFood(e), p);
}

/** the preset the member's word names (fillers already taken off by animalOf), or null */
export function bati2PresetOfWord(animal: string): Bati2SpeciesPreset | null {
  return byWord.get(foldFood(animal)) ?? null;
}

/** the species the language model answered, moved onto a preset's English name when it is one of its names */
export function bati2CanonSpecies(sp: Bati2Species): Bati2Species {
  const p = byEn.get(foldFood(sp.en));
  return p ? { en: p.en, features: sp.features.length ? sp.features : p.features } : sp;
}

/** the preset of an English species (its bundled base), or null */
export function bati2PresetOfSpecies(en: string): Bati2SpeciesPreset | null {
  return byEn.get(foldFood(en)) ?? null;
}
